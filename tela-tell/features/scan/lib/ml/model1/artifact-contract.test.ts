import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import metadata from '@/assets/models/model1_fabric_gate.metadata.json';
import { MODEL1_FABRIC_MIN, MODEL1_NON_FABRIC_MAX, MODEL1_SHA256 } from '@/features/scan/lib/ml/model1/constants';

describe('bundled Model 1 artifact contract', () => {
  it('matches the frozen candidate hash, thresholds, and input scaling', () => {
    const path = join(__dirname, '../../../../../assets/models/model1_fabric_gate.tflite');
    const sha256 = createHash('sha256').update(readFileSync(path)).digest('hex');
    expect(sha256).toBe(MODEL1_SHA256);
    expect(metadata.modelSha256).toBe(MODEL1_SHA256);
    expect(metadata.thresholds).toEqual({ nonFabricMax: MODEL1_NON_FABRIC_MAX, fabricMin: MODEL1_FABRIC_MIN });
    expect(metadata.input.externalRange).toEqual([0, 255]);
    expect(metadata.input.geometry).toBe('center_square_crop_then_bilinear_resize_with_antialias');
    expect(metadata.input.postResize).toBe('clip_0_255_cast_uint8_then_cast_float32');
    expect(metadata.input.modelInternalScaling).toContain('1/255');
    expect(metadata.androidRuntimeParity.status).toContain('requires physical-device');
  });
});

