import { StyleSheet, Text, View } from 'react-native';

import { TriangleAlert } from '@/components/ui/lucide-icons';
import { StatusCard } from '@/components/ui/status-card';
import { BrandColors } from '@/constants/brand';
import { Type } from '@/constants/typography';
import {
  LOW_CONFIDENCE_WARNING,
  UNSURE_NOTICE,
  getConfidenceLabel,
  getConfidenceLevel,
  type ScanReliability,
} from '@/data/scans/scan-confidence';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow } from '@/constants/shadows';

type ScanConfidenceBannerProps = {
  confidence: number;
  dominantFabric: string;
  compact?: boolean;
  reliability?: ScanReliability;
};

export function ScanConfidenceBanner({
  confidence,
  dominantFabric,
  compact = false,
  reliability,
}: ScanConfidenceBannerProps) {
  const level = getConfidenceLevel(confidence);

  if (reliability && !reliability.reliable) {
    return (
      <StatusCard
        icon={TriangleAlert}
        tone="caution"
        title={UNSURE_NOTICE.title}
        pillLabel="Rescan">
        <Text style={Type.body}>
          {reliability.reason === 'close_call'
            ? UNSURE_NOTICE.closeCall
            : UNSURE_NOTICE.lowConfidence}
        </Text>
      </StatusCard>
    );
  }

  if (level === 'low') {
    return (
      <StatusCard
        icon={TriangleAlert}
        tone="caution"
        title={LOW_CONFIDENCE_WARNING.title}
        pillLabel="Rescan">
        <Text style={Type.body}>{LOW_CONFIDENCE_WARNING.message}</Text>
      </StatusCard>
    );
  }

  if (compact) {
    return null;
  }

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.banner,
          faintCardShadow(),
          level === 'high' && styles.bannerHigh,
          level === 'moderate' && styles.bannerModerate,
        ]}>
        <View style={styles.topRow}>
          <Text style={styles.dominantLabel}>Primary material</Text>
          <View style={styles.confidencePill}>
            <Text style={styles.confidenceValue}>{confidence}%</Text>
          </View>
        </View>
        <Text style={styles.dominantValue}>{dominantFabric}</Text>
        <Text style={styles.confidenceLabel}>{getConfidenceLabel(confidence)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 10,
  },
  banner: {
    borderRadius: 16,
    padding: 16,
    gap: 6,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    backgroundColor: BrandColors.white,
  },
  bannerHigh: {
    borderColor: '#bbf7d0',
    backgroundColor: '#f0fdf4',
  },
  bannerModerate: {
    borderColor: '#fde68a',
    backgroundColor: '#fffbeb',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dominantLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    letterSpacing: 1,
    color: BrandColors.textMuted,
    textTransform: 'uppercase',
  },
  confidencePill: {
    backgroundColor: BrandColors.lavenderCard,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: BrandColors.border,
  },
  confidenceValue: {
    fontFamily: Fonts.bold,
    fontSize: 13,
    color: BrandColors.primaryDark,
  },
  dominantValue: {
    fontFamily: Fonts.bold,
    fontSize: 18,
    color: BrandColors.text,
    lineHeight: 24,
  },
  confidenceLabel: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: BrandColors.textMuted,
  },
});
