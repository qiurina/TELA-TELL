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
      safety: 'none',
      singleType: false,
      scoreCaption: null,
      adviceWithheld: false,
      headline: null,
      headlineSubtitle: null,
      notices: [],
      syntheticCaution: 'none',
    });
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
    ['Leather', 'Leather/Leatherette', /recorded as imitation leather/],
    ['Suede', 'Suede/Suede Gamusa', /not independently checked/],
  ])('keeps the identity, label and safety notice for %s, but no score (%s)', (parent, id, noteText) => {
    const model = single(parent, id);
    expect(model?.singleType).toBe(true);
    expect(model?.rows[0]).toEqual({ id, name: id.split('/')[1], percent: null, flag: 'unclear' });
    expect(model?.safety).toBe('unclear');
    expect(model?.adviceWithheld).toBe(true);
    expect(model?.headline).toBe('Material unclear');
    const notices = (model?.notices ?? []).join('\n');
    expect(notices).toContain(SUBCLASS_CARD_COPY.unclearLead);
    expect(notices).toMatch(noteText);
    expect(notices).toContain(SUBCLASS_CARD_COPY.hiddenInfo);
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

describe('"Material unclear" (disputed subclasses)', () => {
  it.each([
    ['Silk', 'Silk/Synthetic Silk Velvet', /recorded as a synthetic velvet/, /synthetic or imitation material/],
    ['Leather', 'Leather/Leatherette', /recorded as imitation leather/, /synthetic or imitation material/],
    ['Suede', 'Suede/Suede Gamusa', /not independently checked/, /synthetic look-alike can't be ruled out/],
  ])('is unclear when %s is the top match (%s)', (parent, id, noteText, syntheticText) => {
    const model = single(parent, id);
    expect(model?.safety).toBe('unclear');
    expect(model?.adviceWithheld).toBe(true);
    expect(model?.rows[0].flag).toBe('unclear');
    expect(model?.headline).toBe('Material unclear');
    expect(model?.headlineSubtitle).toBe('Possible matches only');
    const notices = (model?.notices ?? []).join('\n');
    expect(notices).toContain(SUBCLASS_CARD_COPY.unclearLead);
    expect(notices).toMatch(noteText);
    expect(notices).toMatch(syntheticText);
    expect(notices).toContain(SUBCLASS_CARD_COPY.hiddenInfo);
  });

  it('is unclear when a disputed subclass is only second or third, not just the highest', () => {
    const second = silk(['Jacquard Silk', 60], ['Synthetic Silk Velvet', 40]);
    expect(second?.safety).toBe('unclear');
    expect(second?.rows.map((row) => row.flag)).toEqual([null, 'unclear']);
    const third = silk(['Jacquard Silk', 50], ['Mikado Silk', 30], ['Synthetic Silk Velvet', 20]);
    expect(third?.safety).toBe('unclear');
    expect(third?.adviceWithheld).toBe(true);
    expect(third?.rows.map((row) => row.flag)).toEqual([null, null, 'unclear']);
  });

  it('is unclear, not just cautious, when both tiers are present', () => {
    expect(silk(['Charmeuse Silk', 60], ['Synthetic Silk Velvet', 40])?.safety).toBe('unclear');
  });

  it('keeps the scores of a flagged result that has a choice of types', () => {
    const model = silk(['Jacquard Silk', 60], ['Synthetic Silk Velvet', 40]);
    expect(model?.rows.map((row) => row.percent)).toEqual([60, 40]);
    expect(model?.scoreCaption).toBeNull();
  });

  it('says plainly these are possible matches and never that the material is confirmed', () => {
    const text = (silk(['Synthetic Silk Velvet', 100])?.notices ?? []).join('\n');
    expect(text).toMatch(/possible matches/);
    expect(text).not.toMatch(CONFIRMED_CLAIM);
  });
});

describe('the middle caution tier (Charmeuse Silk, Satin Silk, Wool Felt)', () => {
  it.each([
    ['Silk', 'Silk/Charmeuse Silk', /Charmeuse is a weave/],
    ['Silk', 'Silk/Satin Silk', /Satin is a weave/],
    ['Wool', 'Wool/Wool Felt', /Felt can be made from wool or from synthetic fibers/],
  ])('is "not confirmed" when %s is shown as %s', (parent, id, noteText) => {
    const model = single(parent, id);
    expect(model?.safety).toBe('caution');
    expect(model?.adviceWithheld).toBe(true);
    expect(model?.rows[0].flag).toBe('caution');
    expect(model?.headline).toBe('Material not confirmed');
    const notices = (model?.notices ?? []).join('\n');
    expect(notices).toContain(SUBCLASS_CARD_COPY.cautionLead);
    expect(notices).toMatch(noteText);
    expect(notices).toContain(SUBCLASS_CARD_COPY.syntheticPossible);
    expect(notices).not.toContain(SUBCLASS_CARD_COPY.unclearLead);
  });

  it('applies when the look-alike is only third among the shown matches', () => {
    const model = silk(['Jacquard Silk', 50], ['Mikado Silk', 30], ['Satin Silk', 20]);
    expect(model?.safety).toBe('caution');
    expect(model?.rows.map((row) => row.flag)).toEqual([null, null, 'caution']);
  });

  it('leaves silk subclasses that were not flagged as an ordinary card', () => {
    const model = silk(['Jacquard Silk', 60], ['Mikado Silk', 25], ['Shantung Silk', 15]);
    expect(model?.safety).toBe('none');
    expect(model?.adviceWithheld).toBe(false);
  });
});

describe('wording is simple, consistent and honest', () => {
  const FLAGGED = [
    silk(['Synthetic Silk Velvet', 100]),
    silk(['Charmeuse Silk', 60], ['Satin Silk', 40]),
    single('Leather', 'Leather/Leatherette'),
    single('Suede', 'Suede/Suede Gamusa'),
    single('Wool', 'Wool/Wool Felt'),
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
    expect(SUBCLASS_CARD_COPY.headlineSubtitle).toBe('Possible matches only');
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

  it('explains what each score is a share of in the (i) sheets', () => {
    const sections = SUBCLASS_CARD_COPY.infoSections;
    expect(sections.map((section) => section.heading)).toEqual([
      'Main fabric scores',
      'Possible match scores',
      'A high score is not certainty',
      'Not confirmed',
    ]);
    expect(sections[0].body).toMatch(/across all fabrics/);
    expect(sections[0].body).toMatch(/Not fiber composition/);
    expect(sections[1].body).toMatch(/among the types of the selected main fabric only/);
    expect(sections[1].body).toMatch(/Not fiber composition/);
    const both = SUBCLASS_CARD_COPY.mainScoreInfoSection;
    expect(both.heading).toBe('Two kinds of scores');
    expect(both.body).toMatch(/across all fabrics/);
    expect(both.body).toMatch(/among the types of the selected main fabric only/);
    expect(both.body).toMatch(/Neither is fiber composition/);
  });

  it('keeps the care-tag advice in the (i) sheet and in every notice', () => {
    expect(SUBCLASS_CARD_COPY.infoSections[3].body).toMatch(/Possible matches are not confirmed/);
    expect(SUBCLASS_CARD_COPY.infoSections[3].body).toMatch(/care tag/);
    for (const model of FLAGGED) {
      expect((model?.notices ?? []).join('\n')).toMatch(/care tag/);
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

  it('hides advice and the fiber preview for both flagged tiers, also when there is only one type', () => {
    for (const card of [
      silk(['Synthetic Silk Velvet', 100]),
      silk(['Satin Silk', 100]),
      single('Leather', 'Leather/Leatherette'),
      single('Suede', 'Suede/Suede Gamusa'),
    ]) {
      expect(resolveAdviceVisibility(false, card)).toEqual({ hideAdvice: true, hideFiberPreview: true });
    }
  });
});
