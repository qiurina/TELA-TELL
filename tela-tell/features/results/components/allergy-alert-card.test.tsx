import type { ReactElement } from 'react';
import { Text } from 'react-native';

import { AllergyAlertCard } from '@/features/results/components/allergy-alert-card';
import { SENSITIVITY_CAVEAT, type AllergyAlert } from '@/data/fabrics/fabric-allergies';

type TestInstance = {
  props: Record<string, unknown>;
  findAllByType: (type: unknown) => TestInstance[];
};
type TestRenderer = { root: TestInstance; unmount: () => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  create: (element: ReactElement) => TestRenderer;
};

jest.mock('@/components/ui/lucide-icons', () => ({ CircleCheck: () => null, TriangleAlert: () => null }));
jest.mock('@/components/ui/info-button', () => ({ InfoButton: 'InfoButton' }));
jest.mock('@/components/ui/info-sheet', () => ({ InfoSheet: 'InfoSheet' }));

const CONFLICT: AllergyAlert = {
  sensitiveFabric: 'Polyester',
  detectedFabric: 'Polyester',
  conflictDetected: true,
  message: 'This scan predicts Polyester, which is on your sensitivity list.',
  alternatives: [
    { name: 'Cotton', note: 'Soft natural fiber' },
    { name: 'Abaca', note: 'Philippine plant fiber for breathable alternatives' },
  ],
};
const CLEAR: AllergyAlert = { ...CONFLICT, conflictDetected: false, message: '', alternatives: [] };

let renderer: TestRenderer | undefined;

afterEach(async () => {
  await act(async () => {
    renderer?.unmount();
  });
  renderer = undefined;
});

async function render(element: ReactElement): Promise<TestRenderer> {
  await act(async () => {
    renderer = create(element);
  });
  return renderer as TestRenderer;
}

const textOf = (node: TestInstance): string => {
  const flatten = (value: unknown): string =>
    Array.isArray(value) ? value.map(flatten).join('') : value == null || typeof value === 'object' ? '' : String(value);
  return flatten(node.props.children);
};
const allText = (tree: TestRenderer) => tree.root.findAllByType(Text).map(textOf);
const sheet = (tree: TestRenderer) => tree.root.findAllByType('InfoSheet' as unknown as string)[0];
const infoButton = (tree: TestRenderer) => tree.root.findAllByType('InfoButton' as unknown as string);

describe('AllergyAlertCard, conflict', () => {
  it('shows only the title and the short message, not the ideas or the long caution', async () => {
    const tree = await render(<AllergyAlertCard alert={CONFLICT} />);
    const texts = allText(tree);
    expect(texts).toContain('Sensitivity reminder');
    expect(texts).toContain(CONFLICT.message);
    const joined = texts.join('\n');
    expect(joined).not.toContain('Ideas to consider');
    expect(joined).not.toContain(SENSITIVITY_CAVEAT);
    expect(joined).not.toContain('Soft natural fiber');
  });

  it('has an (i) button that opens a sheet with the ideas and the caution', async () => {
    const tree = await render(<AllergyAlertCard alert={CONFLICT} />);
    expect(sheet(tree).props.visible).toBe(false);
    const buttons = infoButton(tree);
    expect(buttons).toHaveLength(1);
    expect(buttons[0].props.accessibilityLabel).toBe('About this sensitivity reminder');

    await act(async () => {
      (buttons[0].props.onPress as () => void)();
    });
    expect(sheet(tree).props.visible).toBe(true);
    expect(sheet(tree).props.sections).toEqual([
      {
        heading: 'Ideas to consider',
        body: 'Cotton: Soft natural fiber\nAbaca: Philippine plant fiber for breathable alternatives',
      },
      { heading: 'Keep in mind', body: SENSITIVITY_CAVEAT },
    ]);

    await act(async () => {
      (sheet(tree).props.onClose as () => void)();
    });
    expect(sheet(tree).props.visible).toBe(false);
  });

  it('still shows the caution in the sheet when there are no ideas', async () => {
    const tree = await render(<AllergyAlertCard alert={{ ...CONFLICT, alternatives: [] }} />);
    expect(sheet(tree).props.sections).toEqual([{ heading: 'Keep in mind', body: SENSITIVITY_CAVEAT }]);
  });
});

describe('AllergyAlertCard, clear', () => {
  it('says no match and has no (i) and no sheet', async () => {
    const tree = await render(<AllergyAlertCard alert={CLEAR} />);
    expect(allText(tree)).toContain('No sensitivity-list match');
    expect(infoButton(tree)).toHaveLength(0);
    expect(tree.root.findAllByType('InfoSheet' as unknown as string)).toHaveLength(0);
  });
});
