import type { FabricComposition, ScanSubclasses } from '@/data/scans/mock-data';
import { interpretModelOutput } from '@/features/scan/lib/ml/interpret-output';
import { ACTIVE_MODEL_PLAN, type ModelPlan } from '@/features/scan/lib/ml/model-config';
import { imageToModelInput } from '@/features/scan/lib/ml/preprocess-raw';
import type { AnalysisProgressListener } from '@/features/scan/lib/analysis-progress';

export type ClassificationResult = {
  dominantFabric: string;
  compositions: FabricComposition[];
  confidence: number;
  // Only set by the 37-output model, which is not active: the version that made the scores,
  // and the optional subclass predictions.
  modelVersion?: string;
  subclasses?: ScanSubclasses;
  burstCount: number;
  inferenceMs: number;
  totalMs: number;
};

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export class ModelUnavailableError extends Error {
  constructor(message = 'Fabric classification model could not be loaded.') {
    super(message);
    this.name = 'ModelUnavailableError';
  }
}

type TFLiteModel = { runSync(inputs: ArrayBuffer[]): ArrayBuffer[] };

let modelPromise: Promise<TFLiteModel> | null = null;
// The 37-output model, if one is ever active. Kept apart from the current model.
const sub37ModelPromises = new Map<string, Promise<TFLiteModel>>();

async function openModel(getAssetId: () => number): Promise<TFLiteModel> {
  let loadTensorflowModel: (source: { url: string }, delegates: string[]) => Promise<TFLiteModel>;
  let Asset: { loadAsync(moduleId: number): Promise<{ localUri: string | null }[]> };
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ({ loadTensorflowModel } = require('react-native-fast-tflite'));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ({ Asset } = require('expo-asset'));
  } catch {
    throw new ModelUnavailableError('react-native-fast-tflite or expo-asset is not installed.');
  }

  try {
    // Release APKs need a file:// path; fast-tflite cannot read bundled asset ids.
    const [asset] = await Asset.loadAsync(getAssetId());
    if (!asset?.localUri) {
      throw new Error('The model file has no local path after loading.');
    }
    return await loadTensorflowModel({ url: asset.localUri }, []);
  } catch (error) {
    console.error('[TELA-TELL] loadTensorflowModel failed:', error);
    throw new ModelUnavailableError();
  }
}

function loadModel(plan: ModelPlan): Promise<TFLiteModel> {
  if (plan.mode === 'sub37') {
    let promise = sub37ModelPromises.get(plan.version);
    if (!promise) {
      promise = openModel(plan.loadAsset).catch((error) => {
        sub37ModelPromises.delete(plan.version);
        throw error;
      });
      sub37ModelPromises.set(plan.version, promise);
    }
    return promise;
  }

  if (!modelPromise) {
    modelPromise = openModel(
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      () => require('@/assets/models/fabric_classifier.tflite'),
    ).catch((error) => {
      modelPromise = null;
      throw error;
    });
  }
  return modelPromise;
}

function averageScores(scoreSets: Float32Array[]): Float32Array {
  const length = scoreSets[0]?.length ?? 0;
  const averaged = new Float32Array(length);
  for (const scores of scoreSets) {
    for (let i = 0; i < length; i += 1) {
      averaged[i] += scores[i];
    }
  }
  for (let i = 0; i < length; i += 1) {
    averaged[i] /= scoreSets.length;
  }
  return averaged;
}

// `plan` is the model to use. It is the active plan, which is the current 12-output Model 2 unless
// the switches in model-config.ts are on and a 37-output model is bundled, described and approved.
export async function classifyFabric(
  imageUris: string[],
  onProgress?: AnalysisProgressListener,
  plan: ModelPlan = ACTIVE_MODEL_PLAN,
): Promise<ClassificationResult> {
  if (imageUris.length === 0) {
    throw new ModelUnavailableError('No captured images to classify.');
  }

  const startedAt = nowMs();
  onProgress?.({ stage: 'loading_model' });
  const model = await loadModel(plan);
  const scoreSets: Float32Array[] = [];
  let inferenceMs = 0;
  for (const [index, uri] of imageUris.entries()) {
    onProgress?.({ stage: 'reading_photo', photo: index + 1, photos: imageUris.length });
    const input = await imageToModelInput(uri);
    const runStartedAt = nowMs();
    const outputs = model.runSync([input.buffer as ArrayBuffer]);
    inferenceMs += nowMs() - runStartedAt;
    // Copy: fast-tflite reuses its output buffer on every run.
    scoreSets.push(new Float32Array(outputs[0]).slice());
  }

  const scores = scoreSets.length > 1 ? averageScores(scoreSets) : scoreSets[0];

  if (!scores.every((value) => Number.isFinite(value))) {
    throw new ModelUnavailableError('Model produced invalid output.');
  }

  const { compositions, subclasses } = interpretModelOutput({ scores, scoreSets, plan });
  const top = compositions[0];
  if (!top) {
    throw new ModelUnavailableError('Model produced no classification output.');
  }

  return {
    dominantFabric: top.material,
    compositions,
    confidence: top.percentage,
    burstCount: scoreSets.length,
    inferenceMs: Math.round(inferenceMs),
    totalMs: Math.round(nowMs() - startedAt),
    ...(plan.mode === 'sub37' ? { modelVersion: plan.version } : {}),
    ...(subclasses ? { subclasses } : {}),
  };
}
