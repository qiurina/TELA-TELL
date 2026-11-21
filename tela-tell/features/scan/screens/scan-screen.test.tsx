// Kept outside app/ so Expo Router never treats this Jest file as a route.
import type { ReactElement } from 'react';

import ScanScreen from '@/app/(tabs)/scan';
import { saveScan } from '@/db/scans';
import { createScanRecord } from '@/features/scan/lib/create-scan-record';
import { optimizeScanImage } from '@/features/scan/lib/crop-to-guide';
import {
  evaluateGalleryMaterialEligibility,
  evaluateMaterialEligibility,
} from '@/features/scan/lib/ml/model1/model';
import type { MaterialEligibilityResult } from '@/features/scan/lib/ml/model1/types';
import { checkCapture } from '@/features/scan/lib/ml/measure-sharpness';
import { persistScanImage } from '@/features/scan/lib/scan-image-storage';
import { requestFreshScan } from '@/features/scan/lib/scan-fresh';

type TestInstance = {
  props: Record<string, unknown> & {
    onPress?: () => void | Promise<void>;
    onConfirm?: () => void | Promise<void>;
    onContinue?: () => void | Promise<void>;
    onRescan?: () => void | Promise<void>;
    onTakePhoto?: () => void | Promise<void>;
    onUpload?: () => void | Promise<void>;
    onToggleLens?: () => void | Promise<void>;
    result?: MaterialEligibilityResult | null;
    title?: string;
  };
  find: (predicate: (node: TestInstance) => boolean) => TestInstance;
  findByType: (type: string) => TestInstance;
  findAllByType: (type: string) => TestInstance[];
};
type TestRenderer = { root: TestInstance; unmount: () => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  create: (element: ReactElement) => TestRenderer;
};

const mockRouter = { push: jest.fn(), replace: jest.fn() };
const mockCaptureFromCamera = jest.fn();
const mockCaptureFromGallery = jest.fn();
let mockHasLiveCamera = true;
let mockLensAttachedForSession = false;
let mockLiveCapture: {
  uris: string[];
  method: 'snapshot' | 'photo';
  displayUri?: string;
} | null = {
  uris: ['live-1.jpg', 'live-2.jpg', 'live-3.jpg'],
  method: 'photo',
  displayUri: 'live-full-frame.jpg',
};

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (callback: () => void | (() => void)) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react') as typeof import('react');
    React.useEffect(callback, [callback]);
  },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@/components/ui/alert-dialog', () => ({ showAlert: jest.fn() }));
