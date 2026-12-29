import { SUPPORTED_FABRICS } from '@/data/fabrics/fabrics';
import { scoresToCompositions } from '@/features/scan/lib/ml/scores';
import {
  averageSubclassScores,
  mainFabricScoresInAppOrder,
  rankMainFabrics,
  rankSubclasses,
  rollUpToMainFabrics,
  selectMainFabric,
  SubclassOutputError,
  summarizeSubclassScores,
  validateSubclassScores,
} from '@/features/scan/lib/ml/subclass-scores';
import { findSubclass, SUB37_TAXONOMY } from '@/features/scan/lib/ml/taxonomy';

const SUB_COUNT = SUB37_TAXONOMY.subclasses.length;

function indexOf(id: string): number {
  const entry = findSubclass(id);
  if (!entry) {
    throw new Error(`Test used an unknown subclass: ${id}`);
  }
  return entry.index;
}

// Builds 37 scores from a few named weights. Everything else is 0.
function dist(weights: Record<string, number>): number[] {
  const scores = new Array<number>(SUB_COUNT).fill(0);
  for (const [id, weight] of Object.entries(weights)) {
    scores[indexOf(id)] = weight;
  }
  return scores;
}

// The named subclass gets `top`, every other subclass shares the rest equally.
function oneHot(id: string, top = 0.8): number[] {
  const rest = (1 - top) / (SUB_COUNT - 1);
  return Array.from({ length: SUB_COUNT }, (_, i) => (i === indexOf(id) ? top : rest));
}

// Small repeatable random numbers, so the tests never change between runs.
function randomDistribution(seed: number): number[] {
  let state = seed;
  const next = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
  const raw = Array.from({ length: SUB_COUNT }, () => next() ** 3);
  const total = raw.reduce((sum, value) => sum + value, 0);
  return raw.map((value) => value / total);
}

describe('validateSubclassScores', () => {
  it('accepts a proper 37-score distribution, including typed arrays', () => {
    expect(() => validateSubclassScores(oneHot('Cotton/Cotton Denim'))).not.toThrow();
    expect(() => validateSubclassScores(new Float32Array(oneHot('Cotton/Cotton Denim')))).not.toThrow();
    expect(() => validateSubclassScores(new Float64Array(oneHot('Cotton/Cotton Denim')))).not.toThrow();
  });

  it('accepts a sum slightly off 1, the same tolerance as the 12-class path', () => {
    expect(() => validateSubclassScores(dist({ 'Cotton/Cotton Denim': 0.97 }))).not.toThrow();
    expect(() =>
      validateSubclassScores(dist({ 'Cotton/Cotton Denim': 1, 'Wool/Wool Tweed': 0.04 })),
    ).not.toThrow();
  });

  it('refuses a single score above 1, even when the sum is within tolerance', () => {
    expect(() => validateSubclassScores(dist({ 'Cotton/Cotton Denim': 1.04 }))).toThrow(
      /not a probability distribution/,
    );
  });

  it.each([0, 1, 12, 36, 38, 74])('refuses %i scores', (length) => {
    expect(() => validateSubclassScores(new Array<number>(length).fill(1 / Math.max(length, 1)))).toThrow(
      SubclassOutputError,
    );
  });

  it('explains that the old 12-output model cannot be used here', () => {
    expect(() => validateSubclassScores(new Array<number>(12).fill(1 / 12))).toThrow(
      /outputs 12 scores but the subclass list has 37/,
    );
  });

  it.each([
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['-Infinity', -Infinity],
    ['a negative score', -0.1],
    ['a score above 1', 1.5],
  ])('refuses %s', (_name, bad) => {
    const scores = oneHot('Cotton/Cotton Denim');
    scores[3] = bad;
    expect(() => validateSubclassScores(scores)).toThrow(SubclassOutputError);
  });

  it('refuses scores that are not numbers', () => {
    for (const bad of ['0.5', null, undefined, {}, true]) {
      const scores: unknown[] = oneHot('Cotton/Cotton Denim');
      scores[3] = bad;
      expect(() => validateSubclassScores(scores as number[])).toThrow(/not a probability distribution/);
    }
  });

  it('refuses a missing output or something that is not a list', () => {
    expect(() => validateSubclassScores(undefined as unknown as number[])).toThrow(/output is missing/);
    expect(() => validateSubclassScores(null as unknown as number[])).toThrow(/output is missing/);
    expect(() => validateSubclassScores({} as unknown as number[])).toThrow(/output is missing/);
  });

  it('refuses logits (scores that are not softmax output)', () => {
    const logits = Array.from({ length: SUB_COUNT }, (_, i) => i - 5);
    expect(() => validateSubclassScores(logits)).toThrow(/not a probability distribution/);
  });

  it.each([
    ['all zero', new Array<number>(SUB_COUNT).fill(0), /sum to 0\.000/],
    ['summing to 0.9', dist({ 'Cotton/Cotton Denim': 0.9 }), /sum to 0\.900/],
    ['summing to 1.2', dist({ 'Cotton/Cotton Denim': 1, 'Wool/Wool Tweed': 0.2 }), /sum to 1\.200/],
    ['every score 0.5', new Array<number>(SUB_COUNT).fill(0.5), /sum to 18\.500/],
  ])('refuses scores that are %s', (_name, scores, message) => {
    expect(() => validateSubclassScores(scores)).toThrow(message);
  });
});

