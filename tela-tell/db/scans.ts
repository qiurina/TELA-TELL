import type { ImageSourcePropType } from 'react-native';

import { getDatabase, isDatabaseAvailable } from '@/db/client';
import {
  DEFAULT_GARMENT_CONDITION,
  type GarmentCondition,
} from '@/data/scans/garment-condition';
import type { RecentScanPreview, ScanResult } from '@/data/scans/mock-data';
import { assessScanReliability } from '@/data/scans/scan-confidence';
import { isCaptureType } from '@/features/results/lib/scan-details';
import { resolveResultAdviceGate } from '@/features/results/lib/result-advice-gate';
import { normalizeTesterFields } from '@/features/results/lib/tester-fields';
import { buildMislabeling } from '@/features/scan/lib/create-scan-record';
import { getFiberBadge } from '@/features/results/lib/fiber-badge';
import { evaluateDeclaredLabel } from '@/features/scan/lib/declared-label';
import { deleteAllScanImages, deleteScanImages } from '@/features/scan/lib/scan-image-storage';
import { withValidSubclasses } from '@/features/scan/lib/scan-subclasses';
import {
  formatScanDisplayTime,
  formatScannedAtDate,
  resolveScanDate,
} from '@/features/scan/lib/scan-timestamp';

const SCAN_THUMBNAIL = require('@/assets/images/testfabric.jpg') as ImageSourcePropType;

export type SaveScanOptions = {
  garmentCondition?: GarmentCondition;
  imageUri?: string | null;
  createdAt?: string;
  isFavorite?: boolean;
};

type ScanRow = {
  scan_ID: string;
  dominantFabric: string;
  confidence: number;
  scannedAt: string;
  scannedAtDate: string;
  createdAt?: string | null;
  sellerLabel: string | null;
  imageUri: string | null;
  mislabelDetected: number;
  compositionsJson: string | null;
  resultSellerLabel: string | null;
  resultCaptureType: string | null;
  resultEligibilityWorkflow: string | null;
  resultModel1Approved: number | null;
  resultModelVersion?: string | null;
  subclassesJson?: unknown;
  isFavorite?: number | null;
  deletedAt?: string | null;
};

export const SCAN_PAGE_SIZE = 10;

const ACTIVE_SCAN_FILTER = `(deletedAt IS NULL OR deletedAt = '')`;
const DELETED_SCAN_FILTER = `(deletedAt IS NOT NULL AND deletedAt != '')`;
const SCAN_LIST_ORDER = `ORDER BY createdAt DESC, scannedAtDate DESC, scan_ID DESC`;
const DELETED_SCAN_LIST_ORDER = `ORDER BY deletedAt DESC, scan_ID DESC`;
const SCAN_LIST_COLUMNS = `scan_ID, dominantFabric, confidence, scannedAt, scannedAtDate, createdAt,
                sellerLabel, imageUri,
                mislabelDetected, isFavorite, deletedAt,
                CASE WHEN json_valid(resultJson) THEN json_extract(resultJson, '$.compositions') END AS compositionsJson,
                CASE WHEN json_valid(resultJson) THEN json_extract(resultJson, '$.sellerLabel') END AS resultSellerLabel,
                 CASE WHEN json_valid(resultJson) THEN json_extract(resultJson, '$.capture.captureType') END AS resultCaptureType,
                 CASE WHEN json_valid(resultJson) THEN json_extract(resultJson, '$.capture.eligibility.workflow') END AS resultEligibilityWorkflow,
                 CASE WHEN json_valid(resultJson) THEN json_extract(resultJson, '$.capture.eligibility.model1Approved') END AS resultModel1Approved,
                 CASE WHEN json_valid(resultJson) THEN json_extract(resultJson, '$.capture.modelVersion') END AS resultModelVersion,
                 CASE WHEN json_valid(resultJson) THEN json_extract(resultJson, '$.subclasses') END AS subclassesJson`;

