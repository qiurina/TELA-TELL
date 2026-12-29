import {
  findUnsupportedFibers,
  getFabricCategory,
  resolveAllFabricAliases,
  resolveFabricAlias,
  type SupportedFabric,
} from '@/data/fabrics/fabrics';
import {
  assessScanReliability,
  CLEAR_SHARE_MIN_PERCENT,
  TRACE_DETECTION_MIN_PERCENT,
  type ReliabilityOptions,
} from '@/data/scans/scan-confidence';

export type DeclaredLabelStatus = 'none' | 'unreadable' | 'match' | 'weak' | 'mismatch' | 'unsure';

export type DeclaredLabelCheck = {
  status: DeclaredLabelStatus;
  title: string;
  message: string;
  declared: SupportedFabric[];
  missing: SupportedFabric[];
  weak: { fabric: SupportedFabric; percentage: number }[];
  unsupported: string[];
};

type CompositionLike = { material: string; percentage: number };

const NO_LABEL: DeclaredLabelCheck = {
  status: 'none',
  title: '',
  message: '',
  declared: [],
  missing: [],
  weak: [],
  unsupported: [],
};

function listNames(names: string[]): string {
  if (names.length <= 1) {
    return names[0] ?? '';
  }
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const IMITATION_TERM_PATTERN =
  /^(?:(?:faux|synthetic|vegan|artificial|pu|pvc)\s+(?:leather|suede)|leatherette|pleather)$/i;

function isImitationTerm(term: string): boolean {
  return IMITATION_TERM_PATTERN.test(term.trim());
}

export function evaluateDeclaredLabel(
  dominantFabric: string,
  declaredLabel: string | null | undefined,
  compositions: CompositionLike[] = [],
  reliabilityOptions?: ReliabilityOptions & { syntheticOverride?: boolean },
): DeclaredLabelCheck {
  const label = declaredLabel?.trim() ?? '';
  if (!label) {
    return NO_LABEL;
  }

  const declared = resolveAllFabricAliases(label);
  const unsupported = findUnsupportedFibers(label);

  if (declared.length === 0) {
    const imitationTerms = unsupported.filter(isImitationTerm);
    const otherTerms = unsupported.filter((term) => !isImitationTerm(term));
    let message: string;
    if (imitationTerms.length > 0 && otherTerms.length === 0) {
      message = `Visual scanning can't confirm genuine versus imitation materials like ${listNames(imitationTerms)}. Check the care tag.`;
    } else if (unsupported.length > 0) {
      message = `TELA-TELL doesn't classify ${listNames(unsupported)}, so it can't compare this label with the visual prediction.`;
    } else {
      message =
        "TELA-TELL couldn't find a supported fabric name in this label. Try names like Cotton or Polyester.";
    }
    return {
      ...NO_LABEL,
      status: 'unreadable',
      unsupported,
      title: "Can't check this label",
      message,
    };
  }

  const shares = new Map<SupportedFabric, number>();
  for (const item of compositions) {
    const fabric = resolveFabricAlias(item.material);
    if (fabric) {
      shares.set(fabric, Math.max(shares.get(fabric) ?? 0, item.percentage));
    }
  }
  const topFabric = resolveFabricAlias(dominantFabric);
  const topIncludedInDeclared = topFabric !== null && declared.includes(topFabric);

  const missing: SupportedFabric[] = [];
  const weak: DeclaredLabelCheck['weak'] = [];

  for (const fiber of declared) {
    const percentage = shares.get(fiber) ?? 0;
    if (fiber !== topFabric && percentage < TRACE_DETECTION_MIN_PERCENT) {
      missing.push(fiber);
    } else if (fiber !== topFabric && percentage < CLEAR_SHARE_MIN_PERCENT) {
      weak.push({ fabric: fiber, percentage });
    }
  }

  const skippedNote =
    unsupported.length > 0
      ? ` ${listNames(unsupported)} can't be checked visually, so it was left out.`
      : '';
  const base = { declared, missing, weak, unsupported };

  if (!assessScanReliability(compositions, undefined, reliabilityOptions).reliable) {
    const detail =
      missing.length > 0
        ? `it can't tell whether ${listNames(missing)} differs from the garment`
        : "it can't compare the label either way";
    return {
      ...base,
      status: 'unsure',
      title: "Can't compare this label",
      message: `The scan wasn't sure what this fabric is, so ${detail}. Try another scan, or check the care tag.${skippedNote}`,
    };
  }

  if (
    reliabilityOptions?.syntheticOverride &&
    declared.some((fiber) => getFabricCategory(fiber) === 'Synthetic')
  ) {
    return {
      ...base,
      status: 'weak',
      title: 'Aligns with synthetic prediction',
      message: `This looks like a synthetic fabric, which fits the ${listNames(declared)} label.${skippedNote}`,
    };
  }

  // When the seller's stated label includes the model's top predicted category alongside
  // other declared fibers, do not flag a false mismatch: visual scanning predicts a single
  // likely category and cannot verify secondary fibers or stated percentages.
  if (missing.length > 0 && !topIncludedInDeclared) {
    const topLabel = topFabric ?? dominantFabric;
    return {
      ...base,
      status: 'mismatch',
      title: 'Prediction differs from stated label',
      message: `Your scan looks more like ${topLabel} than ${listNames(missing)}.${skippedNote}`,
    };
  }

  if (missing.length > 0 || weak.length > 0) {
    const parts: string[] = [];
    if (weak.length > 0) {
      parts.push(
        `the prediction score for ${listNames(weak.map((item) => `${item.fabric} (${item.percentage}%)`))} was low`,
      );
    }
    if (missing.length > 0) {
      parts.push(`${listNames(missing)} was not among the top matches`);
    }
    const lead = topIncludedInDeclared && topFabric
      ? `Your top match (${topFabric}) fits the stated label, though ${parts.join(' and ')}.`
      : `The prediction score for ${listNames(weak.map((item) => `${item.fabric} (${item.percentage}%)`))} was low.`;
    return {
      ...base,
      status: 'weak',
      title: 'Partially aligns with prediction',
      message: `${lead} A photo scan picks one main fabric and can't verify blend percentages.${skippedNote}`,
    };
  }

  return {
    ...base,
    status: 'match',
    title: 'Aligns with prediction',
    message: skippedNote.trim(),
  };
}
