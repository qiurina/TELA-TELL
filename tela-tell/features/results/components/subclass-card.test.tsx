import type { ReactElement } from 'react';
import { Text } from 'react-native';

import type { ScanSubclasses } from '@/data/scans/mock-data';
import { SubclassCard } from '@/features/results/components/subclass-card';
import {
  buildSubclassCardModel,
  SUBCLASS_CARD_COPY,
  type SubclassCardModel,
} from '@/features/results/lib/subclass-card-model';
import { SUB37_TAXONOMY_ID } from '@/features/scan/lib/scan-subclasses';

type TestInstance = {
  props: {
    children?: unknown;
    onPress?: () => void;
    visible?: boolean;
    accessibilityLabel?: string;
    testID?: string;
    title?: string;
    sections?: { heading: string; body: string }[];
  };
  findAll: (predicate: (item: TestInstance) => boolean) => TestInstance[];
  findAllByType: (type: unknown) => TestInstance[];
};
type TestRenderer = { root: TestInstance; unmount: () => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  create: (element: ReactElement) => TestRenderer;
};

jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@/components/ui/lucide-icons', () => ({
  Info: () => null,
  Tag: () => null,
  TriangleAlert: () => null,
}));
jest.mock('@/components/ui/info-sheet', () => ({ InfoSheet: 'InfoSheet' }));

function cardFor(parent: string, items: [string, number][]): SubclassCardModel {
  const saved = {
    taxonomyId: SUB37_TAXONOMY_ID,
    modelVersion: 'sub37-test-1',
    parent,
    items: items.map(([id, score]) => ({ id, name: id.split('/')[1], score })),
  } as ScanSubclasses;
  const model = buildSubclassCardModel({
    enabled: true,
    approvedModelVersion: 'sub37-test-1',
    dominantFabric: parent,
    subclasses: saved,
    isUnsure: false,
  });
  if (!model) {
    throw new Error('test card was not built');
  }
  return model;
}

const COTTON = cardFor('Cotton', [
  ['Cotton/Cotton Denim', 58],
  ['Cotton/Cotton Twill', 33],
  ['Cotton/Cotton Jersey', 8],
]);

let renderer: TestRenderer | undefined;

afterEach(async () => {
  await act(async () => {
    renderer?.unmount();
  });
  renderer = undefined;
});

async function render(model: SubclassCardModel): Promise<TestRenderer> {
  await act(async () => {
    renderer = create(<SubclassCard model={model} />);
  });
  return renderer as TestRenderer;
}

function textOf(node: TestInstance): string {
  const flatten = (value: unknown): string =>
    Array.isArray(value) ? value.map(flatten).join('') : value == null || typeof value === 'object' ? '' : String(value);
  return flatten(node.props.children);
}

function allText(tree: TestRenderer): string[] {
  return tree.root.findAllByType(Text).map(textOf);
}

const barCount = (tree: TestRenderer) => tree.root.findAllByType('LinearGradient').length;

describe('SubclassCard, a lone 100%', () => {
  it('shows the score as saved, with no extra line under the heading', async () => {
    const tree = await render(cardFor('Polyester', [['Polyester/Polyester Taffeta', 100]]));
    const texts = allText(tree);
    expect(texts).toEqual(expect.arrayContaining(['Polyester Taffeta', '100%']));
    expect(texts).toContain(SUBCLASS_CARD_COPY.title('Polyester'));
    expect(texts.some((text) => text.includes('Closest') || text.includes('may not be listed'))).toBe(false);
    expect(barCount(tree)).toBe(1);
  });
});