export type ScanListQuery = {
  page?: number;
  pageSize?: number;
  search?: string;
  dateRange?: { from: string; to: string } | null;
};

export type ScanPage = {
  items: RecentScanPreview[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type ScanStats = {
  total: number;
  mislabeled: number;
  synthetic: number;
};

function daysRemainingUntilPurge(deletedAt: string, retentionDays: number): number {
  const deletedMs = Date.parse(deletedAt);
  if (Number.isNaN(deletedMs)) {
    return retentionDays;
  }
  const expiresAt = deletedMs + retentionDays * 24 * 60 * 60 * 1000;
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / (24 * 60 * 60 * 1000)));
}
export const LEGACY_SUSTAINABILITY_PLACEHOLDER = {
  rating: 'unrated',
  label: 'Not rated',
  score: 0,
} as const;

function withoutLegacySustainability<T extends object>(scan: T): T {
  if (!('sustainability' in scan)) {
    return scan;
  }
  const { sustainability: _removed, ...rest } = scan as T & { sustainability?: unknown };
  return rest as T;
}

export async function saveScan(
  result: ScanResult,
  options?: SaveScanOptions,
): Promise<void> {
  if (!isDatabaseAvailable()) {
    return;
  }

  const db = await getDatabase();
  const garmentCondition = options?.garmentCondition ?? DEFAULT_GARMENT_CONDITION;
  const imageUri = options?.imageUri ?? null;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT OR REPLACE INTO tblScan (
        scan_ID, dominantFabric, confidence,
        scannedAt, scannedAtDate, createdAt, sellerLabel, garmentCondition, imageUri,
        sustainabilityRating, sustainabilityLabel, sustainabilityScore,
        mislabelDetected, mislabelTitle, mislabelMessage,
        resultJson, isFavorite
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        result.id,
        result.dominantFabric,
        result.confidence,
        result.scannedAt,
        result.scannedAtDate,
        options?.createdAt ?? result.createdAt ?? new Date().toISOString(),
        result.sellerLabel ?? null,
        garmentCondition,
        imageUri,
        LEGACY_SUSTAINABILITY_PLACEHOLDER.rating,
        LEGACY_SUSTAINABILITY_PLACEHOLDER.label,
        LEGACY_SUSTAINABILITY_PLACEHOLDER.score,
        result.mislabeling.detected ? 1 : 0,
        result.mislabeling.title ?? null,
        result.mislabeling.message ?? null,
        JSON.stringify(withoutLegacySustainability(withValidSubclasses(result))),
        options?.isFavorite ? 1 : 0,
      ],
    );
  });
}
export type ScanExportEntry = {
  scan: ScanResult;
  isFavorite: boolean;
  imageUri: string | null;
  labelStatus?: string;
};

export async function getAllScansForExport(): Promise<ScanExportEntry[]> {
  if (!isDatabaseAvailable()) {
    return [];
  }

  const db = await getDatabase();

  const rows = await db.getAllAsync<{
    resultJson: string | null;
    isFavorite: number | null;
    imageUri: string | null;
    createdAt: string | null;
  }>(
    `SELECT resultJson, isFavorite, imageUri, createdAt FROM tblScan
     WHERE ${ACTIVE_SCAN_FILTER}
     ${SCAN_LIST_ORDER}`,
  );

  const results: ScanExportEntry[] = [];
  for (const row of rows) {
    if (!row.resultJson) {
      continue;
    }
    try {
      const parsed = withoutLegacySustainability(withValidSubclasses(JSON.parse(row.resultJson) as ScanResult));
      const { imageUri: jsonImageUri, ...withoutImage } = parsed;
      const gate = resolveResultAdviceGate(parsed);
      const labelStatus =
        !gate.allowed && gate.reason !== 'unsure'
          ? 'withheld'
          : evaluateDeclaredLabel(
              parsed.dominantFabric,
              parsed.sellerLabel ?? null,
              parsed.compositions ?? [],
              {
                hierarchicalDisagreement: parsed.subclasses?.hierarchicalDisagreement === true,
                syntheticOverride: gate.allowed && Boolean(gate.syntheticMaterial),
              },
            ).status;
      results.push({
        scan: { ...withoutImage, createdAt: row.createdAt ?? parsed.createdAt },
        isFavorite: row.isFavorite === 1,
        imageUri: row.imageUri ?? jsonImageUri ?? null,
        labelStatus,
      });
    } catch {
      continue;
    }
  }

  return results;
}
export async function getScanImportMetadata(scanId: string): Promise<{
  createdAt: string | null;
  imageUri: string | null;
} | null> {
  if (!isDatabaseAvailable()) return null;
  const db = await getDatabase();
  return db.getFirstAsync('SELECT createdAt, imageUri FROM tblScan WHERE scan_ID = ?', [scanId]);
}

