import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { showAlert } from '@/components/ui/alert-dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  CameraGuide,
  type CameraGuideHandle,
} from '@/features/scan/components/camera-guide';
import { FloatingCaptureBar } from '@/features/scan/components/scan-actions';
import { ScanLine } from '@/components/ui/lucide-icons';
import { primaryButtonShadow } from '@/constants/shadows';
import type { CaptureType, ScanResult, SharpnessCheckStatus } from '@/data/scans/mock-data';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { useFabricCapture } from '@/features/scan/hooks/use-fabric-capture';
import { saveCapturedScan } from '@/features/scan/lib/save-captured-scan';
import { setActiveScanImageUris } from '@/features/scan/lib/scan-image-storage';
import { checkCapture, judgeCapture } from '@/features/scan/lib/ml/measure-sharpness';
import type { SnapshotMeasurement } from '@/features/scan/lib/preview-snapshot';
import { sharpestIndex } from '@/features/scan/lib/ml/sharpness';
import type { LightingAssessment } from '@/features/scan/lib/ml/lighting';
import { AnalyzingModal } from '@/features/scan/components/analyzing-modal';
import { FabricConfirmationSheet } from '@/features/scan/components/fabric-confirmation-sheet';
import { MaterialEligibilityDialog } from '@/features/scan/components/material-eligibility-dialog';
import type { AnalysisProgress } from '@/features/scan/lib/analysis-progress';
import { clearLastSellerLabel, getLastSellerLabel } from '@/features/scan/lib/last-seller-label';
import { consumeFreshScan, requestFreshScan } from '@/features/scan/lib/scan-fresh';
import { createScanRecord } from '@/features/scan/lib/create-scan-record';
import { MODEL1_REQUIRED_CAPTURES } from '@/features/scan/lib/ml/model1/constants';
import {
  evaluateGalleryMaterialEligibility,
  evaluateMaterialEligibility,
} from '@/features/scan/lib/ml/model1/model';
import type {
  EligibilityWorkflow,
  MaterialEligibilityResult,
} from '@/features/scan/lib/ml/model1/types';
import {
  continueLegacyToModel2IfConfirmed,
  continueToModel2IfConfirmed,
  model1CapturePrecheckReason,
  uncertainEligibilityResult,
} from '@/features/scan/lib/ml/model1/workflow';

type CaptureInfo = {
  captureType: CaptureType;
  zoomFactor?: number;
  sharpness: number | null;
  sharpnessPerPhoto: (number | null)[];
  sharpnessCheck: SharpnessCheckStatus;
  lighting: LightingAssessment;
};

type BlurPrompt = {
  uris: string[];
  previewIndex: number;
  captureType: CaptureType;
  sharpness: number | null;
  sharpnessPerPhoto: (number | null)[];
  lighting: LightingAssessment;
  displayUri?: string;
};

type DarkPrompt = {
  uris: string[];
  previewIndex: number;
  info: CaptureInfo;
  displayUri?: string;
};

type ConfirmedEligibilityWorkflow = Extract<
  EligibilityWorkflow,
  'live_assumed_200x_model1' | 'gallery_model1_fabric_user_confirmed' | 'legacy_user_confirmed'
>;

const LIVE_RETAKE_COPY = {
  camera: {
    title: "Couldn't capture the photos",
    message: 'Wait for a clear camera preview, then retake.',
  },
  dark: {
    title: 'This photo looks very dark',
    message: 'Turn on the 200× lens LED or fill light, then retake.',
  },
  detail: {
    title: "Couldn't capture enough detail",
    message: 'Adjust the lens, hold steady, and retake.',
  },
};

let hasDismissedScanGuideThisSession = false;

function hasCompleteLiveMeasurements(
  sharpness: CaptureInfo['sharpnessPerPhoto'],
  lighting: LightingAssessment['perPhoto'],
): boolean {
  return (
    sharpness.length === MODEL1_REQUIRED_CAPTURES &&
    sharpness.every(Number.isFinite) &&
    lighting.length === MODEL1_REQUIRED_CAPTURES &&
    lighting.every((reading) => reading !== null && Number.isFinite(reading.meanLuma))
  );
}

