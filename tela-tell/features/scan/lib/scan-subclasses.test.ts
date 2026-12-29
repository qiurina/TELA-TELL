import type { ScanSubclasses } from '@/data/scans/mock-data';
import { getMaterialCaveat } from '@/features/scan/lib/ml/material-caveats';
import { summarizeSubclassScores } from '@/features/scan/lib/ml/subclass-scores';
import { findSubclass, SUB37_LABELS_SHA256, SUB37_TAXONOMY } from '@/features/scan/lib/ml/taxonomy';
import {
  buildScanSubclasses,
  isKnownTaxonomyId,
  LEGACY_SUB37_COLOR_TAXONOMY_ID,
  MAX_SAVED_SUBCLASSES,
  normalizeScanSubclasses,
  SUB37_TAXONOMY_ID,
  withValidSubclasses,
} from '@/features/scan/lib/scan-subclasses';

const VALID: ScanSubclasses = {
  taxonomyId: SUB37_TAXONOMY_ID,
  modelVersion: 'candidate-model-1',
  parent: 'Cotton',
  items: [
    { id: 'Cotton/Cotton Denim', name: 'Cotton Denim', score: 60 },
    { id: 'Cotton/Cotton Twill', name: 'Cotton Twill', score: 25 },
    { id: 'Cotton/Cotton Jersey', name: 'Cotton Jersey', score: 15 },
  ],
};

function copy(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(VALID)) as Record<string, unknown>;
}

function withItems(items: unknown[], parent = 'Cotton'): Record<string, unknown> {
  return { ...copy(), parent, items };
}

function indexOf(id: string): number {
  const entry = findSubclass(id);
  if (!entry) {
    throw new Error(`unknown test subclass ${id}`);
  }
  return entry.index;
}

function dist(weights: Record<string, number>): number[] {
  const scores = new Array<number>(SUB37_TAXONOMY.subclasses.length).fill(0);
  for (const [id, weight] of Object.entries(weights)) {
    scores[indexOf(id)] = weight;
  }
  return scores;
}

describe('SUB37_TAXONOMY_ID and versioned taxonomy compatibility', () => {
  it('names the taxonomy by the start of its pinned file hash', () => {
    expect(SUB37_TAXONOMY_ID).toBe(`sub37-${SUB37_LABELS_SHA256.slice(0, 8)}`);
    expect(SUB37_TAXONOMY_ID).toBe('sub37-68d19cef');
    expect(isKnownTaxonomyId(SUB37_TAXONOMY_ID)).toBe(true);
    expect(isKnownTaxonomyId(LEGACY_SUB37_COLOR_TAXONOMY_ID)).toBe(true);
    expect(isKnownTaxonomyId('sub99-00000000')).toBe(false);
  });

  it('migrates legacy pre-rename sub37-f8afc42e Nylon color names cleanly to canonical sub37 ids', () => {
    const legacyNylon = {
      taxonomyId: LEGACY_SUB37_COLOR_TAXONOMY_ID,
      modelVersion: 'candidate-model-1',
      parent: 'Nylon',
      items: [
        { id: 'Nylon/Nylon Organza Blue', name: 'Nylon Organza Blue', score: 70 },
        { id: 'Nylon/Nylon Satin Pink', name: 'Nylon Satin Pink', score: 30 },
      ],
    };
    expect(normalizeScanSubclasses(legacyNylon, 'Nylon')).toEqual({
      taxonomyId: SUB37_TAXONOMY_ID,
      modelVersion: 'candidate-model-1',
      parent: 'Nylon',
      items: [
        { id: 'Nylon/Nylon Organza', name: 'Nylon Organza', score: 70 },
        { id: 'Nylon/Nylon Satin', name: 'Nylon Satin', score: 30 },
      ],
    });
  });
});

