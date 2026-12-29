import type { ScanResult, ScanSubclasses } from '@/data/scans/mock-data';
import { resolveResultAdviceGate } from '@/features/results/lib/result-advice-gate';
import { SUB37_TAXONOMY_ID } from '@/features/scan/lib/scan-subclasses';

const VERSION = 'sub37-test-1';
const SUB37_ON = { enabled: true, approvedModelVersion: VERSION };
const SUB37_OFF = { enabled: false, approvedModelVersion: null };

function subclasses(
  parent: string,
  items: [string, number][],
  modelVersion = VERSION,
  taxonomyId = SUB37_TAXONOMY_ID,
): ScanSubclasses {
  return {
    taxonomyId,
    modelVersion,
    parent,
    items: items.map(([id, score]) => ({ id, name: id.split('/')[1] ?? id, score })),
  } as ScanSubclasses;
}

function makeScan(
  overrides: Partial<Pick<ScanResult, 'dominantFabric' | 'compositions' | 'subclasses' | 'capture'>> = {},
) {
  return {
    dominantFabric: 'Cotton',
    compositions: [
      { material: 'Cotton', percentage: 85 },
      { material: 'Linen', percentage: 15 },
    ],
    ...overrides,
  };
}

const FORBIDDEN_CLAIMS =
  /not plastic|animal hide|genuine|natural fiber|microplastic|shed|sustainab|biodegrad|eco-?friendly|hypoallergenic|verified/i;

