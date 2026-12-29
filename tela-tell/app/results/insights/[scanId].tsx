import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { ScrollView, StyleSheet, View, ActivityIndicator } from 'react-native';
import { NotFoundFallback } from '@/components/ui/not-found-fallback';


import { PersonalizedInsightsContent } from '@/features/recommendations/components/personalized-insights-content';
import { ResultAdviceBlocked } from '@/features/results/components/result-advice-blocked';
import { ResultsScreenHeader } from '@/features/results/components/results-screen-header';
import { BrandColors } from '@/constants/brand';
import { useScanResult } from '@/features/results/hooks/use-scan-result';
import { resolveResultAdviceGate } from '@/features/results/lib/result-advice-gate';

export default function PersonalizedInsightsScreen() {
  const { scanId } = useLocalSearchParams<{ scanId: string | string[] }>();
  const { scanId: resolvedScanId, result, isLoading } = useScanResult(scanId);
  const router = useRouter();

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
      <NotFoundFallback message="Insights not found." />
    );
  }

  const gate = resolveResultAdviceGate(result);
  if (!gate.allowed || gate.syntheticMaterial) {
    const blocked = !gate.allowed
      ? { title: gate.title, message: gate.message }
      : { title: gate.syntheticMaterial!.label, message: gate.syntheticMaterial!.reason };
    return (
      <View style={styles.root}>
        <ResultsScreenHeader title="Personalized Insights" onBack={handleBack} />
        <ResultAdviceBlocked
          scanId={resolvedScanId}
          title={blocked.title}
          message={blocked.message}
        />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ResultsScreenHeader title="Personalized Insights" onBack={handleBack} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}>
        <PersonalizedInsightsContent
          dominantFabric={result.dominantFabric}
          detectedCompositions={result.compositions ?? []}
        />
      </ScrollView>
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
    paddingTop: 24,
    paddingBottom: 40,
    flexGrow: 1,
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: BrandColors.white,
  },
});
