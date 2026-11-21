import type { RawPixelData } from 'react-native-nitro-image';

import { MODEL1_INPUT_SIZE } from '@/features/scan/lib/ml/model1/constants';
import {
  centerSquareBounds,
  model1RgbFloat32FromRaw,
} from '@/features/scan/lib/ml/model1/preprocess';

describe('Model 1 preprocessing contract', () => {
  it('uses a centered square for portrait and landscape images', () => {
    expect(centerSquareBounds(640, 480)).toEqual({ startX: 80, startY: 0, endX: 560, endY: 480 });
    expect(centerSquareBounds(480, 640)).toEqual({ startX: 0, startY: 80, endX: 480, endY: 560 });
    expect(centerSquareBounds(480, 480)).toEqual({ startX: 0, startY: 0, endX: 480, endY: 480 });
  });

  it('drops alpha but preserves float32 RGB values in the external 0-255 range', () => {
    const rgba = new Uint8Array(MODEL1_INPUT_SIZE * MODEL1_INPUT_SIZE * 4);
    rgba.set([0, 127, 255, 33], 0);
    rgba.set([255, 1, 2, 200], rgba.length - 4);
    const raw = {
      buffer: rgba.buffer,
      width: MODEL1_INPUT_SIZE,
      height: MODEL1_INPUT_SIZE,
      pixelFormat: 'RGBA',
    } as RawPixelData;

    const tensor = model1RgbFloat32FromRaw(raw);
    expect(tensor).toBeInstanceOf(Float32Array);
    expect(tensor).toHaveLength(MODEL1_INPUT_SIZE * MODEL1_INPUT_SIZE * 3);
    expect(Array.from(tensor.slice(0, 3))).toEqual([0, 127, 255]);
    expect(Array.from(tensor.slice(-3))).toEqual([255, 1, 2]);
  });

  it('rejects dimensions or pixel formats that differ from the frozen contract', () => {
    expect(() =>
      model1RgbFloat32FromRaw({
        buffer: new ArrayBuffer(4),
        width: 1,
        height: 1,
        pixelFormat: 'RGBA',
      } as RawPixelData),
    ).toThrow(/Unreadable Model 1 pixels/);
  });
});

