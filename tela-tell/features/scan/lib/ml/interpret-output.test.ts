import { SUPPORTED_FABRICS } from '@/data/fabrics/fabrics';
import { interpretModelOutput } from '@/features/scan/lib/ml/interpret-output';
import { LEGACY_PLAN, type ModelPlan } from '@/features/scan/lib/ml/model-config';
import { scoresToCompositions } from '@/features/scan/lib/ml/scores';
import { SubclassOutputError } from '@/features/scan/lib/ml/subclass-scores';
import { findSubclass, SUB37_TAXONOMY } from '@/features/scan/lib/ml/taxonomy';
import { normalizeScanSubclasses, SUB37_TAXONOMY_ID } from '@/features/scan/lib/scan-subclasses';

const SUB_PLAN: ModelPlan = { mode: 'sub37', version: 'sub37-test-1', loadAsset: () => 1 };
const SUB_COUNT = SUB37_TAXONOMY.subclasses.length;

function dist(weights: Record<string, number>): number[] {
  const scores = new Array<number>(SUB_COUNT).fill(0);
  for (const [id, weight] of Object.entries(weights)) {
    const entry = findSubclass(id);
    if (!entry) {
      throw new Error(`unknown subclass ${id}`);
    }
    scores[entry.index] = weight;
  }
  return scores;
}

function legacyScores(topIndex: number): number[] {
  const rest = 0.2 / 11;
  return Array.from({ length: 12 }, (_, i) => (i === topIndex ? 0.8 : rest));
}

describe('interpretModelOutput with the current 12-output plan', () => {
  it('gives exactly what the app has always given: the top 3 main fabrics', () => {
    const scores = legacyScores(SUPPORTED_FABRICS.indexOf('Wool'));
    const result = interpretModelOutput({ scores, scoreSets: [scores], plan: LEGACY_PLAN });
    expect(result.compositions).toEqual(scoresToCompositions(scores, SUPPORTED_FABRICS).slice(0, 3));
    expect(result.compositions[0]).toEqual({ material: 'Wool', percentage: 80 });
    expect(result.compositions).toHaveLength(3);
  });

  it('adds no subclass data', () => {
    const scores = legacyScores(0);
    const result = interpretModelOutput({ scores, scoreSets: [scores], plan: LEGACY_PLAN });
    expect(Object.keys(result)).toEqual(['compositions']);
  });

  it('still refuses a 37-output model, so a swapped file cannot switch the feature on', () => {
    const scores = dist({ 'Cotton/Cotton Denim': 1 });
    expect(() => interpretModelOutput({ scores, scoreSets: [scores], plan: LEGACY_PLAN })).toThrow(
      /outputs 37 classes but the app has 12 labels/,
    );
  });

  it('still refuses scores that are not a probability distribution', () => {
    const logits = Array.from({ length: 12 }, (_, i) => i - 5);
    expect(() => interpretModelOutput({ scores: logits, scoreSets: [logits], plan: LEGACY_PLAN })).toThrow(
      /not a probability distribution/,
    );
    const unnormalized = new Array<number>(12).fill(0.5);
    expect(() => interpretModelOutput({ scores: unnormalized, scoreSets: [unnormalized], plan: LEGACY_PLAN })).toThrow(
      /sum to/,
    );
  });
});

