import type { ReactElement } from 'react';
import { Text } from 'react-native';

import type { SupportedFabric } from '@/data/fabrics/fabrics';
import { SensitivityCautionSection } from '@/features/results/components/sensitivity-caution-section';
import { SENSITIVITY_CAUTION_COPY } from '@/features/results/lib/sensitivity-caution';

type TestInstance = {
  props: Record<string, unknown> & { children?: unknown };
  findAllByType: (type: unknown) => TestInstance[];
};
type TestRenderer = { root: TestInstance; unmount: () => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  create: (element: ReactElement) => TestRenderer;
};

// The snapshot must be the same object between reads, as in the real app.
let mockSnapshot: { sensitiveFabrics: SupportedFabric[] } = { sensitiveFabrics: [] };
jest.mock('@/features/profile/lib/user-preferences', () => ({
  getUserPreferencesSnapshot: () => mockSnapshot,
  subscribeUserPreferences: () => () => undefined,
}));

function setSensitive(list: SupportedFabric[]) {
  mockSnapshot = { sensitiveFabrics: list };
}
jest.mock('@/components/ui/lucide-icons', () => ({ Shield: () => null }));
jest.mock('@/components/ui/section-label', () => ({ SectionLabel: 'SectionLabel' }));
jest.mock('@/components/ui/status-card', () => ({ StatusCard: 'StatusCard' }));
jest.mock('@/features/results/components/allergy-alert-card', () => ({ AllergyAlertCard: 'AllergyAlertCard' }));

const COMPOSITIONS = [
  { material: 'Silk', percentage: 80 },
  { material: 'Cotton', percentage: 20 },
];

let renderer: TestRenderer | undefined;

afterEach(async () => {
  await act(async () => {
    renderer?.unmount();
  });
  renderer = undefined;
  setSensitive([]);
});

async function render(
  overrides: Partial<React.ComponentProps<typeof SensitivityCautionSection>> = {},
): Promise<TestRenderer> {
  await act(async () => {
    renderer = create(
      <SensitivityCautionSection
        dominantFabric="Silk"
        compositions={COMPOSITIONS}
        safety="unclear"
        syntheticCaution="reported"
        {...overrides}
      />,
    );
  });
  return renderer as TestRenderer;
}

function noticeTexts(tree: TestRenderer): string[] {
  return tree.root
    .findAllByType(Text)
    .map((node) => (typeof node.props.children === 'string' ? node.props.children : ''))
    .filter(Boolean);
}

describe('SensitivityCautionSection', () => {
  it('shows nothing for a person with no sensitivity list', async () => {
    const tree = await render();
    expect(tree.root.findAllByType('StatusCard')).toHaveLength(0);
    expect(tree.root.findAllByType('SectionLabel')).toHaveLength(0);
  });

  it('shows nothing when the material is not flagged', async () => {
    setSensitive(['Silk']);
    const tree = await render({ safety: 'none' });
    expect(tree.root.findAllByType('StatusCard')).toHaveLength(0);
  });

  it('explains that the list cannot be reliably checked, when the person has a list', async () => {
    setSensitive(['Wool']);
    const tree = await render();
    expect(tree.root.findAllByType('SectionLabel')[0].props.title).toBe(SENSITIVITY_CAUTION_COPY.label);
    const card = tree.root.findAllByType('StatusCard')[0];
    expect(card.props.title).toBe(SENSITIVITY_CAUTION_COPY.title);
    expect(card.props.pillLabel).toBe(SENSITIVITY_CAUTION_COPY.pill);
    expect(noticeTexts(tree)).toContain(SENSITIVITY_CAUTION_COPY.unclear);
    expect(tree.root.findAllByType('AllergyAlertCard')).toHaveLength(0);
  });

  it('keeps the sensitivity reminder when a predicted main fabric is on the list', async () => {
    setSensitive(['Silk']);
    const tree = await render();
    const alert = tree.root.findAllByType('AllergyAlertCard')[0];
    expect((alert.props.alert as { conflictDetected: boolean }).conflictDetected).toBe(true);
    expect(noticeTexts(tree)).toContain(SENSITIVITY_CAUTION_COPY.unclear);
  });

  it('warns about a possible synthetic or imitation material when the list includes synthetic fibers', async () => {
    setSensitive(['Polyester']);
    const texts = noticeTexts(await render());
    expect(texts).toContain(SENSITIVITY_CAUTION_COPY.unclear);
    expect(texts).toContain(SENSITIVITY_CAUTION_COPY.syntheticReported);
  });

  it('uses the "not confirmed" wording for the middle tier', async () => {
    setSensitive(['Nylon']);
    const texts = noticeTexts(await render({ safety: 'caution', syntheticCaution: 'possible' }));
    expect(texts).toContain(SENSITIVITY_CAUTION_COPY.caution);
    expect(texts).toContain(SENSITIVITY_CAUTION_COPY.syntheticPossible);
  });

  it('never shows the "no sensitivity-list match" all-clear', async () => {
    for (const list of [['Wool'], ['Linen'], ['Polyester'], ['Silk']] as SupportedFabric[][]) {
      setSensitive(list);
      const tree = await render();
      for (const alert of tree.root.findAllByType('AllergyAlertCard')) {
        expect((alert.props.alert as { conflictDetected: boolean }).conflictDetected).toBe(true);
      }
      await act(async () => {
        renderer?.unmount();
      });
    }
  });
});
