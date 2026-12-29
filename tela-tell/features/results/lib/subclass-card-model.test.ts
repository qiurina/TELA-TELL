import type { ScanSubclasses } from '@/data/scans/mock-data';
import {
  buildSubclassCardModel,
  resolveAdviceVisibility,
  SUBCLASS_CARD_COPY,
} from '@/features/results/lib/subclass-card-model';
import { SUBCLASS_UI } from '@/features/scan/lib/ml/model-config';
import { SUB37_TAXONOMY } from '@/features/scan/lib/ml/taxonomy';
import { SUB37_TAXONOMY_ID } from '@/features/scan/lib/scan-subclasses';

const VERSION = 'sub37-test-1';
const ON = { enabled: true, approvedModelVersion: VERSION };

function saved(
  parent: string,
  items: { id: string; score: number }[],
  modelVersion = VERSION,
): ScanSubclasses {
  return {
    taxonomyId: SUB37_TAXONOMY_ID,
    modelVersion,
    parent,
    items: items.map((item) => ({ ...item, name: item.id.split('/')[1] })),
  } as ScanSubclasses;
}

const COTTON = saved('Cotton', [
  { id: 'Cotton/Cotton Denim', score: 58 },
  { id: 'Cotton/Cotton Twill', score: 33 },
  { id: 'Cotton/Cotton Jersey', score: 8 },
]);

function build(overrides: Partial<Parameters<typeof buildSubclassCardModel>[0]> = {}) {
  return buildSubclassCardModel({
    ...ON,
    dominantFabric: 'Cotton',
    subclasses: COTTON,
    isUnsure: false,
    ...overrides,
  });
}

function silk(...items: [string, number][]) {
  return build({
    dominantFabric: 'Silk',
    subclasses: saved('Silk', items.map(([name, score]) => ({ id: `Silk/${name}`, score }))),
  });
}

function single(parent: string, id: string) {
  return build({ dominantFabric: parent, subclasses: saved(parent, [{ id, score: 100 }]) });
}

const CONFIRMED_CLAIM = /(?<!not a )(?<!not )confirmed/i;
const FORBIDDEN_CLAIMS =
  /not plastic|animal hide|genuine|is (real|genuine) (leather|suede)|natural fiber|microplastic|shed|sustainab|biodegrad|eco-?friendly|hypoallergenic|safe\b|100%|verified/i;

// every parent that has exactly one type in the taxonomy
const SINGLE_TYPE_PARENTS = (['Leather', 'Rayon', 'Suede'] as const).map((parent) => ({
  parent,
  id: SUB37_TAXONOMY.subclasses.find((entry) => entry.parent === parent)!.id,
}));

describe('the card is hidden by default', () => {
  it('is hidden with the shipped switches, whatever the scan holds', () => {
    expect(
      buildSubclassCardModel({ ...SUBCLASS_UI, dominantFabric: 'Cotton', subclasses: COTTON, isUnsure: false }),
    ).toBeNull();
    expect(
      buildSubclassCardModel({ ...SUBCLASS_UI, dominantFabric: 'Cotton', subclasses: undefined, isUnsure: false }),
    ).toBeNull();
  });

  it('is hidden when the switch is off, even with valid data from the approved model', () => {
    expect(build({ enabled: false })).toBeNull();
  });

  it('is hidden when no approved model version is known', () => {
    expect(build({ approvedModelVersion: null })).toBeNull();
  });
});

describe('the card is hidden when its data cannot be trusted', () => {
  it('is hidden when the scan holds no subclass data (an old scan)', () => {
    expect(build({ subclasses: undefined })).toBeNull();
    expect(build({ subclasses: null })).toBeNull();
  });

  it('is hidden when the data came from a different model version', () => {
    expect(build({ subclasses: saved('Cotton', COTTON.items, 'sub37-other') })).toBeNull();
  });

  it.each([
    ['text', 'Cotton Denim'],
    ['a list', [COTTON]],
    ['another taxonomy', { ...COTTON, taxonomyId: 'sub99-00000000' }],
    ['an unknown subclass', saved('Cotton', [{ id: 'Cotton/Cotton Velvet', score: 50 }])],
    ['a subclass of another fabric', saved('Cotton', [{ id: 'Wool/Wool Tweed', score: 50 }])],
    ['a bad score', saved('Cotton', [{ id: 'Cotton/Cotton Denim', score: 250 }])],
    ['too many items', saved('Cotton', ['Corduroy', 'Denim', 'Flannel', 'Gauze'].map((n) => ({ id: `Cotton/Cotton ${n}`, score: 20 })))],
  ])('is hidden for invalid data: %s', (_name, subclasses) => {
    expect(build({ subclasses })).toBeNull();
  });

  it('is hidden when the subclasses belong to a different fabric than the top result', () => {
    expect(build({ dominantFabric: 'Wool' })).toBeNull();
    expect(build({ dominantFabric: 'Hemp' })).toBeNull();
    expect(build({ dominantFabric: '' })).toBeNull();
  });

  it('is hidden when the main fabric is uncertain', () => {
    expect(build({ isUnsure: true })).toBeNull();
  });
});