describe('resolveResultAdviceGate', () => {
  describe('Unsure / low-confidence scans', () => {
    it('blocks low-confidence scans in both sub37 and legacy12 modes', () => {
      const scan = makeScan({
        compositions: [
          { material: 'Cotton', percentage: 45 },
          { material: 'Linen', percentage: 20 },
        ],
        subclasses: subclasses('Cotton', [['Cotton/Cotton Denim', 100]]),
      });

      const sub37Gate = resolveResultAdviceGate(scan, SUB37_ON);
      const legacyGate = resolveResultAdviceGate(scan, SUB37_OFF);

      expect(sub37Gate).toEqual(expect.objectContaining({ allowed: false, reason: 'unsure' }));
      expect(legacyGate).toEqual(expect.objectContaining({ allowed: false, reason: 'unsure' }));
    });

    it('blocks close-call scans even when top percentage is >= 60%', () => {
      const scan = makeScan({
        compositions: [
          { material: 'Cotton', percentage: 60 },
          { material: 'Linen', percentage: 45 },
        ],
      });

      const gate = resolveResultAdviceGate(scan, SUB37_ON);
      expect(gate).toEqual(expect.objectContaining({ allowed: false, reason: 'unsure' }));
    });

    it('blocks scans with hierarchicalDisagreement as unsure/close_call even at 80% / 20% (60-pt margin)', () => {
      const scan = makeScan({
        dominantFabric: 'Cotton',
        compositions: [
          { material: 'Cotton', percentage: 80 },
          { material: 'Rayon', percentage: 20 },
        ],
        subclasses: {
          ...subclasses('Cotton', [
            ['Cotton/Cotton Corduroy', 20],
            ['Cotton/Cotton Denim', 20],
            ['Cotton/Cotton Flannel', 20],
          ]),
          hierarchicalDisagreement: true,
        },
      });

      const gate = resolveResultAdviceGate(scan, SUB37_ON);
      expect(gate).toEqual(expect.objectContaining({ allowed: false, reason: 'unsure' }));
      if (!gate.allowed) {
        expect(gate.message).toMatch(/too close together/i);
      }
    });
  });

  describe('Unsupported dominant fabrics', () => {
    it.each(['Cashmere', 'Hemp', ''])('blocks unsupported fabric %p in both modes', (fabric) => {
      const scan = makeScan({
        dominantFabric: fabric,
        compositions: [{ material: fabric || 'Unknown', percentage: 90 }],
      });

      expect(resolveResultAdviceGate(scan, SUB37_ON)).toEqual(
        expect.objectContaining({ allowed: false, reason: 'unsupported' }),
      );
      expect(resolveResultAdviceGate(scan, SUB37_OFF)).toEqual(
        expect.objectContaining({ allowed: false, reason: 'unsupported' }),
      );
    });
  });

  describe('Subclass-driven synthetic overrides (Leatherette, Synthetic Silk Velvet, Suede Gamusa)', () => {
    it.each([
      ['Leather', 'Leather/Leatherette', 'Leatherette'],
      ['Silk', 'Silk/Synthetic Silk Velvet', 'Synthetic Silk Velvet'],
      ['Suede', 'Suede/Suede Gamusa', 'Suede Gamusa'],
    ])('allows %s (%s) with a syntheticMaterial override', (parent, id, label) => {
      const scan = makeScan({
        dominantFabric: parent,
        compositions: [
          { material: parent, percentage: 90 },
          { material: 'Cotton', percentage: 10 },
        ],
        subclasses: subclasses(parent, [[id, 100]]),
      });

      const gate = resolveResultAdviceGate(scan, SUB37_ON);
      expect(gate).toEqual(
        expect.objectContaining({
          allowed: true,
          syntheticMaterial: expect.objectContaining({ label }),
        }),
      );
    });

    it('blocks as caution when a synthetic subclass appears in second or third place behind a natural top subclass', () => {
      const second = makeScan({
        dominantFabric: 'Silk',
        compositions: [{ material: 'Silk', percentage: 90 }],
        subclasses: subclasses('Silk', [
          ['Silk/Jacquard Silk', 60],
          ['Silk/Synthetic Silk Velvet', 40],
        ]),
      });
      const third = makeScan({
        dominantFabric: 'Silk',
        compositions: [{ material: 'Silk', percentage: 90 }],
        subclasses: subclasses('Silk', [
          ['Silk/Jacquard Silk', 50],
          ['Silk/Mikado Silk', 30],
          ['Silk/Synthetic Silk Velvet', 20],
        ]),
      });

      expect(resolveResultAdviceGate(second, SUB37_ON)).toEqual(
        expect.objectContaining({ allowed: false, reason: 'caution' }),
      );
      expect(resolveResultAdviceGate(third, SUB37_ON)).toEqual(
        expect.objectContaining({ allowed: false, reason: 'caution' }),
      );
    });
  });

  describe('Look-alike weaves (Charmeuse Silk, Satin Silk, Wool Felt)', () => {
    it.each([
      ['Silk', 'Silk/Charmeuse Silk'],
      ['Silk', 'Silk/Satin Silk'],
      ['Wool', 'Wool/Wool Felt'],
    ])('allows full results for %s (%s) so users are not hit by a dead-end gate', (parent, id) => {
      const scan = makeScan({
        dominantFabric: parent,
        compositions: [{ material: parent, percentage: 90 }],
        subclasses: subclasses(parent, [[id, 100]]),
      });

      expect(resolveResultAdviceGate(scan, SUB37_ON)).toEqual({ allowed: true });
    });

    it('still allows full results when a look-alike weave is third among shown matches', () => {
      const scan = makeScan({
        dominantFabric: 'Silk',
        compositions: [{ material: 'Silk', percentage: 90 }],
        subclasses: subclasses('Silk', [
          ['Silk/Jacquard Silk', 50],
          ['Silk/Mikado Silk', 30],
          ['Silk/Satin Silk', 20],
        ]),
      });

      expect(resolveResultAdviceGate(scan, SUB37_ON)).toEqual({ allowed: true });
    });
  });

  describe('Unknown, unsupported, or corrupted subclasses in sub37 mode', () => {
    it.each([
      ['unknown subclass under supported parent', subclasses('Cotton', [['Cotton/Unknown Weave', 100]])],
      ['unsupported fabric subclass', subclasses('Cotton', [['Hemp/Hemp Canvas', 100]])],
      ['unknown taxonomy', subclasses('Cotton', [['Cotton/Cotton Denim', 100]], VERSION, 'sub99-00000000')],
      ['mismatched parent subclass', subclasses('Cotton', [['Wool/Wool Tweed', 100]])],
      ['different model version', subclasses('Cotton', [['Cotton/Cotton Denim', 100]], 'sub37-other')],
      ['malformed empty items', { taxonomyId: SUB37_TAXONOMY_ID, modelVersion: VERSION, parent: 'Cotton', items: [] }],
    ])('blocks %s conservatively as unclear', (_label, badSubclasses) => {
      const scan = makeScan({
        subclasses: badSubclasses as ScanSubclasses,
      });

      expect(resolveResultAdviceGate(scan, SUB37_ON)).toEqual(
        expect.objectContaining({ allowed: false, reason: 'unclear', title: 'Material unclear' }),
      );
    });

    it('blocks an approved sub37 scan whose subclasses were stripped or missing', () => {
      const scan = makeScan({
        subclasses: undefined,
        capture: {
          captureType: 'live_camera',
          modelVersion: VERSION,
          burstCount: 3,
          inferenceMs: 20,
          totalMs: 40,
          sharpness: 400,
          sharpnessCheck: 'passed',
        },
      });

      expect(resolveResultAdviceGate(scan, SUB37_ON)).toEqual(
        expect.objectContaining({ allowed: false, reason: 'unclear', title: 'Material unclear' }),
      );
    });
  });

  describe('Safe and confirmed results are preserved', () => {
    it('allows ordinary valid sub37 scans (Cotton, single-type Rayon, unflagged Silk)', () => {
      const cotton = makeScan({
        subclasses: subclasses('Cotton', [
          ['Cotton/Cotton Denim', 60],
          ['Cotton/Cotton Twill', 30],
          ['Cotton/Cotton Jersey', 10],
        ]),
      });
      const rayon = makeScan({
        dominantFabric: 'Rayon',
        compositions: [
          { material: 'Rayon', percentage: 85 },
          { material: 'Cotton', percentage: 15 },
        ],
        subclasses: subclasses('Rayon', [['Rayon/Viscose Rayon', 100]]),
      });
      const unflaggedSilk = makeScan({
        dominantFabric: 'Silk',
        compositions: [
          { material: 'Silk', percentage: 85 },
          { material: 'Rayon', percentage: 15 },
        ],
        subclasses: subclasses('Silk', [
          ['Silk/Jacquard Silk', 60],
          ['Silk/Mikado Silk', 25],
          ['Silk/Shantung Silk', 15],
        ]),
      });

      expect(resolveResultAdviceGate(cotton, SUB37_ON)).toEqual({ allowed: true });
      expect(resolveResultAdviceGate(rayon, SUB37_ON)).toEqual({ allowed: true });
      expect(resolveResultAdviceGate(unflaggedSilk, SUB37_ON)).toEqual({ allowed: true });
    });

    it('allows valid legacy12 scans with no subclass data in both sub37 and legacy12 modes', () => {
      const legacyScan = makeScan({
        subclasses: undefined,
        capture: {
          captureType: 'live_camera',
          modelVersion: 'efficientnet-lite0-grayscale-6a47bf37',
          burstCount: 3,
          inferenceMs: 15,
          totalMs: 30,
          sharpness: 300,
          sharpnessCheck: 'passed',
        },
      });

      expect(resolveResultAdviceGate(legacyScan, SUB37_ON)).toEqual({ allowed: true });
      expect(resolveResultAdviceGate(legacyScan, SUB37_OFF)).toEqual({ allowed: true });
    });

    it('allows historical and newer approved model versions to coexist safely via approvedModelVersions', () => {
      const multiUi = {
        enabled: true,
        approvedModelVersion: 'sub39-v2-test',
        approvedModelVersions: [VERSION, 'sub39-v2-test'],
      };
      const olderSafeSub37 = makeScan({
        subclasses: subclasses('Cotton', [['Cotton/Cotton Denim', 100]], VERSION),
      });
      const olderDisputedSub37 = makeScan({
        dominantFabric: 'Leather',
        compositions: [{ material: 'Leather', percentage: 90 }],
        subclasses: subclasses('Leather', [['Leather/Leatherette', 100]], VERSION),
      });
      const unapproved = makeScan({
        subclasses: subclasses('Cotton', [['Cotton/Cotton Denim', 100]], 'unapproved-v0'),
      });

      expect(resolveResultAdviceGate(olderSafeSub37, multiUi)).toEqual({ allowed: true });
      expect(resolveResultAdviceGate(olderDisputedSub37, multiUi)).toEqual(
        expect.objectContaining({
          allowed: true,
          syntheticMaterial: expect.objectContaining({ label: 'Leatherette' }),
        }),
      );
      expect(resolveResultAdviceGate(unapproved, multiUi)).toEqual(
        expect.objectContaining({ allowed: false, reason: 'unclear' }),
      );
    });
  });
});
