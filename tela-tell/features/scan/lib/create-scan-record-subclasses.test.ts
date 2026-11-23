import type { ClassificationResult } from '@/features/scan/lib/ml/model';
import { classifyFabric } from '@/features/scan/lib/ml/model';
import { MODEL_VERSION } from '@/features/scan/lib/ml/constants';
import { createScanRecord } from '@/features/scan/lib/create-scan-record';
import { SUB37_TAXONOMY_ID } from '@/features/scan/lib/scan-subclasses';

jest.mock('@/features/scan/lib/ml/model', () => ({ classifyFabric: jest.fn() }));

const classify = classifyFabric as jest.MockedFunction<typeof classifyFabric>;

const CAPTURE = { captureType: 'live_camera' as const, sharpness: 120, sharpnessCheck: 'passed' as const };

const LEGACY_RESULT: ClassificationResult = {
  dominantFabric: 'Cotton',
  compositions: [
    { material: 'Cotton', percentage: 80 },
    { material: 'Linen', percentage: 20 },
  ],
  confidence: 80,
  burstCount: 3,
  inferenceMs: 30,
  totalMs: 70,
};

const SUB37_RESULT: ClassificationResult = {
  ...LEGACY_RESULT,
  modelVersion: 'sub37-test-1',
  subclasses: {
    taxonomyId: SUB37_TAXONOMY_ID,
    modelVersion: 'sub37-test-1',
    parent: 'Cotton',
    items: [{ id: 'Cotton/Cotton Denim', name: 'Cotton Denim', score: 100 }],
  },
};

afterEach(() => {
  classify.mockReset();
});

describe('createScanRecord and subclass data', () => {
  it('builds exactly the old record from a 12-output result: no subclasses, the current model version', async () => {
    classify.mockResolvedValue(LEGACY_RESULT);
    const record = await createScanRecord({ imageUris: ['a.jpg'], capture: CAPTURE });
    expect('subclasses' in record).toBe(false);
    expect(record.dominantFabric).toBe('Cotton');
    expect(record.compositions).toEqual(LEGACY_RESULT.compositions);
    expect(record.capture?.modelVersion).toBe(MODEL_VERSION);
  });

  it('carries subclasses and the model version through from a 37-output result', async () => {
    classify.mockResolvedValue(SUB37_RESULT);
    const record = await createScanRecord({ imageUris: ['a.jpg'], capture: CAPTURE });
    expect(record.subclasses).toEqual(SUB37_RESULT.subclasses);
    expect(record.capture?.modelVersion).toBe('sub37-test-1');
  });

  it('keeps dominantFabric and compositions to the main fabrics even with subclasses', async () => {
    classify.mockResolvedValue(SUB37_RESULT);
    const record = await createScanRecord({ imageUris: ['a.jpg'], capture: CAPTURE });
    expect(record.dominantFabric).toBe('Cotton');
    expect(record.compositions).toEqual(LEGACY_RESULT.compositions);
    expect(JSON.stringify(record.compositions)).not.toContain('Denim');
  });

  it('still reports a failed analysis the same way', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    classify.mockRejectedValue(new Error('model broke'));
    await expect(createScanRecord({ imageUris: ['a.jpg'], capture: CAPTURE })).rejects.toThrow(
      'Could not analyze this photo. Please try again.',
    );
    jest.restoreAllMocks();
  });
});
