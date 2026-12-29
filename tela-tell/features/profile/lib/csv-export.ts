import type { ScanExportEntry } from '@/db/scans';
import { evaluateDeclaredLabel } from '@/features/scan/lib/declared-label';

export const CSV_HEADERS = [
  'scan_id',
  'scanned_at_date',
  'created_at',
  'is_favorite',
  'garment_id',
  'care_label_composition',
  'construction',
  'colour',
  'dominant_fabric',
  'confidence_percent',
  'top_predictions',
  'seller_label',
  'label_status',
  'capture_type',
  'burst_count',
  'zoom_factor',
  'inference_ms',
  'total_ms',
  'sharpness',
  'sharpness_check',
  'mean_luma',
  'clipped_share',
  'unevenness',
  'lighting_warnings',
  'model1_route',
  'model1_inference_ms',
  'model1_workflow',
  'model_version',
] as const;

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function averageMetric(values: (number | null | undefined)[]): string {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) {
    return '';
  }
  const mean = valid.reduce((sum, v) => sum + v, 0) / valid.length;
  return String(Math.round(mean * 1000) / 1000);
}

export function formatScansAsCsv(entries: readonly ScanExportEntry[]): string {
  const lines: string[] = [CSV_HEADERS.join(',')];

  for (const entry of entries) {
    const { scan, isFavorite } = entry;
    const capture = scan.capture;
    const tester = scan.testerFields;
    const lightingReadings = capture?.lighting?.perPhoto ?? [];
    const topPredictions = (scan.compositions ?? [])
      .map((item) => `${item.material} ${item.percentage}%`)
      .join(' | ');
    const labelStatus =
      entry.labelStatus ??
      evaluateDeclaredLabel(
        scan.dominantFabric,
        scan.sellerLabel ?? null,
        scan.compositions ?? [],
      ).status;

    const row = [
      scan.id,
      scan.scannedAtDate,
      scan.createdAt ?? '',
      isFavorite ? 'true' : 'false',
      tester?.garmentId ?? '',
      tester?.careLabelComposition ?? '',
      tester?.construction ?? '',
      tester?.colour ?? '',
      scan.dominantFabric,
      scan.confidence,
      topPredictions,
      scan.sellerLabel ?? '',
      labelStatus,
      capture?.captureType ?? '',
      capture?.burstCount ?? '',
      capture?.zoomFactor ?? '',
      capture?.inferenceMs ?? '',
      capture?.totalMs ?? '',
      capture?.sharpness ?? '',
      capture?.sharpnessCheck ?? '',
      averageMetric(lightingReadings.map((r) => r?.meanLuma)),
      averageMetric(lightingReadings.map((r) => r?.clippedShare)),
      averageMetric(lightingReadings.map((r) => r?.unevenness)),
      (capture?.lighting?.warnings ?? []).join(';'),
      capture?.eligibility?.route ?? '',
      capture?.eligibility?.inferenceMs ?? '',
      capture?.eligibility?.workflow ?? '',
      capture?.modelVersion ?? '',
    ];

    lines.push(row.map(escapeCsvCell).join(','));
  }

  return `${lines.join('\r\n')}\r\n`;
}
