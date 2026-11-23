import type { ModelPlan } from '@/features/scan/lib/ml/model-config';
import { findSubclass, SUB37_TAXONOMY } from '@/features/scan/lib/ml/taxonomy';

// Loader tests with a mocked 37-output model. No real model file is involved.
// Each test gets a fresh copy of the loader, so cached models never leak between tests.

const LEGACY_URI = 'file:///cache/fabric_classifier.tflite';
const SUB37_URI = 'file:///cache/sub37_candidate.tflite';

const SUB_COUNT = SUB37_TAXONOMY.subclasses.length;

function sub37Scores(weights: Record<string, number>): number[] {
  const scores = new Array<number>(SUB_COUNT).fill(0);
  for (const [id, weight] of Object.entries(weights)) {
    const entry = findSubclass(id);
    if (!entry) {
      throw new Error(`unknown subclass ${id}`);
    }
    scores[entry.index] = weight;
  }
  return scores;
}

const COTTON_DENIM = sub37Scores({ 'Cotton/Cotton Denim': 0.6, 'Cotton/Cotton Twill': 0.2, 'Wool/Wool Tweed': 0.2 });
const COTTON_12 = [0.8, 0.05, 0.03, 0.02, 0.02, 0.02, 0.02, 0.01, 0.01, 0.01, 0.005, 0.005];

let mockOutputByUrl: Record<string, number[]> = {};
let mockUriByAssetId: Record<number, string | null> = {};

jest.mock('@/features/scan/lib/ml/preprocess-raw', () => ({
  imageToModelInput: jest.fn(async () => new Float32Array(224 * 224 * 3)),
}));

jest.mock(
  'react-native-fast-tflite',
  () => ({
    loadTensorflowModel: jest.fn(async ({ url }: { url: string }) => ({
      runSync: () => [new Float32Array(mockOutputByUrl[url] ?? []).buffer],
    })),
  }),
  { virtual: true },
);

jest.mock('@/assets/models/fabric_classifier.tflite', () => 1, { virtual: true });

jest.mock('expo-asset', () => ({
  Asset: { loadAsync: jest.fn(async (id: number) => [{ localUri: mockUriByAssetId[id] ?? null }]) },
}));

