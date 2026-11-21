import type { CaptureType, SharpnessCheckStatus } from '@/data/scans/mock-data';
import {
  MODEL1_CANDIDATE_ID,
  MODEL1_FABRIC_MIN,
  MODEL1_NON_FABRIC_MAX,
  MODEL1_REQUIRED_CAPTURES,
  MODEL1_SHA256,
  MODEL1_VERSION,
} from '@/features/scan/lib/ml/model1/constants';
import type {
  LegacyEligibilityReason,
  MaterialEligibilityReason,
  MaterialEligibilityResult,
} from '@/features/scan/lib/ml/model1/types';

const LEGACY_REASONS: readonly LegacyEligibilityReason[] = [
  'capture_domain',
  'capture_count',
  'quality_unchecked',
  'quality_overridden',
];

export function eligibilityPrecheckReason(input: {
  captureCount: number;
  captureType: CaptureType;
  lensConfirmed: boolean;
  sharpnessCheck: SharpnessCheckStatus;
}): Exclude<MaterialEligibilityReason, 'model_scores'> | null {
  if (!input.lensConfirmed) return 'lens_unconfirmed';
  if (input.captureType !== 'live_camera') return 'capture_domain';
  if (input.captureCount !== MODEL1_REQUIRED_CAPTURES) return 'capture_count';
  if (input.sharpnessCheck === 'overridden') return 'quality_overridden';
  if (input.sharpnessCheck !== 'passed') return 'quality_unchecked';
  return null;
}

export function model1CapturePrecheckReason(input: {
  captureCount: number;
  captureType: CaptureType;
  sharpnessCheck: SharpnessCheckStatus;
}): LegacyEligibilityReason | null {
  const reason = eligibilityPrecheckReason({ ...input, lensConfirmed: true });
  return reason === 'lens_unconfirmed' ? null : reason;
}

export function uncertainEligibilityResult(
  reason: Exclude<MaterialEligibilityReason, 'model_scores'>,
  captureCount: number,
): MaterialEligibilityResult {
  return {
    candidateId: MODEL1_CANDIDATE_ID,
    modelVersion: MODEL1_VERSION,
    modelSha256: MODEL1_SHA256,
    nonFabricMax: MODEL1_NON_FABRIC_MAX,
    fabricMin: MODEL1_FABRIC_MIN,
    captureCount,
    captures: [],
    route: 'uncertain',
    reason,
    inferenceMs: 0,
    totalMs: 0,
    researchOnly: true,
  };
}

export async function continueToModel2IfConfirmed<T>(
  result: MaterialEligibilityResult,
  userConfirmed: boolean,
  runModel2: () => Promise<T>,
): Promise<{ started: boolean; value?: T }> {
  if (result.route !== 'fabric' || !userConfirmed) return { started: false };
  return { started: true, value: await runModel2() };
}

export async function continueUncertainToModel2IfConfirmed<T>(
  result: MaterialEligibilityResult,
  userConfirmed: boolean,
  runModel2: () => Promise<T>,
): Promise<{ started: boolean; value?: T }> {
  if (result.route !== 'uncertain' || !userConfirmed) return { started: false };
  return { started: true, value: await runModel2() };
}

export async function continueLegacyToModel2IfConfirmed<T>(
  reason: LegacyEligibilityReason,
  userConfirmed: boolean,
  runModel2: () => Promise<T>,
): Promise<{ started: boolean; value?: T }> {
  if (!userConfirmed || !LEGACY_REASONS.includes(reason)) return { started: false };
  return { started: true, value: await runModel2() };
}

