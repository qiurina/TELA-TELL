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
import {
  isLensAttachedForSession,
  setLensAttachedForSession,
} from '@/features/scan/lib/lens-session';
import { createScanRecord } from '@/features/scan/lib/create-scan-record';
import {
  evaluateGalleryMaterialEligibility,
  evaluateMaterialEligibility,
} from '@/features/scan/lib/ml/model1/model';
import type {
  EligibilityWorkflow,
  LegacyEligibilityReason,
  MaterialEligibilityResult,
} from '@/features/scan/lib/ml/model1/types';
import {
  continueLegacyToModel2IfConfirmed,
  continueToModel2IfConfirmed,
  continueUncertainToModel2IfConfirmed,
  eligibilityPrecheckReason,
  model1CapturePrecheckReason,
  uncertainEligibilityResult,
} from '@/features/scan/lib/ml/model1/workflow';

type CaptureInfo = {
  captureType: CaptureType;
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
  lensConfirmed: boolean;
  displayUri?: string;
};

type DarkPrompt = {
  uris: string[];
  previewIndex: number;
  info: CaptureInfo;
  lensConfirmed: boolean;
  displayUri?: string;
};

const LEGACY_PROMPT_COPY: Record<
  LegacyEligibilityReason,
  { title: string; message: string }
