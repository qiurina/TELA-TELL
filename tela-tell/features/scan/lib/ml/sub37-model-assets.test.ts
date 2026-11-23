import { createHash } from 'crypto';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { SUB37_MODEL } from '@/features/scan/lib/ml/model-config';
import { SUB37_LABELS_SHA256, SUB37_TAXONOMY } from '@/features/scan/lib/ml/taxonomy';

// Integrity checks for the bundled 37-output DEVELOPMENT model and for the original Model 2 that
// stays beside it. Run on every `npm test`, so a swapped, damaged or overwritten file is caught.

const MODELS = join(__dirname, '../../../../assets/models');
const SUB37 = join(MODELS, 'sub37');

const sha256 = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const json = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

type Metadata = {
  tflite_sha256: string;
  labels_sha256: string;
  outputs: number;
  output_order: string[];
  input: { shape: number[]; dtype: string; range: string };
  quantization: string;
  status: string;
  parity_top1_same: string;
};
type Labels = { subclasses: string[]; classes: string[]; sub2cls: number[]; input_size: number[] };

const TFLITE = join(SUB37, 'sub37_v1_f32.tflite');
const META = join(SUB37, 'sub37_v1_f32.metadata.json');
const LABELS_COPY = join(SUB37, 'sub37_v1_f32.labels_sub37.json');
const LABELS = join(SUB37, 'labels_sub37.json');

describe('the 37-output development model file', () => {
  it('is the exact file that was exported and checked: size and SHA-256', () => {
    expect(statSync(TFLITE).size).toBe(13616684);
    expect(sha256(TFLITE)).toBe('2af94c5621296233f630c9c6fe4d7c582056474c3270fa4838b98add10c28c5d');
  });

  it('matches the hash written in the model description, the metadata and the version name', () => {
    const meta = json<Metadata>(META);
    expect(SUB37_MODEL?.modelSha256).toBe(sha256(TFLITE));
    expect(meta.tflite_sha256).toBe(sha256(TFLITE));
    expect(SUB37_MODEL?.version.endsWith(sha256(TFLITE).slice(0, 8))).toBe(true);
  });

  it('is a TFLite flatbuffer', () => {
    const header = readFileSync(TFLITE).subarray(4, 8).toString('ascii');
    expect(header).toBe('TFL3');
  });
});

describe('the 37-output development model metadata', () => {
  const meta = json<Metadata>(META);

  it('says what the model takes in and gives out', () => {
    expect(meta.outputs).toBe(37);
    expect(meta.input.shape).toEqual([1, 224, 224, 3]);
    expect(meta.input.dtype).toBe('float32');
    expect(meta.input.range).toMatch(/raw RGB 0-255/);
    expect(meta.quantization).toBe('none (float32)');
  });

  it('records that the copy matched the Keras model on all 200 checked images', () => {
    expect(meta.parity_top1_same).toBe('200/200');
  });

  it('says the model is a candidate with same-clip validation only, not approved', () => {
    expect(meta.status).toMatch(/candidate/);
    expect(meta.status).toMatch(/same-clip/);
    expect(meta.status).toMatch(/not approved/);
  });
});

describe('the label files', () => {
  const labels = json<Labels>(LABELS);

  it('are byte-for-byte the pinned taxonomy, in both places', () => {
    expect(createHash('sha256').update(readFileSync(LABELS, 'utf8').replace(/\r\n/g, '\n')).digest('hex')).toBe(
      SUB37_LABELS_SHA256,
    );
    expect(readFileSync(LABELS_COPY).equals(readFileSync(LABELS))).toBe(true);
  });

  it('have the 37 model outputs in the same order as the app taxonomy and the model metadata', () => {
    const meta = json<Metadata>(META);
    expect(meta.output_order).toEqual(labels.subclasses);
    expect(labels.subclasses).toEqual(SUB37_TAXONOMY.subclasses.map((entry) => entry.id));
    expect(labels.subclasses).toHaveLength(37);
    expect(meta.labels_sha256).toBe(SUB37_LABELS_SHA256);
  });

  it('say the model reads 224 x 224 images', () => {
    expect(labels.input_size).toEqual([224, 224]);
  });
});

describe('the original 12-output Model 2 and Model 1 beside it', () => {
  it('are unchanged: same bytes as before the development model was added', () => {
    expect(sha256(join(MODELS, 'fabric_classifier.tflite'))).toBe(
      'f9e951d75fe81a1340746751942444e31f0aa9fb833896ccb42a1fb64481fba4',
    );
    expect(sha256(join(MODELS, 'fabric_classifier.labels.txt'))).toBe(
      '94687687cb6c95b5e76236dbb81b1780eac6dad7d14d1c078cc66c3a8e72f34f',
    );
    expect(sha256(join(MODELS, 'model1_fabric_gate.tflite'))).toBe(
      'ed9474d3afcfae946d8ed9ca5d4cbef32d5f796b70b77a14c0275a9cad1be521',
    );
    expect(sha256(join(MODELS, 'model1_fabric_gate.metadata.json'))).toBe(
      '36163245d11115509ce11da35afb132c696fb374a4abab7c4d9c52de57a26020',
    );
  });

  it('are the only model files at the top of the models folder', () => {
    const top = readdirSync(MODELS).filter((name) => /\.(tflite|txt|json)$/.test(name));
    expect(top.sort()).toEqual([
      'fabric_classifier.labels.txt',
      'fabric_classifier.tflite',
      'model1_fabric_gate.metadata.json',
      'model1_fabric_gate.tflite',
    ]);
  });

  it('keep the new model apart, in its own versioned folder', () => {
    expect(readdirSync(SUB37).sort()).toEqual([
      'README.md',
      'labels_sub37.json',
      'sub37_v1_f32.labels_sub37.json',
      'sub37_v1_f32.metadata.json',
      'sub37_v1_f32.tflite',
    ]);
  });
});