jest.mock('@/components/ui/confirm-dialog', () => ({
  ConfirmDialog: (props: { visible: boolean } & Record<string, unknown>) => {
    if (!props.visible) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react') as typeof import('react');
    return React.createElement('ConfirmDialog', props);
  },
}));
jest.mock('@/components/ui/lucide-icons', () => ({ ScanLine: () => null }));
jest.mock('@/constants/shadows', () => ({ primaryButtonShadow: () => ({}) }));
jest.mock('@/features/scan/components/camera-guide', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react') as typeof import('react');
  const MockCameraGuide = React.forwardRef(function MockCameraGuide(
    _props: Record<string, unknown>,
    ref,
  ) {
    React.useImperativeHandle(ref, () => ({
      captureAndCrop: async () => mockLiveCapture,
      getGuideLayout: () => null,
      getGuideAspect: () => 1,
      hasLiveCamera: () => mockHasLiveCamera,
    }));
    return React.createElement('CameraGuide', _props);
  });
  return {
    CameraGuide: MockCameraGuide,
  };
});
jest.mock('@/features/scan/components/scan-actions', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react') as typeof import('react');
  return {
    FloatingCaptureBar: (props: Record<string, unknown>) => React.createElement('FloatingCaptureBar', props),
    ScanDetailsPanel: (props: Record<string, unknown>) => React.createElement('ScanDetailsPanel', props),
  };
});
jest.mock('@/features/results/components/fabric-photo-preview', () => ({ FabricPhotoPreview: 'FabricPhotoPreview' }));
jest.mock('@/features/results/components/results-screen-header', () => ({ ResultsScreenHeader: 'ResultsScreenHeader' }));
jest.mock('@/features/scan/components/analyzing-modal', () => ({ AnalyzingModal: 'AnalyzingModal' }));
jest.mock('@/features/scan/components/fabric-confirmation-sheet', () => ({
  FabricConfirmationSheet: (props: { visible: boolean } & Record<string, unknown>) => {
    if (!props.visible) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react') as typeof import('react');
    return React.createElement('FabricConfirmationSheet', props);
  },
}));
jest.mock('@/features/scan/components/material-eligibility-dialog', () => ({
  MaterialEligibilityDialog: (props: { result: MaterialEligibilityResult | null } & Record<string, unknown>) => {
    if (!props.result) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react') as typeof import('react');
    return React.createElement('MaterialEligibilityDialog', props);
  },
}));
jest.mock('@/features/scan/hooks/use-fabric-capture', () => ({
  useFabricCapture: () => ({ captureFromCamera: mockCaptureFromCamera, captureFromGallery: mockCaptureFromGallery }),
}));
jest.mock('@/features/scan/lib/scan-image-storage', () => ({
  setActiveScanImageUris: jest.fn(), persistScanImage: jest.fn(), deleteScanImages: jest.fn(),
}));
jest.mock('@/features/scan/lib/crop-to-guide', () => ({ optimizeScanImage: jest.fn() }));
jest.mock('@/db/scans', () => ({ saveScan: jest.fn() }));
jest.mock('@/features/scan/lib/ml/measure-sharpness', () => ({ checkCapture: jest.fn(), judgeCapture: jest.fn() }));
jest.mock('@/features/scan/lib/ml/sharpness', () => ({ sharpestIndex: () => 0 }));
jest.mock('@/features/scan/lib/last-seller-label', () => ({
  clearLastSellerLabel: jest.fn(), getLastSellerLabel: () => null,
}));
jest.mock('@/features/scan/lib/scan-fresh', () => ({
  consumeFreshScan: () => false,
  requestFreshScan: jest.fn(),
}));
jest.mock('@/features/scan/lib/lens-session', () => ({
  isLensAttachedForSession: () => mockLensAttachedForSession,
  setLensAttachedForSession: (attached: boolean) => {
    mockLensAttachedForSession = attached;
  },
}));
jest.mock('@/features/scan/lib/create-scan-record', () => ({ createScanRecord: jest.fn() }));
jest.mock('@/features/scan/lib/ml/model1/model', () => ({
  evaluateMaterialEligibility: jest.fn(),
  evaluateGalleryMaterialEligibility: jest.fn(),
}));

const lighting = { perPhoto: [null, null, null], warnings: [] };
const result = (route: MaterialEligibilityResult['route']): MaterialEligibilityResult => ({
  candidateId: 'candidate', modelVersion: 'v3-final', modelSha256: 'hash',
  nonFabricMax: 0.1, fabricMin: 0.7, captureCount: 3,
  captures: [1, 2, 3].map((capture) => ({ capture, score: route === 'fabric' ? 0.8 : route === 'non_fabric' ? 0.05 : 0.4, route })),
  route, reason: 'model_scores', inferenceMs: 10, totalMs: 20, researchOnly: true,
});

const galleryResult = (route: MaterialEligibilityResult['route']): MaterialEligibilityResult => ({
  candidateId: 'candidate', modelVersion: 'v3-final', modelSha256: 'hash',
  nonFabricMax: 0.1, fabricMin: 0.7, captureCount: 1,
  captures: [{
    capture: 1,
    score: route === 'fabric' ? 0.8 : route === 'non_fabric' ? 0.05 : 0.4,
    route,
  }],
  route, reason: 'model_scores', inferenceMs: 4, totalMs: 8, researchOnly: true,
});

let renderer: TestRenderer | undefined;

