import Constants from 'expo-constants';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, ActivityIndicator } from 'react-native';
import { NotFoundFallback } from '@/components/ui/not-found-fallback';

import { showAlert } from '@/components/ui/alert-dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { BrandExamplesCard } from '@/features/results/components/brand-examples-card';
import { CompositionCard } from '@/features/results/components/composition-card';
import { FabricPhotoPreview } from '@/features/results/components/fabric-photo-preview';
import { ResultsExploreActions } from '@/features/results/components/results-explore-actions';
import { ResultsScreenHeader } from '@/features/results/components/results-screen-header';
import { ScanAnotherButton } from '@/features/results/components/scan-another-button';
import { ScanConfidenceBanner } from '@/features/results/components/scan-confidence-banner';
import { SellerComparisonCard } from '@/features/results/components/seller-comparison-card';
import { HealthAdvisorySection } from '@/features/results/components/health-advisory-section';
import { SectionLabel } from '@/components/ui/section-label';
import { SubclassCard } from '@/features/results/components/subclass-card';
import { SustainabilityCard } from '@/features/results/components/sustainability-card';
import { TestDetailsCard } from '@/features/results/components/test-details-card';
import { resolveFabricAlias } from '@/data/fabrics/fabrics';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { STATUS_COLORS } from '@/constants/status-colors';
import { deleteScan, isScanFavorite, setScanFavorite } from '@/db/scans';
import { useScanResult } from '@/features/results/hooks/use-scan-result';
import { getSyntheticHealthRisk } from '@/data/fabrics/synthetic-health-risk';
import { getFabricReference } from '@/data/fabrics/fabric-references';
import { assessScanReliability } from '@/data/scans/scan-confidence';
import {
  getScanResultHeadline,
  getUnsureHeadline,
} from '@/features/results/lib/scan-result-headline';
import { evaluateDeclaredLabel } from '@/features/scan/lib/declared-label';
import { requestFreshScan } from '@/features/scan/lib/scan-fresh';
import { getPrimaryFiberResult } from '@/features/results/lib/primary-fiber-result';
import { getBrandExamplesForResult } from '@/features/results/lib/brand-examples';
import { resolveResultAdviceGate } from '@/features/results/lib/result-advice-gate';
import { SUBCLASS_UI } from '@/features/scan/lib/ml/model-config';
import {
  buildSubclassCardModel,
  resolveAdviceVisibility,
  SUBCLASS_CARD_COPY,
} from '@/features/results/lib/subclass-card-model';

