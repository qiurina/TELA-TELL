/**
 * @jest-environment node
 */
import BetterSqlite3 from 'better-sqlite3';

import { SUPPORTED_FABRICS } from '@/data/fabrics/fabrics';
import type { ScanResult, ScanSubclasses } from '@/data/scans/mock-data';
import { SCHEMA_SQL } from '@/db/schema';
import {
  deleteScan,
  getAllScansForExport,
  getRecentScans,
  getScanById,
  getScanStats,
  getScansPage,
  restoreScans,
  saveScan,
  setScanFavorite,
  updateScanSellerLabel,
  updateScanTesterFields,
} from '@/db/scans';
import { buildScanProfile } from '@/features/scan/lib/build-scan-profile';
import { refreshStoredScan } from '@/features/scan/lib/refresh-stored-scan';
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

const CREATED_AT = '2026-10-01T12:00:00.000Z';

const SUBCLASSES: ScanSubclasses = {
  taxonomyId: SUB37_TAXONOMY_ID,
  modelVersion: 'candidate-model-1',
  parent: 'Cotton',
  items: [
    { id: 'Cotton/Cotton Denim', name: 'Cotton Denim', score: 60 },
    { id: 'Cotton/Cotton Twill', name: 'Cotton Twill', score: 25 },
    { id: 'Cotton/Cotton Jersey', name: 'Cotton Jersey', score: 15 },
  ],
};

function buildScan(id: string, overrides: Partial<ScanResult> = {}): ScanResult {
  const compositions = [
    { material: 'Cotton', percentage: 88 },
    { material: 'Linen', percentage: 12 },
  ];
  const { profile, recommendations } = buildScanProfile('Cotton', 'Cotton', compositions);
  return {
    id,
    dominantFabric: 'Cotton',
    compositions,
    confidence: 88,
    scannedAt: '12:00 PM',
    scannedAtDate: '2026-10-01',
    mislabeling: { detected: false, title: '', message: '' },
    profile,
    recommendations,
    ...overrides,
  };
}

function storedJson(id: string): Record<string, unknown> {
  const row = mockDb.prepare('SELECT resultJson FROM tblScan WHERE scan_ID = ?').get(id) as {
    resultJson: string;
  };
  return JSON.parse(row.resultJson) as Record<string, unknown>;
}

function rewriteStoredJson(id: string, change: (json: Record<string, unknown>) => void) {
  const json = storedJson(id);
  change(json);
  mockDb.prepare('UPDATE tblScan SET resultJson = ? WHERE scan_ID = ?').run(JSON.stringify(json), id);
}

async function savePlain(id: string, overrides: Partial<ScanResult> = {}) {
  await saveScan(buildScan(id, overrides), { imageUri: null, createdAt: CREATED_AT });
}

beforeEach(() => {
  mockDb = new BetterSqlite3(':memory:');
  mockDb.exec(SCHEMA_SQL);
});

afterEach(() => {
  mockDb.close();
});

describe('saving and reading scans without subclass data (old scans)', () => {
  it('saves no subclasses key and reads the scan back exactly as before', async () => {
    const scan = buildScan('old_1');
    await saveScan(scan, { imageUri: null, createdAt: CREATED_AT });
    expect('subclasses' in storedJson('old_1')).toBe(false);
    const loaded = await getScanById('old_1');
    expect(loaded).toBeDefined();
    expect('subclasses' in (loaded as object)).toBe(false);
    expect(loaded).toEqual({ ...scan, createdAt: CREATED_AT, imageUri: null });
  });

  it('still loads a row saved long ago with only the oldest fields', async () => {
    await savePlain('old_2');
    mockDb
      .prepare('UPDATE tblScan SET resultJson = ? WHERE scan_ID = ?')
      .run(JSON.stringify({ id: 'old_2', dominantFabric: 'Cotton', compositions: [{ material: 'Cotton', percentage: 100 }], confidence: 90 }), 'old_2');
    const loaded = await getScanById('old_2');
    expect(loaded?.dominantFabric).toBe('Cotton');
    expect('subclasses' in (loaded as object)).toBe(false);
    const exported = await getAllScansForExport();
    expect(exported).toHaveLength(1);
    expect('subclasses' in exported[0].scan).toBe(false);
  });
});

