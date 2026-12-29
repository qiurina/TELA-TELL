import type { ReactNode } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ScanLine, Search } from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import type { FabricReference } from '@/data/fabrics/fabric-references';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow } from '@/constants/shadows';

type FabricReferenceComparisonProps = {
  scanImageUri?: string | null;
  reference: FabricReference;
  detectedLabel: string;
  detectedSubtitle?: string;
  badge?: ReactNode;
  confidence?: number;
  compact?: boolean;
  onReferencePress?: () => void;
};

function ReferenceSwatch({
  reference,
  compact,
  onPress,
}: {
  reference: FabricReference;
  compact?: boolean;
  onPress?: () => void;
}) {
  const image = (
    <View style={styles.swatchFrame}>
      <Image
        source={reference.image}
        style={[styles.swatchImage, compact && styles.swatchImageCompact]}
        contentFit="cover"
      />
      {onPress ? (
        <View style={styles.zoomBadge} pointerEvents="none">
          <Search size={12} color={BrandColors.white} strokeWidth={2.4} />
        </View>
      ) : null}
    </View>
  );
  return onPress ? (
    <Pressable
      style={({ pressed }) => pressed && styles.pressed}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Enlarge ${reference.title} reference image`}>
      {image}
    </Pressable>
  ) : image;
}

function ScanThumb({ uri, compact }: { uri?: string | null; compact?: boolean }) {
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={[styles.swatchImage, compact && styles.swatchImageCompact]}
        contentFit="cover"
      />
    );
  }

  return (
    <View style={[styles.scanPlaceholder, compact && styles.swatchImageCompact]}>
      <ScanLine size={28} color={BrandColors.textMuted} strokeWidth={1.5} />
    </View>
  );
}

export function FabricReferenceComparison({
  scanImageUri,
  reference,
  detectedLabel,
  detectedSubtitle,
  badge,
  confidence,
  compact = false,
  onReferencePress,
}: FabricReferenceComparisonProps) {
  return (
    <View style={[styles.container, compact && styles.containerCompact, faintCardShadow()]}>
      <View style={styles.compareRow}>
        <View style={styles.compareColumn}>
          <ScanThumb uri={scanImageUri} compact={compact} />
          <Text style={styles.columnCaption}>Your scan</Text>
        </View>

        <View style={styles.compareColumn}>
          <ReferenceSwatch reference={reference} compact={compact} onPress={onReferencePress} />
          <Text style={styles.columnCaption}>Reference</Text>
        </View>
      </View>

      <View style={styles.metaBlock}>
        <View style={styles.titleRow}>
          <Text style={styles.detectedLine}>{detectedLabel}</Text>
          {badge}
        </View>
        {detectedSubtitle ? <Text style={styles.detectedSub}>{detectedSubtitle}</Text> : null}
        {confidence !== undefined ? (
          <Text style={styles.confidenceLine}>{confidence}% confidence</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    backgroundColor: BrandColors.white,
    padding: 14,
  },
  containerCompact: {
    padding: 14,
    gap: 12,
  },
  compareRow: {
    flexDirection: 'row',
    gap: 10,
  },
  compareColumn: {
    flex: 1,
    gap: 5,
  },
  swatchFrame: {
    position: 'relative',
  },
  swatchImage: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    backgroundColor: BrandColors.inputBackground,
  },
  swatchImageCompact: {
    aspectRatio: 1.2,
  },
  zoomBadge: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 23, 30, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanPlaceholder: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    backgroundColor: BrandColors.inputBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  columnCaption: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: BrandColors.textMuted,
    textAlign: 'center',
  },
  metaBlock: {
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  detectedLine: {
    fontFamily: Fonts.bold,
    fontSize: 20,
    color: BrandColors.text,
    lineHeight: 26,
  },
  detectedSub: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: BrandColors.primaryDark,
    lineHeight: 18,
  },
  confidenceLine: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: BrandColors.textMuted,
  },
  pressed: {
    opacity: 0.85,
  },
});