export default function ResultsScreen() {
  const { scanId } = useLocalSearchParams<{ scanId: string | string[] }>();
  const router = useRouter();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showTestDetails, setShowTestDetails] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [isActionBusy, setIsActionBusy] = useState(false);
  const { scanId: resolvedScanId, result, isLoading, reload } = useScanResult(scanId);
  const capturedPhotoUri = result?.imageUri ?? null;

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  useEffect(() => {
    let active = true;
    if (!resolvedScanId) {
      setIsFavorite(false);
      return;
    }

    void (async () => {
      const favorite = await isScanFavorite(resolvedScanId);
      if (active) {
        setIsFavorite(favorite);
      }
    })();

    return () => {
      active = false;
    };
  }, [resolvedScanId]);

  const handleToggleFavorite = () => {
    if (isActionBusy || !resolvedScanId) {
      return;
    }

    const next = !isFavorite;
    setIsFavorite(next);
    setIsActionBusy(true);
    void (async () => {
      try {
        await setScanFavorite(resolvedScanId, next);
      } catch {
        setIsFavorite(!next);
        showAlert('Could not update favorite', 'Please try again.');
      } finally {
        setIsActionBusy(false);
      }
    })();
  };

  const handleConfirmDelete = () => {
    if (isActionBusy || !resolvedScanId) {
      return;
    }

    setShowDeleteConfirm(false);
    setIsActionBusy(true);
    void (async () => {
      try {
        await deleteScan(resolvedScanId);
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/(tabs)/history' as Href);
        }
      } catch {
        showAlert('Could not delete scan', 'Please try again.');
      } finally {
        setIsActionBusy(false);
      }
    })();
  };

  if (isLoading) {
    return (
      <View style={styles.fallback}>
        <ActivityIndicator size="large" color={BrandColors.primary} />
      </View>
    );
  }

  if (!result) {
    return (
      <NotFoundFallback message="Scan not found." />
    );
  }

  const sellerLabel = result.sellerLabel?.trim() || null;
  const hierarchicalDisagreement = result.subclasses?.hierarchicalDisagreement === true;

  const handleViewProfile = () => {
    router.push(`/results/profile/${resolvedScanId}` as Href);
  };

  const handleEcoTips = () => {
    router.push(`/results/recommendations/${resolvedScanId}` as Href);
  };

  const handlePersonalizedInsights = () => {
    router.push(`/results/insights/${resolvedScanId}` as Href);
  };

  const handleScanAnother = () => {
    requestFreshScan();
    router.push('/(tabs)/scan' as Href);
  };

  const handleAddLabel = () => {
    router.push({
      pathname: '/modal',
      params: { scanId: resolvedScanId },
    });
  };

  const reliability = assessScanReliability(result.compositions, undefined, {
    hierarchicalDisagreement,
  });
  const isUnsure = !reliability.reliable;

  // The subclass card is off unless every switch in model-config.ts is on. With it off,
  // subclassCard is null and adviceGate blocks only unsure or unsupported-fabric scans.
  const subclassCard = buildSubclassCardModel({
    ...SUBCLASS_UI,
    dominantFabric: result.dominantFabric,
    subclasses: result.subclasses,
    isUnsure,
  });
  const syntheticMaterial = subclassCard?.syntheticMaterial ?? null;
  const labelCheck = evaluateDeclaredLabel(
    result.dominantFabric,
    sellerLabel,
    result.compositions ?? [],
    { hierarchicalDisagreement, syntheticOverride: Boolean(syntheticMaterial) },
  );
  const adviceGate = resolveResultAdviceGate(result);
  const { hideFiberPreview: cardHidesFiberPreview } = resolveAdviceVisibility(isUnsure, subclassCard);
  const hideAdvice = !adviceGate.allowed;
  const hideFiberPreview = cardHidesFiberPreview || (!isUnsure && hideAdvice);
  const materialSafety: 'caution' | 'unclear' | undefined =
    subclassCard && subclassCard.safety !== 'none'
      ? subclassCard.safety
      : !adviceGate.allowed && (adviceGate.reason === 'unclear' || adviceGate.reason === 'caution')
        ? adviceGate.reason
        : undefined;
  const previewHeadline =
    subclassCard?.headline ?? (!isUnsure && !adviceGate.allowed ? adviceGate.title : undefined);
  const previewSubtitle =
    subclassCard?.headlineSubtitle ??
    (!isUnsure && !adviceGate.allowed && adviceGate.reason === 'unclear'
      ? SUBCLASS_CARD_COPY.headlineSubtitle
      : undefined);
  const brandExamplesEnabled =
    process.env.EXPO_PUBLIC_BRAND_EXAMPLES === 'true' &&
    Constants.expoConfig?.android?.package === 'com.telatell.app.internal';
  const testDetailsEnabled =
    Constants.expoConfig?.android?.package === 'com.telatell.app.internal' ||
    process.env.EXPO_PUBLIC_INTERNAL_TEST_UI === 'true';
  const brandExamples = brandExamplesEnabled && !hideAdvice && !syntheticMaterial && subclassCard?.safety === 'none' &&
    result.capture?.modelVersion === result.subclasses?.modelVersion
    ? getBrandExamplesForResult(result, subclassCard.parent)
    : [];

  const topFiber = hideAdvice || syntheticMaterial ? null : resolveFabricAlias(result.dominantFabric);

  const primaryReference =
    hideAdvice || syntheticMaterial
      ? undefined
      : getFabricReference(result.dominantFabric, result.compositions);

  const healthRisk = hideAdvice
    ? null
    : getSyntheticHealthRisk(result.dominantFabric, result.compositions ?? [], syntheticMaterial);

  const headline = isUnsure
    ? getUnsureHeadline(result.compositions ?? [])
    : getScanResultHeadline(result.dominantFabric, result.compositions ?? []);

  const primaryFiberResult = getPrimaryFiberResult(
    result.dominantFabric,
    result.compositions,
    { forceSynthetic: Boolean(syntheticMaterial) },
  );
  const previewFiberResult = hideFiberPreview ? null : primaryFiberResult;

  return (
    <View style={styles.root}>
      <ConfirmDialog
        visible={showDeleteConfirm}
        title="Delete this scan?"
        message="This moves the scan to Recently Deleted for 30 days. You can restore it from Settings."
        confirmLabel="Move to trash"
        cancelLabel="Keep scan"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setShowDeleteConfirm(false)}
      />

      {testDetailsEnabled ? (
        <TestDetailsCard
          visible={showTestDetails}
          onClose={() => setShowTestDetails(false)}
          scanId={resolvedScanId}
          capture={result.capture}
          testerFields={result.testerFields}
          onSaved={() => void reload()}
        />
      ) : null}

      <ResultsScreenHeader
        title="Scan Results"
        onBack={() => router.back()}
        onTitleLongPress={testDetailsEnabled ? () => setShowTestDetails(true) : undefined}
        onToggleFavorite={handleToggleFavorite}
        onDelete={() => setShowDeleteConfirm(true)}
        isFavorite={isFavorite}
        actionsDisabled={isActionBusy}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}>
        <FabricPhotoPreview
          imageUri={capturedPhotoUri}
          scanCaption="Your scan"
          primaryClassification={previewFiberResult?.classification}
          predictedFiber={
            previewFiberResult
              ? syntheticMaterial
                ? `${previewFiberResult.fiber} · ${syntheticMaterial.label}`
                : previewFiberResult.fiber
              : undefined
          }
          predictionConfidence={previewFiberResult?.confidence}
          detectedFabric={previewHeadline}
          detectedSubtitle={previewSubtitle}
          referenceImage={primaryReference?.image}
          referenceTitle={primaryReference?.title}
        />

        <ScanConfidenceBanner
          confidence={result.confidence}
          dominantFabric={headline.title}
          compact
          reliability={reliability}
        />

        <View style={styles.breakdownGroup}>
          <CompositionCard
            compositions={result.compositions ?? []}
            materialSafety={materialSafety}
            heading={subclassCard ? SUBCLASS_CARD_COPY.mainHeading : undefined}
            topCategoryOverride={syntheticMaterial ? 'Synthetic' : undefined}
          />

          {subclassCard ? <SubclassCard model={subclassCard} /> : null}
        </View>
        {!subclassCard && !isUnsure && !adviceGate.allowed ? (
          <View style={styles.cautionNotice} accessibilityRole="alert" testID="advice-withheld-notice">
            <Text style={styles.cautionNoticeText}>{adviceGate.message}</Text>
          </View>
        ) : null}
        {brandExamples.length > 0 ? <BrandExamplesCard key={result.id} brands={brandExamples} /> : null}

        <ResultsExploreActions
          onProfile={handleViewProfile}
          onEcoTips={handleEcoTips}
          onPersonalizedInsights={handlePersonalizedInsights}
          onScanAgain={handleScanAnother}
          showFiberDetails={!hideAdvice && !syntheticMaterial}
          showScanButton={false}
        />

        <HealthAdvisorySection
          dominantFabric={result.dominantFabric}
          compositions={result.compositions ?? []}
          isUnsure={hideAdvice}
          healthRisk={healthRisk}
          onReduceShedding={syntheticMaterial ? undefined : handleEcoTips}
          syntheticOverride={Boolean(syntheticMaterial)}
        />

        {hideAdvice ? null : (
          <>
            {topFiber ? (
              <View style={styles.section}>
                <SectionLabel title="SUSTAINABILITY" />
                <SustainabilityCard fiber={topFiber} onEcoTips={handleEcoTips} />
              </View>
            ) : null}
            <View style={styles.section}>
              <SectionLabel title="LABEL CHECK" />
              <SellerComparisonCard
                sellerLabel={sellerLabel}
                detectedLabel={
                  syntheticMaterial
                    ? `${resolveFabricAlias(result.dominantFabric) ?? result.dominantFabric} · ${syntheticMaterial.label}`
                    : (resolveFabricAlias(result.dominantFabric) ??
                        headline.title.replace(/^Top Prediction:\s*/i, ''))
                }
                check={labelCheck}
                onAddLabel={handleAddLabel}
              />
            </View>
          </>
        )}

        <View style={styles.scanAgainWrap}>
          <ScanAnotherButton onPress={handleScanAnother} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10,
  },
  breakdownGroup: {
    gap: 16,
  },
  scanAgainWrap: {
    paddingTop: 4,
  },
  root: {
    flex: 1,
    backgroundColor: BrandColors.white,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 40,
    gap: 18,
    flexGrow: 1,
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: BrandColors.white,
  },
  cautionNotice: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: STATUS_COLORS.caution.border,
    backgroundColor: STATUS_COLORS.caution.tint,
    padding: 12,
  },
  cautionNoticeText: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: STATUS_COLORS.caution.accent,
  },
});