beforeEach(() => {
  jest.clearAllMocks();
  mockHasLiveCamera = true;
  mockLensAttachedForSession = false;
  mockLiveCapture = {
    uris: ['live-1.jpg', 'live-2.jpg', 'live-3.jpg'],
    method: 'photo',
    displayUri: 'live-full-frame.jpg',
  };
  mockCaptureFromCamera.mockResolvedValue('fallback.jpg');
  mockCaptureFromGallery.mockResolvedValue('gallery.jpg');
  (checkCapture as jest.Mock).mockResolvedValue({
    verdict: { blurry: false, readings: [500, 510, 520], sharpest: 520, measured: true },
    lighting,
  });
  (evaluateMaterialEligibility as jest.Mock).mockResolvedValue(result('fabric'));
  (evaluateGalleryMaterialEligibility as jest.Mock).mockResolvedValue(galleryResult('fabric'));
  (createScanRecord as jest.Mock).mockResolvedValue({ id: 'scan-123' });
  (optimizeScanImage as jest.Mock).mockResolvedValue('optimized.jpg');
  (persistScanImage as jest.Mock).mockResolvedValue('stored-scan-123.jpg');
  (saveScan as jest.Mock).mockResolvedValue(undefined);
});

afterEach(async () => {
  if (renderer) await act(async () => renderer!.unmount());
  renderer = undefined;
});

async function mount() {
  await act(async () => { renderer = create(<ScanScreen />); });
}

async function invoke(callback?: () => void | Promise<void>) {
  await act(async () => {
    await callback?.();
    await Promise.resolve();
  });
}

function confirmWithTitle(title: string) {
  const dialog = renderer!.root.findAllByType('ConfirmDialog').find((item) => item.props.title === title);
  expect(dialog).toBeDefined();
  return invoke(dialog?.props.onConfirm);
}

async function captureVerifiedLivePhotos() {
  await invoke(renderer!.root.findByType('FloatingCaptureBar').props.onToggleLens);
  await confirmWithTitle('Confirm the 200× lens');
  expect(evaluateMaterialEligibility).not.toHaveBeenCalled();
  await invoke(renderer!.root.findByType('FloatingCaptureBar').props.onTakePhoto);
}

it('opens lens confirmation only from the 200× control and blocks capture while it is off', async () => {
  await mount();

  const controls = renderer!.root.findByType('FloatingCaptureBar');
  expect(controls.props.lensConfirmed).toBe(false);
  await invoke(controls.props.onTakePhoto);

  expect(renderer!.root.findAllByType('ConfirmDialog')).toHaveLength(0);
  expect(renderer!.root.findByType('CameraGuide').props.lensRequiredHint).toBe(true);
  expect(evaluateMaterialEligibility).not.toHaveBeenCalled();

  await invoke(controls.props.onToggleLens);
  await confirmWithTitle('Confirm the 200× lens');

  expect(renderer!.root.findByType('FloatingCaptureBar').props.lensConfirmed).toBe(true);
  expect(evaluateMaterialEligibility).not.toHaveBeenCalled();
});

it('keeps the confirmed lens active for another scan in the same app session', async () => {
  await mount();
  await captureVerifiedLivePhotos();

  await invoke(renderer!.root.findByType('FabricConfirmationSheet').props.onRescan);
  const controls = renderer!.root.findByType('FloatingCaptureBar');
  expect(controls.props.lensConfirmed).toBe(true);

  await invoke(controls.props.onTakePhoto);
  expect(evaluateMaterialEligibility).toHaveBeenCalledTimes(2);
  expect(
    renderer!.root
      .findAllByType('ConfirmDialog')
      .some((dialog) => dialog.props.title === 'Confirm the 200× lens'),
  ).toBe(false);
});