describe('a very high score is shown as saved, and explained in the (i) sheet only', () => {
  const polyester = (...items: [string, number][]) =>
    build({
      dominantFabric: 'Polyester',
      subclasses: saved('Polyester', items.map(([name, score]) => ({ id: `Polyester/${name}`, score }))),
    });

  it('adds no visible line when only one of several types survives at 100%', () => {
    const model = polyester(['Polyester Taffeta', 100]);
    expect(SUB37_TAXONOMY.indicesByParent.Polyester.length).toBeGreaterThan(1);
    expect(model?.singleType).toBe(false);
    expect(model?.scoreCaption).toBeNull();
  });

  it('keeps the score as saved: nothing is lowered, added or redistributed', () => {
    const model = polyester(['Polyester Taffeta', 100]);
    expect(model?.rows).toEqual([
      { id: 'Polyester/Polyester Taffeta', name: 'Polyester Taffeta', percent: 100, flag: null },
    ]);
  });

  it('keeps all the ranked types when there is a real spread, with no caption', () => {
    const model = polyester(['Polyester Taffeta', 92], ['Polyester Chiffon', 5], ['Polyester Organza', 3]);
    expect(model?.rows.map((row) => row.percent)).toEqual([92, 5, 3]);
    expect(model?.scoreCaption).toBeNull();
    expect(build()?.scoreCaption).toBeNull();
  });

  it('explains in the (i) sheet that the real fabric may not be one of the listed types', () => {
    const section = SUBCLASS_CARD_COPY.infoSections.find((item) => item.heading === 'A high score is not certainty');
    expect(section?.body).toMatch(/Our list has 37 fabric types/);
    expect(section?.body).toMatch(/not one of them/);
  });
});

describe('the ordinary card', () => {
  it('shows up to 3 subclasses of the top main fabric as whole-number scores, with no flags', () => {
    const model = build();
    expect(model).toEqual({
      parent: 'Cotton',
      rows: [
        { id: 'Cotton/Cotton Denim', name: 'Cotton Denim', percent: 58, flag: null },
        { id: 'Cotton/Cotton Twill', name: 'Cotton Twill', percent: 33, flag: null },
        { id: 'Cotton/Cotton Jersey', name: 'Cotton Jersey', percent: 8, flag: null },
      ],
      usesJointScores: false,
      safety: 'none',
      singleType: false,
      scoreCaption: null,
      adviceWithheld: false,
      headline: null,
      headlineSubtitle: null,
      notices: [],
      lookAlikeNote: null,
      syntheticCaution: 'none',
      syntheticMaterial: null,
    });
  });

  it('displays jointPercent as the primary bar when saved, preventing +40 pp conditional inflation', () => {
    const model = build({
      subclasses: {
        taxonomyId: SUB37_TAXONOMY_ID,
        modelVersion: VERSION,
        parent: 'Cotton',
        items: [{ id: 'Cotton/Cotton Denim', name: 'Cotton Denim', score: 100, jointPercent: 60 }],
      },
    });
    expect(model?.usesJointScores).toBe(true);
    expect(model?.rows).toEqual([
      { id: 'Cotton/Cotton Denim', name: 'Cotton Denim', percent: 60, flag: null },
    ]);
  });

  it('hides the card when hierarchicalDisagreement is true', () => {
    const model = build({
      subclasses: { ...COTTON, hierarchicalDisagreement: true },
    });
    expect(model).toBeNull();
  });

  it('shows fewer than 3 when fewer are supported, and still shows their scores when there is a choice', () => {
    const two = build({
      dominantFabric: 'Abaca',
      subclasses: saved('Abaca', [
        { id: 'Abaca/Abaca Burlap', score: 70 },
        { id: 'Abaca/Abaca Sinamay', score: 30 },
      ]),
    });
    expect(two?.rows.map((row) => row.percent)).toEqual([70, 30]);
    expect(two?.singleType).toBe(false);
  });

  it('does not change the data it was given', () => {
    const before = JSON.stringify(COTTON);
    build();
    expect(JSON.stringify(COTTON)).toBe(before);
  });
});