describe('averageSubclassScores', () => {
  it('returns the mean of the photos, per subclass', () => {
    const a = oneHot('Cotton/Cotton Denim', 0.9);
    const b = oneHot('Wool/Wool Tweed', 0.9);
    const mean = averageSubclassScores([a, b]);
    expect(mean).toHaveLength(SUB_COUNT);
    expect(mean[indexOf('Cotton/Cotton Denim')]).toBeCloseTo((0.9 + 0.1 / 36) / 2, 12);
    expect(mean[indexOf('Wool/Wool Tweed')]).toBeCloseTo((0.9 + 0.1 / 36) / 2, 12);
    expect(mean.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 12);
  });

  it('returns the same scores for a single photo', () => {
    const a = oneHot('Silk/Satin Silk');
    const mean = averageSubclassScores([a]);
    mean.forEach((value, i) => expect(value).toBeCloseTo(a[i], 12));
  });

  it('returns a new array, not the input', () => {
    const a = oneHot('Silk/Satin Silk');
    const mean = averageSubclassScores([a]);
    expect(mean).not.toBe(a);
    a[0] = 0.5;
    expect(mean[0]).not.toBe(0.5);
  });

  it('refuses an empty burst', () => {
    expect(() => averageSubclassScores([])).toThrow(/no scores to average/);
    expect(() => averageSubclassScores(undefined as unknown as number[][])).toThrow(SubclassOutputError);
  });

  it('refuses if any photo has the wrong number of scores or bad values', () => {
    const good = oneHot('Cotton/Cotton Denim');
    expect(() => averageSubclassScores([good, good.slice(0, 36)])).toThrow(/outputs 36 scores/);
    const bad = oneHot('Cotton/Cotton Denim');
    bad[0] = NaN;
    expect(() => averageSubclassScores([good, bad])).toThrow(SubclassOutputError);
  });

  it('gives the same main-fabric result whether averaged before or after the roll-up', () => {
    const photos = [randomDistribution(1), randomDistribution(2), randomDistribution(3)];
    const averagedFirst = rollUpToMainFabrics(averageSubclassScores(photos));
    const rolled = photos.map((photo) => rollUpToMainFabrics(photo));
    for (const fabric of SUPPORTED_FABRICS) {
      const mean = rolled.reduce((sum, item) => sum + item[fabric], 0) / rolled.length;
      expect(averagedFirst[fabric]).toBeCloseTo(mean, 12);
    }
  });
});