it('runs Model 1, requires Fabric confirmation, saves the scan, and navigates to results', async () => {
  await mount();
  await captureVerifiedLivePhotos();

  expect(evaluateMaterialEligibility).toHaveBeenCalledWith(
    ['live-1.jpg', 'live-2.jpg', 'live-3.jpg'], expect.any(Function),
  );
  expect(createScanRecord).not.toHaveBeenCalled();

  const confirmationSheet = renderer!.root.findByType('FabricConfirmationSheet');
  expect(confirmationSheet.props.visible).toBe(true);
  expect(renderer!.root.findByType('CameraGuide').props.bottomReserve).toBe(0);
  expect(renderer!.root.findByType('CameraGuide').props.previewUri).toBe(
    'live-full-frame.jpg',
  );
  expect(renderer!.root.findByType('CameraGuide').props.showGuideOnPreview).toBe(true);
  expect(renderer!.root.findAllByType('FloatingCaptureBar')).toHaveLength(1);
  expect(renderer!.root.findAllByType('ResultsScreenHeader')).toHaveLength(0);
  await invoke(confirmationSheet.props.onContinue);

  expect(createScanRecord).toHaveBeenCalledWith(expect.objectContaining({
    imageUris: ['live-1.jpg', 'live-2.jpg', 'live-3.jpg'],
    capture: expect.objectContaining({
      clipOnLens: true,
      eligibility: expect.objectContaining({
        route: 'fabric', lensConfirmed: true, model1Approved: true, model1Evaluated: true,
        workflow: 'verified_200x_model1', userConfirmedModel2: true,
      }),
    }),
  }));
  expect(optimizeScanImage).toHaveBeenCalledWith('live-1.jpg');
  expect(persistScanImage).toHaveBeenCalledWith('optimized.jpg', 'scan-123');
  expect(saveScan).toHaveBeenCalledWith(
    { id: 'scan-123' },
    { garmentCondition: undefined, imageUri: 'stored-scan-123.jpg' },
  );
  expect(requestFreshScan).toHaveBeenCalledTimes(1);
  expect(mockRouter.push).toHaveBeenCalledWith('/results/scan-123');
});

it('opens Seller Label from the Fabric sheet without starting Model 2', async () => {
  await mount();
  await captureVerifiedLivePhotos();

  const sheet = renderer!.root.findByType('FabricConfirmationSheet');
  await invoke(sheet.props.onAddLabel as () => void);

  expect(mockRouter.push).toHaveBeenCalledWith('/modal');
  expect(renderer!.root.findAllByType('FabricConfirmationSheet')).toHaveLength(0);
  expect(createScanRecord).not.toHaveBeenCalled();
});

it('keeps a Model 1 Non-fabric decision blocked', async () => {
  (evaluateMaterialEligibility as jest.Mock).mockResolvedValue(result('non_fabric'));
  await mount();
  await captureVerifiedLivePhotos();
  const dialog = renderer!.root.findByType('MaterialEligibilityDialog');
  expect(dialog.props.result?.route).toBe('non_fabric');
  expect(renderer!.root.findByType('CameraGuide').props.bottomReserve).toBe(0);
  await invoke(dialog.props.onContinue);
  expect(createScanRecord).not.toHaveBeenCalled();
  expect(saveScan).not.toHaveBeenCalled();
  expect(mockRouter.push).not.toHaveBeenCalled();
});

it('requires explicit Continue Anyway for a review route and records no approval', async () => {
  (evaluateMaterialEligibility as jest.Mock).mockResolvedValue(result('uncertain'));
  await mount();
  await captureVerifiedLivePhotos();
  const dialog = renderer!.root.findByType('MaterialEligibilityDialog');
  expect(dialog.props.result?.route).toBe('uncertain');
  expect(renderer!.root.findByType('CameraGuide').props.bottomReserve).toBe(0);
  expect(createScanRecord).not.toHaveBeenCalled();
  await invoke(dialog.props.onContinue);
  expect(createScanRecord).toHaveBeenCalledWith(expect.objectContaining({
    capture: expect.objectContaining({
      clipOnLens: true,
      eligibility: expect.objectContaining({
        route: 'uncertain', lensConfirmed: true, model1Approved: false,
        model1Evaluated: true, workflow: 'model1_uncertain_user_confirmed',
        userConfirmedModel2: true,
      }),
    }),
  }));
  expect(saveScan).toHaveBeenCalled();
  expect(mockRouter.push).toHaveBeenCalledWith('/results/scan-123');
});