describe('SubclassCard, ordinary', () => {
  it('shows "POSSIBLE COTTON SUBTYPES" and each name with its score, with no caption or note', async () => {
    const texts = allText(await render(COTTON));
    expect(texts).toContain(SUBCLASS_CARD_COPY.title('Cotton'));
    expect(texts.some((text) => text.includes('fiber composition'))).toBe(false);
    expect(texts).toEqual(expect.arrayContaining(['Cotton Denim', '58%', 'Cotton Twill', '33%', 'Cotton Jersey', '8%']));
    // The explanations are in the (i) sheet only, never on the card itself.
    expect(texts.some((text) => text.includes('Check the care tag'))).toBe(false);
    expect(texts.some((text) => text.includes('relative'))).toBe(false);
    expect(texts.some((text) => text.includes('not confirmed'))).toBe(false);
  });

  it('draws one bar per scored row', async () => {
    expect(barCount(await render(COTTON))).toBe(3);
  });

  it('describes each score as a share within the fabric for legacy scans without jointPercent', async () => {
    const tree = await render(COTTON);
    const labels = tree.root
      .findAll((item) => typeof item.props.accessibilityLabel === 'string')
      .map((item) => item.props.accessibilityLabel);
    expect(labels).toContain('Cotton Denim, 58 percent share within this fabric');
    expect(JSON.stringify(labels)).not.toMatch(/composition of|made of/i);
  });

  it('displays jointPercent and describes it as a prediction score when saved', async () => {
    const jointModel = buildSubclassCardModel({
      enabled: true,
      approvedModelVersion: 'sub37-test-1',
      dominantFabric: 'Cotton',
      subclasses: {
        taxonomyId: SUB37_TAXONOMY_ID,
        modelVersion: 'sub37-test-1',
        parent: 'Cotton',
        items: [
          { id: 'Cotton/Cotton Denim', name: 'Cotton Denim', score: 80, jointPercent: 48 },
          { id: 'Cotton/Cotton Twill', name: 'Cotton Twill', score: 20, jointPercent: 12 },
        ],
      },
      isUnsure: false,
    })!;
    const tree = await render(jointModel);
    expect(allText(tree)).toEqual(expect.arrayContaining(['Cotton Denim', '48%', 'Cotton Twill', '12%']));
    const labels = tree.root
      .findAll((item) => typeof item.props.accessibilityLabel === 'string')
      .map((item) => item.props.accessibilityLabel);
    expect(labels).toContain('Cotton Denim, 48 percent prediction score');
  });

  it('shows no notice and no flag labels', async () => {
    const texts = allText(await render(COTTON));
    expect(texts).not.toContain(SUBCLASS_CARD_COPY.materialUnclearPill);
    expect(texts).not.toContain(SUBCLASS_CARD_COPY.notConfirmedPill);
    expect(texts.join('\n')).not.toContain(SUBCLASS_CARD_COPY.hiddenInfo);
  });
});

describe('SubclassCard, a fabric with only one type in our list', () => {
  const RAYON = cardFor('Rayon', [['Rayon/Viscose Rayon', 100]]);

  it('shows the type but no score, no bar and no 100%, and says why', async () => {
    const tree = await render(RAYON);
    const texts = allText(tree);
    expect(texts).toContain(SUBCLASS_CARD_COPY.title('Rayon'));
    expect(texts).toContain('Viscose Rayon');
    expect(texts).toContain('Only one Rayon type in our list, so no score.');
    expect(texts.some((text) => text.includes('%'))).toBe(false);
    expect(barCount(tree)).toBe(0);
  });

  it('describes the row for screen readers without a number', async () => {
    const tree = await render(RAYON);
    const labels = tree.root
      .findAll((item) => typeof item.props.accessibilityLabel === 'string')
      .map((item) => item.props.accessibilityLabel);
    expect(labels).toContain('Viscose Rayon, the only type in our list for this fabric');
  });

  it('shows the Synthetic pill for a single-type synthetic subclass with no score', async () => {
    const leatherette = cardFor('Leather', [['Leather/Leatherette', 100]]);
    const tree = await render(leatherette);
    const texts = allText(tree);
    expect(texts).toContain('Leatherette');
    expect(texts).toContain(SUBCLASS_CARD_COPY.syntheticPill);
    expect(texts.some((text) => text.includes('%'))).toBe(false);
    expect(barCount(tree)).toBe(0);
  });
});

