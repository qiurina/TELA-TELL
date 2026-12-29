/**
 * @jest-environment node
 */
import BetterSqlite3 from 'better-sqlite3';

import type { ScanCaptureMeta, ScanResult, ScanSubclasses } from '@/data/scans/mock-data';
import { SCHEMA_SQL } from '@/db/schema';
import { getFavoriteScansPage, getRecentScans, getScanStats, getScansPage, saveScan } from '@/db/scans';
import { resolveResultAdviceGate } from '@/features/results/lib/result-advice-gate';
import { buildScanProfile } from '@/features/scan/lib/build-scan-profile';
import { SUB37_TAXONOMY_ID } from '@/features/scan/lib/scan-subclasses';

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

// The only setting changed from the real ones: the subclass card switch.
let mockSubclassUi: { enabled: boolean; approvedModelVersion: string | null } = {
  enabled: false,
  approvedModelVersion: null,
};
jest.mock('@/features/scan/lib/ml/model-config', () => {
  const mocked = { ...jest.requireActual('@/features/scan/lib/ml/model-config') };
  Object.defineProperty(mocked, 'SUBCLASS_UI', { get: () => mockSubclassUi, enumerable: true });
  return mocked;
});

const VERSION = 'sub37-test-1';
const CREATED_AT = '2026-10-01T12:00:00.000Z';

function turnOn() {
  mockSubclassUi = { enabled: true, approvedModelVersion: VERSION };
}

function subclasses(parent: string, ids: string[], modelVersion = VERSION): ScanSubclasses {
  return {
    taxonomyId: SUB37_TAXONOMY_ID,
    modelVersion,
    parent,
    items: ids.map((id, index) => ({ id, name: id.split('/')[1], score: ([[100], [60, 40], [50, 30, 20]][ids.length - 1] ?? [])[index] })),
  } as ScanSubclasses;
}

function buildScan(id: string, parent: string, ids: string[] | null, overrides: Partial<ScanResult> = {}): ScanResult {
  const compositions = [
    { material: parent, percentage: 90 },
    { material: 'Cotton', percentage: 10 },
  ];
  const { profile, recommendations } = buildScanProfile(parent as never, parent, compositions);
  return {
    id,
    dominantFabric: parent,
    compositions,
    confidence: 90,
    scannedAt: '12:00 PM',
    scannedAtDate: '2026-10-01',
    mislabeling: { detected: false, title: '', message: '' },
    profile,
    recommendations,
    ...(ids ? { subclasses: subclasses(parent, ids) } : {}),
    ...overrides,
  };
}

async function save(scan: ScanResult) {
  await saveScan(scan, { imageUri: null, createdAt: CREATED_AT });
}

async function preview(id: string) {
  const page = await getScansPage();
  const found = page.items.find((item) => item.id === id);
  if (!found) {
    throw new Error(`no preview for ${id}`);
  }
  return found;
}

beforeEach(() => {
  mockDb = new BetterSqlite3(':memory:');
  mockDb.exec(SCHEMA_SQL);
  mockSubclassUi = { enabled: false, approvedModelVersion: null };
});

afterEach(() => {
  mockDb.close();
});

describe('History and Home with every switch off (the shipped state)', () => {
  it('shows exactly what it always showed, even for a scan holding disputed subclass data', async () => {
    await save(buildScan('with_data', 'Leather', ['Leather/Leatherette'], { sellerLabel: 'Leather' }));
    await save(buildScan('without_data', 'Leather', null, { sellerLabel: 'Leather' }));
    const withData = await preview('with_data');
    const withoutData = await preview('without_data');
    expect({ ...withData, id: 'x' }).toEqual({ ...withoutData, id: 'x' });
    expect(withData.fiberBadgeKind).toBe('not_synthetic');
    expect(withData.labelStatus).toBe('match');
    expect('materialSafety' in withData).toBe(false);
  });
});