describe('rollUpToMainFabrics', () => {
  it('returns all 12 main fabrics, summing to 1', () => {
    const rolled = rollUpToMainFabrics(randomDistribution(7));
    expect(Object.keys(rolled).sort()).toEqual([...SUPPORTED_FABRICS].sort());
    expect(Object.values(rolled).reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 12);
  });

  it('puts the mass of every subclass on its own main fabric', () => {
    for (const entry of SUB37_TAXONOMY.subclasses) {
      const rolled = rollUpToMainFabrics(oneHot(entry.id));
      const own = rolled[entry.parent];
      expect(own).toBeGreaterThanOrEqual(0.79);
      for (const fabric of SUPPORTED_FABRICS) {
        if (fabric !== entry.parent) {
          expect(rolled[fabric]).toBeLessThan(0.2);
        }
      }
    }
  });

  it('adds up exactly the subclasses of each main fabric', () => {
    const rolled = rollUpToMainFabrics(
      dist({
        'Cotton/Cotton Denim': 0.3,
        'Cotton/Cotton Twill': 0.2,
        'Wool/Wool Tweed': 0.25,
        'Silk/Satin Silk': 0.15,
        'Nylon/Nylon Satin': 0.1,
      }),
    );
    expect(rolled.Cotton).toBeCloseTo(0.5, 12);
    expect(rolled.Wool).toBeCloseTo(0.25, 12);
    expect(rolled.Silk).toBeCloseTo(0.15, 12);
    expect(rolled.Nylon).toBeCloseTo(0.1, 12);
    expect(rolled.Linen).toBe(0);
  });

  it('uses the subclass name, not the position (the last subclass is not the app-order 37th)', () => {
    const rolled = rollUpToMainFabrics(dist({ 'Wool/Wool Tweed': 1 }));
    expect(rolled.Wool).toBeCloseTo(1, 12);
    expect(rolled.Cotton).toBe(0);
  });

  it('puts Leatherette on Leather and Suede Gamusa on Suede', () => {
    expect(rollUpToMainFabrics(dist({ 'Leather/Leatherette': 1 })).Leather).toBeCloseTo(1, 12);
    expect(rollUpToMainFabrics(dist({ 'Suede/Suede Gamusa': 1 })).Suede).toBeCloseTo(1, 12);
  });

  it('shares sum to 1 even when the input sums to 1.04', () => {
    const rolled = rollUpToMainFabrics(dist({ 'Cotton/Cotton Denim': 1, 'Wool/Wool Tweed': 0.04 }));
    expect(Object.values(rolled).reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 12);
  });

  it('refuses invalid scores', () => {
    expect(() => rollUpToMainFabrics(new Array<number>(12).fill(1 / 12))).toThrow(SubclassOutputError);
    expect(() => rollUpToMainFabrics(new Array<number>(SUB_COUNT).fill(NaN))).toThrow(SubclassOutputError);
  });
});

describe('mainFabricScoresInAppOrder', () => {
  it('returns 12 scores in the app order, not the file order', () => {
    const scores = mainFabricScoresInAppOrder(oneHot('Wool/Wool Tweed', 0.9));
    expect(scores).toHaveLength(12);
    expect(scores.indexOf(Math.max(...scores))).toBe(SUPPORTED_FABRICS.indexOf('Wool'));
    expect(scores.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 12);
  });

  it('is accepted by the existing 12-class function without changes', () => {
    const scores = mainFabricScoresInAppOrder(oneHot('Rayon/Viscose Rayon'));
    expect(scoresToCompositions(scores, SUPPORTED_FABRICS)[0].material).toBe('Rayon');
  });
});

