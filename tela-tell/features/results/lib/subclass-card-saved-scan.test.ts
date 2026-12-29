/**
 * @jest-environment node
 */
import BetterSqlite3 from 'better-sqlite3';

import { SUPPORTED_FABRICS } from '@/data/fabrics/fabrics';
import type { ScanResult } from '@/data/scans/mock-data';
import { SCHEMA_SQL } from '@/db/schema';
import { getScanById, saveScan } from '@/db/scans';
import { buildSubclassCardModel } from '@/features/results/lib/subclass-card-model';
import { buildScanProfile } from '@/features/scan/lib/build-scan-profile';
import { interpretModelOutput } from '@/features/scan/lib/ml/interpret-output';
import { SUBCLASS_UI, type ModelPlan } from '@/features/scan/lib/ml/model-config';
import { findSubclass, SUB37_TAXONOMY } from '@/features/scan/lib/ml/taxonomy';

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: null,
  deleteAsync: jest.fn().mockResolvedValue(undefined),
}));

let mockDb: InstanceType<typeof BetterSqlite3>;

jest.mock('@/db/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createBetterSqliteAdapter } = require('@/db/testing/better-sqlite-adapter');
  return {
    getDatabase: async () => createBetterSqliteAdapter(mockDb),
    isDatabaseAvailable: () => true,
  };
});

const PLAN: ModelPlan = { mode: 'sub37', version: 'sub37-test-1', loadAsset: () => 1 };
const ON = { enabled: true, approvedModelVersion: 'sub37-test-1' };

function scores(weights: Record<string, number>): number[] {
  const out = new Array<number>(SUB37_TAXONOMY.subclasses.length).fill(0);
  for (const [id, weight] of Object.entries(weights)) {
    const entry = findSubclass(id);
    if (!entry) {
      throw new Error(`unknown subclass ${id}`);
    }
    out[entry.index] = weight;
  }
  return out;
}

// What a scan from a (mocked) 37-output model would look like once it is saved.
function scanFromModel(id: string, weights: Record<string, number>): ScanResult {
  const modelScores = scores(weights);
  const { compositions, subclasses } = interpretModelOutput({ scores: modelScores, scoreSets: [modelScores], plan: PLAN });
  const dominantFabric = compositions[0].material;
  const { profile, recommendations } = buildScanProfile(
    dominantFabric as (typeof SUPPORTED_FABRICS)[number],
    dominantFabric,
    compositions,
  );
  return {
    id,
    dominantFabric,
    compositions,
    confidence: compositions[0].percentage,
    scannedAt: '12:00 PM',
    scannedAtDate: '2026-10-01',
    mislabeling: { detected: false, title: '', message: '' },
    profile,
    recommendations,
    ...(subclasses ? { subclasses } : {}),
  };
}

beforeEach(() => {
  mockDb = new BetterSqlite3(':memory:');
  mockDb.exec(SCHEMA_SQL);
});

afterEach(() => {
  mockDb.close();
});