it('runs the experimental single-image Gallery check and requires Fabric confirmation', async () => {
  await mount();
  await invoke(renderer!.root.findByType('FloatingCaptureBar').props.onUpload);

  expect(evaluateMaterialEligibility).not.toHaveBeenCalled();
  expect(evaluateGalleryMaterialEligibility).toHaveBeenCalledWith(
    'gallery.jpg', expect.any(Function),
  );
  expect(createScanRecord).not.toHaveBeenCalled();

  const sheet = renderer!.root.findByType('FabricConfirmationSheet');
  expect(sheet.props.visible).toBe(true);
  expect(sheet.props.experimentalGallery).toBe(true);
  await invoke(sheet.props.onContinue);

  expect(createScanRecord).toHaveBeenCalledWith(expect.objectContaining({
    imageUris: ['gallery.jpg'],
    capture: expect.objectContaining({
      captureType: 'gallery', clipOnLens: undefined,
      eligibility: expect.objectContaining({
        captureCount: 1, route: 'fabric', reason: 'model_scores', lensConfirmed: false,
        model1Approved: false, model1Evaluated: true,
        workflow: 'gallery_model1_fabric_user_confirmed', userConfirmedModel2: true,
      }),
    }),
  }));
  expect(saveScan).toHaveBeenCalledWith(
    { id: 'scan-123' },
    { garmentCondition: undefined, imageUri: 'stored-scan-123.jpg' },
  );
  expect(mockRouter.push).toHaveBeenCalledWith('/results/scan-123');
});

it('blocks a simulated Gallery face Non-fabric decision and allows another upload', async () => {
  (evaluateGalleryMaterialEligibility as jest.Mock).mockResolvedValue(galleryResult('non_fabric'));
  mockCaptureFromGallery
    .mockResolvedValueOnce('face.jpg')
    .mockResolvedValueOnce('replacement.jpg');

  await mount();
  await invoke(renderer!.root.findByType('FloatingCaptureBar').props.onUpload);

  const dialog = renderer!.root.findByType('MaterialEligibilityDialog');
  expect(dialog.props.result?.route).toBe('non_fabric');
  expect(renderer!.root.findByType('CameraGuide').props.previewIsGallery).toBe(true);
  expect(renderer!.root.findAllByType('FloatingCaptureBar')).toHaveLength(0);
  expect(createScanRecord).not.toHaveBeenCalled();
  await invoke(dialog.props.onContinue);
  expect(createScanRecord).not.toHaveBeenCalled();
  await invoke(dialog.props.onRescan);
  expect(mockCaptureFromGallery).toHaveBeenCalledTimes(2);
});

it('requires explicit Continue Unverified for an uncertain Gallery decision', async () => {
  (evaluateGalleryMaterialEligibility as jest.Mock).mockResolvedValue(galleryResult('uncertain'));
  await mount();
  await invoke(renderer!.root.findByType('FloatingCaptureBar').props.onUpload);

  const dialog = renderer!.root.findByType('MaterialEligibilityDialog');
  expect(dialog.props.result?.route).toBe('uncertain');
  expect(createScanRecord).not.toHaveBeenCalled();
  await invoke(dialog.props.onContinue);

  expect(createScanRecord).toHaveBeenCalledWith(expect.objectContaining({
    capture: expect.objectContaining({
      captureType: 'gallery', clipOnLens: undefined,
      eligibility: expect.objectContaining({
        captureCount: 1, route: 'uncertain', lensConfirmed: false,
        model1Approved: false, model1Evaluated: true,
        workflow: 'gallery_model1_uncertain_user_confirmed',
      }),
    }),
  }));
});

it('preserves the one-photo system-camera fallback through the same explicit legacy path', async () => {
  mockHasLiveCamera = false;
  await mount();
  await invoke(renderer!.root.findByType('FloatingCaptureBar').props.onTakePhoto);
  expect(mockCaptureFromCamera).toHaveBeenCalledTimes(1);
  expect(renderer!.root.findByType('CameraGuide').props.previewUri).toBe('fallback.jpg');
  expect(
    renderer!.root.findAllByType('ConfirmDialog').map((dialog) => dialog.props.title),
  ).toContain('Continue with this photo?');
  await confirmWithTitle('Continue with this photo?');

  expect(evaluateMaterialEligibility).not.toHaveBeenCalled();
  expect(createScanRecord).toHaveBeenCalledWith(expect.objectContaining({
    imageUris: ['fallback.jpg'],
    capture: expect.objectContaining({ captureType: 'system_camera', clipOnLens: undefined }),
  }));
});