describe('normalizeScanSubclasses accepts valid data', () => {
  it('keeps valid data unchanged', () => {
    expect(normalizeScanSubclasses(VALID, 'Cotton')).toEqual(VALID);
  });

  it('accepts one, two or three items', () => {
    for (const count of [1, 2, 3]) {
      const result = normalizeScanSubclasses(withItems(VALID.items.slice(0, count)), 'Cotton');
      expect(result?.items).toHaveLength(count);
    }
    expect(MAX_SAVED_SUBCLASSES).toBe(3);
  });

  it('works for a fabric that has only one subclass', () => {
    const rayon = {
      ...copy(),
      parent: 'Rayon',
      items: [{ id: 'Rayon/Viscose Rayon', name: 'Viscose Rayon', score: 100 }],
    };
    expect(normalizeScanSubclasses(rayon, 'Rayon')?.items).toHaveLength(1);
  });

  it('takes the name from the taxonomy, not from the saved data', () => {
    const result = normalizeScanSubclasses(
      withItems([{ id: 'Cotton/Cotton Denim', name: 'Totally different', score: 70 }]),
      'Cotton',
    );
    expect(result?.items[0].name).toBe('Cotton Denim');
  });

  it('rounds scores to whole numbers and trims the model version', () => {
    const data = { ...withItems([{ id: 'Cotton/Cotton Denim', name: 'x', score: 61.6 }]), modelVersion: '  v1  ' };
    const result = normalizeScanSubclasses(data, 'Cotton');
    expect(result?.items[0].score).toBe(62);
    expect(result?.modelVersion).toBe('v1');
  });

  it('allows equal scores and a rounded sum a little over 100', () => {
    const tied = withItems([
      { id: 'Cotton/Cotton Denim', name: 'x', score: 34 },
      { id: 'Cotton/Cotton Twill', name: 'x', score: 33 },
      { id: 'Cotton/Cotton Jersey', name: 'x', score: 33 },
    ]);
    expect(normalizeScanSubclasses(tied, 'Cotton')).toBeDefined();
    const slightlyOver = withItems([
      { id: 'Cotton/Cotton Denim', name: 'x', score: 34 },
      { id: 'Cotton/Cotton Twill', name: 'x', score: 34 },
      { id: 'Cotton/Cotton Jersey', name: 'x', score: 34 },
    ]);
    expect(normalizeScanSubclasses(slightlyOver, 'Cotton')).toBeDefined();
  });

  it('drops fields it does not know', () => {
    const data = { ...copy(), extra: 'x', items: VALID.items.map((item) => ({ ...item, verified: true })) };
    const result = normalizeScanSubclasses(data, 'Cotton') as unknown as Record<string, unknown>;
    expect(Object.keys(result).sort()).toEqual(['items', 'modelVersion', 'parent', 'taxonomyId']);
    expect(Object.keys((result.items as object[])[0]).sort()).toEqual(['id', 'name', 'score']);
  });

  it('keeps synthetic-override subclasses as plain predictions, with no verified flag saved', () => {
    for (const [parent, id] of [
      ['Leather', 'Leather/Leatherette'],
      ['Silk', 'Silk/Synthetic Silk Velvet'],
      ['Suede', 'Suede/Suede Gamusa'],
    ] as const) {
      const result = normalizeScanSubclasses(
        { ...copy(), parent, items: [{ id, name: 'x', score: 100 }] },
        parent,
      );
      expect(result?.items[0].id).toBe(id);
      expect(JSON.stringify(result)).not.toMatch(/verif|advice|withhold/i);
      expect(getMaterialCaveat(id).verification).toBe('unverified');
      expect(getMaterialCaveat(id).syntheticMaterial).not.toBeNull();
    }
  });
});