beforeEach(() => {
  mockOutputByUrl = { [LEGACY_URI]: COTTON_12, [SUB37_URI]: COTTON_DENIM };
  mockUriByAssetId = { 1: LEGACY_URI, 2: SUB37_URI };
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

type Loader = typeof import('@/features/scan/lib/ml/model');
type Tflite = { loadTensorflowModel: jest.Mock };

async function withFreshLoader(run: (context: { loader: Loader; tflite: Tflite }) => Promise<void>) {
  await jest.isolateModulesAsync(async () => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const loader = require('@/features/scan/lib/ml/model') as Loader;
    const tflite = require('react-native-fast-tflite') as Tflite;
    /* eslint-enable @typescript-eslint/no-require-imports */
    await run({ loader, tflite });
  });
}

function sub37Plan(loadAsset: () => number = () => 2): ModelPlan {
  return { mode: 'sub37', version: 'sub37-test-1', loadAsset };
}

describe('classifyFabric with the current 12-output model (the default)', () => {
  it('gives the same result as before, with no subclass or model version fields', async () => {
    await withFreshLoader(async ({ loader, tflite }) => {
      const result = await loader.classifyFabric(['a.jpg']);
      expect(result.dominantFabric).toBe('Cotton');
      expect(result.confidence).toBe(80);
      expect(result.compositions).toHaveLength(3);
      expect(Object.keys(result).sort()).toEqual(
        ['burstCount', 'compositions', 'confidence', 'dominantFabric', 'inferenceMs', 'totalMs'],
      );
      expect(tflite.loadTensorflowModel).toHaveBeenCalledTimes(1);
      expect(tflite.loadTensorflowModel).toHaveBeenCalledWith({ url: LEGACY_URI }, []);
    });
  });

  it('refuses a 37-output model, so replacing the file can never switch the feature on', async () => {
    mockOutputByUrl[LEGACY_URI] = COTTON_DENIM;
    await withFreshLoader(async ({ loader }) => {
      await expect(loader.classifyFabric(['a.jpg'])).rejects.toThrow(/outputs 37 classes but the app has 12 labels/);
    });
  });
});

describe('classifyFabric with a mocked 37-output model', () => {
  it('rolls the 37 scores up into the 12 main fabrics and adds the top subclasses', async () => {
    await withFreshLoader(async ({ loader, tflite }) => {
      const loadAsset = jest.fn(() => 2);
      const result = await loader.classifyFabric(['a.jpg', 'b.jpg', 'c.jpg'], undefined, sub37Plan(loadAsset));

      expect(result.burstCount).toBe(3);
      expect(result.dominantFabric).toBe('Cotton');
      expect(result.confidence).toBe(80);
      expect(result.compositions).toEqual([
        { material: 'Cotton', percentage: 80 },
        { material: 'Wool', percentage: 20 },
      ]);
      expect(result.modelVersion).toBe('sub37-test-1');
      expect(result.subclasses?.parent).toBe('Cotton');
      expect(result.subclasses?.modelVersion).toBe('sub37-test-1');
      expect(result.subclasses?.items.map((item) => [item.id, item.score])).toEqual([
        ['Cotton/Cotton Denim', 75],
        ['Cotton/Cotton Twill', 25],
      ]);
      expect(loadAsset).toHaveBeenCalledTimes(1);
      expect(tflite.loadTensorflowModel).toHaveBeenCalledWith({ url: SUB37_URI }, []);
      expect(tflite.loadTensorflowModel).not.toHaveBeenCalledWith({ url: LEGACY_URI }, []);
    });
  });

  it('keeps dominantFabric and compositions to the 12 main fabrics only', async () => {
    await withFreshLoader(async ({ loader }) => {
      const result = await loader.classifyFabric(['a.jpg'], undefined, sub37Plan());
      expect(JSON.stringify([result.dominantFabric, result.compositions])).not.toMatch(/Denim|Twill|Tweed/);
    });
  });

  it('refuses a model that returns 12 outputs', async () => {
    mockOutputByUrl[SUB37_URI] = COTTON_12;
    await withFreshLoader(async ({ loader }) => {
      await expect(loader.classifyFabric(['a.jpg'], undefined, sub37Plan())).rejects.toThrow(
        /outputs 12 scores but the subclass list has 37/,
      );
    });
  });

  it('refuses scores that are not a probability distribution', async () => {
    mockOutputByUrl[SUB37_URI] = Array.from({ length: SUB_COUNT }, (_, i) => i - 5);
    await withFreshLoader(async ({ loader }) => {
      await expect(loader.classifyFabric(['a.jpg'], undefined, sub37Plan())).rejects.toThrow(
        /not a probability distribution/,
      );
    });
  });

  it('refuses output with NaN', async () => {
    const bad = [...COTTON_DENIM];
    bad[0] = NaN;
    mockOutputByUrl[SUB37_URI] = bad;
    await withFreshLoader(async ({ loader }) => {
      await expect(loader.classifyFabric(['a.jpg'], undefined, sub37Plan())).rejects.toThrow(/invalid output/);
    });
  });

  it('reports the model as unavailable when its file has no local path, then tries again next time', async () => {
    mockUriByAssetId[2] = null;
    await withFreshLoader(async ({ loader, tflite }) => {
      await expect(loader.classifyFabric(['a.jpg'], undefined, sub37Plan())).rejects.toBeInstanceOf(
        loader.ModelUnavailableError,
      );
      mockUriByAssetId[2] = SUB37_URI;
      const result = await loader.classifyFabric(['a.jpg'], undefined, sub37Plan());
      expect(result.subclasses).toBeDefined();
      expect(tflite.loadTensorflowModel).toHaveBeenCalledTimes(1);
    });
  });

  it('reports the model as unavailable when its asset cannot be found', async () => {
    await withFreshLoader(async ({ loader }) => {
      const plan = sub37Plan(() => {
        throw new Error('no such asset');
      });
      await expect(loader.classifyFabric(['a.jpg'], undefined, plan)).rejects.toBeInstanceOf(
        loader.ModelUnavailableError,
      );
    });
  });

  it('loads each model once and keeps the two models separate', async () => {
    await withFreshLoader(async ({ loader, tflite }) => {
      await loader.classifyFabric(['a.jpg']);
      await loader.classifyFabric(['a.jpg'], undefined, sub37Plan());
      await loader.classifyFabric(['a.jpg']);
      await loader.classifyFabric(['a.jpg'], undefined, sub37Plan());
      expect(tflite.loadTensorflowModel).toHaveBeenCalledTimes(2);
      const urls = tflite.loadTensorflowModel.mock.calls.map(([source]) => (source as { url: string }).url);
      expect(urls.sort()).toEqual([LEGACY_URI, SUB37_URI].sort());
    });
  });
});
