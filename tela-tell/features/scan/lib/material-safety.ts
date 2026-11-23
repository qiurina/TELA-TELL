import { resolveFabricAlias } from '@/data/fabrics/fabrics';
import type { ScanSubclasses } from '@/data/scans/mock-data';
import { getMaterialCaveat, type SyntheticCaution } from '@/features/scan/lib/ml/material-caveats';
import { normalizeScanSubclasses } from '@/features/scan/lib/scan-subclasses';

// One place that decides how careful the app must be with a scan's subclass result. The Results
// screen and the Home and History cards both use it, so they can never disagree.
//
//   unclear: "Material unclear". At least one of the shown subclasses is disputed.
//   caution: not confirmed. At least one of the shown subclasses is a look-alike (satin, charmeuse, felt).
//   none:    nothing flagged, or the subclass result is not shown at all.
//
// Every one of the (up to 3) shown subclasses counts, not only the highest.

export type MaterialSafety = 'none' | 'caution' | 'unclear';

export type MaterialSafetyResult = {
  safety: MaterialSafety;
  // The checked subclass data, or null when the subclass result is not shown.
  saved: ScanSubclasses | null;
  syntheticCaution: SyntheticCaution;
};

const NOT_SHOWN: MaterialSafetyResult = { safety: 'none', saved: null, syntheticCaution: 'none' };

const SYNTHETIC_RANK: Record<SyntheticCaution, number> = { none: 0, possible: 1, reported: 2 };

export function assessShownSubclasses(
  items: readonly { id: string }[],
): { safety: MaterialSafety; syntheticCaution: SyntheticCaution } {
  let safety: MaterialSafety = 'none';
  let syntheticCaution: SyntheticCaution = 'none';
  for (const item of items) {
    const caveat = getMaterialCaveat(item.id);
    if (caveat.advice === 'withhold') {
      safety = 'unclear';
    } else if (caveat.advice === 'caution' && safety === 'none') {
      safety = 'caution';
    }
    if (caveat.advice !== 'caveat' && SYNTHETIC_RANK[caveat.syntheticCaution] > SYNTHETIC_RANK[syntheticCaution]) {
      syntheticCaution = caveat.syntheticCaution;
    }
  }
  return { safety, syntheticCaution };
}

type ResolveInput = {
  enabled: boolean;
  approvedModelVersion: string | null;
  dominantFabric: string;
  subclasses: unknown;
  isUnsure: boolean;
};

// Returns the checked subclass data and how careful to be with it. With the switches off, with
// an unsure scan, with no or invalid data, or with data from another model version, the subclass
// result is not shown and nothing changes in the app.
export function resolveMaterialSafety(input: ResolveInput): MaterialSafetyResult {
  if (!input.enabled || input.approvedModelVersion === null || input.isUnsure) {
    return NOT_SHOWN;
  }
  const parent = resolveFabricAlias(input.dominantFabric);
  if (!parent) {
    return NOT_SHOWN;
  }
  const saved = normalizeScanSubclasses(input.subclasses, parent);
  if (!saved || saved.modelVersion !== input.approvedModelVersion) {
    return NOT_SHOWN;
  }
  return { saved, ...assessShownSubclasses(saved.items) };
}
