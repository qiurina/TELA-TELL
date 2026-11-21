import type { Image, RawPixelData } from 'react-native-nitro-image';

import { MODEL1_INPUT_SIZE } from '@/features/scan/lib/ml/model1/constants';

type ImageFactory = { loadFromFileAsync(filePath: string): Promise<Image> };

export type CenterSquareBounds = {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
};

function nitroImages(): ImageFactory {
  // Native and fully offline. Keeping the require local makes Jest and web
  // imports safe without changing the production Model 2 preprocessing path.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('react-native-nitro-image').Images as ImageFactory;
}

export function centerSquareBounds(width: number, height: number): CenterSquareBounds {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error(`Invalid Model 1 image size: ${width}x${height}.`);
  }
  const side = Math.min(Math.floor(width), Math.floor(height));
  const startX = Math.floor((Math.floor(width) - side) / 2);
  const startY = Math.floor((Math.floor(height) - side) / 2);
  return { startX, startY, endX: startX + side, endY: startY + side };
}

export function model1RgbFloat32FromRaw(raw: RawPixelData): Float32Array {
  const expectedBytes = MODEL1_INPUT_SIZE * MODEL1_INPUT_SIZE * 4;
  if (
    raw.width !== MODEL1_INPUT_SIZE ||
    raw.height !== MODEL1_INPUT_SIZE ||
    raw.pixelFormat !== 'RGBA' ||
    raw.buffer.byteLength !== expectedBytes
  ) {
    throw new Error(
      `Unreadable Model 1 pixels (${raw.pixelFormat}, ${raw.width}x${raw.height}).`,
    );
  }

  const rgba = new Uint8Array(raw.buffer);
  const rgb = new Float32Array(MODEL1_INPUT_SIZE * MODEL1_INPUT_SIZE * 3);
  let target = 0;
  for (let source = 0; source < rgba.length; source += 4) {
    // Preserve external TFLite input values in [0,255]. The frozen model graph,
    // not the app, multiplies these values by 1/255 and clips to [0,1].
    rgb[target++] = rgba[source];
    rgb[target++] = rgba[source + 1];
    rgb[target++] = rgba[source + 2];
  }
  return rgb;
}

export async function imageToModel1Input(uri: string): Promise<Float32Array> {
  const image = await nitroImages().loadFromFileAsync(uri);
  const bounds = centerSquareBounds(image.width, image.height);
  const square =
    image.width === image.height
      ? image
      : await image.cropAsync(bounds.startX, bounds.startY, bounds.endX, bounds.endY);
  // Android's filtered Bitmap resize is bilinear. Physical-device golden-image
  // parity remains required before this research prototype can be deployed.
  const resized = await square.resizeAsync(MODEL1_INPUT_SIZE, MODEL1_INPUT_SIZE);
  const raw = await resized.toRawPixelDataAsync(false);
  return model1RgbFloat32FromRaw(raw);
}