> = {
  capture_domain: {
    title: 'Continue with this photo?',
    message:
      'The 200× material check was not completed. Continue to fabric identification?',
  },
  capture_count: {
    title: 'Continue with this scan?',
    message:
      'Three live photos were not captured. Continue to fabric identification?',
  },
  quality_unchecked: {
    title: 'Continue with this photo?',
    message:
      'Focus was not checked. Continue to fabric identification?',
  },
  quality_overridden: {
    title: 'Continue with the blurry photo?',
    message:
      'This photo did not pass the focus check. Continue to fabric identification?',
  },
};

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
  const [lensPromptVisible, setLensPromptVisible] = useState(false);
  const [lensConfirmed, setLensConfirmed] = useState(isLensAttachedForSession);
  const [lensRequiredHint, setLensRequiredHint] = useState(false);
  const [eligibilityResult, setEligibilityResult] = useState<MaterialEligibilityResult | null>(null);
  const [eligibilityDialogVisible, setEligibilityDialogVisible] = useState(false);
  const [acceptedEligibilityWorkflow, setAcceptedEligibilityWorkflow] =
    useState<EligibilityWorkflow | null>(null);
  const [pendingSave, setPendingSave] = useState<{ result: ScanResult; photoUri: string } | null>(
    null,
  );
  const [legacyPromptReason, setLegacyPromptReason] = useState<LegacyEligibilityReason | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<AnalysisProgress | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [guideVisible, setGuideVisible] = useState(true);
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
        setLensPromptVisible(false);
        setLensConfirmed(isLensAttachedForSession());
        setLensRequiredHint(false);
        setEligibilityResult(null);
        setEligibilityDialogVisible(false);
        setAcceptedEligibilityWorkflow(null);
        setPendingSave(null);
        setLegacyPromptReason(null);
        reopenFabricSheetOnFocusRef.current = false;
      }
      setGuideVisible(true);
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
    setEligibilityDialogVisible(false);
    setAcceptedEligibilityWorkflow(null);
    setPendingSave(null);
    setLegacyPromptReason(null);
  };

  const commitOrPromptForDark = async (
    allUris: string[],
    info: CaptureInfo,
    previewIndex = 0,
    confirmedLens = false,
    displayUri?: string,
  ) => {
    if (info.lighting.warnings.includes('very_dark')) {
      setDarkPrompt({
        uris: allUris,
        previewIndex,
        info,
        lensConfirmed: confirmedLens,
        displayUri,
      });
      return;
    }
    await startAutomaticMaterialCheck(
      allUris,
      info,
      previewIndex,
      confirmedLens,
      displayUri,
    );
  };

  const acceptCapture = async (
    uris: string[],
    captureType: CaptureType,
    {
      showSharpest = false,
      measurements,
      confirmedLens = false,
      displayUri,
    }: {
      showSharpest?: boolean;
      measurements?: SnapshotMeasurement[];
      confirmedLens?: boolean;
      displayUri?: string;
    } = {},
  ) => {
    const { verdict, lighting } =
      measurements && measurements.length === uris.length
        ? judgeCapture(
            measurements.map((reading) => reading.sharpness),
            measurements.map((reading) => reading.lighting),
          )
        : await checkCapture(uris);
    const previewIndex = showSharpest ? sharpestIndex(verdict.readings) : 0;
    if (verdict.blurry) {
      setBlurPrompt({
        uris,
        previewIndex,
        captureType,
        sharpness: verdict.sharpest,
        sharpnessPerPhoto: verdict.readings,
        lighting,
        lensConfirmed: confirmedLens,
        displayUri,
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
      previewIndex,
      confirmedLens,
      displayUri,
    );
  };

  const handleUseBlurryAnyway = async () => {
    const pending = blurPrompt;
    setBlurPrompt(null);
    if (pending) {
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
        pending.lensConfirmed,
        pending.displayUri,
      );
    }
  };

  const handleUseDarkAnyway = async () => {
    const pending = darkPrompt;
    setDarkPrompt(null);
    if (pending) {
      await startAutomaticMaterialCheck(
        pending.uris,
        pending.info,
        pending.previewIndex,
        pending.lensConfirmed,
        pending.displayUri,
      );
    }
  };

  const runModel2Analysis = async (
    photoUri: string,
    photoUris: string[],
    eligibility: MaterialEligibilityResult,
    workflow: EligibilityWorkflow,
  ) => {
    const model1Evaluated = workflow !== 'legacy_user_confirmed';
    const lensConfirmed =
      workflow === 'verified_200x_model1' ||
      workflow === 'model1_uncertain_user_confirmed';
    setAnalysisProgress({ stage: 'loading_model' });
    setIsAnalyzing(true);
    let step: 'analyze' | 'save' = 'analyze';
    try {
      const result = await createScanRecord({
        sellerLabel: getLastSellerLabel(),
        imageUris: photoUris,
        capture: {
          captureType: captureInfo?.captureType ?? 'gallery',
          clipOnLens: lensConfirmed ? true : undefined,
          sharpness: captureInfo?.sharpness ?? null,
          sharpnessPerPhoto: captureInfo?.sharpnessPerPhoto,
          lighting: captureInfo?.lighting,
          sharpnessCheck: captureInfo?.sharpnessCheck ?? 'unchecked',
          eligibility: {
            ...eligibility,
            captures: eligibility.captures.map((capture) => ({ ...capture })),
            lensConfirmed,
            model1Approved: workflow === 'verified_200x_model1',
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
    } catch (error) {
      showAlert(
        'Could not check material',
        error instanceof Error ? error.message : 'Please choose another image and try again.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const startAutomaticMaterialCheck = async (
    photoUris: string[],
    info: CaptureInfo,
    previewIndex: number,
    confirmedLens: boolean,
    displayUri?: string,
  ) => {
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

    const reason =
      info.captureType === 'live_camera'
        ? eligibilityPrecheckReason({
            captureCount: photoUris.length,
            captureType: info.captureType,
            lensConfirmed: confirmedLens,
            sharpnessCheck: info.sharpnessCheck,
          })
        : model1CapturePrecheckReason({
            captureCount: photoUris.length,
            captureType: info.captureType,
            sharpnessCheck: info.sharpnessCheck,
          });
    if (reason) {
      const result = uncertainEligibilityResult(reason, photoUris.length);
      setEligibilityResult(result);
      if (reason === 'lens_unconfirmed') {
        setEligibilityDialogVisible(true);
      } else {
        setLegacyPromptReason(reason);
      }
      return;
    }

    await runEligibilityAnalysis(photoUris);
  };

  const guideAspect = () => cameraGuideRef.current?.getGuideAspect() ?? 1;

  const performTakePhoto = async (confirmedLens: boolean) => {
    if (busy) {
      return;
    }

    setIsCapturing(true);
    try {
      let photoUris: string[] | null = null;
      let captureType: CaptureType = 'live_camera';
      let showSharpest = false;
      let measurements: SnapshotMeasurement[] | undefined;
      let displayUri: string | undefined;

      if (cameraGuideRef.current?.hasLiveCamera()) {
        const liveCapture = await cameraGuideRef.current.captureAndCrop();
        photoUris = liveCapture?.uris ?? null;
        showSharpest = liveCapture?.method === 'snapshot';
        measurements = liveCapture?.measurements;
        displayUri = liveCapture?.displayUri;
      }

      if (!photoUris || photoUris.length === 0) {
        const singleUri = await captureFromCamera(guideAspect());
        photoUris = singleUri ? [singleUri] : null;
        captureType = Platform.OS === 'web' ? 'gallery' : 'system_camera';
      }

      if (photoUris && photoUris.length > 0) {
        await acceptCapture(photoUris, captureType, {
          showSharpest,
          measurements,
          confirmedLens: captureType === 'live_camera' ? confirmedLens : false,
          displayUri,
        });
      }
    } catch (error) {
      showAlert(
        'Could not capture photo',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setIsCapturing(false);
    }
  };

  const handleTakePhoto = async () => {
    if (busy) {
      return;
    }
    if (cameraGuideRef.current?.hasLiveCamera() && !lensConfirmed) {
      setLensRequiredHint(true);
      return;
    }
    await performTakePhoto(lensConfirmed);
  };

  const handleToggleLens = () => {
    if (busy) return;
    setLensRequiredHint(false);
    if (lensConfirmed) {
      setLensConfirmed(false);
      setLensAttachedForSession(false);
      return;
    }
    setLensPromptVisible(true);
  };

  const handleUpload = async () => {
    if (busy) {
      return;
    }

    setIsCapturing(true);
    try {
      const photoUri = await captureFromGallery();
      if (photoUri) {
        await acceptCapture([photoUri], 'gallery', { confirmedLens: false });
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

  const handleConfirmLens = () => {
    setLensPromptVisible(false);
    setLensConfirmed(true);
    setLensAttachedForSession(true);
    setLensRequiredHint(false);
  };

  const handleEligibilityContinue = () => {
    const result = eligibilityResult;
    if (!result || !previewUri) return;
    if (result.route === 'non_fabric') return;
    setEligibilityDialogVisible(false);
    if (result.route === 'fabric') {
      const workflow: EligibilityWorkflow =
        captureInfo?.captureType === 'gallery'
          ? 'gallery_model1_fabric_user_confirmed'
          : 'verified_200x_model1';
      setAcceptedEligibilityWorkflow(workflow);
      void continueToModel2IfConfirmed(result, true, () =>
        runModel2Analysis(previewUri, burstUris, result, workflow),
      );
      return;
    }
    if (result.route === 'uncertain') {
      const workflow: EligibilityWorkflow =
        captureInfo?.captureType === 'gallery'
          ? 'gallery_model1_uncertain_user_confirmed'
          : 'model1_uncertain_user_confirmed';
      setAcceptedEligibilityWorkflow(workflow);
      void continueUncertainToModel2IfConfirmed(result, true, () =>
        runModel2Analysis(previewUri, burstUris, result, workflow),
      );
    }
  };

  const handleLegacyContinue = () => {
    const reason = legacyPromptReason;
    if (!reason || !previewUri) return;
    setLegacyPromptReason(null);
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
    setEligibilityDialogVisible(false);
    setAcceptedEligibilityWorkflow(null);
    setPendingSave(null);
    setPreviewUri(null);
    setDisplayPreviewUri(null);
    setBurstUris([]);
    setCaptureInfo(null);
    setLensPromptVisible(false);
    setLensRequiredHint(false);
    setLegacyPromptReason(null);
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
    setLensPromptVisible(false);
    setLensRequiredHint(false);
    setEligibilityResult(null);
    setEligibilityDialogVisible(false);
    setAcceptedEligibilityWorkflow(null);
    setPendingSave(null);
    setLegacyPromptReason(null);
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
    legacyPromptReason === null &&
    blurPrompt === null &&
    darkPrompt === null &&
    !lensPromptVisible;
  const showInactiveCameraControls =
    !showCaptureControls && captureInfo?.captureType !== 'gallery';
  const previewBottomReserve = hasPreview ? 0 : 200;

  return (
    <View style={styles.root}>
      <AnalyzingModal visible={isAnalyzing} progress={analysisProgress} />
      <ConfirmDialog
        visible={lensPromptVisible}
        title="Confirm the 200× lens"
        message="Is the TELA-TELL 200× clip-on lens attached and aligned over the camera?"
        confirmLabel="Yes, lens attached"
        cancelLabel="Cancel"
        onConfirm={handleConfirmLens}
        onCancel={() => setLensPromptVisible(false)}
      />
      <ConfirmDialog
        visible={legacyPromptReason !== null}
        title={
          legacyPromptReason
            ? LEGACY_PROMPT_COPY[legacyPromptReason].title
            : 'Continue with this photo?'
        }
        message={
          legacyPromptReason ? LEGACY_PROMPT_COPY[legacyPromptReason].message : undefined
        }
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
        onDismiss={() => setEligibilityDialogVisible(false)}
        experimentalGallery={captureInfo?.captureType === 'gallery'}
      />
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
        onConfirm={handleUseBlurryAnyway}
        onCancel={() => setBlurPrompt(null)}
      />
      <ConfirmDialog
        visible={darkPrompt !== null}
        title="This photo looks very dark"
        message="Add more light or move somewhere brighter for a clearer scan."
        confirmLabel="Use Anyway"
        cancelLabel="Retake Photo"
        onConfirm={handleUseDarkAnyway}
        onCancel={() => setDarkPrompt(null)}
      />

      <CameraGuide
        ref={cameraGuideRef}
        previewUri={displayPreviewUri ?? previewUri}
        previewIsGallery={captureInfo?.captureType === 'gallery'}
        isAnalyzing={isAnalyzing}
        isProcessing={Platform.OS === 'android' && isCapturing}
        guideVisible={guideVisible}
        onDismissGuide={() => setGuideVisible(false)}
        onShowGuide={() => setGuideVisible(true)}
        contentTopInset={insets.top + 10}
        bottomReserve={previewBottomReserve}
        showGuideOnPreview={captureInfo?.captureType === 'live_camera'}
        lensRequiredHint={lensRequiredHint}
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
              showLensToggle
              lensConfirmed={lensConfirmed}
              onToggleLens={handleToggleLens}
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
            showLensToggle
            lensConfirmed={lensConfirmed}
            onToggleLens={handleToggleLens}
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
