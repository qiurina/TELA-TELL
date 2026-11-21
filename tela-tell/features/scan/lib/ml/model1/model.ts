import { Asset } from 'expo-asset';

import type { AnalysisProgressListener } from '@/features/scan/lib/analysis-progress';
import {
  MODEL1_CANDIDATE_ID,
  MODEL1_FABRIC_MIN,
  MODEL1_NON_FABRIC_MAX,
  MODEL1_REQUIRED_CAPTURES,
  MODEL1_SHA256,
  MODEL1_VERSION,
} from '@/features/scan/lib/ml/model1/constants';
import { imageToModel1Input } from '@/features/scan/lib/ml/model1/preprocess';
import {
  routeEligibilityScore,
  routeThreeCaptures,
} from '@/features/scan/lib/ml/model1/routing';
import type { MaterialEligibilityResult } from '@/features/scan/lib/ml/model1/types';

type TFLiteModel = { runSync(inputs: ArrayBuffer[]): ArrayBuffer[] };

let modelPromise: Promise<TFLiteModel> | null = null;

export class EligibilityModelUnavailableError extends Error {
  constructor(message = 'The research material-eligibility model is unavailable.') {
    super(message);
    this.name = 'EligibilityModelUnavailableError';
  }
}

async function loadModel(): Promise<TFLiteModel> {
  if (!modelPromise) {
    modelPromise = (async () => {
      let loadTensorflowModel: (
        source: { url: string },
        delegates: string[],
      ) => Promise<TFLiteModel>;
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        ({ loadTensorflowModel } = require('react-native-fast-tflite'));
      } catch {
        throw new EligibilityModelUnavailableError('react-native-fast-tflite is unavailable.');
      }

      try {
        const [asset] = await Asset.loadAsync(
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          require('@/assets/models/model1_fabric_gate.tflite'),
        );
        if (!asset?.localUri) {
          throw new Error('The bundled Model 1 asset has no local file path.');
        }
        return await loadTensorflowModel({ url: asset.localUri }, []);
      } catch (error) {
        console.error('[TELA-TELL] Model 1 load failed:', error);
        throw new EligibilityModelUnavailableError();
      }
    })().catch((error) => {
      modelPromise = null;
      throw error;
    });
  }
  return modelPromise;
}

const nowMs = () => performance.now();

export async function evaluateMaterialEligibility(
  imageUris: string[],
  onProgress?: AnalysisProgressListener,
): Promise<MaterialEligibilityResult> {
  if (imageUris.length !== MODEL1_REQUIRED_CAPTURES) {
    throw new Error(`Model 1 requires exactly ${MODEL1_REQUIRED_CAPTURES} captures.`);
  }

  return evaluateCaptures(imageUris, onProgress, true);
}

export async function evaluateGalleryMaterialEligibility(
  imageUri: string,
  onProgress?: AnalysisProgressListener,
): Promise<MaterialEligibilityResult> {
  if (!imageUri) throw new Error('Model 1 requires a Gallery image.');
  return evaluateCaptures([imageUri], onProgress, false);
}

async function evaluateCaptures(
  imageUris: string[],
  onProgress: AnalysisProgressListener | undefined,
  requireThreeCaptureConsensus: boolean,
): Promise<MaterialEligibilityResult> {

  const startedAt = nowMs();
  onProgress?.({ stage: 'loading_eligibility_model' });
  const model = await loadModel();
  const captures: MaterialEligibilityResult['captures'] = [];
  let inferenceMs = 0;

  for (const [index, uri] of imageUris.entries()) {
    onProgress?.({
      stage: 'checking_eligibility_photo',
      photo: index + 1,
      photos: imageUris.length,
    });
    const input = await imageToModel1Input(uri);
    const runStartedAt = nowMs();
    const outputs = model.runSync([input.buffer as ArrayBuffer]);
    inferenceMs += nowMs() - runStartedAt;
    if (!outputs[0]) throw new EligibilityModelUnavailableError('Model 1 returned no output.');
    const score = new Float32Array(outputs[0])[0];
    if (!Number.isFinite(score) || score < 0 || score > 1) {
      throw new EligibilityModelUnavailableError('Model 1 returned an invalid score.');
    }
    captures.push({ capture: index + 1, score, route: routeEligibilityScore(score) });
  }

  return {
    candidateId: MODEL1_CANDIDATE_ID,
    modelVersion: MODEL1_VERSION,
    modelSha256: MODEL1_SHA256,
    nonFabricMax: MODEL1_NON_FABRIC_MAX,
    fabricMin: MODEL1_FABRIC_MIN,
    captureCount: captures.length,
    captures,
    route: requireThreeCaptureConsensus
      ? routeThreeCaptures(captures.map((capture) => capture.route))
      : captures[0]?.route ?? 'uncertain',
    reason: 'model_scores',
    inferenceMs: Math.round(inferenceMs),
    totalMs: Math.round(nowMs() - startedAt),
    researchOnly: true,
  };
}

