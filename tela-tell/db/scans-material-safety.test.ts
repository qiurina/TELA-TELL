/**
 * @jest-environment node
 */
import BetterSqlite3 from 'better-sqlite3';

import type { ScanResult, ScanSubclasses } from '@/data/scans/mock-data';
import { SCHEMA_SQL } from '@/db/schema';
import { getRecentScans, getScanStats, getScansPage, saveScan } from '@/db/scans';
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
  ])('shows %s as "unclear", with no Not synthetic or Label matches claim (%s)', async (parent, id) => {
    turnOn();
    await save(buildScan('s1', parent, [id], { sellerLabel: parent }));
    const result = await preview('s1');
    expect(result.materialSafety).toBe('unclear');
    expect(result.fiberBadgeKind).toBeNull();
    expect(result.labelStatus).toBeUndefined();
    expect(result.mislabeling).toBe(false);
  });

  it.each([
    ['Silk', 'Silk/Charmeuse Silk'],
    ['Silk', 'Silk/Satin Silk'],
    ['Wool', 'Wool/Wool Felt'],
  ])('shows %s as "caution" for %s, with the same claims removed', async (parent, id) => {
    turnOn();
    await save(buildScan('s2', parent, [id], { sellerLabel: parent }));
    const result = await preview('s2');
    expect(result.materialSafety).toBe('caution');
    expect(result.fiberBadgeKind).toBeNull();
    expect(result.labelStatus).toBeUndefined();
  });

  it('does not report a label mismatch based on an unconfirmed fabric', async () => {
    turnOn();
    await save(buildScan('mismatch', 'Silk', ['Silk/Synthetic Silk Velvet'], { sellerLabel: '100% Polyester' }));
    await save(buildScan('plain_mismatch', 'Silk', null, { sellerLabel: '100% Polyester' }));
    expect((await preview('plain_mismatch')).labelStatus).toBe('mismatch');
    const flagged = await preview('mismatch');
    expect(flagged.labelStatus).toBeUndefined();
    expect(flagged.mislabeling).toBe(false);
    expect((await getScanStats()).mislabeled).toBe(1);
  });

  it('checks every shown subclass, not just the highest', async () => {
    turnOn();
    await save(buildScan('second', 'Silk', ['Silk/Jacquard Silk', 'Silk/Synthetic Silk Velvet']));
    await save(buildScan('third', 'Silk', ['Silk/Jacquard Silk', 'Silk/Mikado Silk', 'Silk/Satin Silk']));
    expect((await preview('second')).materialSafety).toBe('unclear');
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

  it('ignores data from another model version and invalid data', async () => {
    turnOn();
    await save(buildScan('other', 'Leather', null, { subclasses: subclasses('Leather', ['Leather/Leatherette'], 'sub37-other') }));
    await save(buildScan('bad', 'Leather', null));
    mockDb
      .prepare('UPDATE tblScan SET resultJson = ? WHERE scan_ID = ?')
      .run(JSON.stringify({ ...buildScan('bad', 'Leather', null), subclasses: { nope: true } }), 'bad');
    for (const id of ['other', 'bad']) {
      const item = await preview(id);
      expect('materialSafety' in item).toBe(false);
      expect(item.fiberBadgeKind).toBe('not_synthetic');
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
    expect(recent.materialSafety).toBe('unclear');
    expect(recent.fiberBadgeKind).toBeNull();
    expect((await getScanStats()).synthetic).toBe(0);
  });
});
