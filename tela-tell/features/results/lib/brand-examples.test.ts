import catalog from '@/data/fabrics/brand-examples-catalog.json';
import { buildBrandExamplesIndex } from '@/features/results/lib/brand-examples';

const expected = {
  Cotton: ['Bench', 'Penshoppe', 'UNIQLO', 'H&M'],
  Polyester: ['Bench', 'Penshoppe', 'UNIQLO', 'H&M', 'Nike'],
  Nylon: ['Penshoppe', 'UNIQLO'],
  Spandex: ['Bench', 'Penshoppe', 'UNIQLO', 'H&M'],
  Silk: ['H&M', 'Mango'],
  Rayon: ['Penshoppe', 'UNIQLO', 'H&M'],
  Linen: ['UNIQLO', 'H&M'],
  Wool: ['UNIQLO', 'H&M'],
  Acrylic: ['Bench', 'UNIQLO', 'H&M'],
  Abaca: ['Kultura'],
};

it('bundles only the documented Philippine brand names in the approved order', () => {
  const index = buildBrandExamplesIndex(catalog);

  expect(Object.fromEntries(index)).toEqual(expected);
  expect(index.has('Leather')).toBe(false);
  expect(index.has('Suede')).toBe(false);
});

it('keeps removed evidence out of the shown brands', () => {
  const removedIds = catalog.removedEvidenceRecords.map((row) => row.id);
  expect(removedIds).toEqual(['C03']);
  expect(catalog.evidenceRecords.some((row) => removedIds.includes(row.id))).toBe(false);
  expect(buildBrandExamplesIndex(catalog).get('Cotton')).not.toContain('OXGN');
});

it('records a confirmed recheck and its method on all 30 shown evidence records', () => {
  expect(catalog.evidenceRecords).toHaveLength(30);
  for (const row of catalog.evidenceRecords) {
    expect(row.recheck.result).toBe('CONFIRMED');
    expect(row.recheck.method).toMatch(/^(automated read|manual browser check)/);
  }
  expect(catalog.status).toBe('RESEARCH_FINAL_GROUP_APPROVAL_REQUIRED');
});

it.each([undefined, {}, { ...catalog, lookupMode: 'SUBCLASS' }, { ...catalog, evidenceRecords: null }])(
  'returns no brands from an invalid catalog',
  (data) => {
    expect(buildBrandExamplesIndex(data).size).toBe(0);
  },
);

it('ignores invalid, cross-category, candidate, and held evidence without changing the remaining order', () => {
  const index = buildBrandExamplesIndex({
    ...catalog,
    brandNamesByMainClass: { Cotton: ['Zara', 'UNIQLO', 'Bench', 'Nike', 'Penshoppe', 'H&M', 'H&M'] },
    evidenceRecords: catalog.evidenceRecords
      .map((row) => ({
        ...row,
        productClaim: row.id === 'C02' ? '' : row.productClaim,
        sourceUrl: row.id === 'C04' ? 'https://www.uniqlo.com' : row.sourceUrl,
      }))
      .concat({ ...catalog.evidenceRecords[0], id: 'candidate', brand: 'Zara' }),
    safetyHoldRecords: [...catalog.safetyHoldRecords, { mainClass: 'Cotton', brand: 'Bench' }],
  });
  expect(index.get('Cotton')).toEqual(['H&M']);
  expect(index.has('Polyester')).toBe(false);
});

it('does not show entries with provisional or revoked evidence', () => {
  const index = buildBrandExamplesIndex({
    ...catalog,
    evidenceRecords: catalog.evidenceRecords.map((row) => ({
      ...row,
      ...(row.id === 'C02' && { status: 'revoked' }),
      ...(row.id === 'C04' && { verification: 'provisional' }),
    })),
  });
  expect(index.get('Cotton')).toEqual(['Bench', 'H&M']);
});

it('caps the list at five entries even when catalog data lists more', () => {
  const index = buildBrandExamplesIndex({
    ...catalog,
    brandNamesByMainClass: { Cotton: [...expected.Cotton, 'Test brand', 'Extra brand'] },
    evidenceRecords: [
      ...catalog.evidenceRecords,
      { ...catalog.evidenceRecords[0], id: 'test', brand: 'Test brand' },
      { ...catalog.evidenceRecords[0], id: 'extra', brand: 'Extra brand' },
    ],
  });
  expect(index.get('Cotton')).toEqual([...expected.Cotton, 'Test brand']);
});