describe('saved scans and the subclass card', () => {
  it('shows the saved top 3 subclasses after a scan is saved and opened again, when the card is allowed', async () => {
    await saveScan(
      scanFromModel('cotton_1', { 'Cotton/Cotton Denim': 0.48, 'Cotton/Cotton Twill': 0.24, 'Cotton/Cotton Jersey': 0.08, 'Wool/Wool Tweed': 0.2 }),
      { imageUri: null },
    );
    const loaded = await getScanById('cotton_1');
    const card = buildSubclassCardModel({
      ...ON,
      dominantFabric: loaded!.dominantFabric,
      subclasses: loaded!.subclasses,
      isUnsure: false,
    });
    expect(card?.parent).toBe('Cotton');
    expect(card?.usesJointScores).toBe(true);
    expect(card?.rows.map((row) => [row.name, row.percent])).toEqual([
      ['Cotton Denim', 48],
      ['Cotton Twill', 24],
      ['Cotton Jersey', 8],
    ]);
  });

  it('prevents +40 pp conditional inflation on a 60% Cotton / 40% Wool scan', async () => {
    await saveScan(
      scanFromModel('cotton_60', { 'Cotton/Cotton Denim': 0.6, 'Wool/Wool Tweed': 0.4 }),
      { imageUri: null },
    );
    const loaded = await getScanById('cotton_60');
    const card = buildSubclassCardModel({
      ...ON,
      dominantFabric: loaded!.dominantFabric,
      subclasses: loaded!.subclasses,
      isUnsure: false,
    });
    expect(loaded?.confidence).toBe(60);
    expect(card?.rows).toEqual([
      { id: 'Cotton/Cotton Denim', name: 'Cotton Denim', percent: 60, flag: null },
    ]);
  });

  it('persists hierarchicalDisagreement and hides the subclass card on an 80% Cotton / 20% Rayon split', async () => {
    await saveScan(
      scanFromModel('disagree_1', {
        'Cotton/Cotton Corduroy': 0.16,
        'Cotton/Cotton Denim': 0.16,
        'Cotton/Cotton Flannel': 0.16,
        'Cotton/Cotton Gauze': 0.16,
        'Cotton/Cotton Jersey': 0.16,
        'Rayon/Viscose Rayon': 0.2,
      }),
      { imageUri: null },
    );
    const loaded = await getScanById('disagree_1');
    expect(loaded?.subclasses?.hierarchicalDisagreement).toBe(true);
    const card = buildSubclassCardModel({
      ...ON,
      dominantFabric: loaded!.dominantFabric,
      subclasses: loaded!.subclasses,
      isUnsure: false,
    });
    expect(card).toBeNull();
  });

  it('keeps the saved main-fabric result to the 12 main classes', async () => {
    await saveScan(scanFromModel('cotton_2', { 'Cotton/Cotton Denim': 0.7, 'Wool/Wool Tweed': 0.3 }), { imageUri: null });
    const loaded = await getScanById('cotton_2');
    for (const item of loaded!.compositions) {
      expect(SUPPORTED_FABRICS).toContain(item.material);
    }
    expect(SUPPORTED_FABRICS).toContain(loaded!.dominantFabric);
  });

  it('shows nothing with the shipped switches, even for a scan that holds subclass data', async () => {
    await saveScan(scanFromModel('cotton_3', { 'Cotton/Cotton Denim': 1 }), { imageUri: null });
    const loaded = await getScanById('cotton_3');
    expect(loaded?.subclasses).toBeDefined();
    expect(
      buildSubclassCardModel({
        ...SUBCLASS_UI,
        dominantFabric: loaded!.dominantFabric,
        subclasses: loaded!.subclasses,
        isUnsure: false,
      }),
    ).toBeNull();
  });

  it('shows nothing for an old scan saved without subclass data', async () => {
    const old = scanFromModel('old_1', { 'Cotton/Cotton Denim': 1 });
    delete old.subclasses;
    await saveScan(old, { imageUri: null });
    const loaded = await getScanById('old_1');
    expect('subclasses' in loaded!).toBe(false);
    expect(
      buildSubclassCardModel({ ...ON, dominantFabric: loaded!.dominantFabric, subclasses: loaded!.subclasses, isUnsure: false }),
    ).toBeNull();
  });

  it('shows nothing for a scan made by a different model version', async () => {
    await saveScan(scanFromModel('cotton_4', { 'Cotton/Cotton Denim': 1 }), { imageUri: null });
    const loaded = await getScanById('cotton_4');
    expect(
      buildSubclassCardModel({
        enabled: true,
        approvedModelVersion: 'sub37-some-other-version',
        dominantFabric: loaded!.dominantFabric,
        subclasses: loaded!.subclasses,
        isUnsure: false,
      }),
    ).toBeNull();
  });

  it('classifies a saved Leatherette scan as Synthetic instead of showing natural animal-leather information', async () => {
    await saveScan(scanFromModel('leather_1', { 'Leather/Leatherette': 0.9, 'Cotton/Cotton Denim': 0.1 }), { imageUri: null });
    const loaded = await getScanById('leather_1');
    expect(loaded?.dominantFabric).toBe('Leather');
    const card = buildSubclassCardModel({ ...ON, dominantFabric: loaded!.dominantFabric, subclasses: loaded!.subclasses, isUnsure: false });
    expect(card?.adviceWithheld).toBe(false);
    expect(card?.rows[0].flag).toBe('synthetic');
    expect(card?.rows[0].percent).toBeNull();
    expect(card?.singleType).toBe(true);
    expect(card?.safety).toBe('none');
    expect(card?.syntheticMaterial?.label).toBe('Leatherette');
  });
});
