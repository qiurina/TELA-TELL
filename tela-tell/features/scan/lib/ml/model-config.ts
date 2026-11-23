import { SUB37_LABELS_SHA256 } from '@/features/scan/lib/ml/taxonomy';
import { SUB37_TAXONOMY_ID } from '@/features/scan/lib/scan-subclasses';

// ONE switch chooses the model for a build: the environment variable EXPO_PUBLIC_MODEL2_MODE.
//
//   (not set, or anything else)  the original 12-output Model 2. This is the default and the rollback.
//   sub37                        the 37-output development candidate, with the Top 3 subclass card.
//
// It is read when the app is bundled, so after changing it restart Metro with `npx expo start -c`.
// Where it is set: `.env.development.local` for local development runs (git-ignored, never uploaded
// to EAS), and the `sub37-internal` profile in eas.json for the internal test APK. A production
// build sets nothing, so it uses the original Model 2.
//
// The 37-output model is for DEVELOPMENT TESTING only. Its "approved" flag below means "allowed in a
// development test build". It is not research validation and not production approval: the data has
// frame leakage (same-clip split), and every one of the 37 subclasses is still unverified.
//
// Even when sub37 is requested, nothing changes unless SUB37_MODEL is complete (see describeModelProblem).
// Anything less falls back to the original 12-output Model 2 and hides the subclass card.

export type ModelRequest = 'legacy12' | 'sub37';

export type Sub37ModelDescriptor = {
  // Saved with every scan this model produces, and checked before the subclass card shows.
  version: string;
  // SHA-256 of the bundled .tflite file (64 hex characters).
  modelSha256: string;
  // Must equal the pinned hash of the 37-subclass labels file.
  labelsSha256: string;
  // Must equal the taxonomy the app knows (SUB37_TAXONOMY_ID).
  taxonomyId: string;
  // The app owner sets this to true only after validation, or for an internal test build.
  approved: boolean;
  // Returns the bundled asset id. Only called after every other check passed.
  loadAsset: () => number;
};

export type ModelPlan =
  | { mode: 'legacy12' }
  | { mode: 'sub37'; version: string; loadAsset: () => number };

export const LEGACY_PLAN: ModelPlan = Object.freeze({ mode: 'legacy12' });

export type ModelMode = 'legacy12' | 'sub37';

// Exactly "sub37" turns the new model on. Anything else (missing, empty, a typo, other case) is the
// original model, so a mistake can only ever mean "use the current model".
export function resolveModelMode(value: unknown): ModelMode {
  return value === 'sub37' ? 'sub37' : 'legacy12';
}

export const MODEL_MODE: ModelMode = resolveModelMode(process.env.EXPO_PUBLIC_MODEL2_MODE);

// Which model scanning uses.
export const MODEL_REQUEST: ModelRequest = MODEL_MODE;

// Whether the Results screen may show the Top 3 subclass card. It follows the model mode.
export const SUBCLASS_RESULTS_REQUEST: boolean = MODEL_MODE === 'sub37';

// The development candidate bundled in assets/models/sub37/. The original Model 2 files are untouched.
// Version = model family + stage + first 8 hex of the file's SHA-256. It is saved with every scan
// made by this model, so these scans can always be told apart from the original model's.
export const SUB37_MODEL: Sub37ModelDescriptor | null = {
  version: 'efficientnet-lite0-sub37-dev-2af94c56',
  modelSha256: '2af94c5621296233f630c9c6fe4d7c582056474c3270fa4838b98add10c28c5d',
  labelsSha256: SUB37_LABELS_SHA256,
  taxonomyId: SUB37_TAXONOMY_ID,
  // Allowed in a development test build only. Not validation, not production approval.
  approved: true,
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  loadAsset: () => require('@/assets/models/sub37/sub37_v1_f32.tflite'),
};

const MAX_VERSION_LENGTH = 120;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;

// Returns the first problem found with a descriptor, or null when it is complete and approved.
export function describeModelProblem(descriptor: Sub37ModelDescriptor | null | undefined): string | null {
  if (!descriptor || typeof descriptor !== 'object') {
    return 'no 37-output model is described';
  }
  if (
    typeof descriptor.version !== 'string' ||
    descriptor.version.trim().length === 0 ||
    descriptor.version.length > MAX_VERSION_LENGTH
  ) {
    return 'the model version is missing or invalid';
  }
  if (typeof descriptor.modelSha256 !== 'string' || !SHA256_PATTERN.test(descriptor.modelSha256)) {
    return 'the model file hash is missing or invalid';
  }
  if (descriptor.labelsSha256 !== SUB37_LABELS_SHA256) {
    return 'the labels file does not match the pinned taxonomy';
  }
  if (descriptor.taxonomyId !== SUB37_TAXONOMY_ID) {
    return 'the taxonomy id does not match';
  }
  if (typeof descriptor.loadAsset !== 'function') {
    return 'the model file is not bundled';
  }
  if (descriptor.approved !== true) {
    return 'the model is not approved';
  }
  return null;
}

// Decides which model scanning uses. It never throws and it never returns 'sub37' unless every
// check passed, so a wrong or missing setting can only ever mean "use the current model".
export function resolveModelPlan(
  request: unknown,
  descriptor: Sub37ModelDescriptor | null | undefined,
): { plan: ModelPlan; reason: string | null } {
  if (request !== 'sub37') {
    return { plan: LEGACY_PLAN, reason: null };
  }
  const problem = describeModelProblem(descriptor);
  if (problem !== null || !descriptor) {
    return { plan: LEGACY_PLAN, reason: problem ?? 'no 37-output model is described' };
  }
  return {
    plan: Object.freeze({ mode: 'sub37', version: descriptor.version.trim(), loadAsset: descriptor.loadAsset }),
    reason: null,
  };
}

// Decides whether the Results screen may show the subclass card at all, and for which model
// version. A card is shown only for scans made by this exact approved version.
export function resolveSubclassUi(
  request: unknown,
  descriptor: Sub37ModelDescriptor | null | undefined,
): { enabled: boolean; approvedModelVersion: string | null } {
  if (request !== true || describeModelProblem(descriptor) !== null || !descriptor) {
    return { enabled: false, approvedModelVersion: null };
  }
  return { enabled: true, approvedModelVersion: descriptor.version.trim() };
}

const RESOLVED_MODEL = resolveModelPlan(MODEL_REQUEST, SUB37_MODEL);

export const ACTIVE_MODEL_PLAN: ModelPlan = RESOLVED_MODEL.plan;
export const ACTIVE_MODEL_PLAN_FALLBACK_REASON: string | null = RESOLVED_MODEL.reason;

export const SUBCLASS_UI = resolveSubclassUi(SUBCLASS_RESULTS_REQUEST, SUB37_MODEL);
