import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View, ActivityIndicator } from 'react-native';
import { NotFoundFallback } from '@/components/ui/not-found-fallback';


import { FiberProfileContent } from '@/features/fabrics/components/fiber-profile-content';
import { FabricReferenceComparison } from '@/features/results/components/fabric-reference-comparison';
import { ResultAdviceBlocked } from '@/features/results/components/result-advice-blocked';
import { ResultsScreenHeader } from '@/features/results/components/results-screen-header';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { useScanResult } from '@/features/results/hooks/use-scan-result';
import { resolveResultAdviceGate } from '@/features/results/lib/result-advice-gate';
import {
  getFabricReference,
  resolveSupportedFabric,
} from '@/data/fabrics/fabric-references';
import { getFiberProfile, getFiberSlug } from '@/data/fabrics/fiber-profiles';
import { getScanResultHeadline } from '@/features/results/lib/scan-result-headline';

export default function FabricProfileScreen() {
  const { scanId } = useLocalSearchParams<{ scanId: string | string[] }>();
  const { scanId: resolvedScanId, result, isLoading } = useScanResult(scanId);
  const router = useRouter();
  const [identityHidden, setIdentityHidden] = useState(false);

  const handleBack = () => {
    if (typeof router.canGoBack === 'function' && !router.canGoBack() && resolvedScanId) {
      router.replace(`/results/${resolvedScanId}` as Href);
      return;
    }
    router.back();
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
      <NotFoundFallback message="Profile not found." />
    );
  }

  const gate = resolveResultAdviceGate(result);
  if (!gate.allowed || gate.syntheticMaterial) {
    const blocked = !gate.allowed
      ? { title: gate.title, message: gate.message }
      : { title: gate.syntheticMaterial!.label, message: gate.syntheticMaterial!.reason };
    return (
      <View style={styles.root}>
        <ResultsScreenHeader title="Fabric Profile" onBack={handleBack} />
        <ResultAdviceBlocked
          scanId={resolvedScanId}
          title={blocked.title}
          message={blocked.message}
        />
      </View>
    );
  }

  const compositions = result.compositions ?? [];
  const supportedFabric = resolveSupportedFabric(result.dominantFabric, compositions);
  const fabricReference = getFabricReference(result.dominantFabric, compositions);
  const capturedPhotoUri = result.imageUri ?? null;
  const fiberProfile = supportedFabric ? getFiberProfile(supportedFabric) : null;
  const headline = getScanResultHeadline(result.dominantFabric, compositions);
  const renderComparison = (onReferencePress?: () => void, categoryPill?: ReactNode) => fabricReference ? (
    <FabricReferenceComparison
      scanImageUri={capturedPhotoUri}
      reference={fabricReference}
      detectedLabel={supportedFabric ?? headline.title}
      badge={categoryPill}
      confidence={result.confidence}
      compact
      onReferencePress={onReferencePress}
    />
  ) : null;

  return (
    <View style={styles.root}>
      <ResultsScreenHeader
        title={identityHidden && supportedFabric ? supportedFabric : 'Fabric Profile'}
        onBack={handleBack}
      />
      {fiberProfile ? (
        <FiberProfileContent
          key={supportedFabric}
          profile={fiberProfile}
          showHero={false}
          hideIdentityCard={Boolean(fabricReference)}
          predicted
          headerContent={renderComparison}
          onIdentityHiddenChange={setIdentityHidden}
          onSelectSimilarFabric={(target) => router.push(`/fabrics/${getFiberSlug(target)}` as Href)}
        />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {renderComparison()}
          <View style={styles.missingCard}>
            <Text style={styles.missingTitle}>Detailed profile unavailable</Text>
            <Text style={styles.missingBody}>
              We could not match this scan to a known fiber profile yet.
            </Text>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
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
  missingCard: {
    gap: 8,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    backgroundColor: BrandColors.lavenderCard,
  },
  missingTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: BrandColors.text,
  },
  missingBody: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: BrandColors.textMuted,
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: BrandColors.white,
  },
});
