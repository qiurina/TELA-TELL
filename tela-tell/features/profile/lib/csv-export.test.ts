import type { ScanExportEntry } from '@/db/scans';
import type { ScanResult } from '@/data/scans/mock-data';
import { CSV_HEADERS, escapeCsvCell, formatScansAsCsv } from '@/features/profile/lib/csv-export';

function makeScan(overrides: Partial<ScanResult> = {}): ScanResult {
  return {
    id: 'scan_101',
    createdAt: '2026-10-01T08:30:00.000Z',
    dominantFabric: 'Cotton',
    compositions: [
      { material: 'Cotton', percentage: 82 },
      { material: 'Linen', percentage: 18 },
    ],
    confidence: 82,
    scannedAt: '4:30 PM',
    scannedAtDate: '2026-10-01',
    sellerLabel: '100% Cotton',
    mislabeling: { detected: false, title: '', message: '' },
    profile: {
      texture: '',
      weave: '',
      breathability: '',
      durability: '',
      stretch: '',
      careInstructions: [],
      useCases: [],
    },
    recommendations: { garmentPurposes: [] },
    ...overrides,
  };
}

describe('escapeCsvCell', () => {
  it('returns empty string for nullish values and passes safe strings through', () => {
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
    expect(escapeCsvCell('Cotton')).toBe('Cotton');
    expect(escapeCsvCell(42)).toBe('42');
  });

  it('quotes cells containing commas, quotes, or newlines per RFC 4180', () => {
    expect(escapeCsvCell('65% Polyester, 35% Cotton')).toBe('"65% Polyester, 35% Cotton"');
    expect(escapeCsvCell('Seller said "pure silk"')).toBe('"Seller said ""pure silk"""');
    expect(escapeCsvCell('Line 1\nLine 2')).toBe('"Line 1\nLine 2"');
  });
});

describe('formatScansAsCsv', () => {
  it('outputs only the header row when there are no scans', () => {
    const csv = formatScansAsCsv([]);
    expect(csv).toBe(`${CSV_HEADERS.join(',')}\r\n`);
  });

  it('formats capture metrics, zoomFactor, lighting averages, Model 1 metadata, and tester notes', () => {
    const entry: ScanExportEntry = {
      isFavorite: true,
      imageUri: null,
      scan: makeScan({
        sellerLabel: '65% Cotton, 35% Polyester',
        testerFields: {
          garmentId: 'UKAY-014',
          careLabelComposition: '65% Cotton, 35% Polyester',
          construction: 'woven',
          colour: 'Navy, striped',
        },
        capture: {
          captureType: 'live_camera',
          zoomFactor: 1.65,
          modelVersion: 'efficientnet-lite0-grayscale-6a47bf37',
          burstCount: 3,
          inferenceMs: 118,
          totalMs: 840,
          sharpness: 642.5,
          sharpnessPerPhoto: [510.2, 642.5, 590.1],
          sharpnessCheck: 'passed',
          lighting: {
            perPhoto: [
              { meanLuma: 120, darkShare: 0.02, clippedShare: 0.01, unevenness: 0.2 },
              null,
              { meanLuma: 140, darkShare: 0.01, clippedShare: 0.03, unevenness: 0.4 },
            ],
            warnings: ['bright_areas'],
          },
          eligibility: {
            candidateId: 'gate-cand',
            modelVersion: 'gate-v1',
            modelSha256: 'abc',
            nonFabricMax: 0.1,
            fabricMin: 0.7,
            captureCount: 3,
            captures: [{ capture: 1, score: 0.91, route: 'fabric' }],
            route: 'fabric',
            reason: 'model_scores',
            inferenceMs: 24,
            totalMs: 36,
            researchOnly: true,
            lensConfirmed: false,
            model1Approved: false,
            model1Evaluated: true,
            workflow: 'live_assumed_200x_model1',
            userConfirmedModel2: true,
          },
        },
      }),
    };

    const csv = formatScansAsCsv([entry]);
    const lines = csv.trimEnd().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(CSV_HEADERS.join(','));

    // Verify key escaped & computed fields in the row.
    expect(lines[1]).toContain('scan_101,2026-10-01,2026-10-01T08:30:00.000Z,true,UKAY-014,');
    expect(lines[1]).toContain('"65% Cotton, 35% Polyester",woven,"Navy, striped",Cotton,82,Cotton 82% | Linen 18%,');
    expect(lines[1]).toContain(',live_camera,3,1.65,118,840,642.5,passed,130,0.02,0.3,bright_areas,fabric,24,live_assumed_200x_model1,efficientnet-lite0-grayscale-6a47bf37');
  });

  it('handles older scans with no capture or tester metadata safely', () => {
    const csv = formatScansAsCsv([
      { scan: makeScan({ sellerLabel: undefined }), isFavorite: false, imageUri: null },
    ]);
    const lines = csv.trimEnd().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1].split(',')).toHaveLength(CSV_HEADERS.length);
  });

  it('uses the gate-resolved labelStatus when provided by the database export query', () => {
    const csv = formatScansAsCsv([
      {
        scan: makeScan({ dominantFabric: 'Suede', sellerLabel: '100% Polyester' }),
        isFavorite: false,
        imageUri: null,
        labelStatus: 'weak',
      },
      {
        scan: makeScan({ id: 'scan_102', dominantFabric: 'Silk', sellerLabel: '100% Silk' }),
        isFavorite: false,
        imageUri: null,
        labelStatus: 'withheld',
      },
    ]);
    const lines = csv.trimEnd().split('\r\n');
    expect(lines[1]).toContain(',100% Polyester,weak,');
    expect(lines[2]).toContain(',100% Silk,withheld,');
  });
});
