import { resolveFabricAlias } from '@/data/fabrics/fabrics';
import type { ScanResult } from '@/data/scans/mock-data';
import { assessScanReliability, UNSURE_NOTICE } from '@/data/scans/scan-confidence';
import {
  buildSubclassCardModel,
  resolveAdviceVisibility,
  SUBCLASS_CARD_COPY,
} from '@/features/results/lib/subclass-card-model';
import { SUBCLASS_UI } from '@/features/scan/lib/ml/model-config';

export type ResultAdviceBlockReason = 'unsure' | 'unclear' | 'caution' | 'unsupported';

export type ResultAdviceGate =
  | {
      allowed: true;
      syntheticMaterial?: { label: string; reason: string };
    }
  | {
      allowed: false;
      reason: ResultAdviceBlockReason;
      title: string;
      message: string;
    };

type SubclassUiConfig = typeof SUBCLASS_UI & {
  approvedModelVersions?: readonly string[];
};

function matchesApprovedModelVersion(
  modelVersion: string | undefined,
  subclassUi: SubclassUiConfig,
): boolean {
  if (!modelVersion) {
    return false;
  }
  if (subclassUi.approvedModelVersion !== null && modelVersion === subclassUi.approvedModelVersion) {
    return true;
  }
  return (
    Array.isArray(subclassUi.approvedModelVersions) &&
    subclassUi.approvedModelVersions.includes(modelVersion)
  );
}

function hasHierarchicalDisagreement(subclasses: unknown): boolean {
  return (
    typeof subclasses === 'object' &&
    subclasses !== null &&
    !Array.isArray(subclasses) &&
    (subclasses as { hierarchicalDisagreement?: unknown }).hierarchicalDisagreement === true
  );
}

// Single decision point for whether Results detail sub-screens (Profile, Eco Tips, Insights)
// may render fiber, health, sustainability, or personalized advice for a saved scan.
// Reuses the same reliability, subclass-card, and material-safety rules as app/results/[scanId].tsx,
// and additionally withholds details if a sub37 scan carries unknown, unsupported, or missing
// subclass data or an unsupported dominant fabric.
export function resolveResultAdviceGate(
  result: Pick<ScanResult, 'dominantFabric' | 'compositions' | 'capture'> & {
    subclasses?: unknown;
  },
  subclassUi: SubclassUiConfig = SUBCLASS_UI,
): ResultAdviceGate {
  const reliability = assessScanReliability(result.compositions, undefined, {
    hierarchicalDisagreement: hasHierarchicalDisagreement(result.subclasses),
  });
  const isUnsure = !reliability.reliable;
  if (isUnsure) {
    return {
      allowed: false,
      reason: 'unsure',
      title: UNSURE_NOTICE.title,
      message:
        reliability.reason === 'close_call'
          ? UNSURE_NOTICE.closeCall
          : UNSURE_NOTICE.lowConfidence,
    };
  }

  const supportedFabric = resolveFabricAlias(result.dominantFabric);
  if (!supportedFabric) {
    return {
      allowed: false,
      reason: 'unsupported',
      title: 'Details unavailable',
      message:
        "This scan doesn't match a supported fabric, so fiber details and advice are hidden. Check the care tag.",
    };
  }

  const subclassCard = buildSubclassCardModel({
    ...subclassUi,
    dominantFabric: result.dominantFabric,
    subclasses: result.subclasses,
    isUnsure: false,
  });
  const { hideAdvice } = resolveAdviceVisibility(false, subclassCard);

  if (hideAdvice && subclassCard) {
    const isUnclear = subclassCard.safety === 'unclear';
    return {
      allowed: false,
      reason: isUnclear ? 'unclear' : 'caution',
      title: isUnclear ? SUBCLASS_CARD_COPY.unclearHeadline : SUBCLASS_CARD_COPY.cautionHeadline,
      message: `${isUnclear ? SUBCLASS_CARD_COPY.unclearLead : SUBCLASS_CARD_COPY.cautionLead} ${SUBCLASS_CARD_COPY.hiddenInfo}`,
    };
  }

  // When subclass UI is enabled, any scan carrying invalid/unknown/unapproved subclass metadata
  // or produced by an approved subclass model with missing/stripped subclass data is treated
  // conservatively as Material unclear rather than falling through to full fiber advice.
  const hasSubclassPayload = result.subclasses !== undefined && result.subclasses !== null;
  const fromApprovedSubclassModel = matchesApprovedModelVersion(
    result.capture?.modelVersion,
    subclassUi,
  );
  if (subclassUi.enabled && !subclassCard && (hasSubclassPayload || fromApprovedSubclassModel)) {
    return {
      allowed: false,
      reason: 'unclear',
      title: SUBCLASS_CARD_COPY.unclearHeadline,
      message: `${SUBCLASS_CARD_COPY.unclearLead} ${SUBCLASS_CARD_COPY.hiddenInfo}`,
    };
  }

  if (subclassCard?.syntheticMaterial) {
    return { allowed: true, syntheticMaterial: subclassCard.syntheticMaterial };
  }

  return { allowed: true };
}
