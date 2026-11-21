import {
  evaluateGalleryMaterialEligibility,
  evaluateMaterialEligibility,
} from '@/features/scan/lib/ml/model1/model';

let scores = [0.8, 0.8, 0.8];
let run = 0;
const mockRunSync = () => [new Float32Array([scores[run++]]).buffer];

jest.mock('@/features/scan/lib/ml/model1/preprocess', () => ({
  imageToModel1Input: jest.fn(async () => new Float32Array(320 * 320 * 3)),
}));
jest.mock('react-native-fast-tflite', () => ({
  loadTensorflowModel: jest.fn(async () => ({ runSync: mockRunSync })),
}), { virtual: true });
jest.mock('@/assets/models/model1_fabric_gate.tflite', () => 2, { virtual: true });

let localUri: string | null = 'file:///data/user/0/com.telatell.app/cache/model1_fabric_gate.tflite';
jest.mock('expo-asset', () => ({ Asset: { loadAsync: jest.fn(async () => [{ localUri }]) } }));

describe('offline Model 1 inference', () => {
  beforeEach(() => { scores = [0.8, 0.8, 0.8]; run = 0; });

  it('routes three unanimous Fabric captures and reports progress without networking', async () => {
    const onProgress = jest.fn();
    const fetchSpy = jest.spyOn(global, 'fetch');
    const result = await evaluateMaterialEligibility(['a.jpg', 'b.jpg', 'c.jpg'], onProgress);
    expect(result.route).toBe('fabric');
    expect(result.captures.map((capture) => capture.route)).toEqual(['fabric', 'fabric', 'fabric']);
    expect(onProgress.mock.calls.map(([progress]) => progress)).toEqual([
      { stage: 'loading_eligibility_model' },
      { stage: 'checking_eligibility_photo', photo: 1, photos: 3 },
      { stage: 'checking_eligibility_photo', photo: 2, photos: 3 },
      { stage: 'checking_eligibility_photo', photo: 3, photos: 3 },
    ]);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('routes unanimous Non-fabric and any disagreement conservatively', async () => {
    scores = [0.05, 0.05, 0.05];
    expect((await evaluateMaterialEligibility(['a', 'b', 'c'])).route).toBe('non_fabric');
    scores = [0.8, 0.8, 0.4]; run = 0;
    expect((await evaluateMaterialEligibility(['a', 'b', 'c'])).route).toBe('uncertain');
  });

  it('routes one experimental Gallery image with the same preprocessing and frozen thresholds', async () => {
    scores = [0.05];
    const nonFabric = await evaluateGalleryMaterialEligibility('face.jpg');
    expect(nonFabric).toMatchObject({
      captureCount: 1,
      route: 'non_fabric',
      reason: 'model_scores',
      nonFabricMax: 0.1,
      fabricMin: 0.7,
    });
    expect(nonFabric.captures).toHaveLength(1);
    expect(nonFabric.captures[0]).toMatchObject({ capture: 1, route: 'non_fabric' });
    expect(nonFabric.captures[0]?.score).toBeCloseTo(0.05);

    scores = [0.4]; run = 0;
    expect((await evaluateGalleryMaterialEligibility('ordinary-photo.jpg')).route).toBe('uncertain');
  });

  it('refuses any capture count other than three before loading the model', async () => {
    await expect(evaluateMaterialEligibility(['one'])).rejects.toThrow(/exactly 3 captures/);
  });

  it('loads the bundled model from a local file URI with no delegate', async () => {
    await jest.isolateModulesAsync(async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { evaluateMaterialEligibility: evaluate } = require('@/features/scan/lib/ml/model1/model');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const tflite = require('react-native-fast-tflite');
      tflite.loadTensorflowModel.mockClear(); run = 0;
      await evaluate(['a', 'b', 'c']);
      expect(tflite.loadTensorflowModel).toHaveBeenCalledWith(
        { url: 'file:///data/user/0/com.telatell.app/cache/model1_fabric_gate.tflite' }, [],
      );
    });
  });
});

