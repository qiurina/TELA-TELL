import type { ReactElement } from 'react';
import { Text } from 'react-native';

import { COMPOSITION_SHEET_SECTIONS } from '@/data/fabrics/assessment-disclaimers';
import { CompositionCard } from '@/features/results/components/composition-card';
import { SUBCLASS_CARD_COPY } from '@/features/results/lib/subclass-card-model';

type TestInstance = {
  props: { children?: unknown };
  findAllByType: (type: unknown) => TestInstance[];
};
type TestRenderer = { root: TestInstance; toJSON: () => unknown; unmount: () => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  create: (element: ReactElement) => TestRenderer;
};

jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@/components/ui/lucide-icons', () => ({ Info: () => null }));
jest.mock('@/components/ui/info-sheet', () => ({ InfoSheet: 'InfoSheet' }));

const SILK = [
  { material: 'Silk', percentage: 90 },
  { material: 'Cotton', percentage: 10 },
];
const LEATHER = [
  { material: 'Leather', percentage: 70 },
  { material: 'Suede', percentage: 30 },
];
const HEADING = 'TOP 3 MAIN FABRIC PREDICTIONS';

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

function textOf(node: TestInstance): string {
  const flatten = (value: unknown): string =>
    Array.isArray(value) ? value.map(flatten).join('') : value == null || typeof value === 'object' ? '' : String(value);
  return flatten(node.props.children);
}

const allText = (tree: TestRenderer) => tree.root.findAllByType(Text).map(textOf);

describe('CompositionCard as it always was', () => {
  it('shows the usual title, the type pills and the scores, and no caption', async () => {
    const texts = allText(await render(<CompositionCard compositions={[...SILK, ...LEATHER.slice(0, 1)]} />));
    expect(texts).toContain('PREDICTION RESULTS');
    expect(texts).toEqual(expect.arrayContaining(['Silk', '90%', 'Natural', 'Leather', 'Animal material']));
    expect(texts.join('\n')).not.toMatch(/possible matches|Share of the prediction/i);
  });

  it('keeps the (i) sheet exactly as it was when there are no extra sections', async () => {
    const sheetSections = async (element: ReactElement) => {
      const tree = await render(element);
      const sections = (tree.root.findAllByType('InfoSheet' as unknown as string)[0].props as unknown as {
        sections: unknown;
      }).sections;
      await act(async () => {
        renderer?.unmount();
      });
      return sections;
    };
    const plain = await sheetSections(<CompositionCard compositions={SILK} />);
    expect(plain).toBe(COMPOSITION_SHEET_SECTIONS);
    expect(await sheetSections(<CompositionCard compositions={SILK} extraInfoSections={undefined} />)).toBe(
      COMPOSITION_SHEET_SECTIONS,
    );
    expect(await sheetSections(<CompositionCard compositions={SILK} extraInfoSections={[]} />)).toBe(
      COMPOSITION_SHEET_SECTIONS,
    );
  });

  it('is identical whether the new options are left out or set to undefined', async () => {
    const plain = JSON.stringify((await render(<CompositionCard compositions={SILK} />)).toJSON());
    await act(async () => {
      renderer?.unmount();
    });
    const withUndefined = JSON.stringify(
      (
        await render(<CompositionCard compositions={SILK} materialSafety={undefined} heading={undefined} />)
      ).toJSON(),
    );
    expect(withUndefined).toBe(plain);
  });
});

describe('CompositionCard with its own heading (the 37-subclass mode)', () => {
  it('uses the given heading instead of "PREDICTION RESULTS", and keeps the pills', async () => {
    const texts = allText(await render(<CompositionCard compositions={SILK} heading={HEADING} />));
    expect(texts).toContain(HEADING);
    expect(texts).not.toContain('PREDICTION RESULTS');
    expect(texts).toEqual(expect.arrayContaining(['Silk', '90%', 'Natural']));
  });

  it('adds the extra explanation to the (i) sheet after the usual sections, not to the screen', async () => {
    const extra = SUBCLASS_CARD_COPY.mainScoreInfoSection;
    const tree = await render(<CompositionCard compositions={SILK} heading={HEADING} extraInfoSections={[extra]} />);
    const sheet = tree.root.findAllByType('InfoSheet' as unknown as string)[0];
    const sections = (sheet.props as unknown as { sections: unknown[] }).sections;
    expect(sections).toEqual([...COMPOSITION_SHEET_SECTIONS, extra]);
    expect(allText(tree).join('\n')).not.toContain(extra.body);
  });
});

describe('CompositionCard for an unclear or unconfirmed material', () => {
  it('calls the rows possible main fabrics and drops the type pills, keeping the Top 3 and their scores', async () => {
    const texts = allText(
      await render(<CompositionCard compositions={LEATHER} materialSafety="unclear" heading={HEADING} />),
    );
    expect(texts).toContain('POSSIBLE MAIN FABRICS');
    expect(texts).not.toContain('PREDICTION RESULTS');
    expect(texts).not.toContain(HEADING);
    expect(texts).not.toContain('Animal material');
    expect(texts).not.toContain('Natural');
    expect(texts).toEqual(expect.arrayContaining(['Leather', '70%', 'Suede', '30%']));
  });

  it('uses a different heading from the matches card below it, so the two lists are not mixed up', async () => {
    const texts = allText(await render(<CompositionCard compositions={SILK} materialSafety="unclear" />));
    expect(texts).toContain('POSSIBLE MAIN FABRICS');
    expect(texts).not.toContain(SUBCLASS_CARD_COPY.title('Silk'));
  });

  it('does the same for the middle tier, with no Natural pill on Silk', async () => {
    const texts = allText(
      await render(<CompositionCard compositions={SILK} materialSafety="caution" heading={HEADING} />),
    );
    expect(texts).toContain('POSSIBLE MAIN FABRICS');
    expect(texts).not.toContain('Natural');
    expect(texts).toEqual(expect.arrayContaining(['Silk', '90%']));
  });

  it('does not repeat the material notice (the Results screen shows it once, in the matches card)', async () => {
    for (const safety of ['unclear', 'caution'] as const) {
      const joined = allText(
        await render(<CompositionCard compositions={SILK} materialSafety={safety} heading={HEADING} />),
      ).join('\n');
      expect(joined).not.toMatch(/Material unclear|Not confirmed|not a confirmed/i);
      expect(joined).not.toMatch(/not plastic|animal hide|genuine|natural|synthetic|verified|\bAI\b/i);
      await act(async () => {
        renderer?.unmount();
      });
    }
  });

  it('overrides the top row category pill when topCategoryOverride is supplied', async () => {
    const texts = allText(
      await render(
        <CompositionCard
          compositions={[
            { material: 'Suede', percentage: 96 },
            { material: 'Cotton', percentage: 4 },
          ]}
          topCategoryOverride="Synthetic"
        />,
      ),
    );
    expect(texts).toContain('Synthetic');
    expect(texts).not.toContain('Animal material');
    expect(texts).toContain('Natural');
  });
});