describe('SubclassCard, mixed natural + synthetic subclasses', () => {
  it('keeps one heading, marks the synthetic row Synthetic, and shows the caution notice', async () => {
    const model = cardFor('Silk', [
      ['Silk/Jacquard Silk', 60],
      ['Silk/Synthetic Silk Velvet', 40],
    ]);
    const tree = await render(model);
    const texts = allText(tree);
    expect(texts).toContain(SUBCLASS_CARD_COPY.title('Silk'));
    expect(texts.some((text) => text.includes('fiber composition'))).toBe(false);
    expect(texts).toEqual(expect.arrayContaining(['Jacquard Silk', '60%', 'Synthetic Silk Velvet', '40%']));
    expect(texts.filter((text) => text === SUBCLASS_CARD_COPY.syntheticPill)).toHaveLength(1);
    expect(texts).toContain(SUBCLASS_CARD_COPY.cautionNoticeTitle);
    expect(texts).toContain(SUBCLASS_CARD_COPY.hiddenInfo);
    expect(barCount(tree)).toBe(2);
  });

  it('shows a quiet inline look-alike note for Satin Silk without blocking or showing hidden-info banners', async () => {
    const texts = allText(await render(cardFor('Silk', [['Silk/Satin Silk', 100]])));
    expect(texts.some((text) => text.includes('Satin is a weave'))).toBe(true);
    expect(texts).not.toContain(SUBCLASS_CARD_COPY.cautionNoticeTitle);
    expect(texts).not.toContain(SUBCLASS_CARD_COPY.hiddenInfo);
  });
});

describe('SubclassCard, look-alike weave note', () => {
  it('shows the quiet look-alike note alongside Satin Silk without blocking results', async () => {
    const model = cardFor('Silk', [
      ['Silk/Satin Silk', 70],
      ['Silk/Jacquard Silk', 30],
    ]);
    const texts = allText(await render(model));
    expect(texts).toContain(SUBCLASS_CARD_COPY.title('Silk'));
    expect(texts.some((text) => text.includes('Satin is a weave'))).toBe(true);
    expect(texts).not.toContain(SUBCLASS_CARD_COPY.notConfirmedPill);
    expect(texts).not.toContain(SUBCLASS_CARD_COPY.cautionNoticeTitle);
    expect(texts).not.toContain(SUBCLASS_CARD_COPY.hiddenInfo);
    expect(texts).not.toContain(SUBCLASS_CARD_COPY.unclearNoticeTitle);
    expect(texts).not.toContain(SUBCLASS_CARD_COPY.materialUnclearPill);
  });
});

describe('SubclassCard, wording', () => {
  it('never states a fiber, health or environmental fact, or a confirmed material, and never says AI', async () => {
    const models = [
      cardFor('Silk', [['Silk/Synthetic Silk Velvet', 100]]),
      cardFor('Leather', [['Leather/Leatherette', 100]]),
      cardFor('Suede', [['Suede/Suede Gamusa', 100]]),
      cardFor('Wool', [['Wool/Wool Felt', 100]]),
      cardFor('Rayon', [['Rayon/Viscose Rayon', 100]]),
      COTTON,
    ];
    for (const model of models) {
      const joined = allText(await render(model)).join('\n');
      expect(joined).not.toMatch(/not plastic|animal hide|genuine|microplastic|sustainab|biodegrad|hypoallergenic|verified/i);
      expect(joined).not.toMatch(/(?<!not a )(?<!not )confirmed/i);
      expect(joined).not.toMatch(/\bAI\b/);
      await act(async () => {
        renderer?.unmount();
      });
    }
  });
});

describe('SubclassCard, explanation', () => {
  it('opens the explanation of both scores from the info button', async () => {
    const tree = await render(COTTON);
    const sheet = () => tree.root.findAllByType('InfoSheet' as unknown as never)[0];
    expect(sheet().props.visible).toBe(false);

    const button = tree.root.findAll(
      (item) => item.props.accessibilityLabel === 'About these scores' && typeof item.props.onPress === 'function',
    )[0];
    expect(button).toBeDefined();
    await act(async () => {
      button?.props.onPress?.();
    });

    expect(sheet().props.visible).toBe(true);
    expect(sheet().props.title).toBe(SUBCLASS_CARD_COPY.infoTitle);
    expect(sheet().props.sections).toEqual(SUBCLASS_CARD_COPY.infoSections);
  });
});
