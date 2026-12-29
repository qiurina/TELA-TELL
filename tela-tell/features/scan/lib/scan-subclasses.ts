import { resolveFabricAlias, SUPPORTED_FABRICS, type SupportedFabric } from '@/data/fabrics/fabrics';
import type { ScanSubclassItem, ScanSubclasses } from '@/data/scans/mock-data';
import type { SubclassSummary } from '@/features/scan/lib/ml/subclass-scores';
import { findSubclass, SUB37_LABELS_SHA256, SUB37_TAXONOMY, type Taxonomy } from '@/features/scan/lib/ml/taxonomy';

// Phase 3 of the 37-subclass work: how optional subclass predictions are checked and saved.
//
// The saved data holds names and scores only. Whether a subclass is verified, or whether fiber
// advice must be withheld for it, is looked up at display time (material-caveats.ts), so an
// old scan can never keep a stale "verified" flag.

export const SUB37_TAXONOMY_ID = `sub37-${SUB37_LABELS_SHA256.slice(0, 8)}`;

// Pre-rename sub37 taxonomy hash (before color words were removed from Nylon Organza / Nylon Satin).
// Keeping this in the versioned registry lets older saved sub37 scans load and round-trip cleanly.
export const LEGACY_SUB37_COLOR_TAXONOMY_ID = 'sub37-f8afc42e';

export type TaxonomyRegistration = {
  taxonomy: Taxonomy;
  canonicalTaxonomyId: string;
  idAliases?: Readonly<Record<string, string>>;
};

const LEGACY_NYLON_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'Nylon/Nylon Organza Blue': 'Nylon/Nylon Organza',
  'Nylon/Nylon Satin Pink': 'Nylon/Nylon Satin',
});

// Versioned registry of supported subclass taxonomies. Future taxonomies (such as sub39) register
// here alongside sub37 so existing saved scans and new scans coexist safely in SQLite and backups.
export const SUPPORTED_TAXONOMIES: Readonly<Record<string, TaxonomyRegistration>> = Object.freeze({
  [SUB37_TAXONOMY_ID]: Object.freeze({
    taxonomy: SUB37_TAXONOMY,
    canonicalTaxonomyId: SUB37_TAXONOMY_ID,
  }),
  [LEGACY_SUB37_COLOR_TAXONOMY_ID]: Object.freeze({
    taxonomy: SUB37_TAXONOMY,
    canonicalTaxonomyId: SUB37_TAXONOMY_ID,
    idAliases: LEGACY_NYLON_ALIASES,
  }),
});

export function resolveTaxonomyRegistration(taxonomyId: unknown): TaxonomyRegistration | null {
  if (typeof taxonomyId !== 'string') {
    return null;
  }
  return Object.prototype.hasOwnProperty.call(SUPPORTED_TAXONOMIES, taxonomyId)
    ? SUPPORTED_TAXONOMIES[taxonomyId]
    : null;
}

export function isKnownTaxonomyId(taxonomyId: unknown): boolean {
  return resolveTaxonomyRegistration(taxonomyId) !== null;
}

export const MAX_SAVED_SUBCLASSES = 3;