describe('rankMainFabrics and selectMainFabric', () => {
  const MIXED = dist({
    'Cotton/Cotton Denim': 0.3,
    'Cotton/Cotton Twill': 0.2,
    'Wool/Wool Tweed': 0.25,
    'Silk/Satin Silk': 0.15,
    'Nylon/Nylon Satin': 0.1,
  });

  it('returns the top 3 in the existing format, as percentages', () => {
    expect(rankMainFabrics(MIXED)).toEqual([
      { material: 'Cotton', percentage: 50 },
      { material: 'Wool', percentage: 25 },
      { material: 'Silk', percentage: 15 },
    ]);
  });

  it('matches the existing 12-class path exactly', () => {
    const viaExisting = scoresToCompositions(mainFabricScoresInAppOrder(MIXED), SUPPORTED_FABRICS).slice(0, 3);
    expect(rankMainFabrics(MIXED)).toEqual(viaExisting);
  });

  it('returns fewer than 3 when fewer fabrics have a score', () => {
    expect(rankMainFabrics(dist({ 'Cotton/Cotton Denim': 0.7, 'Wool/Wool Tweed': 0.3 }))).toEqual([
      { material: 'Cotton', percentage: 70 },
      { material: 'Wool', percentage: 30 },
    ]);
    expect(rankMainFabrics(dist({ 'Cotton/Cotton Denim': 1 }))).toEqual([{ material: 'Cotton', percentage: 100 }]);
  });

  it('honours a different limit', () => {
    expect(rankMainFabrics(MIXED, undefined, 1)).toHaveLength(1);
    expect(rankMainFabrics(MIXED, undefined, 12)).toHaveLength(4);
  });

  it.each([0, -1, 1.5, NaN, Infinity])('refuses a limit of %s', (limit) => {
    expect(() => rankMainFabrics(MIXED, undefined, limit)).toThrow(/whole number of at least 1/);
  });

  it('does not throw when the scores sum to 1.04 and one fabric has everything', () => {
    const ranked = rankMainFabrics(dist({ 'Cotton/Cotton Denim': 1, 'Wool/Wool Tweed': 0.04 }));
    expect(ranked).toEqual([
      { material: 'Cotton', percentage: 96 },
      { material: 'Wool', percentage: 4 },
    ]);
  });

  it('picks the fabric with the larger summed score, not the single largest subclass', () => {
    // Cotton is split over 8 subclasses; one Silk subclass is the largest single score.
    const cottonSubclasses = SUB37_TAXONOMY.subclasses.filter((entry) => entry.parent === 'Cotton');
    const weights: Record<string, number> = { 'Silk/Synthetic Silk Velvet': 0.4, 'Linen/Basket Weave Linen': 0.12 };
    for (const entry of cottonSubclasses) {
      weights[entry.id] = 0.06;
    }
    const scores = dist(weights);
    expect(scores.indexOf(Math.max(...scores))).toBe(indexOf('Silk/Synthetic Silk Velvet'));
    expect(selectMainFabric(scores)).toBe('Cotton');
  });

  it('breaks an exact tie in favour of the fabric that comes first in the app order', () => {
    const scores = dist({
      'Abaca/Abaca Burlap': 0.25,
      'Abaca/Abaca Sinamay': 0.25,
      'Acrylic/Acrylic Jersey Knit': 0.25,
      'Acrylic/Acrylic Textured Knit': 0.25,
    });
    expect(SUPPORTED_FABRICS.indexOf('Acrylic')).toBeLessThan(SUPPORTED_FABRICS.indexOf('Abaca'));
    expect(selectMainFabric(scores)).toBe('Acrylic');
  });

  it('refuses invalid scores', () => {
    expect(() => selectMainFabric(new Array<number>(SUB_COUNT).fill(0))).toThrow(SubclassOutputError);
    expect(() => rankMainFabrics(new Array<number>(5).fill(0.2))).toThrow(SubclassOutputError);
  });
});