describe('a main fabric with only one type in our list (no misleading 100%)', () => {
  it('lists exactly Leather, Rayon and Suede as the single-type fabrics', () => {
    const counts = new Map<string, number>();
    for (const entry of SUB37_TAXONOMY.subclasses) {
      counts.set(entry.parent, (counts.get(entry.parent) ?? 0) + 1);
    }
    expect([...counts.entries()].filter(([, count]) => count === 1).map(([parent]) => parent).sort()).toEqual([
      'Leather',
      'Rayon',
      'Suede',
    ]);
  });

  it('shows Rayon\'s one type with no score, and says why', () => {
    const model = single('Rayon', 'Rayon/Viscose Rayon');
    expect(model?.singleType).toBe(true);
    expect(model?.rows).toEqual([{ id: 'Rayon/Viscose Rayon', name: 'Viscose Rayon', percent: null, flag: null }]);
    expect(model?.scoreCaption).toBe('Only one Rayon type in our list, so no score.');
    expect(model?.safety).toBe('none');
    expect(model?.adviceWithheld).toBe(false);
    expect(model?.notices).toEqual([]);
  });

  it.each([
    ['Leather', 'Leather/Leatherette', 'Leatherette'],
    ['Suede', 'Suede/Suede Gamusa', 'Suede Gamusa'],
  ])('keeps the identity, synthetic flag and syntheticMaterial override for %s, with no score (%s)', (parent, id, label) => {
    const model = single(parent, id);
    expect(model?.singleType).toBe(true);
    expect(model?.rows[0]).toEqual({ id, name: label, percent: null, flag: 'synthetic' });
    expect(model?.safety).toBe('none');
    expect(model?.adviceWithheld).toBe(false);
    expect(model?.syntheticMaterial?.label).toBe(label);
    expect(model?.notices).toEqual([]);
  });

  it.each(SINGLE_TYPE_PARENTS)('never gives a 100% or any score for %o', ({ parent, id }) => {
    expect(single(parent, id)?.rows.every((row) => row.percent === null)).toBe(true);
  });

  it('keeps the saved data and the other fabrics\' scores as they were', () => {
    expect(single('Silk', 'Silk/Synthetic Silk Velvet')?.rows[0].percent).toBe(100);
    expect(single('Wool', 'Wool/Wool Felt')?.rows[0].percent).toBe(100);
    expect(single('Cotton', 'Cotton/Cotton Denim')?.singleType).toBe(false);
  });
});

describe('subclass-driven synthetic classification (Leatherette, Suede Gamusa, Synthetic Silk Velvet)', () => {
  it.each([
    ['Silk', 'Silk/Synthetic Silk Velvet', 'Synthetic Silk Velvet'],
    ['Leather', 'Leather/Leatherette', 'Leatherette'],
    ['Suede', 'Suede/Suede Gamusa', 'Suede Gamusa'],
  ])('classifies %s as synthetic based on its top subclass (%s)', (parent, id, label) => {
    const model = single(parent, id);
    expect(model?.safety).toBe('none');
    expect(model?.adviceWithheld).toBe(false);
    expect(model?.rows[0].flag).toBe('synthetic');
    expect(model?.syntheticMaterial?.label).toBe(label);
    expect(model?.notices).toEqual([]);
  });

  it('falls back to caution when a synthetic subclass is second or third behind a natural top subclass', () => {
    const second = silk(['Jacquard Silk', 60], ['Synthetic Silk Velvet', 40]);
    expect(second?.safety).toBe('caution');
    expect(second?.syntheticMaterial).toBeNull();
    expect(second?.rows.map((row) => row.flag)).toEqual([null, 'synthetic']);
    const third = silk(['Jacquard Silk', 50], ['Mikado Silk', 30], ['Synthetic Silk Velvet', 20]);
    expect(third?.safety).toBe('caution');
    expect(third?.adviceWithheld).toBe(true);
    expect(third?.syntheticMaterial).toBeNull();
    expect(third?.rows.map((row) => row.flag)).toEqual([null, null, 'synthetic']);
  });

  it('keeps caution when a look-alike weave is top and a synthetic subclass is second', () => {
    expect(silk(['Charmeuse Silk', 60], ['Synthetic Silk Velvet', 40])?.safety).toBe('caution');
  });

  it('keeps the scores of a flagged result that has a choice of types', () => {
    const model = silk(['Jacquard Silk', 60], ['Synthetic Silk Velvet', 40]);
    expect(model?.rows.map((row) => row.percent)).toEqual([60, 40]);
    expect(model?.scoreCaption).toBeNull();
  });

  it('never states that a cautioned mixed result is confirmed and always tells the user to check the care tag', () => {
    const text = (silk(['Jacquard Silk', 60], ['Synthetic Silk Velvet', 40])?.notices ?? []).join('\n');
    expect(text).toMatch(/care tag/i);
    expect(text).not.toMatch(CONFIRMED_CLAIM);
  });
});

