import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { InfoButton } from '@/components/ui/info-button';
import { InfoSheet } from '@/components/ui/info-sheet';
import {
  COMPOSITION_SHEET_SECTIONS,
  COMPOSITION_SHEET_TITLE,
  type InfoSection,
} from '@/data/fabrics/assessment-disclaimers';
import {
  FABRIC_CATEGORY_COLORS,
  getFabricCategory,
  type FabricCategory,
} from '@/data/fabrics/fabrics';
import { BrandColors, FabricBarFallback, FabricBarStyles } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { type FabricComposition } from '@/data/scans/mock-data';

type CompositionCardProps = {
  compositions: FabricComposition[];
  // Set only when the material is unclear or not confirmed: the rows are shown as possible
  // matches, with no "Natural" or "Animal material" pill. Left out, the card is exactly as before.
  materialSafety?: 'caution' | 'unclear';
  // An optional replacement for the usual "PREDICTION RESULTS" heading. Left out, the heading is as before.
  heading?: string;
  // Optional extra paragraphs added to the (i) sheet, after the usual ones.
  extraInfoSections?: InfoSection[];
  // Optional category override for the top predicted row (e.g., Synthetic for imitation materials).
  topCategoryOverride?: FabricCategory;
};

// Shown instead of the usual heading when the material is unclear. It differs from the heading of
// the card below it, so the two lists are not mixed up.
const POSSIBLE_MATCHES_LABEL = 'POSSIBLE MAIN FABRICS';

function getBarStyle(material: string, index: number) {
  return FabricBarStyles[material] ?? FabricBarFallback[index % FabricBarFallback.length];
}

export function CompositionCard({
  compositions,
  materialSafety,
  heading,
  extraInfoSections,
  topCategoryOverride,
}: CompositionCardProps) {
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const items = compositions ?? [];

  return (
    <View style={styles.card}>
      <InfoSheet
        visible={showDisclaimer}
        title={COMPOSITION_SHEET_TITLE}
        sections={
          extraInfoSections && extraInfoSections.length > 0
            ? [...COMPOSITION_SHEET_SECTIONS, ...extraInfoSections]
            : COMPOSITION_SHEET_SECTIONS
        }
        onClose={() => setShowDisclaimer(false)}
      />

      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.sectionLabel}>
            {materialSafety ? POSSIBLE_MATCHES_LABEL : (heading ?? 'PREDICTION RESULTS')}
          </Text>
        </View>
        <InfoButton
          onPress={() => setShowDisclaimer(true)}
          accessibilityLabel="About these percentages"
        />
      </View>

      <View style={styles.list}>
        {items.map((item, index) => {
          const barStyle = getBarStyle(item.material, index);
          const category = materialSafety
            ? undefined
            : index === 0 && topCategoryOverride
              ? topCategoryOverride
              : getFabricCategory(item.material);
          const categoryColors = category ? FABRIC_CATEGORY_COLORS[category] : null;

          return (
            <View key={item.material} style={styles.row}>
              <View style={styles.rowHeader}>
                <View style={styles.materialRow}>
                  <Text style={styles.material}>{item.material}</Text>
                  {category && categoryColors ? (
                    <View
                      style={[
                        styles.categoryPill,
                        {
                          backgroundColor: categoryColors.background,
                          borderColor: categoryColors.border,
                        },
                      ]}>
                      <Text style={[styles.categoryText, { color: categoryColors.text }]}>
                        {category}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.percentage}>{item.percentage}%</Text>
              </View>
              <View style={[styles.track, { backgroundColor: barStyle.track }]}>
                <LinearGradient
                  colors={barStyle.gradient as [string, string, ...string[]]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={[styles.fill, { width: `${item.percentage}%` }]}
                />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerCopy: {
    flex: 1,
    gap: 4,
  },
  sectionLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    letterSpacing: 1,
    color: BrandColors.textMuted,
  },
  list: {
    gap: 12,
  },
  row: {
    gap: 6,
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  materialRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    minWidth: 0,
  },
  material: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: BrandColors.text,
  },
  categoryPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  categoryText: {
    fontFamily: Fonts.medium,
    fontSize: 10,
    lineHeight: 13,
  },
  percentage: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: BrandColors.text,
    flexShrink: 0,
  },
  track: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
});