describe('rankSubclasses', () => {
  it('returns the top 3 inside the selected fabric, best first', () => {
    const scores = dist({
      'Wool/Wool Tweed': 0.5,
      'Wool/Wool Herringbone': 0.3,
      'Wool/Wool Felt': 0.2,
    });
    const ranked = rankSubclasses(scores, 'Wool');
    expect(ranked.map((item) => item.id)).toEqual([
      'Wool/Wool Tweed',
      'Wool/Wool Herringbone',
      'Wool/Wool Felt',
    ]);
    expect(ranked.map((item) => item.withinParentPercent)).toEqual([50, 30, 20]);
  });

  it('re-bases the scores to the selected fabric and keeps the joint score', () => {
    const scores = dist({
      'Cotton/Cotton Denim': 0.3,
      'Cotton/Cotton Twill': 0.1,
      'Wool/Wool Tweed': 0.6,
    });
    const [first, second] = rankSubclasses(scores, 'Cotton');
    expect(first.id).toBe('Cotton/Cotton Denim');
    expect(first.withinParentScore).toBeCloseTo(0.75, 12);
    expect(first.withinParentPercent).toBe(75);
    expect(first.jointScore).toBeCloseTo(0.3, 12);
    expect(second.withinParentScore).toBeCloseTo(0.25, 12);
    expect(second.jointScore).toBeCloseTo(0.1, 12);
  });

  it('only ever returns subclasses of the selected fabric', () => {
    for (const fabric of SUPPORTED_FABRICS) {
      for (const item of rankSubclasses(randomDistribution(11), fabric, undefined, 8)) {
        expect(item.parent).toBe(fabric);
        expect(SUB37_TAXONOMY.indicesByParent[fabric]).toContain(item.index);
      }
    }
  });

  it('returns at most 3 by default, and fewer when the fabric has fewer subclasses', () => {
    const scores = randomDistribution(5);
    expect(rankSubclasses(scores, 'Cotton').length).toBeLessThanOrEqual(3);
    expect(rankSubclasses(scores, 'Abaca').length).toBeLessThanOrEqual(2);
    expect(rankSubclasses(scores, 'Rayon').length).toBeLessThanOrEqual(1);
    expect(rankSubclasses(oneHot('Rayon/Viscose Rayon'), 'Rayon')).toHaveLength(1);
    expect(rankSubclasses(oneHot('Rayon/Viscose Rayon'), 'Rayon')[0].withinParentPercent).toBe(100);
    expect(rankSubclasses(oneHot('Abaca/Abaca Burlap'), 'Abaca')).toHaveLength(2);
    expect(rankSubclasses(oneHot('Cotton/Cotton Denim'), 'Cotton')).toHaveLength(3);
  });

  it('honours a different limit', () => {
    const scores = oneHot('Cotton/Cotton Denim');
    expect(rankSubclasses(scores, 'Cotton', undefined, 1)).toHaveLength(1);
    expect(rankSubclasses(scores, 'Cotton', undefined, 8)).toHaveLength(8);
    expect(rankSubclasses(scores, 'Cotton', undefined, 50)).toHaveLength(8);
  });

  it.each([0, -1, 1.5, NaN, Infinity])('refuses a limit of %s', (limit) => {
    expect(() => rankSubclasses(oneHot('Cotton/Cotton Denim'), 'Cotton', undefined, limit)).toThrow(
      /whole number of at least 1/,
    );
  });

  it('leaves out subclasses that round to 0%', () => {
    const scores = dist({ 'Wool/Wool Tweed': 0.9, 'Wool/Wool Felt': 0.1 });
    expect(rankSubclasses(scores, 'Wool').map((item) => item.id)).toEqual(['Wool/Wool Tweed', 'Wool/Wool Felt']);
    const tiny = dist({ 'Wool/Wool Tweed': 0.999, 'Wool/Wool Felt': 0.0004, 'Cotton/Cotton Denim': 0.0006 });
    expect(rankSubclasses(tiny, 'Wool').map((item) => item.id)).toEqual(['Wool/Wool Tweed']);
  });

  it('breaks exact ties by the lower model index', () => {
    const cottonSubclasses = SUB37_TAXONOMY.subclasses.filter((entry) => entry.parent === 'Cotton');
    const weights: Record<string, number> = {};
    for (const entry of cottonSubclasses) {
      weights[entry.id] = 0.125;
    }
    const ranked = rankSubclasses(dist(weights), 'Cotton');
    expect(ranked.map((item) => item.index)).toEqual(cottonSubclasses.slice(0, 3).map((entry) => entry.index));
  });

  it('returns an empty list when the fabric has no score at all', () => {
    expect(rankSubclasses(dist({ 'Cotton/Cotton Denim': 1 }), 'Wool')).toEqual([]);
  });

  it('refuses a main fabric the app does not support', () => {
    const scores = oneHot('Cotton/Cotton Denim');
    for (const bad of ['Hemp', '', 'cotton', '__proto__', 'toString']) {
      expect(() => rankSubclasses(scores, bad as never)).toThrow(/not one of the app's main fabrics/);
    }
  });

  it('refuses invalid scores', () => {
    expect(() => rankSubclasses(new Array<number>(12).fill(1 / 12), 'Cotton')).toThrow(SubclassOutputError);
    const bad = oneHot('Cotton/Cotton Denim');
    bad[0] = -1;
    expect(() => rankSubclasses(bad, 'Cotton')).toThrow(SubclassOutputError);
  });

  it('marks every subclass unverified and carries its advice flag', () => {
    const ranked = rankSubclasses(dist({ 'Silk/Synthetic Silk Velvet': 0.5, 'Silk/Charmeuse Silk': 0.3, 'Silk/Jacquard Silk': 0.2 }), 'Silk');
    expect(ranked.map((item) => [item.id, item.verification, item.advice])).toEqual([
      ['Silk/Synthetic Silk Velvet', 'unverified', 'caveat'],
      ['Silk/Charmeuse Silk', 'unverified', 'caveat'],
      ['Silk/Jacquard Silk', 'unverified', 'caveat'],
    ]);
  });
});

describe('summarizeSubclassScores', () => {
  it('gives the top 3 main fabrics and the top 3 subclasses of the first one', () => {
    const summary = summarizeSubclassScores(
      dist({
        'Cotton/Cotton Denim': 0.35,
        'Cotton/Cotton Twill': 0.2,
        'Cotton/Cotton Jersey': 0.05,
        'Wool/Wool Tweed': 0.25,
        'Silk/Satin Silk': 0.15,
      }),
    );
    expect(summary.selectedFabric).toBe('Cotton');
    expect(summary.mainFabrics.map((item) => item.material)).toEqual(['Cotton', 'Wool', 'Silk']);
    expect(summary.subclasses.map((item) => item.id)).toEqual([
      'Cotton/Cotton Denim',
      'Cotton/Cotton Twill',
      'Cotton/Cotton Jersey',
    ]);
    expect(summary.hasSubclassChoice).toBe(true);
    expect(summary.fiberAdviceWithheld).toBe(false);
  });

  it('selects the main fabric from the summed scores, so subclasses come from that fabric', () => {
    const cottonSubclasses = SUB37_TAXONOMY.subclasses.filter((entry) => entry.parent === 'Cotton');
    const weights: Record<string, number> = { 'Silk/Synthetic Silk Velvet': 0.4, 'Linen/Basket Weave Linen': 0.12 };
    for (const entry of cottonSubclasses) {
      weights[entry.id] = 0.06;
    }
    const summary = summarizeSubclassScores(dist(weights));
    expect(summary.selectedFabric).toBe('Cotton');
    expect(summary.subclasses.every((item) => item.parent === 'Cotton')).toBe(true);
    expect(summary.fiberAdviceWithheld).toBe(false);
  });

  it('finds no subclass choice for a fabric with a single subclass', () => {
    const summary = summarizeSubclassScores(dist({ 'Rayon/Viscose Rayon': 0.9, 'Cotton/Cotton Denim': 0.1 }));
    expect(summary.selectedFabric).toBe('Rayon');
    expect(summary.hasSubclassChoice).toBe(false);
    expect(summary.subclasses).toHaveLength(1);
    expect(summary.fiberAdviceWithheld).toBe(false);
  });

  it('keeps Leatherette under parent Leather with no subclass choice', () => {
    const summary = summarizeSubclassScores(dist({ 'Leather/Leatherette': 0.7, 'Cotton/Cotton Denim': 0.3 }));
    expect(summary.selectedFabric).toBe('Leather');
    expect(summary.hasSubclassChoice).toBe(false);
    expect(summary.fiberAdviceWithheld).toBe(false);
  });

  it('keeps Synthetic Silk Velvet classified as synthetic when paired with Satin Silk', () => {
    const summary = summarizeSubclassScores(
      dist({ 'Silk/Synthetic Silk Velvet': 0.6, 'Silk/Satin Silk': 0.2, 'Cotton/Cotton Twill': 0.2 }),
    );
    expect(summary.selectedFabric).toBe('Silk');
    expect(summary.subclasses.map((item) => item.withinParentPercent)).toEqual([75, 25]);
    expect(summary.fiberAdviceWithheld).toBe(false);
  });

  it('keeps Suede Gamusa under parent Suede without withholding synthetic classification', () => {
    const summary = summarizeSubclassScores(dist({ 'Suede/Suede Gamusa': 0.9, 'Wool/Wool Felt': 0.1 }));
    expect(summary.selectedFabric).toBe('Suede');
    expect(summary.fiberAdviceWithheld).toBe(false);
  });

  it('keeps look-alike weaves non-blocking so full results show with a look-alike note', () => {
    const summary = summarizeSubclassScores(
      dist({ 'Silk/Jacquard Silk': 0.6, 'Silk/Satin Silk': 0.2, 'Cotton/Cotton Twill': 0.2 }),
    );
    expect(summary.subclasses[0].advice).toBe('caveat');
    expect(summary.subclasses[1].advice).toBe('caveat');
    expect(summary.fiberAdviceWithheld).toBe(false);
  });

  it('keeps Charmeuse Silk non-blocking with its weave note', () => {
    const summary = summarizeSubclassScores(
      dist({ 'Silk/Charmeuse Silk': 0.6, 'Silk/Jacquard Silk': 0.2, 'Cotton/Cotton Twill': 0.2 }),
    );
    expect(summary.subclasses[0].advice).toBe('caveat');
    expect(summary.fiberAdviceWithheld).toBe(false);
  });

  it('is unchanged by the caveat flags for the main fabric scores', () => {
    const scores = dist({ 'Leather/Leatherette': 0.7, 'Cotton/Cotton Denim': 0.3 });
    expect(summarizeSubclassScores(scores).mainFabrics).toEqual(rankMainFabrics(scores));
  });

  it('honours the limits in its options', () => {
    const summary = summarizeSubclassScores(oneHot('Cotton/Cotton Denim'), undefined, {
      mainFabricLimit: 2,
      subclassLimit: 1,
    });
    expect(summary.mainFabrics).toHaveLength(2);
    expect(summary.subclasses).toHaveLength(1);
  });

  it('refuses invalid scores and invalid limits', () => {
    expect(() => summarizeSubclassScores(new Array<number>(12).fill(1 / 12))).toThrow(SubclassOutputError);
    expect(() => summarizeSubclassScores(oneHot('Cotton/Cotton Denim'), undefined, { subclassLimit: 0 })).toThrow(
      SubclassOutputError,
    );
    expect(() => summarizeSubclassScores(oneHot('Cotton/Cotton Denim'), undefined, { mainFabricLimit: 0 })).toThrow(
      SubclassOutputError,
    );
  });

  it('works for every one of the 37 subclasses as the top prediction', () => {
    for (const entry of SUB37_TAXONOMY.subclasses) {
      const summary = summarizeSubclassScores(oneHot(entry.id));
      expect(summary.selectedFabric).toBe(entry.parent);
      expect(summary.mainFabrics[0].material).toBe(entry.parent);
      expect(summary.subclasses[0].id).toBe(entry.id);
      expect(summary.subclasses[0].verification).toBe('unverified');
    }
  });
});

describe('a lone 100% subclass (the other types round to 0%)', () => {
  // About 85% of the prediction is Polyester, and almost all of that sits on one type.
  const scores = dist({
    'Polyester/Polyester Taffeta': 0.85,
    'Polyester/Polyester Chiffon': 0.0005,
    'Polyester/Polyester Georgette': 0.0005,
    'Polyester/Polyester Organza': 0.0005,
    'Rayon/Viscose Rayon': 0.1485,
  });

  it('is correct arithmetic: the share inside Polyester is 99.8%, the others are under 0.1%', () => {
    const ranked = rankSubclasses(scores, 'Polyester');
    expect(ranked).toHaveLength(1);
    expect(ranked[0].name).toBe('Polyester Taffeta');
    expect(ranked[0].withinParentScore).toBeCloseTo(0.85 / 0.8515, 6);
    expect(ranked[0].withinParentPercent).toBe(100);
  });

  it('is only the share within Polyester: its share of the whole prediction stays about 85%', () => {
    const [top] = rankSubclasses(scores, 'Polyester');
    expect(top.jointScore).toBeCloseTo(0.85, 6);
    expect(top.jointPercent).toBe(85);
    expect(summarizeSubclassScores(scores).mainFabrics[0].material).toBe('Polyester');
  });

  it('leaves out only the types that round to 0%, so nothing is hidden that would show a number', () => {
    const all = rankSubclasses(scores, 'Polyester', undefined, 10);
    expect(all.map((item) => item.name)).toEqual(['Polyester Taffeta']);
  });
});

describe('hierarchicalDisagreement detection', () => {
  it('is false when the globally top-1 subclass belongs to the top parent fabric', () => {
    const scores = dist({
      'Cotton/Cotton Denim': 0.48,
      'Cotton/Cotton Twill': 0.12,
      'Wool/Wool Tweed': 0.4,
    });
    const summary = summarizeSubclassScores(scores);
    expect(summary.selectedFabric).toBe('Cotton');
    expect(summary.hierarchicalDisagreement).toBe(false);
    expect(summary.subclasses.map((item) => [item.name, item.jointPercent, item.withinParentPercent])).toEqual([
      ['Cotton Denim', 48, 80],
      ['Cotton Twill', 12, 20],
    ]);
  });

  it('is true when Cotton wins by sum (60% vs 40%) but Viscose Rayon is the single highest subclass', () => {
    const scores = dist({
      'Cotton/Cotton Denim': 0.31,
      'Cotton/Cotton Twill': 0.29,
      'Rayon/Viscose Rayon': 0.4,
    });
    const summary = summarizeSubclassScores(scores);
    expect(summary.selectedFabric).toBe('Cotton');
    expect(summary.hierarchicalDisagreement).toBe(true);
  });

  it('is true even at 80% Cotton (5 x 16%) vs 20% Rayon (60-pt main margin)', () => {
    const scores = dist({
      'Cotton/Cotton Corduroy': 0.16,
      'Cotton/Cotton Denim': 0.16,
      'Cotton/Cotton Flannel': 0.16,
      'Cotton/Cotton Gauze': 0.16,
      'Cotton/Cotton Jersey': 0.16,
      'Rayon/Viscose Rayon': 0.2,
    });
    const summary = summarizeSubclassScores(scores);
    expect(summary.selectedFabric).toBe('Cotton');
    expect(summary.mainFabrics).toEqual([
      { material: 'Cotton', percentage: 80 },
      { material: 'Rayon', percentage: 20 },
    ]);
    expect(summary.hierarchicalDisagreement).toBe(true);
  });
});
