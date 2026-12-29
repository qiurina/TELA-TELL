/**
 * @jest-environment node
 */
import BetterSqlite3 from 'better-sqlite3';

import type { ScanResult, ScanSubclasses } from '@/data/scans/mock-data';
import { SCHEMA_SQL } from '@/db/schema';
import { getScanById, saveScan } from '@/db/scans';
import { validateBackupScan } from '@/features/profile/lib/backup-validation';
import { buildExportPayload, importScans } from '@/features/profile/lib/data-export';
import { parseExportPayload, validateExportPayload, writeExportJson } from '@/features/profile/lib/export-format';
import { buildScanProfile } from '@/features/scan/lib/build-scan-profile';
import { SUB37_TAXONOMY_ID } from '@/features/scan/lib/scan-subclasses';

let mockDb: InstanceType<typeof BetterSqlite3>;

jest.mock('@/db/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createBetterSqliteAdapter } = require('@/db/testing/better-sqlite-adapter');
  return {
    getDatabase: async () => createBetterSqliteAdapter(mockDb),
    isDatabaseAvailable: () => true,
  };
});

jest.mock('@/features/scan/lib/scan-image-storage', () => ({
  restoreScanImage: jest.fn(async () => null),
  deleteAllScanImages: jest.fn(async () => undefined),
  deleteScanImages: jest.fn(async () => undefined),
}));

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-file-system', () => ({
  File: class {},
  Paths: { cache: { uri: 'file:///cache' } },
}));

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

function rawScan(id = 's1', extra: Record<string, unknown> = {}): Record<string, unknown> {
  const compositions = [{ material: 'Cotton', percentage: 90 }];
  return {
    id,
    dominantFabric: 'Cotton',
    compositions,
    confidence: 90,
    scannedAt: '12:00 PM',
    scannedAtDate: '2026-10-01',
    mislabeling: { detected: false, title: '', message: '' },
    ...buildScanProfile('Cotton', 'Cotton', compositions),
    ...extra,
  };
}

function resultScan(id: string, extra: Partial<ScanResult> = {}): ScanResult {
  return rawScan(id, extra as Record<string, unknown>) as unknown as ScanResult;
}

async function exportText(): Promise<string> {
  const { body } = await buildExportPayload();
  const chunks: string[] = [];
  await writeExportJson(body, [], async () => null, (chunk) => {
    chunks.push(chunk);
  });
  return chunks.join('');
}

function freshDatabase() {
  mockDb.close();
  mockDb = new BetterSqlite3(':memory:');
  mockDb.exec(SCHEMA_SQL);
}

beforeEach(() => {
  mockDb = new BetterSqlite3(':memory:');
  mockDb.exec(SCHEMA_SQL);
});

afterEach(() => {
  mockDb.close();
});

describe('validateBackupScan with subclass data', () => {
  it('keeps valid subclasses', () => {
    expect(validateBackupScan(rawScan('s1', { subclasses: SUBCLASSES })).subclasses).toEqual(SUBCLASSES);
  });

  it('gives an old scan with no subclasses exactly the result it always had', () => {
    const result = validateBackupScan(rawScan());
    expect('subclasses' in result).toBe(false);
    expect(Object.keys(result).sort()).toEqual(
      ['compositions', 'confidence', 'dominantFabric', 'garmentCondition', 'id', 'mislabeling', 'profile', 'recommendations', 'scannedAt', 'scannedAtDate', 'sellerLabel'],
    );
  });

  it('keeps dominantFabric and compositions as the 12 main fabrics', () => {
    const result = validateBackupScan(rawScan('s1', { subclasses: SUBCLASSES }));
    expect(result.dominantFabric).toBe('Cotton');
    expect(result.compositions).toEqual([{ material: 'Cotton', percentage: 90 }]);
  });

  it.each([
    ['another taxonomy', { ...SUBCLASSES, taxonomyId: 'sub99-00000000' }],
    ['an unknown subclass', { ...SUBCLASSES, items: [{ id: 'Cotton/Cotton Velvet', name: 'x', score: 50 }] }],
    ['a subclass of another fabric', { ...SUBCLASSES, items: [{ id: 'Wool/Wool Tweed', name: 'x', score: 50 }] }],
    ['a different fabric than the scan', { ...SUBCLASSES, parent: 'Wool', items: [{ id: 'Wool/Wool Tweed', name: 'x', score: 50 }] }],
    ['text instead of an object', 'Cotton Denim'],
    ['a list', [1, 2, 3]],
    ['null', null],
    ['a bad score', { ...SUBCLASSES, items: [{ id: 'Cotton/Cotton Denim', name: 'x', score: -5 }] }],
  ])('drops %s but still accepts the scan', (_name, bad) => {
    const result = validateBackupScan(rawScan('s1', { subclasses: bad }));
    expect(result.id).toBe('s1');
    expect(result.dominantFabric).toBe('Cotton');
    expect('subclasses' in result).toBe(false);
  });

  it('does not let subclass names into the candidate fibers, so such a backup is still refused', () => {
    expect(() =>
      validateBackupScan(
        rawScan('s1', {
          compositions: [
            { material: 'Cotton Denim', percentage: 60 },
            { material: 'Cotton Twill', percentage: 40 },
          ],
        }),
      ),
    ).toThrow(/duplicate candidate fibers/);
  });
});

