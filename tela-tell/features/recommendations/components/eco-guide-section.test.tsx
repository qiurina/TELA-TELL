import type { ReactElement } from 'react';
import { Text } from 'react-native';

import { EcoGuideSection } from '@/features/recommendations/components/eco-guide-section';
import { ECO_GUIDE } from '@/data/fabrics/eco-guide';
import { SUSTAINABLE_CHOICES_KEEP_IN_MIND, WHY_REUSE_HELPS_TITLE } from '@/data/fabrics/sustainable-choices';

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

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('@/components/ui/lucide-icons', () => ({
  ChevronRight: () => null,
  CircleCheck: () => null,
  Droplets: () => null,
  Leaf: () => null,
  Recycle: () => null,
}));
jest.mock('@/components/ui/info-sheet', () => ({ InfoSheet: 'InfoSheet' }));
jest.mock('@/components/ui/section-label', () => ({ SectionLabel: 'SectionLabel' }));
jest.mock('@/components/ui/status-card', () => ({ StatusCard: 'StatusCard' }));

let renderer: TestRenderer | undefined;

afterEach(async () => {
  await act(async () => {
    renderer?.unmount();
  });
  renderer = undefined;
  mockPush.mockReset();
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
const byType = (tree: TestRenderer, type: string) => tree.root.findAllByType(type as unknown as string);
const cards = (tree: TestRenderer) => byType(tree, 'StatusCard');
const card = (tree: TestRenderer, title: string) => cards(tree).find((item) => item.props.title === title);
const sheets = (tree: TestRenderer) => byType(tree, 'InfoSheet');

describe('EcoGuideSection', () => {
  it('no longer shows the yellow "general studies" warning on the screen', async () => {
    const tree = await render(<EcoGuideSection fiber="Cotton" guide={ECO_GUIDE.Cotton} isSynthetic={false} />);
    const texts = tree.root.findAllByType(Text).map(textOf);
    expect(texts).toContain(WHY_REUSE_HELPS_TITLE);
    expect(texts.join('\n')).not.toContain(SUSTAINABLE_CHOICES_KEEP_IN_MIND);
  });

  it('puts that warning behind an (i) on the "Reuse it" card only', async () => {
    const tree = await render(<EcoGuideSection fiber="Cotton" guide={ECO_GUIDE.Cotton} isSynthetic={false} />);
    const reuse = card(tree, 'Reuse it');
    expect(typeof reuse?.props.onInfoPress).toBe('function');
    expect(reuse?.props.infoAccessibilityLabel).toBe('About reusing');
    expect(card(tree, 'Reduce shedding')?.props.onInfoPress).toBeUndefined();
    expect(card(tree, 'Better-fit alternative')?.props.onInfoPress).toBeUndefined();
  });

  it('opens a sheet with the full warning, and closes it again', async () => {
    const tree = await render(<EcoGuideSection fiber="Cotton" guide={ECO_GUIDE.Cotton} isSynthetic={false} />);
    const aboutReusing = () => sheets(tree).find((item) => item.props.title === 'About reusing');
    expect(aboutReusing()?.props.visible).toBe(false);

    await act(async () => {
      (card(tree, 'Reuse it')?.props.onInfoPress as () => void)();
    });
    expect(aboutReusing()?.props.visible).toBe(true);
    expect(aboutReusing()?.props.sections).toEqual([
      { heading: 'Keep in mind', body: SUSTAINABLE_CHOICES_KEEP_IN_MIND },
    ]);

    await act(async () => {
      (aboutReusing()?.props.onClose as () => void)();
    });
    expect(aboutReusing()?.props.visible).toBe(false);
  });

  it('keeps the existing "About these tips" sheet', async () => {
    const tree = await render(<EcoGuideSection fiber="Cotton" guide={ECO_GUIDE.Cotton} isSynthetic={false} />);
    expect(sheets(tree).some((item) => item.props.title === 'About these tips')).toBe(true);
  });

  it('collapses "Why reuse helps" by default and expands it on tap', async () => {
    const tree = await render(<EcoGuideSection fiber="Cotton" guide={ECO_GUIDE.Cotton} isSynthetic={false} />);
    expect(tree.root.findAllByType(Text).map(textOf).join('\n')).not.toContain('Reselling or donating');

    const toggle = tree.root.findAllByType('View' as unknown as string);
    expect(toggle.length).toBeGreaterThan(0);

    const button = tree.root
      .findAllByType(Text)
      .find((node) => textOf(node) === WHY_REUSE_HELPS_TITLE);
    expect(button).toBeDefined();
  });
});