describe('normalizeScanSubclasses rejects invalid data instead of throwing', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['text', 'Cotton Denim'],
    ['a number', 7],
    ['a list', []],
    ['an empty object', {}],
  ])('rejects %s', (_name, value) => {
    expect(normalizeScanSubclasses(value, 'Cotton')).toBeUndefined();
  });

  it('rejects when the scan fabric could not be worked out', () => {
    expect(normalizeScanSubclasses(VALID, null)).toBeUndefined();
  });

  it('rejects a different or missing taxonomy', () => {
    expect(normalizeScanSubclasses({ ...copy(), taxonomyId: 'sub37-deadbeef' }, 'Cotton')).toBeUndefined();
    expect(normalizeScanSubclasses({ ...copy(), taxonomyId: 'sub40-68d19cef' }, 'Cotton')).toBeUndefined();
    const { taxonomyId: _removed, ...without } = copy();
    expect(normalizeScanSubclasses(without, 'Cotton')).toBeUndefined();
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['blank', '   '],
    ['a number', 3],
    ['too long', 'x'.repeat(121)],
  ])('rejects a model version that is %s', (_name, modelVersion) => {
    expect(normalizeScanSubclasses({ ...copy(), modelVersion }, 'Cotton')).toBeUndefined();
  });

  it.each([
    ['an unsupported fabric', 'Hemp'],
    ['a different case', 'cotton'],
    ['a subclass id', 'Cotton/Cotton Denim'],
    ['a number', 5],
    ['missing', undefined],
  ])('rejects a parent that is %s', (_name, parent) => {
    expect(normalizeScanSubclasses({ ...copy(), parent }, 'Cotton')).toBeUndefined();
  });

  it('rejects subclasses that belong to a different fabric than the scan', () => {
    expect(normalizeScanSubclasses(VALID, 'Wool')).toBeUndefined();
    expect(normalizeScanSubclasses(VALID, 'cotton')).toBeUndefined();
  });

  it.each([
    ['not a list', 'Cotton/Cotton Denim'],
    ['an empty list', []],
    [
      'four items',
      [
        { id: 'Cotton/Cotton Denim', score: 40 },
        { id: 'Cotton/Cotton Twill', score: 30 },
        { id: 'Cotton/Cotton Jersey', score: 20 },
        { id: 'Cotton/Cotton Gauze', score: 10 },
      ],
    ],
    ['an item that is not an object', ['Cotton/Cotton Denim']],
    ['an item without an id', [{ score: 50 }]],
    ['an id that is not text', [{ id: 5, score: 50 }]],
  ])('rejects items that are %s', (_name, items) => {
    expect(normalizeScanSubclasses({ ...copy(), items }, 'Cotton')).toBeUndefined();
  });

  it('rejects an id that is not in the taxonomy', () => {
    for (const id of ['Cotton/Cotton Velvet', 'Cotton Denim', 'cotton/cotton denim', '', 'Hemp/Hemp Canvas']) {
      expect(normalizeScanSubclasses(withItems([{ id, score: 50 }]), 'Cotton')).toBeUndefined();
    }
  });

  it('rejects a real subclass of a different fabric (an incorrect mapping)', () => {
    expect(
      normalizeScanSubclasses(withItems([{ id: 'Wool/Wool Tweed', score: 50 }]), 'Cotton'),
    ).toBeUndefined();
    expect(
      normalizeScanSubclasses(
        withItems([
          { id: 'Cotton/Cotton Denim', score: 50 },
          { id: 'Wool/Wool Tweed', score: 30 },
        ]),
        'Cotton',
      ),
    ).toBeUndefined();
  });

  it('rejects the same subclass twice', () => {
    expect(
      normalizeScanSubclasses(
        withItems([
          { id: 'Cotton/Cotton Denim', score: 50 },
          { id: 'Cotton/Cotton Denim', score: 40 },
        ]),
        'Cotton',
      ),
    ).toBeUndefined();
  });

  it.each([
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['negative', -1],
    ['over 100', 101],
    ['text', '50'],
    ['missing', undefined],
    ['null', null],
  ])('rejects a score that is %s', (_name, score) => {
    expect(normalizeScanSubclasses(withItems([{ id: 'Cotton/Cotton Denim', score }]), 'Cotton')).toBeUndefined();
  });

  it('rejects scores that are not ordered best first', () => {
    expect(
      normalizeScanSubclasses(
        withItems([
          { id: 'Cotton/Cotton Denim', score: 20 },
          { id: 'Cotton/Cotton Twill', score: 60 },
        ]),
        'Cotton',
      ),
    ).toBeUndefined();
  });

  it('rejects scores that add up to well over 100', () => {
    expect(
      normalizeScanSubclasses(
        withItems([
          { id: 'Cotton/Cotton Denim', score: 90 },
          { id: 'Cotton/Cotton Twill', score: 80 },
        ]),
        'Cotton',
      ),
    ).toBeUndefined();
  });
});