describe('backup file round trip', () => {
  it('reads an old backup with no subclass data exactly as before', () => {
    const payload = parseExportPayload(JSON.stringify({ scans: [rawScan('old')], favoriteScanIds: [] }));
    expect(payload.scans).toHaveLength(1);
    expect('subclasses' in payload.scans[0]).toBe(false);
  });

  it('keeps valid subclasses through export and import on a fresh device', async () => {
    await saveScan(resultScan('with_sub', { subclasses: SUBCLASSES }), { imageUri: null });
    await saveScan(resultScan('no_sub'), { imageUri: null });

    const text = await exportText();
    const exported = JSON.parse(text) as { scans: { id: string; subclasses?: unknown }[] };
    expect(exported.scans.find((scan) => scan.id === 'with_sub')?.subclasses).toEqual(SUBCLASSES);
    expect('subclasses' in exported.scans.find((scan) => scan.id === 'no_sub')!).toBe(false);

    const payload = parseExportPayload(text);
    freshDatabase();
    const report = await importScans(payload.scans, payload.favoriteScanIds, payload.photos);

    expect(report.imported).toBe(2);
    expect((await getScanById('with_sub'))?.subclasses).toEqual(SUBCLASSES);
    const restoredOld = await getScanById('no_sub');
    expect(restoredOld).toBeDefined();
    expect('subclasses' in (restoredOld as object)).toBe(false);
    expect((await getScanById('with_sub'))?.compositions).toEqual([{ material: 'Cotton', percentage: 90 }]);
  });

  it('imports the scan but not the subclasses when the backup holds invalid subclass data', async () => {
    const forged = JSON.stringify({
      scans: [rawScan('forged', { subclasses: { ...SUBCLASSES, items: [{ id: 'Wool/Wool Tweed', name: 'x', score: 90 }] } }), rawScan('fine', { subclasses: SUBCLASSES })],
      favoriteScanIds: [],
    });
    const payload = parseExportPayload(forged);
    const report = await importScans(payload.scans, payload.favoriteScanIds, payload.photos);

    expect(report.imported).toBe(2);
    const forgedScan = await getScanById('forged');
    expect(forgedScan?.dominantFabric).toBe('Cotton');
    expect('subclasses' in (forgedScan as object)).toBe(false);
    expect((await getScanById('fine'))?.subclasses).toEqual(SUBCLASSES);
  });

  it('refuses nothing it used to accept, and nothing it used to refuse', () => {
    expect(() => validateExportPayload({ scans: [rawScan('a')], favoriteScanIds: [] })).not.toThrow();
    expect(() => validateExportPayload({ scans: [rawScan('a'), rawScan('a')], favoriteScanIds: [] })).toThrow(/Duplicate scan ids/);
    expect(() => validateExportPayload({ scans: [rawScan('a', { dominantFabric: 'Hemp' })], favoriteScanIds: [] })).toThrow();
  });

  it('never writes invalid subclasses to the database when a scan is saved', async () => {
    await saveScan(resultScan('x', { subclasses: { ...SUBCLASSES, taxonomyId: 'other' } }), { imageUri: null });
    const row = mockDb.prepare('SELECT resultJson FROM tblScan WHERE scan_ID = ?').get('x') as { resultJson: string };
    expect(JSON.parse(row.resultJson)).not.toHaveProperty('subclasses');
  });

  it('preserves jointPercent and hierarchicalDisagreement through backup round trip and blocks mislabeling on disagreement', async () => {
    const withJoint: ScanSubclasses = {
      taxonomyId: SUB37_TAXONOMY_ID,
      modelVersion: 'candidate-model-1',
      parent: 'Cotton',
      items: [
        { id: 'Cotton/Cotton Denim', name: 'Cotton Denim', score: 80, jointPercent: 48 },
        { id: 'Cotton/Cotton Twill', name: 'Cotton Twill', score: 20, jointPercent: 12 },
      ],
      hierarchicalDisagreement: true,
    };
    await saveScan(
      resultScan('joint_disagree', {
        compositions: [
          { material: 'Cotton', percentage: 80 },
          { material: 'Rayon', percentage: 20 },
        ],
        confidence: 80,
        sellerLabel: '100% Polyester',
        subclasses: withJoint,
      }),
      { imageUri: null },
    );

    const text = await exportText();
    const payload = parseExportPayload(text);
    expect(payload.scans[0].subclasses).toEqual(withJoint);
    expect(payload.scans[0].mislabeling.detected).toBe(false);

    freshDatabase();
    await importScans(payload.scans, payload.favoriteScanIds, payload.photos);
    expect((await getScanById('joint_disagree'))?.subclasses).toEqual(withJoint);
  });
});