it('preserves Use blurry anyway through an explicit unverified path and never claims Model 1 approval', async () => {
  (checkCapture as jest.Mock).mockResolvedValue({
    verdict: { blurry: true, readings: [10, 11, 12], sharpest: 12, measured: true },
    lighting,
  });
  await mount();
  await captureVerifiedLivePhotos();
  await confirmWithTitle('This photo looks blurry');

  expect(evaluateMaterialEligibility).not.toHaveBeenCalled();
  await confirmWithTitle('Continue with the blurry photo?');
  expect(createScanRecord).toHaveBeenCalledWith(expect.objectContaining({
    capture: expect.objectContaining({
      captureType: 'live_camera', clipOnLens: undefined, sharpnessCheck: 'overridden',
      eligibility: expect.objectContaining({
        reason: 'quality_overridden', lensConfirmed: false, model1Approved: false, model1Evaluated: false,
        workflow: 'legacy_user_confirmed',
      }),
    }),
  }));
});

it('shows a dark-photo modal and resumes the material check after Use Anyway', async () => {
  (checkCapture as jest.Mock).mockResolvedValue({
    verdict: { blurry: false, readings: [500, 510, 520], sharpest: 520, measured: true },
    lighting: { perPhoto: [null, null, null], warnings: ['very_dark'] },
  });

  await mount();
  await captureVerifiedLivePhotos();

  const dialog = renderer!.root
    .findAllByType('ConfirmDialog')
    .find((item) => item.props.title === 'This photo looks very dark');
  expect(dialog).toBeDefined();
  expect(dialog?.props.message).toBe(
    'Add more light or move somewhere brighter for a clearer scan.',
  );
  expect(dialog?.props.confirmLabel).toBe('Use Anyway');
  expect(dialog?.props.cancelLabel).toBe('Retake Photo');
  expect(renderer!.root.findAllByType('CameraGuide')[0]?.props.previewUri).toBeFalsy();

  await invoke(dialog?.props.onConfirm);

  expect(renderer!.root.findByType('CameraGuide').props.previewUri).toBe(
    'live-full-frame.jpg',
  );
  expect(renderer!.root.findByType('FabricConfirmationSheet').props.visible).toBe(true);
});

it('retains material-check approval when retrying a failed fabric identification', async () => {
  (createScanRecord as jest.Mock)
    .mockRejectedValueOnce(new Error('temporary inference failure'))
    .mockResolvedValueOnce({ id: 'scan-retry' });
  await mount();
  await captureVerifiedLivePhotos();
  await invoke(renderer!.root.findByType('FabricConfirmationSheet').props.onContinue);

  const retry = renderer!.root.find(
    (node) => node.props.accessibilityLabel === 'Retry fabric identification',
  );
  await invoke(retry.props.onPress);

  expect(evaluateMaterialEligibility).toHaveBeenCalledTimes(1);
  expect(createScanRecord).toHaveBeenCalledTimes(2);
  expect(mockRouter.push).toHaveBeenCalledWith('/results/scan-retry');
});

it('retries saving without rerunning either model', async () => {
  (saveScan as jest.Mock)
    .mockRejectedValueOnce(new Error('temporary storage failure'))
    .mockResolvedValueOnce(undefined);
  await mount();
  await captureVerifiedLivePhotos();
  await invoke(renderer!.root.findByType('FabricConfirmationSheet').props.onContinue);

  const retry = renderer!.root.find((node) => node.props.accessibilityLabel === 'Retry saving scan');
  await invoke(retry.props.onPress);

  expect(evaluateMaterialEligibility).toHaveBeenCalledTimes(1);
  expect(createScanRecord).toHaveBeenCalledTimes(1);
  expect(saveScan).toHaveBeenCalledTimes(2);
  expect(mockRouter.push).toHaveBeenCalledWith('/results/scan-123');
});