const MAX_MODEL_VERSION_LENGTH = 120;
// Scores are rounded percentages, so allow a little drift above 100.
const SCORE_SUM_TOLERANCE = 3;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Returns clean subclass data, or undefined when anything about it is wrong. It never throws,
// so bad subclass data can only ever mean "no subclass data", never a lost scan.
// `expectedParent` is the scan's own main fabric; null means it could not be worked out.
export function normalizeScanSubclasses(
  value: unknown,
  expectedParent: string | null,
): ScanSubclasses | undefined {
  if (!isRecord(value) || expectedParent === null) {
    return undefined;
  }
  const { taxonomyId, modelVersion, parent, items, hierarchicalDisagreement } = value;

  const registration = resolveTaxonomyRegistration(taxonomyId);
  if (!registration) {
    return undefined;
  }
  if (
    hierarchicalDisagreement !== undefined &&
    typeof hierarchicalDisagreement !== 'boolean'
  ) {
    return undefined;
  }
  if (
    typeof modelVersion !== 'string' ||
    modelVersion.trim().length === 0 ||
    modelVersion.length > MAX_MODEL_VERSION_LENGTH
  ) {
    return undefined;
  }
  if (typeof parent !== 'string' || !(SUPPORTED_FABRICS as readonly string[]).includes(parent)) {
    return undefined;
  }
  if (parent !== expectedParent) {
    return undefined;
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_SAVED_SUBCLASSES) {
    return undefined;
  }

  const seen = new Set<string>();
  const clean: ScanSubclassItem[] = [];
  let previousScore = Infinity;
  let previousJoint = Infinity;
  let scoreSum = 0;
  let jointSum = 0;
  for (const item of items as unknown[]) {
    if (!isRecord(item) || typeof item.id !== 'string') {
      return undefined;
    }
    const resolvedId = registration.idAliases?.[item.id] ?? item.id;
    const entry = findSubclass(resolvedId, registration.taxonomy);
    if (!entry || entry.parent !== parent || seen.has(entry.id)) {
      return undefined;
    }
    const score = item.score;
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100) {
      return undefined;
    }
    const rounded = Math.round(score);
    if (rounded > previousScore) {
      return undefined;
    }
    let roundedJoint: number | undefined;
    if (item.jointPercent !== undefined) {
      const joint = item.jointPercent;
      if (typeof joint !== 'number' || !Number.isFinite(joint) || joint < 0 || joint > 100) {
        return undefined;
      }
      roundedJoint = Math.round(joint);
      if (roundedJoint > previousJoint || roundedJoint > rounded + SCORE_SUM_TOLERANCE) {
        return undefined;
      }
      previousJoint = roundedJoint;
      jointSum += roundedJoint;
    }
    seen.add(entry.id);
    previousScore = rounded;
    scoreSum += rounded;
    // The name always comes from the taxonomy, so a stored name can never differ from the id.
    clean.push({
      id: entry.id,
      name: entry.name,
      score: rounded,
      ...(roundedJoint !== undefined ? { jointPercent: roundedJoint } : {}),
    });
  }
  if (scoreSum > 100 + SCORE_SUM_TOLERANCE || jointSum > 100 + SCORE_SUM_TOLERANCE) {
    return undefined;
  }

  return {
    taxonomyId: registration.canonicalTaxonomyId,
    modelVersion: modelVersion.trim(),
    parent: parent as SupportedFabric,
    items: clean,
    ...(hierarchicalDisagreement === true ? { hierarchicalDisagreement: true } : {}),
  };
}

// Turns a Phase 1 summary into the saved shape. Pure: it is not called by scanning yet.
export function buildScanSubclasses(
  summary: SubclassSummary,
  modelVersion: string,
): ScanSubclasses | undefined {
  if (summary.subclasses.length === 0) {
    return undefined;
  }
  return normalizeScanSubclasses(
    {
      taxonomyId: SUB37_TAXONOMY_ID,
      modelVersion,
      parent: summary.selectedFabric,
      items: summary.subclasses.slice(0, MAX_SAVED_SUBCLASSES).map((item) => ({
        id: item.id,
        name: item.name,
        score: item.withinParentPercent,
        jointPercent: item.jointPercent,
      })),
      ...(summary.hierarchicalDisagreement ? { hierarchicalDisagreement: true } : {}),
    },
    summary.selectedFabric,
  );
}

// Used where scans are saved and read. A scan without a `subclasses` key comes back as the very
// same object; a scan with invalid subclass data comes back without it, everything else intact.
export function withValidSubclasses<T extends object>(scan: T): T {
  if (!('subclasses' in scan)) {
    return scan;
  }
  const { subclasses, ...rest } = scan as T & { subclasses?: unknown; dominantFabric?: unknown };
  const dominant = (scan as { dominantFabric?: unknown }).dominantFabric;
  const expectedParent = typeof dominant === 'string' ? resolveFabricAlias(dominant) : null;
  const valid = normalizeScanSubclasses(subclasses, expectedParent);
  return (valid ? { ...rest, subclasses: valid } : rest) as T;
}