describe('look-alike weaves (Charmeuse Silk, Satin Silk, Wool Felt)', () => {
  it.each([
    ['Silk', 'Silk/Charmeuse Silk', /Charmeuse is a weave/],
    ['Silk', 'Silk/Satin Silk', /Satin is a weave/],
    ['Wool', 'Wool/Wool Felt', /Felt can be made from wool or synthetic fibers/],
  ])('keeps full results visible with a quiet look-alike note when %s is shown as %s', (parent, id, noteText) => {
    const model = single(parent, id);
    expect(model?.safety).toBe('none');
    expect(model?.adviceWithheld).toBe(false);
    expect(model?.rows[0].flag).toBeNull();
    expect(model?.headline).toBeNull();
    expect(model?.notices).toEqual([]);
    expect(model?.lookAlikeNote).toMatch(noteText);
  });

  it('includes the quiet look-alike note when Satin Silk is third among shown matches', () => {
    const model = silk(['Jacquard Silk', 50], ['Mikado Silk', 30], ['Satin Silk', 20]);
    expect(model?.safety).toBe('none');
    expect(model?.adviceWithheld).toBe(false);
    expect(model?.lookAlikeNote).toMatch(/Satin is a weave/);
  });

  it('leaves silk subclasses that were not flagged as an ordinary card with no look-alike note', () => {
    const model = silk(['Jacquard Silk', 60], ['Mikado Silk', 25], ['Shantung Silk', 15]);
    expect(model?.safety).toBe('none');
    expect(model?.adviceWithheld).toBe(false);
    expect(model?.lookAlikeNote).toBeNull();
  });
});