export async function getScanById(scanId: string): Promise<ScanResult | undefined> {
  if (!isDatabaseAvailable()) {
    return undefined;
  }

  const db = await getDatabase();
  const row = await db.getFirstAsync<{ resultJson: string | null; imageUri: string | null; createdAt: string | null }>(
    `SELECT resultJson, imageUri, createdAt FROM tblScan
     WHERE scan_ID = ? AND ${ACTIVE_SCAN_FILTER}
     LIMIT 1`,
    [scanId],
  );

  if (!row?.resultJson) {
    return undefined;
  }

  try {
    const parsed = withoutLegacySustainability(withValidSubclasses(JSON.parse(row.resultJson) as ScanResult));
    return {
      ...parsed,
      createdAt: row.createdAt ?? parsed.createdAt,
      imageUri: row.imageUri ?? parsed.imageUri ?? null,
    };
  } catch {
    return undefined;
  }
}
function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function buildScanListFilter(
  baseFilter: string,
  query: ScanListQuery,
): { where: string; params: string[] } {
  const clauses = [baseFilter];
  const params: string[] = [];

  const search = query.search?.trim();
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    clauses.push(
      `(dominantFabric LIKE ? ESCAPE '\\'
        OR sellerLabel LIKE ? ESCAPE '\\'
        OR CASE WHEN json_valid(resultJson) THEN EXISTS (
          SELECT 1 FROM json_each(resultJson, '$.compositions')
          WHERE json_extract(value, '$.material') LIKE ? ESCAPE '\\'
        ) ELSE 0 END)`,
    );
    params.push(pattern, pattern, pattern);
  }

  if (query.dateRange) {
    clauses.push('createdAt >= ? AND createdAt < ?');
    params.push(query.dateRange.from, query.dateRange.to);
  }

  return { where: clauses.join(' AND '), params };
}

