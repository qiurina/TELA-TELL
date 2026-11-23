import { getAllergyAlert, type AllergyAlert } from '@/data/fabrics/fabric-allergies';
import { getFabricCategory, type SupportedFabric } from '@/data/fabrics/fabrics';
import type { FabricComposition } from '@/data/scans/mock-data';
import type { SyntheticCaution } from '@/features/scan/lib/ml/material-caveats';
import type { MaterialSafety } from '@/features/scan/lib/material-safety';

// For a scan whose material is "unclear" or "not confirmed", the usual health advisory is hidden.
// Hiding it must not hide cautions, and must not look like "nothing found" to someone with a
// sensitivity list. So this keeps the cautionary reminder (never the "no match" all-clear) and
// says plainly that the list cannot be reliably checked for this scan.

export const SENSITIVITY_CAUTION_COPY = {
  label: 'YOUR SENSITIVITIES',
  title: 'Sensitivity check',
  pill: 'Not reliable',
  unclear:
    "Your sensitivity list can't be reliably checked for this scan, because the material is unclear. Check the care tag.",
  caution:
    "Your sensitivity list can't be reliably checked for this scan, because the fiber is not confirmed. Check the care tag.",
  syntheticReported:
    'This may be a synthetic or imitation material, and your list includes synthetic fibers. Check the care tag before wearing it.',
  syntheticPossible:
    "A synthetic look-alike can't be ruled out, and your list includes synthetic fibers. Check the care tag.",
};

export type SensitivityCaution = {
  // The usual reminder when a predicted main fabric is on the list; never the all-clear card.
  alert: AllergyAlert | null;
  notices: string[];
};

function listHasSynthetic(sensitiveFabrics: readonly SupportedFabric[]): boolean {
  return sensitiveFabrics.some((fabric) => {
    const category = getFabricCategory(fabric);
    return category === 'Synthetic' || category === 'Semi-synthetic';
  });
}

export function buildSensitivityCaution(input: {
  sensitiveFabrics: SupportedFabric[];
  dominantFabric: string;
  compositions: FabricComposition[];
  safety: MaterialSafety;
  syntheticCaution: SyntheticCaution;
}): SensitivityCaution | null {
  if (input.safety === 'none' || input.sensitiveFabrics.length === 0) {
    return null;
  }

  const found = getAllergyAlert(input.sensitiveFabrics, input.dominantFabric, input.compositions);
  const alert = found?.conflictDetected ? found : null;

  const notices = [
    input.safety === 'unclear' ? SENSITIVITY_CAUTION_COPY.unclear : SENSITIVITY_CAUTION_COPY.caution,
  ];
  if (listHasSynthetic(input.sensitiveFabrics)) {
    if (input.syntheticCaution === 'reported') {
      notices.push(SENSITIVITY_CAUTION_COPY.syntheticReported);
    } else if (input.syntheticCaution === 'possible') {
      notices.push(SENSITIVITY_CAUTION_COPY.syntheticPossible);
    }
  }
  return { alert, notices };
}
