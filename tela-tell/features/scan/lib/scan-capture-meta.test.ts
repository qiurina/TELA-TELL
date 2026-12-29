import { MODEL_VERSION } from '@/features/scan/lib/ml/constants';
import { buildCaptureMeta } from '@/features/scan/lib/scan-capture-meta';

describe('buildCaptureMeta', () => {
  const run = { burstCount: 3, inferenceMs: 120, totalMs: 940 };

  it('does not invent a lens answer when the screen no longer asks for one', () => {
    const meta = buildCaptureMeta(
      { captureType: 'gallery', sharpness: 50, sharpnessCheck: 'passed' },
      run,
    );
    expect(JSON.parse(JSON.stringify(meta))).not.toHaveProperty('clipOnLens');
    expect(meta.burstCount).toBe(3);
    expect(meta.sharpness).toBe(50);
  });

  it('combines the capture facts, the model version and the run measurements', () => {
    expect(
      buildCaptureMeta(
        { captureType: 'live_camera', clipOnLens: true, sharpness: 1234.56, sharpnessCheck: 'passed' },
        run,
      ),
    ).toEqual({
      captureType: 'live_camera',
      clipOnLens: true,
      modelVersion: MODEL_VERSION,
      burstCount: 3,
      inferenceMs: 120,
      totalMs: 940,
      sharpness: 1234.6,
      sharpnessCheck: 'passed',
    });
  });

  it('records each photo\'s own sharpness, rounded, in capture order, with nulls kept', () => {
    const meta = buildCaptureMeta(
      {
        captureType: 'live_camera',
        clipOnLens: false,
        sharpness: 812.44,
        sharpnessPerPhoto: [95.26, 812.44, null],
        sharpnessCheck: 'passed',
      },
      run,
    );
    expect(meta.sharpnessPerPhoto).toEqual([95.3, 812.4, null]);
    expect(meta.sharpness).toBe(812.4);
  });

  it('leaves the per-photo readings out when none were given, as for a legacy caller', () => {
    const meta = buildCaptureMeta(
      { captureType: 'gallery', clipOnLens: false, sharpness: 50, sharpnessCheck: 'overridden' },
      { burstCount: 1, inferenceMs: 40, totalMs: 300 },
    );
    expect(meta.sharpnessPerPhoto).toBeUndefined();
    expect(JSON.parse(JSON.stringify(meta))).not.toHaveProperty('sharpnessPerPhoto');
  });

  it('records the lighting readings per photo, rounded, with the notices raised', () => {
    const meta = buildCaptureMeta(
      {
        captureType: 'live_camera',
        clipOnLens: false,
        sharpness: 500,
        sharpnessCheck: 'passed',
        lighting: {
          perPhoto: [
            { meanLuma: 126.5081, darkShare: 0.0150825, clippedShare: 0.1234, unevenness: 0.28822 },
            null,
          ],
          warnings: ['bright_areas'],
        },
      },
      run,
    );
    expect(meta.lighting).toEqual({
      perPhoto: [{ meanLuma: 126.5, darkShare: 0.015, clippedShare: 0.123, unevenness: 0.288 }, null],
      warnings: ['bright_areas'],
    });
  });

  it('leaves the lighting out when none was given, as for a legacy caller', () => {
    const meta = buildCaptureMeta(
      { captureType: 'gallery', clipOnLens: false, sharpness: 50, sharpnessCheck: 'passed' },
      { burstCount: 1, inferenceMs: 40, totalMs: 300 },
    );
    expect(meta.lighting).toBeUndefined();
    expect(JSON.parse(JSON.stringify(meta))).not.toHaveProperty('lighting');
  });

  it('records an unmeasured sharpness as null, not 0', () => {
    const meta = buildCaptureMeta(
      { captureType: 'gallery', clipOnLens: false, sharpness: null, sharpnessCheck: 'unchecked' },
      { burstCount: 1, inferenceMs: 40, totalMs: 300 },
    );
    expect(meta.sharpness).toBeNull();
    expect(meta.sharpnessCheck).toBe('unchecked');
    expect(meta.burstCount).toBe(1);
  });

  it('keeps each capture type and the overridden state as given', () => {
    const meta = buildCaptureMeta(
      { captureType: 'system_camera', clipOnLens: false, sharpness: 12, sharpnessCheck: 'overridden' },
      run,
    );
    expect(meta.captureType).toBe('system_camera');
    expect(meta.sharpnessCheck).toBe('overridden');
  });

  it.each([
    { workflow: 'verified_200x_model1', clipOnLens: true, lensConfirmed: true },
    { workflow: 'live_assumed_200x_model1', clipOnLens: undefined, lensConfirmed: false },
  ] as const)('persists a defensive copy of $workflow evidence', ({ workflow, clipOnLens, lensConfirmed }) => {
    const eligibility = {
      candidateId: 'candidate', modelVersion: 'gate-v1', modelSha256: 'abc',
      nonFabricMax: 0.1, fabricMin: 0.7, captureCount: 3,
      captures: [{ capture: 1, score: 0.8, route: 'fabric' as const }],
      route: 'fabric' as const, reason: 'model_scores' as const,
      inferenceMs: 12, totalMs: 20, researchOnly: true as const,
      lensConfirmed, model1Approved: lensConfirmed, model1Evaluated: true,
      workflow, userConfirmedModel2: true,
    };
    const meta = buildCaptureMeta(
      { captureType: 'live_camera', clipOnLens, sharpness: 500, sharpnessCheck: 'passed', eligibility },
      run,
    );
    expect(meta.eligibility).toEqual(eligibility);
    expect(meta.eligibility).not.toBe(eligibility);
    expect(meta.eligibility?.captures).not.toBe(eligibility.captures);
    if (clipOnLens === undefined) {
      expect(JSON.parse(JSON.stringify(meta))).not.toHaveProperty('clipOnLens');
    } else {
      expect(meta.clipOnLens).toBe(true);
    }
  });

  it('persists the legacy path as unverified rather than Model 1-approved', () => {
    const eligibility = {
      candidateId: 'candidate', modelVersion: 'gate-v1', modelSha256: 'abc',
      nonFabricMax: 0.1, fabricMin: 0.7, captureCount: 1, captures: [],
      route: 'uncertain' as const, reason: 'capture_domain' as const,
      inferenceMs: 0, totalMs: 0, researchOnly: true as const,
      lensConfirmed: false, model1Approved: false, model1Evaluated: false,
      workflow: 'legacy_user_confirmed' as const, userConfirmedModel2: true,
    };
    const meta = buildCaptureMeta(
      { captureType: 'gallery', sharpness: 300, sharpnessCheck: 'passed', eligibility },
      { burstCount: 1, inferenceMs: 20, totalMs: 100 },
    );
    expect(meta.clipOnLens).toBeUndefined();
    expect(meta.eligibility).toEqual(eligibility);
    expect(meta.eligibility?.model1Evaluated).toBe(false);
    expect(meta.eligibility?.workflow).toBe('legacy_user_confirmed');
  });

  it('rounds and persists valid zoomFactor >= 1 and omits invalid or missing zoom', () => {
    const withZoom = buildCaptureMeta(
      { captureType: 'live_camera', zoomFactor: 1.654, sharpness: 500, sharpnessCheck: 'passed' },
      run,
    );
    expect(withZoom.zoomFactor).toBe(1.65);

    const invalidZoom = buildCaptureMeta(
      { captureType: 'live_camera', zoomFactor: 0.5, sharpness: 500, sharpnessCheck: 'passed' },
      run,
    );
    expect(JSON.parse(JSON.stringify(invalidZoom))).not.toHaveProperty('zoomFactor');
  });
});