describe('saving and reading scans with subclass data', () => {
  it('saves valid subclasses with the scan and reads them back unchanged', async () => {
    await savePlain('new_1', { subclasses: SUBCLASSES });
    expect(storedJson('new_1').subclasses).toEqual(SUBCLASSES);
    expect((await getScanById('new_1'))?.subclasses).toEqual(SUBCLASSES);
  });

  it('keeps dominantFabric and compositions as the 12 main fabrics only', async () => {
    await savePlain('new_2', { subclasses: SUBCLASSES });
    const stored = storedJson('new_2') as { dominantFabric: string; compositions: { material: string }[] };
    expect(SUPPORTED_FABRICS).toContain(stored.dominantFabric);
    for (const item of stored.compositions) {
      expect(SUPPORTED_FABRICS).toContain(item.material);
    }
    expect(JSON.stringify(stored.compositions)).not.toContain('Denim');
  });

  it('includes valid subclasses in the exported data', async () => {
    await savePlain('new_3', { subclasses: SUBCLASSES });
    await savePlain('old_3');
    const exported = await getAllScansForExport();
    const byId = Object.fromEntries(exported.map((entry) => [entry.scan.id, entry.scan]));
    expect(byId.new_3.subclasses).toEqual(SUBCLASSES);
    expect('subclasses' in byId.old_3).toBe(false);
  });

  it('keeps the subclasses through label edits, tester notes, favorites and the trash', async () => {
    await savePlain('new_4', { subclasses: SUBCLASSES });
    await updateScanSellerLabel('new_4', '100% Cotton');
    await updateScanTesterFields('new_4', { colour: 'blue' });
    await setScanFavorite('new_4', true);
    await deleteScan('new_4');
    await restoreScans(['new_4']);
    const loaded = await getScanById('new_4');
    expect(loaded?.subclasses).toEqual(SUBCLASSES);
    expect(loaded?.sellerLabel).toBe('100% Cotton');
    expect(loaded?.testerFields?.colour).toBe('blue');
  });

  it('keeps the subclasses when a stored scan is refreshed', async () => {
    const refreshed = refreshStoredScan({ ...buildScan('new_5'), subclasses: SUBCLASSES });
    expect(refreshed.subclasses).toEqual(SUBCLASSES);
  });

  it('saves disputed subclasses as plain predictions, with no verified flag', async () => {
    const leather: ScanSubclasses = {
      taxonomyId: SUB37_TAXONOMY_ID,
      modelVersion: 'candidate-model-1',
      parent: 'Leather',
      items: [{ id: 'Leather/Leatherette', name: 'Leatherette', score: 100 }],
    };
    await savePlain('leather_1', {
      dominantFabric: 'Leather',
      compositions: [{ material: 'Leather', percentage: 90 }],
      subclasses: leather,
    });
    const stored = storedJson('leather_1');
    expect(stored.subclasses).toEqual(leather);
    expect(JSON.stringify(stored.subclasses)).not.toMatch(/verif|advice|withhold/i);
  });
});

