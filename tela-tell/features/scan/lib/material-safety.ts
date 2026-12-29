import { resolveFabricAlias } from '@/data/fabrics/fabrics';
import { CLEAR_SHARE_MIN_PERCENT } from '@/data/scans/scan-confidence';
import type { ScanSubclasses } from '@/data/scans/mock-data';
import {
  getMaterialCaveat,
  type SyntheticCaution,
  type SyntheticMaterialOverride,
} from '@/features/scan/lib/ml/material-caveats';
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
  // Non-null when the top predicted subclass is classified as synthetic under a non-synthetic parent
  // and no higher-severity caution/unclear flag applies.
  syntheticMaterial: SyntheticMaterialOverride | null;
};

const NOT_SHOWN: MaterialSafetyResult = {
  safety: 'none',
  saved: null,
  syntheticCaution: 'none',
  syntheticMaterial: null,
};

const SYNTHETIC_RANK: Record<SyntheticCaution, number> = { none: 0, possible: 1, reported: 2 };

export function assessShownSubclasses(
  items: readonly { id: string; score?: number; jointPercent?: number }[],
): {
  safety: MaterialSafety;
  syntheticCaution: SyntheticCaution;
  syntheticMaterial: SyntheticMaterialOverride | null;
} {
  let safety: MaterialSafety = 'none';
  let syntheticCaution: SyntheticCaution = 'none';
  const topCaveat = items[0] ? getMaterialCaveat(items[0].id) : null;
  const topSynthetic = topCaveat?.syntheticMaterial ?? null;

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const caveat = getMaterialCaveat(item.id);
    const share = item.jointPercent ?? item.score;
    const isMeaningfulSecondarySynthetic =
      index > 0 &&
      Boolean(caveat.syntheticMaterial) &&
      !topSynthetic &&
      (share === undefined || share >= CLEAR_SHARE_MIN_PERCENT);

    if (caveat.advice === 'withhold') {
      safety = 'unclear';
    } else if (caveat.advice === 'caution' && safety === 'none') {
      safety = 'caution';
    } else if (isMeaningfulSecondarySynthetic && safety === 'none') {
      // A synthetic subclass appears as a meaningful secondary match (>= 20%) under a natural top
      // subclass: treat as caution so we never display "Not synthetic" without checking the tag.
      safety = 'caution';
    }
    if (
      (caveat.advice !== 'caveat' || isMeaningfulSecondarySynthetic) &&
      SYNTHETIC_RANK[caveat.syntheticCaution] > SYNTHETIC_RANK[syntheticCaution]
    ) {
      syntheticCaution = caveat.syntheticCaution;
    }
  }

  return {
    safety,
    syntheticCaution,
    syntheticMaterial: safety === 'none' ? topSynthetic : null,
  };
}

type ResolveInput = {
  enabled: boolean;
  approvedModelVersion: string | null;
  approvedModelVersions?: readonly string[];
  dominantFabric: string;
  subclasses: unknown;
  isUnsure: boolean;
};

function isApprovedModelVersion(
  modelVersion: string,
  approvedModelVersion: string | null,
  approvedModelVersions?: readonly string[],
): boolean {
  if (approvedModelVersion !== null && modelVersion === approvedModelVersion) {
    return true;
  }
  return Array.isArray(approvedModelVersions) && approvedModelVersions.includes(modelVersion);
}

// Returns the checked subclass data and how careful to be with it. With the switches off, with
// an unsure scan, with no or invalid data, or with data from an unapproved model version, the
// subclass result is not shown and nothing changes in the app.
export function resolveMaterialSafety(input: ResolveInput): MaterialSafetyResult {
  const hasAnyApproved =
    input.approvedModelVersion !== null ||
    (Array.isArray(input.approvedModelVersions) && input.approvedModelVersions.length > 0);
  if (!input.enabled || !hasAnyApproved || input.isUnsure) {
    return NOT_SHOWN;
  }
  const parent = resolveFabricAlias(input.dominantFabric);
  if (!parent) {
    return NOT_SHOWN;
  }
  const saved = normalizeScanSubclasses(input.subclasses, parent);
  if (!saved || !isApprovedModelVersion(saved.modelVersion, input.approvedModelVersion, input.approvedModelVersions)) {
    return NOT_SHOWN;
  }
  return { saved, ...assessShownSubclasses(saved.items) };
}