export default function ScanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const cameraGuideRef = useRef<CameraGuideHandle>(null);
  const reopenFabricSheetOnFocusRef = useRef(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [displayPreviewUri, setDisplayPreviewUri] = useState<string | null>(null);
  const [burstUris, setBurstUris] = useState<string[]>([]);
  const [captureInfo, setCaptureInfo] = useState<CaptureInfo | null>(null);
  const [blurPrompt, setBlurPrompt] = useState<BlurPrompt | null>(null);
  const [darkPrompt, setDarkPrompt] = useState<DarkPrompt | null>(null);
  const [liveRetake, setLiveRetake] = useState<keyof typeof LIVE_RETAKE_COPY | null>(null);
  const [eligibilityResult, setEligibilityResult] = useState<MaterialEligibilityResult | null>(null);
  const [galleryCheckFailed, setGalleryCheckFailed] = useState(false);
  const [eligibilityDialogVisible, setEligibilityDialogVisible] = useState(false);
  const [acceptedEligibilityWorkflow, setAcceptedEligibilityWorkflow] =
    useState<ConfirmedEligibilityWorkflow | null>(null);
  const [pendingSave, setPendingSave] = useState<{ result: ScanResult; photoUri: string } | null>(
    null,
  );
  const [legacyPromptVisible, setLegacyPromptVisible] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<AnalysisProgress | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [guideVisible, setGuideVisible] = useState(() => !hasDismissedScanGuideThisSession);
  const [savedSellerLabel, setSavedSellerLabel] = useState<string | null>(null);
  const { captureFromCamera, captureFromGallery } = useFabricCapture();
  const hasPreview = Boolean(previewUri);
  const busy = isAnalyzing || isCapturing;

  useEffect(() => {
    setActiveScanImageUris([
      ...burstUris,
      ...(previewUri ? [previewUri] : []),
      ...(displayPreviewUri ? [displayPreviewUri] : []),
      ...(blurPrompt?.uris ?? []),
      ...(darkPrompt?.uris ?? []),
    ]);
    return () => setActiveScanImageUris([]);
  }, [burstUris, previewUri, displayPreviewUri, blurPrompt, darkPrompt]);

  useFocusEffect(
    useCallback(() => {
      if (consumeFreshScan()) {
        setPreviewUri(null);
        setDisplayPreviewUri(null);
        setBurstUris([]);
        setCaptureInfo(null);
        setBlurPrompt(null);
        setDarkPrompt(null);
        setLiveRetake(null);
        setEligibilityResult(null);
        setGalleryCheckFailed(false);
        setEligibilityDialogVisible(false);
        setAcceptedEligibilityWorkflow(null);
        setPendingSave(null);
        setLegacyPromptVisible(false);
        reopenFabricSheetOnFocusRef.current = false;
      }
      if (!hasDismissedScanGuideThisSession) {
        setGuideVisible(true);
      }
      setSavedSellerLabel(getLastSellerLabel());
      if (reopenFabricSheetOnFocusRef.current) {
        reopenFabricSheetOnFocusRef.current = false;
        setEligibilityDialogVisible(true);
      }
    }, []),
  );

  const commitPreviewUri = (
    allUris: string[],
    info: CaptureInfo,
    previewIndex = 0,
    displayUri?: string,
  ) => {
    setDarkPrompt(null);
    const selectedPreview = allUris[previewIndex] ?? allUris[0];
    setPreviewUri(selectedPreview);
    setDisplayPreviewUri(displayUri ?? selectedPreview);
    setBurstUris(allUris);
    setCaptureInfo(info);
    setEligibilityResult(null);
    setGalleryCheckFailed(false);
    setEligibilityDialogVisible(false);
    setAcceptedEligibilityWorkflow(null);
    setPendingSave(null);
    setLegacyPromptVisible(false);
  };

  const commitOrPromptForDark = async (
    allUris: string[],
    info: CaptureInfo,
    previewIndex = 0,
    displayUri?: string,
  ) => {
    if (info.lighting.warnings.includes('very_dark')) {
      setDarkPrompt({
        uris: allUris,
        previewIndex,
        info,
        displayUri,
      });
      return;
    }
    await startAutomaticMaterialCheck(
      allUris,
      info,
      previewIndex,
      displayUri,
    );
  };

  const acceptLiveCapture = async (
    uris: string[],
    {
      showSharpest,
      measurements,
      displayUri,
      zoomFactor,
    }: {
      showSharpest: boolean;
      measurements?: SnapshotMeasurement[];
      displayUri?: string;
      zoomFactor?: number;
    },
  ) => {
    if (uris.length !== MODEL1_REQUIRED_CAPTURES || uris.some((uri) => !uri)) {
      setLiveRetake('camera');
      return;
    }

    const sharpnessReadings = measurements?.map((reading) => reading.sharpness) ?? [];
    const lightingReadings = measurements?.map((reading) => reading.lighting) ?? [];
    const { verdict, lighting } = hasCompleteLiveMeasurements(sharpnessReadings, lightingReadings)
      ? judgeCapture(sharpnessReadings, lightingReadings)
      : await checkCapture(uris);
    if (!verdict.measured || !hasCompleteLiveMeasurements(verdict.readings, lighting.perPhoto)) {
      setLiveRetake('camera');
      return;
    }
    if (lighting.warnings.includes('very_dark')) {
      setLiveRetake('dark');
      return;
    }
    if (verdict.blurry) {
      setLiveRetake('detail');
      return;
    }

    await startAutomaticMaterialCheck(
      uris,
      {
        captureType: 'live_camera',
        zoomFactor,
        sharpness: verdict.sharpest,
        sharpnessPerPhoto: verdict.readings,
        sharpnessCheck: 'passed',
        lighting,
      },
      showSharpest ? sharpestIndex(verdict.readings) : 0,
      displayUri,
    );
  };

  const acceptCapture = async (uris: string[], captureType: Exclude<CaptureType, 'live_camera'>) => {
    const { verdict, lighting } = await checkCapture(uris);
    if (verdict.blurry) {
      setBlurPrompt({
        uris,
        previewIndex: 0,
        captureType,
        sharpness: verdict.sharpest,
        sharpnessPerPhoto: verdict.readings,
        lighting,
      });
      return;
    }
    await commitOrPromptForDark(
      uris,
      {
        captureType,
        sharpness: verdict.sharpest,
        sharpnessPerPhoto: verdict.readings,
        sharpnessCheck: verdict.measured ? 'passed' : 'unchecked',
        lighting,
      },
    );
  };

  const handleBlurPromptConfirm = async () => {
    const pending = blurPrompt;
    setBlurPrompt(null);
    if (!pending || pending.captureType === 'live_camera') return;
    await commitOrPromptForDark(
      pending.uris,
      {
        captureType: pending.captureType,
        sharpness: pending.sharpness,
        sharpnessPerPhoto: pending.sharpnessPerPhoto,
        sharpnessCheck: 'overridden',
        lighting: pending.lighting,
      },
      pending.previewIndex,
      pending.displayUri,
    );
  };

  const handleDarkPromptConfirm = async () => {
    const pending = darkPrompt;
    setDarkPrompt(null);
    if (!pending || pending.info.captureType === 'live_camera') return;
    await startAutomaticMaterialCheck(
      pending.uris,
      pending.info,
      pending.previewIndex,
      pending.displayUri,
    );
  };

  const runModel2Analysis = async (
    photoUri: string,
    photoUris: string[],
    eligibility: MaterialEligibilityResult,
    workflow: ConfirmedEligibilityWorkflow,
  ) => {
    const captureType = captureInfo?.captureType ?? 'gallery';
    const model1Evaluated = workflow !== 'legacy_user_confirmed';
    if (model1Evaluated && eligibility.route !== 'fabric') return;
    if (captureType === 'gallery' && workflow !== 'gallery_model1_fabric_user_confirmed') {
      return;
    }
    if (
      captureInfo?.captureType === 'live_camera' &&
      (workflow !== 'live_assumed_200x_model1' ||
        photoUris.length !== MODEL1_REQUIRED_CAPTURES ||
        captureInfo.sharpnessCheck !== 'passed' ||
        !hasCompleteLiveMeasurements(captureInfo.sharpnessPerPhoto, captureInfo.lighting.perPhoto) ||
        captureInfo.lighting.warnings.includes('very_dark'))
    ) {
      return;
    }

    setAnalysisProgress({ stage: 'loading_model' });
    setIsAnalyzing(true);
    let step: 'analyze' | 'save' = 'analyze';
    try {
      const result = await createScanRecord({
        sellerLabel: getLastSellerLabel(),
        imageUris: photoUris,
        capture: {
          captureType,
          clipOnLens: undefined,
          zoomFactor: captureInfo?.zoomFactor,
          sharpness: captureInfo?.sharpness ?? null,
          sharpnessPerPhoto: captureInfo?.sharpnessPerPhoto,
          lighting: captureInfo?.lighting,
          sharpnessCheck: captureInfo?.sharpnessCheck ?? 'unchecked',
          eligibility: {
            ...eligibility,
            captures: eligibility.captures.map((capture) => ({ ...capture })),
            // Keep the Fabric decision separate from verified-lens approval.
            lensConfirmed: false,
            model1Approved: false,
            model1Evaluated,
            workflow,
            userConfirmedModel2: true,
          },
        },
        onProgress: setAnalysisProgress,
      });

      step = 'save';
      setAnalysisProgress({ stage: 'saving' });
      setPendingSave({ result, photoUri });
      await saveCapturedScan(result, photoUri);
      setPendingSave(null);
      clearLastSellerLabel();
      setIsAnalyzing(false);
      requestFreshScan();
      router.push(`/results/${result.id}` as Href);
    } catch (error) {
      setIsAnalyzing(false);
      showAlert(
        step === 'analyze' ? 'Could not analyze photo' : 'Could not save scan',
        error instanceof Error ? error.message : 'Please try again.',
      );
    }
  };

  const runEligibilityAnalysis = async (photoUris: string[]) => {
    setAnalysisProgress({ stage: 'loading_eligibility_model' });
    setIsAnalyzing(true);
    try {
      const result = await evaluateMaterialEligibility(photoUris, setAnalysisProgress);
      setEligibilityResult(result);
      setEligibilityDialogVisible(true);
    } catch (error) {
      showAlert(
        'Could not check material',
        error instanceof Error ? error.message : 'Please rescan and try again.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const runGalleryEligibilityAnalysis = async (photoUri: string) => {
    setAnalysisProgress({ stage: 'loading_eligibility_model' });
    setIsAnalyzing(true);
    try {
      const result = await evaluateGalleryMaterialEligibility(photoUri, setAnalysisProgress);
      setEligibilityResult(result);
      setEligibilityDialogVisible(true);
    } catch {
      setGalleryCheckFailed(true);
      setEligibilityDialogVisible(true);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const startAutomaticMaterialCheck = async (
    photoUris: string[],
    info: CaptureInfo,
    previewIndex: number,
    displayUri?: string,
  ) => {
    if (info.captureType === 'live_camera' && model1CapturePrecheckReason({
      captureCount: photoUris.length,
      captureType: info.captureType,
      sharpnessCheck: info.sharpnessCheck,
    })) {
      setLiveRetake('camera');
      return;
    }
    const selectedPreview = photoUris[previewIndex] ?? photoUris[0];
    commitPreviewUri(photoUris, info, previewIndex, displayUri);

    if (!selectedPreview) {
      showAlert('Could not check material', 'No captured photo was available. Please try again.');
      return;
    }

    if (info.captureType === 'gallery') {
      await runGalleryEligibilityAnalysis(selectedPreview);
      return;
    }

    if (info.captureType === 'system_camera') {
      setEligibilityResult(uncertainEligibilityResult('capture_domain', photoUris.length));
      setLegacyPromptVisible(true);
      return;
    }

    await runEligibilityAnalysis(photoUris);
  };

  const guideAspect = () => cameraGuideRef.current?.getGuideAspect() ?? 1;

  const handleTakePhoto = async () => {
    if (busy || hasPreview || liveRetake) {
      return;
    }

    const camera = cameraGuideRef.current;
    const isLiveAttempt = camera?.hasLiveCamera();
    setIsCapturing(true);
    try {
      if (isLiveAttempt) {
        const capture = await camera?.captureAndCrop();
        if (!capture) {
          setLiveRetake('camera');
          return;
        }
        await acceptLiveCapture(capture.uris, {
          showSharpest: capture.method === 'snapshot',
          measurements: capture.measurements,
          displayUri: capture.displayUri,
          zoomFactor: capture.zoomFactor,
        });
        return;
      }

      const uri = await captureFromCamera(guideAspect());
      if (uri) await acceptCapture([uri], Platform.OS === 'web' ? 'gallery' : 'system_camera');
    } catch (error) {
      if (isLiveAttempt) {
        console.warn('[TELA-TELL] live capture failed:', error);
        setLiveRetake('camera');
      } else {
        showAlert(
          'Could not capture photo',
          error instanceof Error ? error.message : 'Please try again.',
        );
      }
    } finally {
      setIsCapturing(false);
    }
  };

  const handleUpload = async () => {
    if (busy) {
      return;
    }

    setIsCapturing(true);
    try {
      const photoUri = await captureFromGallery();
      if (photoUri) {
        await acceptCapture([photoUri], 'gallery');
      }
    } catch (error) {
      showAlert(
        'Could not upload photo',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setIsCapturing(false);
    }
  };

  const handleAnalyze = () => {
    if (busy || !previewUri) {
      return;
    }

    if (pendingSave) {
      setAnalysisProgress({ stage: 'saving' });
      setIsAnalyzing(true);
      void (async () => {
        try {
          await saveCapturedScan(pendingSave.result, pendingSave.photoUri);
          setPendingSave(null);
          clearLastSellerLabel();
          setIsAnalyzing(false);
          requestFreshScan();
          router.push(`/results/${pendingSave.result.id}` as Href);
        } catch (error) {
          setIsAnalyzing(false);
          showAlert(
            'Could not save scan',
            error instanceof Error ? error.message : 'Please try again.',
          );
        }
      })();
      return;
    }
    if (eligibilityResult && acceptedEligibilityWorkflow) {
      void runModel2Analysis(
        previewUri,
        burstUris,
        eligibilityResult,
        acceptedEligibilityWorkflow,
      );
      return;
    }
    if (eligibilityResult) {
      setEligibilityDialogVisible(true);
    }
  };

  const handleEligibilityContinue = () => {
    const result = eligibilityResult;
    if (result?.route !== 'fabric' || !previewUri || !eligibilityDialogVisible || busy) return;
    setEligibilityDialogVisible(false);
    const workflow = captureInfo?.captureType === 'gallery'
      ? 'gallery_model1_fabric_user_confirmed'
      : 'live_assumed_200x_model1';
    setAcceptedEligibilityWorkflow(workflow);
    void continueToModel2IfConfirmed(result, true, () =>
      runModel2Analysis(previewUri, burstUris, result, workflow),
    );
  };

  const handleLegacyContinue = () => {
    if (!legacyPromptVisible || captureInfo?.captureType !== 'system_camera' || !previewUri) return;
    setLegacyPromptVisible(false);
    const reason = 'capture_domain';
    const eligibility = uncertainEligibilityResult(reason, burstUris.length);
    setEligibilityResult(eligibility);
    setAcceptedEligibilityWorkflow('legacy_user_confirmed');
    void continueLegacyToModel2IfConfirmed(reason, true, () =>
      runModel2Analysis(previewUri, burstUris, eligibility, 'legacy_user_confirmed'),
    );
  };

  const handleEligibilityRescan = () => {
    const reselectGallery = captureInfo?.captureType === 'gallery';
    setEligibilityResult(null);
    setGalleryCheckFailed(false);
    setEligibilityDialogVisible(false);
    setAcceptedEligibilityWorkflow(null);
    setPendingSave(null);
    setPreviewUri(null);
    setDisplayPreviewUri(null);
    setBurstUris([]);
    setCaptureInfo(null);
    setLegacyPromptVisible(false);
    reopenFabricSheetOnFocusRef.current = false;
    if (reselectGallery) void handleUpload();
  };

  const handleTryAnother = () => {
    if (busy) {
      return;
    }

    setPreviewUri(null);
    setDisplayPreviewUri(null);
    setBurstUris([]);
    setCaptureInfo(null);
    setEligibilityResult(null);
    setGalleryCheckFailed(false);
    setEligibilityDialogVisible(false);
    setAcceptedEligibilityWorkflow(null);
    setPendingSave(null);
    setLegacyPromptVisible(false);
    reopenFabricSheetOnFocusRef.current = false;
  };

  const handleAddLabel = () => {
    if (eligibilityDialogVisible && eligibilityResult?.route === 'fabric') {
      reopenFabricSheetOnFocusRef.current = true;
      setEligibilityDialogVisible(false);
    }
    router.push('/modal');
  };

  const handleOpenPreferences = () => {
    if (eligibilityDialogVisible && eligibilityResult?.route === 'fabric') {
      reopenFabricSheetOnFocusRef.current = true;
      setEligibilityDialogVisible(false);
    }
    router.push('/user-preferences');
  };

  const handleBack = () => {
    if (hasPreview) {
      handleTryAnother();
      return;
    }
    router.replace('/(tabs)' as Href);
  };

  const resumeLabel = pendingSave
    ? 'Retry Saving'
    : acceptedEligibilityWorkflow
      ? 'Retry Identification'
      : eligibilityResult
        ? captureInfo?.captureType === 'gallery'
          ? null
          : 'Review Material Check'
        : null;
  const showCaptureControls =
    !busy &&
    !eligibilityDialogVisible &&
    !legacyPromptVisible &&
    liveRetake === null &&
    blurPrompt === null &&
    darkPrompt === null;
  const showInactiveCameraControls =
    !showCaptureControls && captureInfo?.captureType !== 'gallery';
  const previewBottomReserve = hasPreview ? 0 : 200;

  return (
    <View style={styles.root}>
      <AnalyzingModal visible={isAnalyzing} progress={analysisProgress} />
      <ConfirmDialog
        visible={legacyPromptVisible}
        title="Continue with this photo?"
        message="The 200× material check was not completed. Continue to fabric identification?"
        confirmLabel="Continue Anyway"
        cancelLabel="Rescan"
        onConfirm={handleLegacyContinue}
        onCancel={handleTryAnother}
      />
      <FabricConfirmationSheet
        visible={
          eligibilityDialogVisible && eligibilityResult?.route === 'fabric'
        }
        savedSellerLabel={savedSellerLabel}
        onAddLabel={handleAddLabel}
        onOpenPreferences={handleOpenPreferences}
        onContinue={handleEligibilityContinue}
        onRescan={handleEligibilityRescan}
        onDismiss={() => setEligibilityDialogVisible(false)}
        experimentalGallery={captureInfo?.captureType === 'gallery'}
      />
      <MaterialEligibilityDialog
        result={
          eligibilityDialogVisible && eligibilityResult?.route !== 'fabric'
            ? eligibilityResult
            : null
        }
        onContinue={handleEligibilityContinue}
        onRescan={handleEligibilityRescan}
        onDismiss={
          captureInfo?.captureType === 'live_camera' && eligibilityResult?.route === 'uncertain'
            ? handleEligibilityRescan
            : () => setEligibilityDialogVisible(false)
        }
        experimentalGallery={captureInfo?.captureType === 'gallery'}
        galleryCheckFailed={eligibilityDialogVisible && galleryCheckFailed}
      />
      {liveRetake && (
        <ConfirmDialog
          visible
          title={LIVE_RETAKE_COPY[liveRetake].title}
          message={LIVE_RETAKE_COPY[liveRetake].message}
          confirmLabel="Retake Photo"
          cancelLabel={null}
          onConfirm={() => setLiveRetake(null)}
          onCancel={() => setLiveRetake(null)}
        />
      )}
      <ConfirmDialog
        visible={blurPrompt !== null}
        title="This photo looks blurry"
        message={
          blurPrompt?.captureType === 'gallery'
            ? 'A blurry photo can give a wrong or unsure result. Choose a sharper photo, or use this one anyway.'
            : 'A blurry photo can give a wrong or unsure result. Retake it closer to the fabric and hold the phone steady, or use it anyway.'
        }
        confirmLabel="Use anyway"
        cancelLabel={blurPrompt?.captureType === 'gallery' ? 'Choose another' : 'Retake'}
        onConfirm={handleBlurPromptConfirm}
        onCancel={() => setBlurPrompt(null)}
      />
      <ConfirmDialog
        visible={darkPrompt !== null}
        title="This photo looks very dark"
        message="Add more light or move somewhere brighter for a clearer scan."
        confirmLabel="Use Anyway"
        cancelLabel="Retake Photo"
        onConfirm={handleDarkPromptConfirm}
        onCancel={() => setDarkPrompt(null)}
      />

      <CameraGuide
        ref={cameraGuideRef}
        previewUri={displayPreviewUri ?? previewUri}
        previewIsGallery={captureInfo?.captureType === 'gallery'}
        isAnalyzing={isAnalyzing}
        isProcessing={Platform.OS === 'android' && isCapturing}
        guideVisible={guideVisible}
        onDismissGuide={() => {
          hasDismissedScanGuideThisSession = true;
          setGuideVisible(false);
        }}
        onShowGuide={() => setGuideVisible(true)}
        contentTopInset={insets.top + 10}
        bottomReserve={previewBottomReserve}
        zoomBadgeBottom={Math.max(insets.bottom, 12) + 142}
        showGuideOnPreview={captureInfo?.captureType === 'live_camera'}
        onBack={handleBack}
      />

      <View
        style={[
          styles.captureOverlay,
          { paddingBottom: Math.max(insets.bottom, 12) + 52 },
        ]}
        pointerEvents="box-none">
        {showInactiveCameraControls ? (
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants">
            <FloatingCaptureBar
              hasPreview={false}
              onTakePhoto={handleTakePhoto}
              onUpload={handleUpload}
              onTryAnother={handleTryAnother}
              isAnalyzing={false}
            />
          </View>
        ) : !showCaptureControls ? null : hasPreview ? (
          <View style={styles.resumeActions}>
            {resumeLabel ? (
              <Pressable
                style={({ pressed }) => [styles.resumeWrap, pressed && styles.pressed]}
                onPress={handleAnalyze}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={
                  pendingSave
                    ? 'Retry saving scan'
                    : acceptedEligibilityWorkflow
                      ? 'Retry fabric identification'
                      : 'Review material check'
                }>
                <LinearGradient
                  colors={[
                    BrandColors.gradientStart,
                    BrandColors.primary,
                    BrandColors.primaryDark,
                  ]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={[styles.resumeButton, primaryButtonShadow()]}>
                  <ScanLine size={18} color={BrandColors.white} strokeWidth={2.5} />
                  <Text style={styles.resumeText}>{resumeLabel}</Text>
                </LinearGradient>
              </Pressable>
            ) : null}
            <Pressable
              style={({ pressed }) => [styles.tryAgainOverlay, pressed && styles.pressed]}
              onPress={handleTryAnother}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Try again">
              <Text style={styles.tryAgainOverlayText}>Try again</Text>
            </Pressable>
          </View>
        ) : (
          <FloatingCaptureBar
            hasPreview={false}
            onTakePhoto={handleTakePhoto}
            onUpload={handleUpload}
            onTryAnother={handleTryAnother}
            isAnalyzing={busy}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#101820',
  },
  captureOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 5,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  resumeActions: {
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
    gap: 8,
  },
  resumeWrap: {
    width: '100%',
  },
  resumeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 999,
  },
  resumeText: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: BrandColors.white,
  },
  tryAgainOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 120,
    paddingVertical: 8,
  },
  tryAgainOverlayText: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: BrandColors.white,
  },
  pressed: {
    opacity: 0.88,
  },
});
