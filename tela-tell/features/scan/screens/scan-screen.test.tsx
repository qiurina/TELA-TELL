// Kept outside app/ so Expo Router never treats this Jest file as a route.
import type { ReactElement } from 'react';

import ScanScreen from '@/app/(tabs)/scan';
import { saveScan } from '@/db/scans';
import type { LiveCapture } from '@/features/scan/components/camera-guide';
import { createScanRecord } from '@/features/scan/lib/create-scan-record';
import { optimizeScanImage } from '@/features/scan/lib/crop-to-guide';
import {
  evaluateGalleryMaterialEligibility,
  evaluateMaterialEligibility,
} from '@/features/scan/lib/ml/model1/model';
import type { MaterialEligibilityResult } from '@/features/scan/lib/ml/model1/types';
import { checkCapture, judgeCapture } from '@/features/scan/lib/ml/measure-sharpness';
import { persistScanImage } from '@/features/scan/lib/scan-image-storage';
import { requestFreshScan } from '@/features/scan/lib/scan-fresh';

type TestInstance = {
  props: Record<string, unknown> & {
    onPress?: () => void | Promise<void>;
    onConfirm?: () => void | Promise<void>;
    onContinue?: () => void | Promise<void>;
    onDismiss?: () => void | Promise<void>;
    onRescan?: () => void | Promise<void>;
    onTakePhoto?: () => void | Promise<void>;
    onUpload?: () => void | Promise<void>;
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
const mockCaptureAndCrop = jest.fn<Promise<LiveCapture | null>, []>();
let mockLegacyContinue: TestInstance['props']['onConfirm'];
let mockMaterialContinue: TestInstance['props']['onContinue'];
let mockHasLiveCamera = true;
let mockLiveCapture: LiveCapture | null;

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
  ConfirmDialog: (props: { visible: boolean } & TestInstance['props']) => {
    if (props.confirmLabel === 'Continue Anyway') mockLegacyContinue = props.onConfirm;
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
      captureAndCrop: mockCaptureAndCrop,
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
  MaterialEligibilityDialog: (props: {
    result: MaterialEligibilityResult | null;
    galleryCheckFailed?: boolean;
  } & TestInstance['props']) => {
    mockMaterialContinue = props.onContinue;
    if (!props.result && !props.galleryCheckFailed) return null;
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
jest.mock('@/features/scan/lib/create-scan-record', () => ({ createScanRecord: jest.fn() }));
jest.mock('@/features/scan/lib/ml/model1/model', () => ({
  evaluateMaterialEligibility: jest.fn(),
  evaluateGalleryMaterialEligibility: jest.fn(),
}));

const lit = { meanLuma: 120, darkShare: 0, clippedShare: 0, unevenness: 0 };
const dark = { meanLuma: 0, darkShare: 1, clippedShare: 0, unevenness: 0 };
const dim = { meanLuma: 20, darkShare: 0.9, clippedShare: 0, unevenness: 0 };
const lighting = { perPhoto: [lit, lit, lit], warnings: [] };
const passingCheck = {
  verdict: { blurry: false, readings: [500, 510, 520], sharpest: 520, measured: true },
  lighting,
};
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
  mockLegacyContinue = undefined;
  mockMaterialContinue = undefined;
  mockLiveCapture = {
    uris: ['live-1.jpg', 'live-2.jpg', 'live-3.jpg'],
    method: 'photo',
    displayUri: 'live-full-frame.jpg',
  };
  mockCaptureFromCamera.mockResolvedValue('fallback.jpg');
  mockCaptureFromGallery.mockResolvedValue('gallery.jpg');
  mockCaptureAndCrop.mockImplementation(async () => mockLiveCapture);
  (checkCapture as jest.Mock).mockResolvedValue(passingCheck);
  (judgeCapture as jest.Mock).mockReturnValue(passingCheck);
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

function captureLivePhotos() {
  return invoke(renderer!.root.findByType('FloatingCaptureBar').props.onTakePhoto);
}

it('starts live capture and the quality check with one tap and no lens confirmation', async () => {
  await mount();

  await captureLivePhotos();
  expect(mockCaptureAndCrop).toHaveBeenCalledTimes(1);
  expect(checkCapture).toHaveBeenCalledWith(['live-1.jpg', 'live-2.jpg', 'live-3.jpg']);
  expect(renderer!.root.findAllByType('ConfirmDialog')).toHaveLength(0);
  expect(evaluateMaterialEligibility).toHaveBeenCalledTimes(1);
  expect(createScanRecord).not.toHaveBeenCalled();
});

it('starts another three-photo burst after rescan with no lens prompt', async () => {
  await mount();
  await captureLivePhotos();

  await invoke(renderer!.root.findByType('FabricConfirmationSheet').props.onRescan);
  await captureLivePhotos();
  expect(evaluateMaterialEligibility).toHaveBeenCalledTimes(2);
  expect(renderer!.root.findAllByType('ConfirmDialog')).toHaveLength(0);
});

it('runs Model 1, requires Fabric confirmation, saves the scan, and navigates to results', async () => {
  await mount();
  await captureLivePhotos();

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
      clipOnLens: undefined,
      eligibility: expect.objectContaining({
        route: 'fabric', lensConfirmed: false, model1Approved: false, model1Evaluated: true,
        workflow: 'live_assumed_200x_model1', userConfirmedModel2: true,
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
  await captureLivePhotos();

  const sheet = renderer!.root.findByType('FabricConfirmationSheet');
  await invoke(sheet.props.onAddLabel as () => void);

  expect(mockRouter.push).toHaveBeenCalledWith('/modal');
  expect(renderer!.root.findAllByType('FabricConfirmationSheet')).toHaveLength(0);
  expect(createScanRecord).not.toHaveBeenCalled();
});

it('keeps a Model 1 Non-fabric decision blocked', async () => {
  (evaluateMaterialEligibility as jest.Mock).mockResolvedValue(result('non_fabric'));
  await mount();
  await captureLivePhotos();
  const dialog = renderer!.root.findByType('MaterialEligibilityDialog');
  expect(dialog.props.result?.route).toBe('non_fabric');
  expect(renderer!.root.findByType('CameraGuide').props.bottomReserve).toBe(0);
  await invoke(dialog.props.onContinue);
  expect(createScanRecord).not.toHaveBeenCalled();
  expect(saveScan).not.toHaveBeenCalled();
  expect(mockRouter.push).not.toHaveBeenCalled();
});

it.each(['onRescan', 'onDismiss'] as const)(
  'blocks an inconclusive live scan and returns to capture through %s',
  async (rescanAction) => {
    (evaluateMaterialEligibility as jest.Mock).mockResolvedValueOnce(result('uncertain'));
    await mount();
    await captureLivePhotos();

    const dialog = renderer!.root.findByType('MaterialEligibilityDialog');
    expect(dialog.props.result?.route).toBe('uncertain');
    expect(renderer!.root.findAllByType('FabricConfirmationSheet')).toHaveLength(0);
    await invoke(dialog.props.onContinue);
    expect(createScanRecord).not.toHaveBeenCalled();
    expect(saveScan).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();

    await invoke(dialog.props[rescanAction]);
    expect(renderer!.root.findAllByType('MaterialEligibilityDialog')).toHaveLength(0);
    expect(renderer!.root.findByType('CameraGuide').props.previewUri).toBeFalsy();
    const controls = renderer!.root.findByType('FloatingCaptureBar');

    const retakeUris = ['rescan-1.jpg', 'rescan-2.jpg', 'rescan-3.jpg'];
    mockLiveCapture = { uris: retakeUris, method: 'photo' };
    await invoke(controls.props.onTakePhoto);
    expect(evaluateMaterialEligibility).toHaveBeenLastCalledWith(retakeUris, expect.any(Function));
    expect(createScanRecord).not.toHaveBeenCalled();
    await invoke(renderer!.root.findByType('FabricConfirmationSheet').props.onContinue);
    expect(createScanRecord).toHaveBeenCalledTimes(1);
    expect(createScanRecord).toHaveBeenCalledWith(expect.objectContaining({ imageUris: retakeUris }));
  },
);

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

it.each(['portrait.jpg', 'shopping-screenshot.jpg'])(
  'blocks an inconclusive Gallery result for %s and allows another upload',
  async (photo) => {
    (evaluateGalleryMaterialEligibility as jest.Mock)
      .mockResolvedValueOnce(galleryResult('uncertain'))
      .mockResolvedValueOnce(galleryResult('fabric'));
    mockCaptureFromGallery.mockResolvedValueOnce(photo).mockResolvedValueOnce('replacement.jpg');

    await mount();
    await invoke(renderer!.root.findByType('FloatingCaptureBar').props.onUpload);
    expect(evaluateGalleryMaterialEligibility).toHaveBeenCalledWith(photo, expect.any(Function));

    const dialog = renderer!.root.findByType('MaterialEligibilityDialog');
    expect(dialog.props.result?.route).toBe('uncertain');
    expect(renderer!.root.findAllByType('FabricConfirmationSheet')).toHaveLength(0);
    await invoke(dialog.props.onContinue);
    expect(createScanRecord).not.toHaveBeenCalled();
    expect(saveScan).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();

    await invoke(dialog.props.onRescan);
    expect(evaluateGalleryMaterialEligibility).toHaveBeenCalledWith(
      'replacement.jpg',
      expect.any(Function),
    );
    expect(renderer!.root.findByType('FabricConfirmationSheet').props.experimentalGallery).toBe(true);
    expect(createScanRecord).not.toHaveBeenCalled();
  },
);

it('shows a retry dialog when a Gallery material check fails and blocks identification', async () => {
  (evaluateGalleryMaterialEligibility as jest.Mock).mockRejectedValueOnce(
    new Error('Material model unavailable'),
  );
  mockCaptureFromGallery.mockResolvedValueOnce('gallery.jpg').mockResolvedValueOnce('replacement.jpg');

  await mount();
  await invoke(renderer!.root.findByType('FloatingCaptureBar').props.onUpload);

  const dialog = renderer!.root.findByType('MaterialEligibilityDialog');
  expect(dialog.props.galleryCheckFailed).toBe(true);
  expect(dialog.props.result).toBeNull();
  await invoke(dialog.props.onContinue);
  expect(createScanRecord).not.toHaveBeenCalled();
  expect(saveScan).not.toHaveBeenCalled();
  expect(mockRouter.push).not.toHaveBeenCalled();

  await invoke(dialog.props.onRescan);
  expect(evaluateGalleryMaterialEligibility).toHaveBeenCalledWith(
    'replacement.jpg',
    expect.any(Function),
  );
  expect(renderer!.root.findAllByType('MaterialEligibilityDialog')).toHaveLength(0);
  expect(renderer!.root.findAllByType('FabricConfirmationSheet')).toHaveLength(1);
  expect(createScanRecord).not.toHaveBeenCalled();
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

it.each([
  {
    name: 'a black capture with both flags',
    title: 'This photo looks very dark',
    message: 'Turn on the 200× lens LED or fill light, then retake.',
    verdict: { blurry: true, readings: [0, 0, 0], sharpest: 0, measured: true },
    lighting: { perPhoto: [dark, dark, dark], warnings: ['very_dark'] },
  },
  {
    name: 'dark but sharp fabric',
    title: 'This photo looks very dark',
    message: 'Turn on the 200× lens LED or fill light, then retake.',
    verdict: passingCheck.verdict,
    lighting: { perPhoto: [dim, dim, dim], warnings: ['very_dark'] },
  },
  {
    name: 'well-lit blurry fabric',
    title: "Couldn't capture enough detail",
    message: 'Adjust the lens, hold steady, and retake.',
    verdict: { blurry: true, readings: [10, 11, 12], sharpest: 12, measured: true },
    lighting,
  },
  {
    name: 'well-lit low-contrast fabric',
    title: "Couldn't capture enough detail",
    message: 'Adjust the lens, hold steady, and retake.',
    verdict: { blurry: true, readings: [29, 29, 29], sharpest: 29, measured: true },
    lighting,
  },
])('requires a retake for $name before either model can run', async (failedCapture) => {
  (checkCapture as jest.Mock).mockResolvedValueOnce({
    verdict: failedCapture.verdict,
    lighting: failedCapture.lighting,
  });

  await mount();
  await captureLivePhotos();

  const dialog = renderer!.root.findByType('ConfirmDialog');
  expect(dialog.props.title).toBe(failedCapture.title);
  expect(dialog.props.message).toBe(failedCapture.message);
  expect(dialog.props.confirmLabel).toBe('Retake Photo');
  expect(dialog.props.cancelLabel).toBeNull();
  expect(renderer!.root.findByType('CameraGuide').props.previewUri).toBeFalsy();
  expect(mockLegacyContinue).toBeDefined();
  expect(mockMaterialContinue).toBeDefined();
  await invoke(mockLegacyContinue);
  await invoke(mockMaterialContinue);

  await invoke(dialog.props.onConfirm);

  expect(renderer!.root.findAllByType('ConfirmDialog')).toHaveLength(0);
  expect(renderer!.root.findByType('CameraGuide').props.previewUri).toBeFalsy();
  expect(evaluateMaterialEligibility).not.toHaveBeenCalled();
  expect(createScanRecord).not.toHaveBeenCalled();
  expect(saveScan).not.toHaveBeenCalled();

  const retakeUris = ['retake-1.jpg', 'retake-2.jpg', 'retake-3.jpg'];
  mockLiveCapture = { uris: retakeUris, method: 'photo' };
  const controls = renderer!.root.findByType('FloatingCaptureBar');
  await invoke(controls.props.onTakePhoto);

  expect(evaluateMaterialEligibility).toHaveBeenCalledTimes(1);
  expect(evaluateMaterialEligibility).toHaveBeenCalledWith(retakeUris, expect.any(Function));
  expect(createScanRecord).not.toHaveBeenCalled();
  await invoke(renderer!.root.findByType('FabricConfirmationSheet').props.onContinue);
  expect(createScanRecord).toHaveBeenCalledTimes(1);
  expect(createScanRecord).toHaveBeenCalledWith(expect.objectContaining({ imageUris: retakeUris }));
});

it.each([
  { name: 'missing live capture', capture: null },
  { name: 'empty snapshot burst', capture: { uris: [], method: 'snapshot' } },
  { name: 'partial snapshot burst', capture: { uris: ['live-1.jpg', 'live-2.jpg'], method: 'snapshot' } },
] satisfies { name: string; capture: LiveCapture | null }[])(
  'shows a camera retry for a $name without falling back to the system camera',
  async ({ capture }) => {
    mockLiveCapture = capture;
    await mount();
    await captureLivePhotos();

    const dialog = renderer!.root.findByType('ConfirmDialog');
    expect(dialog.props.title).toBe("Couldn't capture the photos");
    expect(dialog.props.confirmLabel).toBe('Retake Photo');
    expect(dialog.props.cancelLabel).toBeNull();
    await invoke(mockLegacyContinue);
    await invoke(mockMaterialContinue);
    await invoke(dialog.props.onConfirm);

    expect(renderer!.root.findByType('CameraGuide').props.previewUri).toBeFalsy();
    expect(mockCaptureFromCamera).not.toHaveBeenCalled();
    expect(checkCapture).not.toHaveBeenCalled();
    expect(evaluateMaterialEligibility).not.toHaveBeenCalled();
    expect(createScanRecord).not.toHaveBeenCalled();
    expect(saveScan).not.toHaveBeenCalled();
  },
);

it('shows a camera retry if the native preview is not ready', async () => {
  mockCaptureAndCrop.mockRejectedValueOnce(new Error('The live camera preview is not streaming.'));
  await mount();
  await captureLivePhotos();

  const dialog = renderer!.root.findByType('ConfirmDialog');
  expect(dialog.props.title).toBe("Couldn't capture the photos");
  expect(dialog.props.message).toBe('Wait for a clear camera preview, then retake.');
  expect(mockCaptureFromCamera).not.toHaveBeenCalled();
  expect(evaluateMaterialEligibility).not.toHaveBeenCalled();
  expect(createScanRecord).not.toHaveBeenCalled();
});

it.each([
  {
    name: 'remaining missing sharpness',
    recovered: false,
    verdict: { blurry: false, readings: [500, null, 520], sharpest: 520, measured: true },
    lighting,
  },
  {
    name: 'remaining missing lighting',
    recovered: false,
    verdict: passingCheck.verdict,
    lighting: { perPhoto: [lit, null, lit], warnings: [] },
  },
  { name: 'usable saved crops', recovered: true, ...passingCheck },
])('retries unreadable live snapshot measurements using saved crops with $name', async (fileCheck) => {
  const uris = ['live-1.jpg', 'live-2.jpg', 'live-3.jpg'];
  mockLiveCapture = {
    uris, method: 'snapshot',
    measurements: [
      { sharpness: 500, lighting: lit },
      { sharpness: null, lighting: null },
      { sharpness: 520, lighting: lit },
    ],
  };
  (checkCapture as jest.Mock).mockResolvedValueOnce({
    verdict: fileCheck.verdict,
    lighting: fileCheck.lighting,
  });
  await mount();
  await captureLivePhotos();

  expect(judgeCapture).not.toHaveBeenCalled();
  expect(checkCapture).toHaveBeenCalledWith(uris);
  expect(createScanRecord).not.toHaveBeenCalled();
  if (fileCheck.recovered) {
    expect(evaluateMaterialEligibility).toHaveBeenCalledWith(uris, expect.any(Function));
    await invoke(renderer!.root.findByType('FabricConfirmationSheet').props.onContinue);
    expect(createScanRecord).toHaveBeenCalledWith(expect.objectContaining({ imageUris: uris }));
    return;
  }
  const dialog = renderer!.root.findByType('ConfirmDialog');
  expect(dialog.props.title).toBe("Couldn't capture the photos");
  await invoke(mockLegacyContinue);
  await invoke(mockMaterialContinue);
  expect(evaluateMaterialEligibility).not.toHaveBeenCalled();
  expect(createScanRecord).not.toHaveBeenCalled();
  expect(saveScan).not.toHaveBeenCalled();
});

it('uses complete snapshot measurements for a live Fabric decision', async () => {
  const uris = ['live-1.jpg', 'live-2.jpg', 'live-3.jpg'];
  mockLiveCapture = {
    uris, method: 'snapshot',
    measurements: passingCheck.verdict.readings.map((sharpness) => ({ sharpness, lighting: lit })),
  };
  await mount();
  await captureLivePhotos();

  expect(judgeCapture).toHaveBeenCalledWith(passingCheck.verdict.readings, lighting.perPhoto);
  expect(checkCapture).not.toHaveBeenCalled();
  expect(evaluateMaterialEligibility).toHaveBeenCalledWith(uris, expect.any(Function));
  expect(createScanRecord).not.toHaveBeenCalled();
  await invoke(renderer!.root.findByType('FabricConfirmationSheet').props.onContinue);
  expect(createScanRecord).toHaveBeenCalledWith(expect.objectContaining({ imageUris: uris }));
});

it('retains material-check approval when retrying a failed fabric identification', async () => {
  (createScanRecord as jest.Mock)
    .mockRejectedValueOnce(new Error('temporary inference failure'))
    .mockResolvedValueOnce({ id: 'scan-retry' });
  await mount();
  await captureLivePhotos();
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
  await captureLivePhotos();
  await invoke(renderer!.root.findByType('FabricConfirmationSheet').props.onContinue);

  const retry = renderer!.root.find((node) => node.props.accessibilityLabel === 'Retry saving scan');
  await invoke(retry.props.onPress);

  expect(evaluateMaterialEligibility).toHaveBeenCalledTimes(1);
  expect(createScanRecord).toHaveBeenCalledTimes(1);
  expect(saveScan).toHaveBeenCalledTimes(2);
  expect(mockRouter.push).toHaveBeenCalledWith('/results/scan-123');
});
