import type { MaterialEligibilityResult } from '@/features/scan/lib/ml/model1/types';
import {
  continueLegacyToModel2IfConfirmed,
  continueToModel2IfConfirmed,
  continueUncertainToModel2IfConfirmed,
  eligibilityPrecheckReason,
  model1CapturePrecheckReason,
} from '@/features/scan/lib/ml/model1/workflow';

const result = (route: MaterialEligibilityResult['route']): MaterialEligibilityResult => ({
  candidateId: 'candidate', modelVersion: 'version', modelSha256: 'hash',
  nonFabricMax: 0.1, fabricMin: 0.7, captureCount: 3, captures: [], route,
  reason: 'model_scores', inferenceMs: 1, totalMs: 2, researchOnly: true,
});

describe('Model 1 guarded workflow', () => {
  it('requires the actual-lens live-camera quality contract', () => {
    expect(eligibilityPrecheckReason({ captureCount: 3, captureType: 'live_camera', lensConfirmed: true, sharpnessCheck: 'passed' })).toBeNull();
    expect(eligibilityPrecheckReason({ captureCount: 3, captureType: 'live_camera', lensConfirmed: false, sharpnessCheck: 'passed' })).toBe('lens_unconfirmed');
    expect(eligibilityPrecheckReason({ captureCount: 1, captureType: 'gallery', lensConfirmed: true, sharpnessCheck: 'passed' })).toBe('capture_domain');
    expect(eligibilityPrecheckReason({ captureCount: 2, captureType: 'live_camera', lensConfirmed: true, sharpnessCheck: 'passed' })).toBe('capture_count');
    expect(eligibilityPrecheckReason({ captureCount: 3, captureType: 'live_camera', lensConfirmed: true, sharpnessCheck: 'overridden' })).toBe('quality_overridden');
    expect(eligibilityPrecheckReason({ captureCount: 3, captureType: 'live_camera', lensConfirmed: true, sharpnessCheck: 'unchecked' })).toBe('quality_unchecked');
  });

  it('separates legacy-compatible capture blockers from lens confirmation', () => {
    expect(model1CapturePrecheckReason({ captureCount: 3, captureType: 'live_camera', sharpnessCheck: 'passed' })).toBeNull();
    expect(model1CapturePrecheckReason({ captureCount: 1, captureType: 'gallery', sharpnessCheck: 'passed' })).toBe('capture_domain');
    expect(model1CapturePrecheckReason({ captureCount: 1, captureType: 'system_camera', sharpnessCheck: 'passed' })).toBe('capture_domain');
    expect(model1CapturePrecheckReason({ captureCount: 3, captureType: 'live_camera', sharpnessCheck: 'overridden' })).toBe('quality_overridden');
  });

  it.each(['non_fabric', 'uncertain'] as const)('never invokes Model 2 for a %s route', async (route) => {
    const runModel2 = jest.fn(async () => 'should not run');
    const outcome = await continueToModel2IfConfirmed(result(route), true, runModel2);
    expect(outcome.started).toBe(false);
    expect(runModel2).not.toHaveBeenCalled();
  });

  it('does not invoke Model 2 for Fabric until the user confirms', async () => {
    const runModel2 = jest.fn(async () => 'identified');
    expect((await continueToModel2IfConfirmed(result('fabric'), false, runModel2)).started).toBe(false);
    expect(runModel2).not.toHaveBeenCalled();
    const outcome = await continueToModel2IfConfirmed(result('fabric'), true, runModel2);
    expect(outcome).toEqual({ started: true, value: 'identified' });
    expect(runModel2).toHaveBeenCalledTimes(1);
  });

  it('allows only an explicitly confirmed Uncertain decision to continue unverified', async () => {
    const runModel2 = jest.fn(async () => 'unverified result');
    expect((await continueUncertainToModel2IfConfirmed(result('uncertain'), false, runModel2)).started).toBe(false);
    expect((await continueUncertainToModel2IfConfirmed(result('non_fabric'), true, runModel2)).started).toBe(false);
    expect(runModel2).not.toHaveBeenCalled();
    expect(await continueUncertainToModel2IfConfirmed(result('uncertain'), true, runModel2)).toEqual({
      started: true,
      value: 'unverified result',
    });
    expect(runModel2).toHaveBeenCalledTimes(1);
  });

  it('requires explicit confirmation before the unverified legacy path invokes Model 2', async () => {
    const runModel2 = jest.fn(async () => 'legacy result');
    expect((await continueLegacyToModel2IfConfirmed('capture_domain', false, runModel2)).started).toBe(false);
    expect(runModel2).not.toHaveBeenCalled();
    expect(await continueLegacyToModel2IfConfirmed('capture_domain', true, runModel2)).toEqual({
      started: true,
      value: 'legacy result',
    });
    expect(runModel2).toHaveBeenCalledTimes(1);
  });
});