describe('invalid subclass data is dropped without losing the scan', () => {
  const INVALID: [string, unknown][] = [
    ['another taxonomy', { ...SUBCLASSES, taxonomyId: 'sub99-00000000' }],
    ['a subclass that is not in the taxonomy', { ...SUBCLASSES, items: [{ id: 'Cotton/Cotton Velvet', name: 'x', score: 50 }] }],
    ['a subclass of another fabric', { ...SUBCLASSES, items: [{ id: 'Wool/Wool Tweed', name: 'x', score: 50 }] }],
    ['a different fabric than the scan', { ...SUBCLASSES, parent: 'Wool', items: [{ id: 'Wool/Wool Tweed', name: 'x', score: 50 }] }],
    ['a bad score', { ...SUBCLASSES, items: [{ id: 'Cotton/Cotton Denim', name: 'x', score: 'high' }] }],
    ['text instead of an object', 'Cotton Denim'],
    ['a list', [SUBCLASSES]],
    ['null', null],
  ];

  it.each(INVALID)('does not save %s, and still saves the scan', async (_name, bad) => {
    await savePlain('bad_1', { subclasses: bad as ScanSubclasses });
    const stored = storedJson('bad_1');
    expect('subclasses' in stored).toBe(false);
    expect(stored.dominantFabric).toBe('Cotton');
    const loaded = await getScanById('bad_1');
    expect(loaded?.compositions).toHaveLength(2);
    expect('subclasses' in (loaded as object)).toBe(false);
  });

  it.each(INVALID)('does not read back %s from a stored row, and still returns the scan', async (_name, bad) => {
    await savePlain('bad_2');
    rewriteStoredJson('bad_2', (json) => {
      json.subclasses = bad;
    });
    const loaded = await getScanById('bad_2');
    expect(loaded).toBeDefined();
    expect(loaded?.dominantFabric).toBe('Cotton');
    expect('subclasses' in (loaded as object)).toBe(false);
    const exported = await getAllScansForExport();
    expect(exported).toHaveLength(1);
    expect('subclasses' in exported[0].scan).toBe(false);
  });

  it('keeps a valid stored row valid and drops only the damaged one', async () => {
    await savePlain('good');
    await savePlain('damaged');
    rewriteStoredJson('good', (json) => {
      json.subclasses = SUBCLASSES;
    });
    rewriteStoredJson('damaged', (json) => {
      json.subclasses = { ...SUBCLASSES, items: 'nope' };
    });
    expect((await getScanById('good'))?.subclasses).toEqual(SUBCLASSES);
    expect('subclasses' in ((await getScanById('damaged')) as object)).toBe(false);
  });
});

describe('History is unchanged by subclass data', () => {
  it('gives the same History summary with or without subclasses', async () => {
    await savePlain('with_sub', { subclasses: SUBCLASSES });
    await savePlain('without_sub');
    const page = await getScansPage();
    const withSub = page.items.find((item) => item.id === 'with_sub');
    const withoutSub = page.items.find((item) => item.id === 'without_sub');
    expect(withSub).toBeDefined();
    expect({ ...withSub, id: 'x' }).toEqual({ ...withoutSub, id: 'x' });
    expect(JSON.stringify(withSub)).not.toMatch(/subclass|Denim|Twill/i);
  });

  it('does not search subclass names or show them in the recent list', async () => {
    await savePlain('with_sub', { subclasses: SUBCLASSES });
    expect((await getScansPage({ search: 'Denim' })).total).toBe(0);
    expect((await getScansPage({ search: 'Cotton' })).total).toBe(1);
    expect(JSON.stringify(await getRecentScans())).not.toMatch(/Denim|Twill|Jersey/);
  });

  it('counts the same stats with or without subclasses', async () => {
    await savePlain('a', { subclasses: SUBCLASSES });
    await savePlain('b');
    const withBoth = await getScanStats();
    mockDb.exec('DELETE FROM tblScan');
    await savePlain('a');
    await savePlain('b');
    expect(await getScanStats()).toEqual(withBoth);
  });

  it('marks a saved scan with hierarchicalDisagreement as unsure (close_call) in History even at 80%/20%', async () => {
    await savePlain('disagree_hist', {
      dominantFabric: 'Cotton',
      compositions: [
        { material: 'Cotton', percentage: 80 },
        { material: 'Rayon', percentage: 20 },
      ],
      confidence: 80,
      sellerLabel: '100% Polyester',
      subclasses: { ...SUBCLASSES, hierarchicalDisagreement: true },
    });
    const page = await getScansPage();
    const item = page.items.find((entry) => entry.id === 'disagree_hist');
    expect(item?.unsure).toBe(true);
    expect(item?.unsureReason).toBe('close_call');
    expect(item?.mislabeling).toBe(false);
    expect(item?.labelStatus).toBe('unsure');
  });
});