describe('History and Home with the subclass switch on (test only)', () => {
  it.each([
    ['Leather', 'Leather/Leatherette'],
    ['Silk', 'Silk/Synthetic Silk Velvet'],
    ['Suede', 'Suede/Suede Gamusa'],
  ])('classifies %s as synthetic based on its top subclass (%s)', async (parent, id) => {
    turnOn();
    await save(buildScan('s1', parent, [id], { sellerLabel: parent }));
    const result = await preview('s1');
    expect(result.materialSafety).toBeUndefined();
    expect(result.fiberBadgeKind).toBe('likely');
    expect((await getScanStats()).synthetic).toBe(1);
  });

  it.each([
    ['Silk', 'Silk/Charmeuse Silk'],
    ['Silk', 'Silk/Satin Silk'],
    ['Wool', 'Wool/Wool Felt'],
  ])('keeps %s non-blocking in history for look-alike %s', async (parent, id) => {
    turnOn();
    await save(buildScan('s2', parent, [id], { sellerLabel: parent }));
    const result = await preview('s2');
    expect(result.materialSafety).toBeUndefined();
    expect(result.fiberBadgeKind).toBe('not_synthetic');
    expect(result.labelStatus).toBe('match');
  });

  it('does not falsely flag a synthetic seller label as mismatched on a synthetic subclass', async () => {
    turnOn();
    await save(buildScan('synth_compat', 'Silk', ['Silk/Synthetic Silk Velvet'], { sellerLabel: '100% Polyester' }));
    await save(buildScan('plain_mismatch', 'Silk', null, { sellerLabel: '100% Polyester' }));
    expect((await preview('plain_mismatch')).labelStatus).toBe('mismatch');
    const flagged = await preview('synth_compat');
    expect(flagged.labelStatus).toBe('weak');
    expect(flagged.mislabeling).toBe(false);
    expect((await getScanStats()).mislabeled).toBe(1);
  });

  it('flags caution when a synthetic subclass appears second behind a natural top subclass', async () => {
    turnOn();
    await save(buildScan('second', 'Silk', ['Silk/Jacquard Silk', 'Silk/Synthetic Silk Velvet']));
    await save(buildScan('third', 'Silk', ['Silk/Jacquard Silk', 'Silk/Mikado Silk', 'Silk/Synthetic Silk Velvet']));
    expect((await preview('second')).materialSafety).toBe('caution');
    expect((await preview('third')).materialSafety).toBe('caution');
  });

  it('leaves ordinary scans, old scans and unflagged subclasses exactly as before', async () => {
    await save(buildScan('plain', 'Cotton', null, { sellerLabel: 'Cotton' }));
    await save(buildScan('ordinary', 'Cotton', ['Cotton/Cotton Denim'], { sellerLabel: 'Cotton' }));
    await save(buildScan('silk_ok', 'Silk', ['Silk/Jacquard Silk', 'Silk/Mikado Silk']));
    const before = [await preview('plain'), await preview('ordinary'), await preview('silk_ok')];
    turnOn();
    const after = [await preview('plain'), await preview('ordinary'), await preview('silk_ok')];
    expect(after).toEqual(before);
    for (const item of after) {
      expect('materialSafety' in item).toBe(false);
    }
    expect(after[1].fiberBadgeKind).toBe('not_synthetic');
    expect(after[1].labelStatus).toBe('match');
  });

  it('withholds summary pills and marks "unclear" for unapproved model versions, invalid/unknown subclasses, and stripped sub37 records', async () => {
    turnOn();
    const sub37Capture: ScanCaptureMeta = {
      captureType: 'live_camera',
      modelVersion: VERSION,
      burstCount: 3,
      inferenceMs: 20,
      totalMs: 40,
      sharpness: 350,
      sharpnessCheck: 'passed',
    };

    // 1. Unapproved sub37 model version
    await save(
      buildScan('other_version', 'Leather', null, {
        sellerLabel: 'Leather',
        subclasses: subclasses('Leather', ['Leather/Leatherette'], 'sub37-other'),
      }),
    );

    // 2. Approved sub37 scan with missing/stripped subclasses (e.g., stripped by withValidSubclasses on save)
    await save(
      buildScan('stripped_sub37', 'Cotton', null, {
        sellerLabel: 'Cotton',
        capture: sub37Capture,
        subclasses: {
          taxonomyId: SUB37_TAXONOMY_ID,
          modelVersion: VERSION,
          parent: 'Cotton',
          items: [{ id: 'Cotton/Unknown Weave', name: 'Unknown Weave', score: 100 }],
        } as ScanSubclasses,
      }),
    );

    // 3. Direct corrupted SQLite rows (malformed object, unknown subclass, unsupported subclass,
    //    wrong taxonomy, mismatched parent, plain-text scalar)
    const rawCorrupted: [string, string, unknown][] = [
      ['bad_object', 'Leather', { nope: true }],
      ['unknown_subclass', 'Cotton', { taxonomyId: SUB37_TAXONOMY_ID, modelVersion: VERSION, parent: 'Cotton', items: [{ id: 'Cotton/Unknown Weave', name: 'Unknown Weave', score: 100 }] }],
      ['unsupported_subclass', 'Cotton', { taxonomyId: SUB37_TAXONOMY_ID, modelVersion: VERSION, parent: 'Cotton', items: [{ id: 'Hemp/Hemp Canvas', name: 'Hemp Canvas', score: 100 }] }],
      ['bad_taxonomy', 'Cotton', { taxonomyId: 'sub99-00000000', modelVersion: VERSION, parent: 'Cotton', items: [{ id: 'Cotton/Cotton Denim', name: 'Cotton Denim', score: 100 }] }],
      ['mismatched_parent', 'Cotton', { taxonomyId: SUB37_TAXONOMY_ID, modelVersion: VERSION, parent: 'Wool', items: [{ id: 'Wool/Wool Tweed', name: 'Wool Tweed', score: 100 }] }],
      ['scalar_text', 'Cotton', 'Cotton Denim'],
    ];

    for (const [id, parent, badSubclasses] of rawCorrupted) {
      const base = buildScan(id, parent, null, { sellerLabel: parent, capture: sub37Capture });
      await save(base);
      mockDb
        .prepare('UPDATE tblScan SET resultJson = ? WHERE scan_ID = ?')
        .run(JSON.stringify({ ...base, subclasses: badSubclasses }), id);
    }

    const allCorruptedIds = ['other_version', 'stripped_sub37', ...rawCorrupted.map(([id]) => id)];
    for (const id of allCorruptedIds) {
      const item = await preview(id);
      expect(item.materialSafety).toBe('unclear');
      expect(item.fiberBadgeKind).toBeNull();
      expect(item.labelStatus).toBeUndefined();
      expect(item.mislabeling).toBe(false);
    }

    // Home recent list and stats agree
    const recent = await getRecentScans(20);
    for (const id of allCorruptedIds) {
      const card = recent.find((entry) => entry.id === id);
      expect(card?.materialSafety).toBe('unclear');
      expect(card?.fiberBadgeKind).toBeNull();
      expect(card?.labelStatus).toBeUndefined();
    }
    expect(await getScanStats()).toEqual({ total: allCorruptedIds.length, mislabeled: 0, synthetic: 0 });
  });

  it('preserves valid legacy12 scans with capture metadata and valid confirmed sub37 scans in both modes', async () => {
    const legacyCapture: ScanCaptureMeta = {
      captureType: 'live_camera',
      modelVersion: 'efficientnet-lite0-grayscale-6a47bf37',
      burstCount: 3,
      inferenceMs: 15,
      totalMs: 30,
      sharpness: 300,
      sharpnessCheck: 'passed',
    };
    const sub37Capture: ScanCaptureMeta = {
      ...legacyCapture,
      modelVersion: VERSION,
    };

    const legacyScan = buildScan('legacy_valid', 'Cotton', null, {
      sellerLabel: 'Cotton',
      capture: legacyCapture,
    });
    const sub37Cotton = buildScan('sub37_cotton', 'Cotton', ['Cotton/Cotton Denim', 'Cotton/Cotton Twill'], {
      sellerLabel: 'Cotton',
      capture: sub37Capture,
    });
    const sub37Rayon = buildScan('sub37_rayon', 'Rayon', ['Rayon/Viscose Rayon'], {
      sellerLabel: 'Rayon',
      capture: sub37Capture,
    });
    const sub37Poly = buildScan('sub37_poly', 'Polyester', ['Polyester/Polyester Chiffon'], {
      sellerLabel: '100% Silk',
      capture: sub37Capture,
    });

    await saveScan(legacyScan, { imageUri: null, createdAt: CREATED_AT, isFavorite: true });
    await saveScan(sub37Cotton, { imageUri: null, createdAt: CREATED_AT, isFavorite: true });
    await saveScan(sub37Rayon, { imageUri: null, createdAt: CREATED_AT });
    await saveScan(sub37Poly, { imageUri: null, createdAt: CREATED_AT });

    for (const enabled of [false, true]) {
      mockSubclassUi = enabled
        ? { enabled: true, approvedModelVersion: VERSION }
        : { enabled: false, approvedModelVersion: null };

      for (const scan of [legacyScan, sub37Cotton, sub37Rayon, sub37Poly]) {
        expect(resolveResultAdviceGate(scan, mockSubclassUi)).toEqual({ allowed: true });
        const item = await preview(scan.id);
        expect('materialSafety' in item).toBe(false);
      }

      expect((await preview('legacy_valid')).fiberBadgeKind).toBe('not_synthetic');
      expect((await preview('legacy_valid')).labelStatus).toBe('match');
      expect((await preview('sub37_cotton')).fiberBadgeKind).toBe('not_synthetic');
      expect((await preview('sub37_cotton')).labelStatus).toBe('match');
      expect((await preview('sub37_rayon')).fiberBadgeKind).toBe('not_synthetic');
      expect((await preview('sub37_poly')).fiberBadgeKind).toBe('likely');
      expect((await preview('sub37_poly')).labelStatus).toBe('mismatch');

      const favs = await getFavoriteScansPage();
      expect(favs.items.map((item) => item.id).sort()).toEqual(['legacy_valid', 'sub37_cotton']);
      expect(await getScanStats()).toEqual({ total: 4, mislabeled: 1, synthetic: 1 });
    }
  });

  it('strips reassuring label/fiber pills for unsupported dominant fabrics in both modes', async () => {
    const unsupported = buildScan('unsupported_1', 'Cotton', null, {
      dominantFabric: 'Cashmere',
      compositions: [{ material: 'Cashmere', percentage: 90 }],
      sellerLabel: 'Cashmere',
    });
    await save(unsupported);

    for (const enabled of [false, true]) {
      mockSubclassUi = enabled
        ? { enabled: true, approvedModelVersion: VERSION }
        : { enabled: false, approvedModelVersion: null };

      expect(resolveResultAdviceGate(unsupported, mockSubclassUi)).toEqual(
        expect.objectContaining({ allowed: false, reason: 'unsupported' }),
      );
      const item = await preview('unsupported_1');
      expect(item.fiberBadgeKind).toBeNull();
      expect(item.labelStatus).toBeUndefined();
      expect(item.mislabeling).toBe(false);
    }
  });

  it('keeps the existing unsure card for an unsure scan', async () => {
    turnOn();
    await save(
      buildScan('unsure', 'Leather', ['Leather/Leatherette'], {
        compositions: [
          { material: 'Leather', percentage: 40 },
          { material: 'Suede', percentage: 35 },
        ],
        confidence: 40,
      }),
    );
    const item = await preview('unsure');
    expect(item.unsure).toBe(true);
    expect('materialSafety' in item).toBe(false);
  });

  it('applies on the Home list and in the counts too', async () => {
    turnOn();
    await save(buildScan('home', 'Leather', ['Leather/Leatherette']));
    const [recent] = await getRecentScans(5);
    expect(recent.materialSafety).toBeUndefined();
    expect(recent.fiberBadgeKind).toBe('likely');
    expect((await getScanStats()).synthetic).toBe(1);
  });
});