describe('interpretModelOutput with a 37-output plan', () => {
  const COTTON = dist({
    'Cotton/Cotton Denim': 0.35,
    'Cotton/Cotton Twill': 0.2,
    'Cotton/Cotton Jersey': 0.05,
    'Wool/Wool Tweed': 0.25,
    'Silk/Satin Silk': 0.15,
  });

  it('gives the top 3 main fabrics, always from the 12 main fabrics', () => {
    const result = interpretModelOutput({ scores: COTTON, scoreSets: [COTTON], plan: SUB_PLAN });
    expect(result.compositions).toEqual([
      { material: 'Cotton', percentage: 60 },
      { material: 'Wool', percentage: 25 },
      { material: 'Silk', percentage: 15 },
    ]);
    for (const item of result.compositions) {
      expect(SUPPORTED_FABRICS).toContain(item.material);
    }
  });

  it('gives up to 3 subclasses of the top main fabric, saved with the model version and joint percentages', () => {
    const result = interpretModelOutput({ scores: COTTON, scoreSets: [COTTON], plan: SUB_PLAN });
    expect(result.subclasses).toEqual({
      taxonomyId: SUB37_TAXONOMY_ID,
      modelVersion: 'sub37-test-1',
      parent: 'Cotton',
      items: [
        { id: 'Cotton/Cotton Denim', name: 'Cotton Denim', score: 58, jointPercent: 35 },
        { id: 'Cotton/Cotton Twill', name: 'Cotton Twill', score: 33, jointPercent: 20 },
        { id: 'Cotton/Cotton Jersey', name: 'Cotton Jersey', score: 8, jointPercent: 5 },
      ],
    });
    expect(normalizeScanSubclasses(result.subclasses, 'Cotton')).toEqual(result.subclasses);
  });

  it('gives fewer subclasses when the main fabric has fewer', () => {
    const scores = dist({ 'Abaca/Abaca Burlap': 0.7, 'Abaca/Abaca Sinamay': 0.3 });
    expect(interpretModelOutput({ scores, scoreSets: [scores], plan: SUB_PLAN }).subclasses?.items).toHaveLength(2);
    const rayon = dist({ 'Rayon/Viscose Rayon': 1 });
    expect(interpretModelOutput({ scores: rayon, scoreSets: [rayon], plan: SUB_PLAN }).subclasses?.items).toHaveLength(1);
  });

  it('picks the subclasses from the fabric with the larger summed score, not the single highest subclass', () => {
    const weights: Record<string, number> = { 'Silk/Synthetic Silk Velvet': 0.4, 'Linen/Basket Weave Linen': 0.12 };
    for (const entry of SUB37_TAXONOMY.subclasses.filter((item) => item.parent === 'Cotton')) {
      weights[entry.id] = 0.06;
    }
    const scores = dist(weights);
    const result = interpretModelOutput({ scores, scoreSets: [scores], plan: SUB_PLAN });
    expect(result.compositions[0].material).toBe('Cotton');
    expect(result.subclasses?.parent).toBe('Cotton');
    expect(result.subclasses?.hierarchicalDisagreement).toBe(true);
  });

  it('saves a disputed subclass only as a prediction', () => {
    const scores = dist({ 'Leather/Leatherette': 0.8, 'Cotton/Cotton Denim': 0.2 });
    const result = interpretModelOutput({ scores, scoreSets: [scores], plan: SUB_PLAN });
    expect(result.compositions[0].material).toBe('Leather');
    expect(result.subclasses?.items[0].id).toBe('Leather/Leatherette');
    expect(JSON.stringify(result.subclasses)).not.toMatch(/verif|advice|withhold/i);
  });

  it('refuses a 12-output model, so the wrong model can never be read as 37 outputs', () => {
    const scores = legacyScores(0);
    expect(() => interpretModelOutput({ scores, scoreSets: [scores], plan: SUB_PLAN })).toThrow(SubclassOutputError);
  });

  it.each([
    ['NaN', (scores: number[]) => { scores[3] = NaN; }],
    ['a negative score', (scores: number[]) => { scores[3] = -0.2; }],
    ['a score above 1', (scores: number[]) => { scores[3] = 1.5; }],
  ])('refuses %s in the scores', (_name, damage) => {
    const bad = [...COTTON];
    damage(bad);
    expect(() => interpretModelOutput({ scores: bad, scoreSets: [bad], plan: SUB_PLAN })).toThrow(SubclassOutputError);
  });

  it('refuses scores that are not softmax output', () => {
    const logits = Array.from({ length: SUB_COUNT }, (_, i) => i - 5);
    expect(() => interpretModelOutput({ scores: logits, scoreSets: [logits], plan: SUB_PLAN })).toThrow(
      SubclassOutputError,
    );
  });

  it('refuses when any single photo has bad scores, even if the average looks fine', () => {
    const bad = new Array<number>(SUB_COUNT).fill(0);
    expect(() => interpretModelOutput({ scores: COTTON, scoreSets: [COTTON, bad], plan: SUB_PLAN })).toThrow(
      SubclassOutputError,
    );
  });

  it('keeps the main fabric result and saves no subclasses when the model version is unusable', () => {
    const plan: ModelPlan = { mode: 'sub37', version: '', loadAsset: () => 1 };
    const result = interpretModelOutput({ scores: COTTON, scoreSets: [COTTON], plan });
    expect(result.compositions[0].material).toBe('Cotton');
    expect('subclasses' in result).toBe(false);
  });
});