describe('buildScanSubclasses (saved shape from a Phase 1 summary)', () => {
  it('saves the top 3 subclasses of the selected fabric with their within-fabric and joint scores', () => {
    const summary = summarizeSubclassScores(
      dist({
        'Cotton/Cotton Denim': 0.35,
        'Cotton/Cotton Twill': 0.2,
        'Cotton/Cotton Jersey': 0.05,
        'Cotton/Cotton Gauze': 0.02,
        'Wool/Wool Tweed': 0.25,
        'Silk/Satin Silk': 0.13,
      }),
    );
    const saved = buildScanSubclasses(summary, 'candidate-model-1');
    expect(saved).toEqual({
      taxonomyId: SUB37_TAXONOMY_ID,
      modelVersion: 'candidate-model-1',
      parent: 'Cotton',
      items: [
        { id: 'Cotton/Cotton Denim', name: 'Cotton Denim', score: 56, jointPercent: 35 },
        { id: 'Cotton/Cotton Twill', name: 'Cotton Twill', score: 32, jointPercent: 20 },
        { id: 'Cotton/Cotton Jersey', name: 'Cotton Jersey', score: 8, jointPercent: 5 },
      ],
    });
    expect(normalizeScanSubclasses(saved, 'Cotton')).toEqual(saved);
  });

  it('persists hierarchicalDisagreement when the globally top-1 subclass belongs to another parent', () => {
    const summary = summarizeSubclassScores(
      dist({
        'Cotton/Cotton Corduroy': 0.16,
        'Cotton/Cotton Denim': 0.16,
        'Cotton/Cotton Flannel': 0.16,
        'Cotton/Cotton Gauze': 0.16,
        'Cotton/Cotton Jersey': 0.16,
        'Rayon/Viscose Rayon': 0.2,
      }),
    );
    const saved = buildScanSubclasses(summary, 'candidate-model-1');
    expect(saved?.hierarchicalDisagreement).toBe(true);
    expect(normalizeScanSubclasses(saved, 'Cotton')).toEqual(saved);
  });

  it('rejects invalid jointPercent or non-boolean hierarchicalDisagreement payloads', () => {
    const base = {
      taxonomyId: SUB37_TAXONOMY_ID,
      modelVersion: 'candidate-model-1',
      parent: 'Cotton',
      items: [{ id: 'Cotton/Cotton Denim', name: 'Cotton Denim', score: 60, jointPercent: 48 }],
    };
    expect(normalizeScanSubclasses(base, 'Cotton')?.items[0].jointPercent).toBe(48);
    expect(
      normalizeScanSubclasses({ ...base, items: [{ ...base.items[0], jointPercent: 90 }] }, 'Cotton'),
    ).toBeUndefined();
    expect(
      normalizeScanSubclasses({ ...base, items: [{ ...base.items[0], jointPercent: -1 }] }, 'Cotton'),
    ).toBeUndefined();
    expect(
      normalizeScanSubclasses({ ...base, hierarchicalDisagreement: 'yes' }, 'Cotton'),
    ).toBeUndefined();
  });

  it('survives a JSON round trip and still validates', () => {
    const summary = summarizeSubclassScores(dist({ 'Wool/Wool Tweed': 0.6, 'Wool/Wool Felt': 0.4 }));
    const saved = buildScanSubclasses(summary, 'm1');
    expect(normalizeScanSubclasses(JSON.parse(JSON.stringify(saved)), 'Wool')).toEqual(saved);
  });

  it('saves nothing when there is no subclass to save or no model version', () => {
    const summary = summarizeSubclassScores(dist({ 'Cotton/Cotton Denim': 1 }));
    expect(buildScanSubclasses({ ...summary, subclasses: [] }, 'm1')).toBeUndefined();
    expect(buildScanSubclasses(summary, '')).toBeUndefined();
    expect(buildScanSubclasses(summary, '   ')).toBeUndefined();
  });

  it('never saves more than 3 subclasses', () => {
    const summary = summarizeSubclassScores(
      dist({ 'Cotton/Cotton Denim': 0.3, 'Cotton/Cotton Twill': 0.2, 'Cotton/Cotton Jersey': 0.2, 'Cotton/Cotton Gauze': 0.3 }),
      undefined,
      { subclassLimit: 8 },
    );
    expect(summary.subclasses).toHaveLength(4);
    expect(buildScanSubclasses(summary, 'm1')?.items).toHaveLength(3);
  });

  it('keeps main-fabric results untouched: it never changes the summary it is given', () => {
    const summary = summarizeSubclassScores(dist({ 'Leather/Leatherette': 0.7, 'Cotton/Cotton Denim': 0.3 }));
    const before = JSON.stringify(summary);
    buildScanSubclasses(summary, 'm1');
    expect(JSON.stringify(summary)).toBe(before);
  });
});

