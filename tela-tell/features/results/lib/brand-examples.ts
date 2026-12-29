import catalog from '@/data/fabrics/brand-examples-catalog.json';
import { SUPPORTED_FABRICS, type SupportedFabric } from '@/data/fabrics/fabrics';
import type { ScanCaptureMeta, ScanResult } from '@/data/scans/mock-data';
import { MODEL1_REQUIRED_CAPTURES } from '@/features/scan/lib/ml/model1/constants';
import { routeEligibilityScore } from '@/features/scan/lib/ml/model1/routing';

const MAX_BRANDS = 5;
const NO_BRANDS: readonly string[] = [];
const PRODUCT_URL = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/[^\s?#]+(?:[?#][^\s]*)?$/i;
const PRODUCT_CHECK_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isSupportedFabric(value: unknown): value is SupportedFabric {
  return SUPPORTED_FABRICS.some((fabric) => fabric === value);
}

function brandKey(mainClass: string, brand: string): string {
  return JSON.stringify([mainClass, brand.trim().toLowerCase()]);
}

export function buildBrandExamplesIndex(raw: unknown): ReadonlyMap<SupportedFabric, readonly string[]> {
  const examples = new Map<SupportedFabric, readonly string[]>();
  if (
    !isRecord(raw) ||
    raw.lookupMode !== 'TOP_1_MAIN_CLASS' ||
    !hasText(raw.researchCheckedOn) || !PRODUCT_CHECK_DATE.test(raw.researchCheckedOn) ||
    !isRecord(raw.brandNamesByMainClass) ||
    !Array.isArray(raw.evidenceRecords) ||
    !Array.isArray(raw.safetyHoldRecords) ||
    !Array.isArray(raw.candidateBrandsNotApproved) ||
    !raw.candidateBrandsNotApproved.every(hasText)
  ) return examples;

  const candidates = new Set(raw.candidateBrandsNotApproved.map((name) => name.trim().toLowerCase()));
  const held = new Set<string>();
  for (const entry of raw.safetyHoldRecords) {
    if (!isRecord(entry) || !isSupportedFabric(entry.mainClass) || !hasText(entry.brand)) return examples;
    held.add(brandKey(entry.mainClass, entry.brand));
  }

  const documented = new Set<string>();
  const verification = `official product description checked ${raw.researchCheckedOn}`;
  for (const entry of raw.evidenceRecords) {
    if (
      isRecord(entry) && isSupportedFabric(entry.mainClass) && hasText(entry.brand) &&
      hasText(entry.id) && hasText(entry.product) && hasText(entry.productClaim) &&
      entry.market === 'PH' && hasText(entry.scope) && entry.verification === verification &&
      entry.status === undefined && hasText(entry.sourceUrl) && PRODUCT_URL.test(entry.sourceUrl)
    ) {
      documented.add(brandKey(entry.mainClass, entry.brand));
    }
  }

  for (const fabric of SUPPORTED_FABRICS) {
    const names = raw.brandNamesByMainClass[fabric];
    if (fabric === 'Leather' || fabric === 'Suede' || !Array.isArray(names)) continue;

    const approved: string[] = [];
    const seen = new Set<string>();
    for (const name of names) {
      if (!hasText(name) || name !== name.trim() || candidates.has(name.toLowerCase())) continue;
      const key = brandKey(fabric, name);
      if (seen.has(key) || held.has(key) || !documented.has(key)) continue;
      seen.add(key);
      approved.push(name);
      if (approved.length === MAX_BRANDS) break;
    }
    if (approved.length > 0) examples.set(fabric, approved);
  }
  return examples;
}

const brandExamples = buildBrandExamplesIndex(catalog);

function passedLiveFabricGate(capture: ScanCaptureMeta | undefined): boolean {
  const eligibility = capture?.eligibility;
  return (
    capture?.captureType === 'live_camera' &&
    capture.burstCount === MODEL1_REQUIRED_CAPTURES &&
    capture.sharpnessCheck === 'passed' &&
    (eligibility?.workflow === 'live_assumed_200x_model1' ||
      eligibility?.workflow === 'verified_200x_model1') &&
    eligibility.reason === 'model_scores' &&
    eligibility.route === 'fabric' &&
    eligibility.model1Evaluated === true &&
    eligibility.userConfirmedModel2 === true &&
    eligibility.captureCount === MODEL1_REQUIRED_CAPTURES &&
    Array.isArray(eligibility.captures) &&
    eligibility.captures.length === MODEL1_REQUIRED_CAPTURES &&
    eligibility.captures.every((photo, index) =>
      photo?.capture === index + 1 && photo.route === 'fabric' &&
      typeof photo.score === 'number' && photo.score <= 1 &&
      routeEligibilityScore(photo.score) === 'fabric'
    )
  );
}

export function getBrandExamplesForResult(
  result: ScanResult,
  expectedMainFabric: SupportedFabric,
): readonly string[] {
  if (!passedLiveFabricGate(result.capture)) return NO_BRANDS;

  const { compositions } = result;
  if (
    !Array.isArray(compositions) || compositions.length === 0 ||
    !compositions.every((item) =>
      isSupportedFabric(item?.material) && Number.isFinite(item.percentage) &&
      item.percentage >= 0 && item.percentage <= 100
    ) ||
    new Set(compositions.map((item) => item.material)).size !== compositions.length
  ) return NO_BRANDS;

  const top = compositions.reduce((best, item) => item.percentage > best.percentage ? item : best);
  if (!isSupportedFabric(top.material) || top.material !== result.dominantFabric ||
      top.material !== expectedMainFabric) return NO_BRANDS;

  return brandExamples.get(top.material) ?? NO_BRANDS;
}
