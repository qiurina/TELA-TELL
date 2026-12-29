import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { InfoButton } from '@/components/ui/info-button';
import { InfoSheet } from '@/components/ui/info-sheet';
import { CircleCheck, TriangleAlert } from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow } from '@/constants/shadows';
import { STATUS_COLORS } from '@/constants/status-colors';
import { SENSITIVITY_CAVEAT, type AllergyAlert } from '@/data/fabrics/fabric-allergies';

type AllergyAlertCardProps = {
  alert: AllergyAlert;
  compact?: boolean;
  stacked?: boolean;
};

export function AllergyAlertCard({
  alert,
  compact = false,
  stacked = false,
}: AllergyAlertCardProps) {
  const [infoOpen, setInfoOpen] = useState(false);
  const isConflict = alert.conflictDetected;
  // The ideas and the long caution live behind the (i), so the card itself stays short.
  const infoSections = [
    ...(alert.alternatives.length > 0
      ? [
          {
            heading: 'Ideas to consider',
            body: alert.alternatives.map((item) => `${item.name}: ${item.note}`).join('\n'),
          },
        ]
      : []),
    { heading: 'Keep in mind', body: SENSITIVITY_CAVEAT },
  ];

  return (
    <View
      style={[
        styles.card,
        faintCardShadow(),
        compact && styles.cardCompact,
        stacked && styles.cardStacked,
        isConflict ? styles.cardConflict : styles.cardClear,
      ]}>
      <View style={[styles.iconChip, isConflict ? styles.iconChipConflict : styles.iconChipClear]}>
        {isConflict ? (
          <TriangleAlert size={15} color={STATUS_COLORS.caution.accent} strokeWidth={2.35} />
        ) : (
          <CircleCheck size={15} color={STATUS_COLORS.good.accent} strokeWidth={2.25} />
        )}
      </View>

      <View style={styles.body}>
        {isConflict ? (
          <InfoSheet
            visible={infoOpen}
            title="About this reminder"
            sections={infoSections}
            icon={TriangleAlert}
            tone="caution"
            onClose={() => setInfoOpen(false)}
          />
        ) : null}
        <View style={styles.titleRow}>
          <Text style={[styles.title, styles.titleText, isConflict ? styles.titleConflict : styles.titleClear]}>
            {isConflict ? 'Sensitivity reminder' : 'No sensitivity-list match'}
          </Text>
          {isConflict ? (
            <InfoButton
              onPress={() => setInfoOpen(true)}
              accessibilityLabel="About this sensitivity reminder"
            />
          ) : null}
        </View>
        <Text style={styles.message} numberOfLines={stacked ? 3 : undefined}>
          {isConflict
            ? alert.message
            : stacked
              ? "None of this scan's predictions are on your sensitivity list."
              : "None of this scan's predictions are on the sensitivity list in your profile."}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
  },
  cardCompact: {
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  cardStacked: {
    flex: 1,
    flexDirection: 'column',
    minHeight: 112,
    gap: 6,
  },
  cardConflict: {
    backgroundColor: STATUS_COLORS.caution.tint,
    borderColor: STATUS_COLORS.caution.border,
  },
  cardClear: {
    backgroundColor: BrandColors.white,
    borderColor: BrandColors.borderLight,
  },
  iconChip: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconChipConflict: {
    backgroundColor: STATUS_COLORS.caution.pill,
  },
  iconChipClear: {
    backgroundColor: STATUS_COLORS.good.tint,
  },
  body: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  title: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
  },
  titleConflict: {
    color: STATUS_COLORS.caution.accent,
  },
  titleClear: {
    color: BrandColors.text,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleText: {
    flex: 1,
  },
  message: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: BrandColors.textMuted,
  },
});