describe('wording is simple, consistent and honest', () => {
  const FLAGGED = [
    silk(['Jacquard Silk', 60], ['Synthetic Silk Velvet', 40]),
    silk(['Charmeuse Silk', 60], ['Synthetic Silk Velvet', 40]),
  ];

  function allCopy(): string {
    return [
      SUBCLASS_CARD_COPY.mainHeading,
      SUBCLASS_CARD_COPY.title('Rayon'),
      SUBCLASS_CARD_COPY.singleTypeCaption('Rayon'),
      SUBCLASS_CARD_COPY.mainScoreInfoSection.heading,
      SUBCLASS_CARD_COPY.mainScoreInfoSection.body,
      SUBCLASS_CARD_COPY.unclearLead,
      SUBCLASS_CARD_COPY.cautionLead,
      SUBCLASS_CARD_COPY.hiddenInfo,
      SUBCLASS_CARD_COPY.syntheticReported,
      SUBCLASS_CARD_COPY.syntheticPossible,
      SUBCLASS_CARD_COPY.unclearHeadline,
      SUBCLASS_CARD_COPY.cautionHeadline,
      SUBCLASS_CARD_COPY.headlineSubtitle,
      SUBCLASS_CARD_COPY.infoTitle,
      ...SUBCLASS_CARD_COPY.infoSections.flatMap((section) => [section.heading, section.body]),
      ...FLAGGED.flatMap((model) => model?.notices ?? []),
    ].join('\n');
  }

  it('headings name the two lists, with the selected fabric in the second, and do not use the word AI', () => {
    expect(SUBCLASS_CARD_COPY.mainHeading).toBe('TOP 3 MAIN FABRIC PREDICTIONS');
    expect(SUBCLASS_CARD_COPY.title('Polyester')).toBe('POSSIBLE POLYESTER SUBTYPES');
    expect(SUBCLASS_CARD_COPY.title('Silk')).toBe('POSSIBLE SILK SUBTYPES');
    expect(allCopy()).not.toMatch(/\bAI\b/);
    expect(SUBCLASS_CARD_COPY.headlineSubtitle).toBe('Fiber not confirmed');
  });

  it('never claims a fiber, health, environmental or genuine-leather fact, or a confirmed material', () => {
    expect(allCopy()).not.toMatch(FORBIDDEN_CLAIMS);
    expect(allCopy()).not.toMatch(CONFIRMED_CLAIM);
  });

  it('keeps no caption on the screen for scored results; "Not fiber composition" lives in the (i) sheets only', () => {
    expect(build()?.scoreCaption).toBeNull();
    expect(SUBCLASS_CARD_COPY).not.toHaveProperty('scoreTag');
    expect(SUBCLASS_CARD_COPY).not.toHaveProperty('mainScoreCaption');
  });

  it('explains subtype scores and 37-type limits concisely in the (i) sheet without duplicating main percentages', () => {
    const sections = SUBCLASS_CARD_COPY.infoSections;
    expect(sections.map((section) => section.heading)).toEqual([
      'Subtype scores',
      'A high score is not certainty',
    ]);
    expect(sections[0].body).toMatch(/overall prediction across all fabrics/);
    expect(sections[0].body).toMatch(/never exceeds the main fabric score/);
    expect(sections[0].body).toMatch(/Not fiber composition/);
    expect(sections[1].body).toMatch(/not confirmed fiber content/);
  });

  it('keeps the caution notice focused without repeating care-tag instructions across every line', () => {
    expect(SUBCLASS_CARD_COPY.cautionNoticeTitle).toMatch(/care tag/i);
    for (const model of FLAGGED) {
      expect((model?.notices ?? []).join('\n')).toMatch(/hidden when the fiber is not confirmed/i);
    }
  });

  it('keeps the long explanations out of the visible text of an ordinary result', () => {
    const model = build();
    const visible = [model?.scoreCaption ?? '', ...(model?.notices ?? []), ...(model?.rows.map((row) => row.name) ?? [])].join('\n');
    expect(visible).not.toMatch(/Share within|across all fabrics|not confirmed|care tag/i);
  });

  it('does not repeat the same sentence inside one flagged result', () => {
    for (const model of FLAGGED) {
      const notices = model?.notices ?? [];
      expect(new Set(notices).size).toBe(notices.length);
    }
  });
});

describe('resolveAdviceVisibility', () => {
  it('gives exactly the old behavior when there is no card', () => {
    expect(resolveAdviceVisibility(false, null)).toEqual({ hideAdvice: false, hideFiberPreview: false });
    expect(resolveAdviceVisibility(true, null)).toEqual({ hideAdvice: true, hideFiberPreview: false });
  });

  it('keeps advice for an ordinary card, including a single-type one', () => {
    expect(resolveAdviceVisibility(false, build())).toEqual({ hideAdvice: false, hideFiberPreview: false });
    expect(resolveAdviceVisibility(false, single('Rayon', 'Rayon/Viscose Rayon'))).toEqual({
      hideAdvice: false,
      hideFiberPreview: false,
    });
  });

  it('hides advice for mixed natural + secondary synthetic results, while keeping look-alike weaves and synthetic overrides visible', () => {
    expect(
      resolveAdviceVisibility(false, silk(['Jacquard Silk', 60], ['Synthetic Silk Velvet', 40])),
    ).toEqual({ hideAdvice: true, hideFiberPreview: true });
    for (const card of [
      silk(['Satin Silk', 100]),
      single('Wool', 'Wool/Wool Felt'),
      silk(['Synthetic Silk Velvet', 100]),
      single('Leather', 'Leather/Leatherette'),
      single('Suede', 'Suede/Suede Gamusa'),
    ]) {
      expect(resolveAdviceVisibility(false, card)).toEqual({ hideAdvice: false, hideFiberPreview: false });
    }
  });
});