describe('withValidSubclasses', () => {
  const OLD_SCAN = { id: 's1', dominantFabric: 'Cotton', compositions: [{ material: 'Cotton', percentage: 100 }] };

  it('returns an old scan without subclasses as the very same object', () => {
    expect(withValidSubclasses(OLD_SCAN)).toBe(OLD_SCAN);
  });

  it('keeps valid subclasses and every other field', () => {
    const scan = { ...OLD_SCAN, subclasses: VALID };
    const result = withValidSubclasses(scan);
    expect(result).toEqual(scan);
    expect(result.dominantFabric).toBe('Cotton');
    expect(result.compositions).toEqual(OLD_SCAN.compositions);
  });

  it('removes invalid subclasses and keeps the rest of the scan', () => {
    const scan = { ...OLD_SCAN, subclasses: { ...VALID, taxonomyId: 'other' } };
    const result = withValidSubclasses(scan);
    expect('subclasses' in result).toBe(false);
    expect(result).toEqual(OLD_SCAN);
  });

  it('removes subclasses that do not match the scan fabric', () => {
    const scan = { ...OLD_SCAN, dominantFabric: 'Wool', subclasses: VALID };
    expect('subclasses' in withValidSubclasses(scan)).toBe(false);
  });

  it('removes subclasses when the scan fabric is missing or unreadable', () => {
    expect('subclasses' in withValidSubclasses({ id: 's', subclasses: VALID })).toBe(false);
    expect('subclasses' in withValidSubclasses({ id: 's', dominantFabric: 'Hemp', subclasses: VALID })).toBe(false);
    expect('subclasses' in withValidSubclasses({ id: 's', dominantFabric: 5, subclasses: VALID })).toBe(false);
  });

  it('treats a subclasses key that is undefined or null as no data', () => {
    expect('subclasses' in withValidSubclasses({ ...OLD_SCAN, subclasses: undefined })).toBe(false);
    expect('subclasses' in withValidSubclasses({ ...OLD_SCAN, subclasses: null })).toBe(false);
  });

  it('does not change the object it was given', () => {
    const scan = { ...OLD_SCAN, subclasses: { ...VALID, taxonomyId: 'other' } };
    withValidSubclasses(scan);
    expect(scan.subclasses.taxonomyId).toBe('other');
  });
});