async function queryScanPage(
  baseFilter: string,
  order: string,
  query: ScanListQuery,
  retentionDays?: number,
): Promise<ScanPage> {
  const pageSize = Math.max(1, Math.floor(query.pageSize ?? SCAN_PAGE_SIZE));
  if (!isDatabaseAvailable()) {
    return { items: [], total: 0, page: 1, pageSize, totalPages: 1 };
  }

  const db = await getDatabase();
  const { where, params } = buildScanListFilter(baseFilter, query);

  const countRow = await db.getFirstAsync<{ total: number }>(
    `SELECT COUNT(*) AS total FROM tblScan WHERE ${where}`,
    params,
  );
  const total = countRow?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(query.page ?? 1)), totalPages);

  const rows = await db.getAllAsync<ScanRow>(
    `SELECT ${SCAN_LIST_COLUMNS}
     FROM tblScan
     WHERE ${where}
     ${order}
     LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );

  return {
    items: rows.map((row) => rowToPreview(row, retentionDays)),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export function getScansPage(query: ScanListQuery = {}): Promise<ScanPage> {
  return queryScanPage(ACTIVE_SCAN_FILTER, SCAN_LIST_ORDER, query);
}

export function getFavoriteScansPage(query: ScanListQuery = {}): Promise<ScanPage> {
  return queryScanPage(`isFavorite = 1 AND ${ACTIVE_SCAN_FILTER}`, SCAN_LIST_ORDER, query);
}

export async function getDeletedScansPage(
  query: ScanListQuery & { retentionDays?: number } = {},
): Promise<ScanPage> {
  const retentionDays = query.retentionDays ?? 30;
  if (isDatabaseAvailable()) {
    await purgeExpiredDeletedScans(retentionDays);
  }
  return queryScanPage(DELETED_SCAN_FILTER, DELETED_SCAN_LIST_ORDER, query, retentionDays);
}

export async function getScanPhotoUris(): Promise<{ active: string[]; deleted: string[] }> {
  if (!isDatabaseAvailable()) {
    return { active: [], deleted: [] };
  }
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ imageUri: string; isDeleted: number }>(
    `SELECT imageUri, CASE WHEN ${DELETED_SCAN_FILTER} THEN 1 ELSE 0 END AS isDeleted
     FROM tblScan
     WHERE imageUri IS NOT NULL AND imageUri != ''`,
  );
  return {
    active: rows.filter((row) => row.isDeleted === 0).map((row) => row.imageUri),
    deleted: rows.filter((row) => row.isDeleted === 1).map((row) => row.imageUri),
  };
}

export async function getDeletedScanCount(retentionDays = 30): Promise<number> {
  if (!isDatabaseAvailable()) {
    return 0;
  }
  await purgeExpiredDeletedScans(retentionDays);
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM tblScan WHERE ${DELETED_SCAN_FILTER}`,
  );
  return row?.n ?? 0;
}

export async function getScanStats(): Promise<ScanStats> {
  if (!isDatabaseAvailable()) {
    return { total: 0, mislabeled: 0, synthetic: 0 };
  }

  const db = await getDatabase();
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT COUNT(*) AS total
     FROM tblScan
     WHERE ${ACTIVE_SCAN_FILTER}`,
  );

  const previews = (
    await db.getAllAsync<ScanRow>(
      `SELECT ${SCAN_LIST_COLUMNS}
       FROM tblScan
       WHERE ${ACTIVE_SCAN_FILTER}`,
    )
  ).map((scanRow) => rowToPreview(scanRow));

  return {
    total: row?.total ?? 0,
    mislabeled: previews.filter((preview) => preview.mislabeling).length,
    synthetic: previews.filter((preview) => preview.fiberBadgeKind === 'likely').length,
  };
}
export async function getRecentScans(limit = 5): Promise<RecentScanPreview[]> {
  if (!isDatabaseAvailable()) {
    return [];
  }

  const safeLimit = Math.max(1, Math.min(limit, 50));
  const db = await getDatabase();
  const rows = await db.getAllAsync<ScanRow>(
    `SELECT ${SCAN_LIST_COLUMNS}
     FROM tblScan
     WHERE ${ACTIVE_SCAN_FILTER}
     ${SCAN_LIST_ORDER}
     LIMIT ?`,
    [safeLimit],
  );

  return rows.map((row) => rowToPreview(row));
}

function parseStoredSubclasses(raw: unknown): unknown {
  if (raw === null || raw === undefined) {
    return undefined;
  }
  if (typeof raw !== 'string') {
    return raw;
  }
  try {
    return JSON.parse(raw);
  } catch {
    // Non-JSON scalar returned by SQLite json_extract (e.g., plain text);
    // keep as an invalid non-undefined payload so the shared gate blocks it.
    return raw;
  }
}

function hasStoredHierarchicalDisagreement(subclasses: unknown): boolean {
  return (
    typeof subclasses === 'object' &&
    subclasses !== null &&
    !Array.isArray(subclasses) &&
    (subclasses as { hierarchicalDisagreement?: unknown }).hierarchicalDisagreement === true
  );
}

// Reuses the shared Results advice gate so History and Home cards apply the exact same
// material-safety rules as all four Results screens.
function readRowAdviceGate(
  row: ScanRow,
  compositions: ScanResult['compositions'],
  subclasses: unknown,
) {
  return resolveResultAdviceGate({
    dominantFabric: row.dominantFabric,
    compositions,
    subclasses,
    capture: row.resultModelVersion
      ? ({ modelVersion: row.resultModelVersion } as ScanResult['capture'])
      : undefined,
  });
}

function rowToPreview(row: ScanRow, retentionDays = 30): RecentScanPreview {
  let compositionText = '';
  let compositions: ScanResult['compositions'] = [];
  let liveMislabel = row.mislabelDetected === 1;
  let unsure = false;
  let unsureReason: RecentScanPreview['unsureReason'] = null;
  let labelStatus: RecentScanPreview['labelStatus'];
  let fiberBadgeKind: RecentScanPreview['fiberBadgeKind'] = null;
  let closestCandidates: RecentScanPreview['closestCandidates'];
  const storedSubclasses = parseStoredSubclasses(row.subclassesJson);
  const hierarchicalDisagreement = hasStoredHierarchicalDisagreement(storedSubclasses);

  if (row.compositionsJson) {
    try {
      compositions = JSON.parse(row.compositionsJson) as ScanResult['compositions'];
      compositionText = compositions
        .map((item) => `${item.material} ${item.percentage}%`)
        .join(' · ');
      const reliability = assessScanReliability(compositions, undefined, {
        hierarchicalDisagreement,
      });
      unsure = !reliability.reliable;
      unsureReason = reliability.reason;
      fiberBadgeKind = getFiberBadge(row.dominantFabric, compositions, unsure)?.kind ?? null;
      closestCandidates = [...compositions]
        .sort((a, b) => b.percentage - a.percentage)
        .slice(0, 2)
        .map(({ material, percentage }) => ({ material, percentage }));
      labelStatus = evaluateDeclaredLabel(
        row.dominantFabric,
        row.sellerLabel ?? row.resultSellerLabel ?? null,
        compositions ?? [],
        { hierarchicalDisagreement },
      ).status;
      liveMislabel = labelStatus === 'mismatch';
    } catch {
      compositionText = '';
      compositions = [];
    }
  }

  // No "Not synthetic", "Label matches" or mismatch claim when the shared gate blocks advice
  // (Material unclear, Not confirmed, unsupported fabric, or corrupted/stripped sub37 metadata).
  const adviceGate = readRowAdviceGate(row, compositions, storedSubclasses);
  const materialSafety: 'none' | 'caution' | 'unclear' =
    !adviceGate.allowed && (adviceGate.reason === 'unclear' || adviceGate.reason === 'caution')
      ? adviceGate.reason
      : 'none';
  if (!adviceGate.allowed && adviceGate.reason !== 'unsure') {
    fiberBadgeKind = null;
    labelStatus = undefined;
    liveMislabel = false;
  } else if (adviceGate.allowed && adviceGate.syntheticMaterial && !unsure) {
    fiberBadgeKind =
      getFiberBadge(row.dominantFabric, compositions, unsure, {
        syntheticOverrideLabel: adviceGate.syntheticMaterial.label,
      })?.kind ?? null;
    labelStatus = evaluateDeclaredLabel(
      row.dominantFabric,
      row.sellerLabel ?? row.resultSellerLabel ?? null,
      compositions ?? [],
      { hierarchicalDisagreement, syntheticOverride: true },
    ).status;
    liveMislabel = labelStatus === 'mismatch';
  }

  const deletedAt = row.deletedAt ?? null;
  const resolvedDate = resolveScanDate(
    row.createdAt,
    row.scannedAtDate,
    row.scannedAt,
    row.scan_ID,
  );

  return {
    id: row.scan_ID,
    primaryFabric: row.dominantFabric,
    composition: compositionText,
    scannedAt: resolvedDate ? formatScanDisplayTime(resolvedDate) : row.scannedAt,
    scannedAtDate: resolvedDate ? formatScannedAtDate(resolvedDate) : row.scannedAtDate,
    mislabeling: liveMislabel,
    labelStatus,
    fiberBadgeKind,
    unsure,
    unsureReason,
    ...(materialSafety !== 'none' ? { materialSafety } : {}),
    closestCandidates,
    captureType: isCaptureType(row.resultCaptureType) ? row.resultCaptureType : null,
    materialCheckStatus:
      row.resultEligibilityWorkflow === 'verified_200x_model1' && row.resultModel1Approved === 1
        ? 'prototype_fabric'
        : row.resultEligibilityWorkflow
          ? 'unverified'
          : 'unavailable',
    sellerLabel: row.sellerLabel ?? undefined,
    image: row.imageUri ? { uri: row.imageUri } : SCAN_THUMBNAIL,
    isFavorite: row.isFavorite === 1,
    deletedAt,
    daysRemaining: deletedAt ? daysRemainingUntilPurge(deletedAt, retentionDays) : undefined,
  };
}
export async function updateScanSellerLabel(
  scanId: string,
  sellerLabel: string | null,
): Promise<boolean> {
  if (!isDatabaseAvailable() || !scanId) {
    return false;
  }

  const db = await getDatabase();
  const row = await db.getFirstAsync<{ resultJson: string | null }>(
    `SELECT resultJson FROM tblScan
     WHERE scan_ID = ? AND ${ACTIVE_SCAN_FILTER}
     LIMIT 1`,
    [scanId],
  );

  if (!row?.resultJson) {
    return false;
  }

  let parsed: ScanResult;
  try {
    parsed = JSON.parse(row.resultJson) as ScanResult;
  } catch {
    return false;
  }

  const trimmed = sellerLabel?.trim() || null;
  const mislabeling = buildMislabeling(
    parsed.dominantFabric,
    trimmed,
    parsed.compositions ?? [],
    { hierarchicalDisagreement: parsed.subclasses?.hierarchicalDisagreement === true },
  );
  const next: ScanResult = {
    ...parsed,
    sellerLabel: trimmed ?? undefined,
    mislabeling,
  };

  await db.runAsync(
    `UPDATE tblScan
     SET sellerLabel = ?,
         mislabelDetected = ?,
         mislabelTitle = ?,
         mislabelMessage = ?,
         resultJson = ?
     WHERE scan_ID = ? AND ${ACTIVE_SCAN_FILTER}`,
    [
      trimmed,
      mislabeling.detected ? 1 : 0,
      mislabeling.title || null,
      mislabeling.message || null,
      JSON.stringify(next),
      scanId,
    ],
  );

  return true;
}
export async function updateScanTesterFields(
  scanId: string,
  fields: unknown,
): Promise<boolean> {
  if (!isDatabaseAvailable() || !scanId) {
    return false;
  }

  const db = await getDatabase();
  const row = await db.getFirstAsync<{ resultJson: string | null }>(
    `SELECT resultJson FROM tblScan
     WHERE scan_ID = ? AND ${ACTIVE_SCAN_FILTER}
     LIMIT 1`,
    [scanId],
  );

  if (!row?.resultJson) {
    return false;
  }

  let parsed: ScanResult;
  try {
    parsed = JSON.parse(row.resultJson) as ScanResult;
  } catch {
    return false;
  }

  const { testerFields: _previous, ...rest } = parsed;
  const normalized = normalizeTesterFields(fields);
  const next: ScanResult = normalized ? { ...rest, testerFields: normalized } : rest;

  await db.runAsync(
    `UPDATE tblScan SET resultJson = ? WHERE scan_ID = ? AND ${ACTIVE_SCAN_FILTER}`,
    [JSON.stringify(next), scanId],
  );

  return true;
}

export async function isScanFavorite(scanId: string): Promise<boolean> {
  if (!isDatabaseAvailable() || !scanId) {
    return false;
  }

  const db = await getDatabase();
  try {
    const row = await db.getFirstAsync<{ isFavorite: number }>(
      `SELECT isFavorite FROM tblScan
       WHERE scan_ID = ? AND ${ACTIVE_SCAN_FILTER}
       LIMIT 1`,
      [scanId],
    );
    return row?.isFavorite === 1;
  } catch {
    return false;
  }
}
export async function setScanFavorite(scanId: string, favorite: boolean): Promise<boolean> {
  if (!isDatabaseAvailable() || !scanId) {
    return favorite;
  }

  const db = await getDatabase();
  await db.runAsync(
    `UPDATE tblScan SET isFavorite = ? WHERE scan_ID = ? AND ${ACTIVE_SCAN_FILTER}`,
    [favorite ? 1 : 0, scanId],
  );
  return favorite;
}
export async function deleteScan(scanId: string): Promise<boolean> {
  if (!isDatabaseAvailable() || !scanId) {
    return false;
  }

  const db = await getDatabase();
  const result = await db.runAsync(
    `UPDATE tblScan SET deletedAt = ? WHERE scan_ID = ? AND ${ACTIVE_SCAN_FILTER}`,
    [new Date().toISOString(), scanId],
  );
  return (result.changes ?? 0) > 0;
}
export async function restoreScans(scanIds: string[]): Promise<number> {
  if (!isDatabaseAvailable() || scanIds.length === 0) {
    return 0;
  }

  const db = await getDatabase();
  let restored = 0;
  await db.withTransactionAsync(async () => {
    for (const scanId of scanIds) {
      const result = await db.runAsync(
        `UPDATE tblScan SET deletedAt = NULL WHERE scan_ID = ? AND ${DELETED_SCAN_FILTER}`,
        [scanId],
      );
      restored += result.changes ?? 0;
    }
  });
  return restored;
}

async function hardDeleteScanIds(db: Awaited<ReturnType<typeof getDatabase>>, scanIds: string[]) {
  const imageUris: (string | null)[] = [];
  for (const scanId of scanIds) {
    const row = await db.getFirstAsync<{ imageUri: string | null }>(
      'SELECT imageUri FROM tblScan WHERE scan_ID = ?',
      [scanId],
    );
    imageUris.push(row?.imageUri ?? null);
    await db.runAsync('DELETE FROM tblScan WHERE scan_ID = ?', [scanId]);
  }
  return imageUris;
}
export async function permanentlyDeleteScans(scanIds: string[]): Promise<number> {
  if (!isDatabaseAvailable() || scanIds.length === 0) {
    return 0;
  }

  const db = await getDatabase();
  let imageUris: (string | null)[] = [];
  await db.withTransactionAsync(async () => {
    imageUris = await hardDeleteScanIds(db, scanIds);
  });
  await deleteScanImages(imageUris);
  return scanIds.length;
}
export async function permanentlyDeleteAllDeletedScans(): Promise<number> {
  if (!isDatabaseAvailable()) {
    return 0;
  }

  const db = await getDatabase();
  const rows = await db.getAllAsync<{ scan_ID: string }>(
    `SELECT scan_ID FROM tblScan WHERE ${DELETED_SCAN_FILTER}`,
  );

  const ids = rows.map((row) => row.scan_ID);
  if (ids.length === 0) {
    return 0;
  }

  await permanentlyDeleteScans(ids);
  return ids.length;
}
export async function purgeExpiredDeletedScans(retentionDays = 30): Promise<number> {
  if (!isDatabaseAvailable()) {
    return 0;
  }

  const db = await getDatabase();
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString();
  const rows = await db.getAllAsync<{ scan_ID: string }>(
    `SELECT scan_ID FROM tblScan
     WHERE ${DELETED_SCAN_FILTER} AND deletedAt < ?`,
    [cutoff],
  );

  const ids = rows.map((row) => row.scan_ID);
  if (ids.length === 0) {
    return 0;
  }

  await permanentlyDeleteScans(ids);
  return ids.length;
}
export async function deleteAllScans(): Promise<void> {
  if (!isDatabaseAvailable()) {
    return;
  }

  const db = await getDatabase();
  await db.runAsync('DELETE FROM tblScan');
  await deleteAllScanImages();
}
