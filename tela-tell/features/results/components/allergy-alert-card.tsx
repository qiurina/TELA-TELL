import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { InfoButton } from '@/components/ui/info-button';
import { InfoSheet } from '@/components/ui/info-sheet';
import { CircleCheck, TriangleAlert } from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { SENSITIVITY_CAVEAT, type AllergyAlert } from '@/data/fabrics/fabric-allergies';
import { Fonts } from '@/constants/fonts';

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
        compact && styles.cardCompact,
        stacked && styles.cardStacked,
        isConflict ? styles.cardConflict : styles.cardClear,
      ]}>
      <View style={[styles.iconChip, isConflict ? styles.iconChipConflict : styles.iconChipClear]}>
        {isConflict ? (
          <TriangleAlert size={15} color="#B45309" strokeWidth={2.5} />
        ) : (
          <CircleCheck size={15} color="#15803D" strokeWidth={2.25} />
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
    gap: 10,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
  },
  cardCompact: {
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  cardStacked: {
    flex: 1,
    flexDirection: 'column',
    minHeight: 112,
    gap: 6,
  },
  cardConflict: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderLeftWidth: 3,
    borderLeftColor: '#D97706',
  },
  cardClear: {
    backgroundColor: BrandColors.white,
    borderColor: BrandColors.borderLight,
    borderLeftWidth: 3,
    borderLeftColor: '#16A34A',
  },
  iconChip: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconChipConflict: {
    backgroundColor: '#FCEEDD',
  },
  iconChipClear: {
    backgroundColor: '#E3F6EA',
  },
  body: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  title: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
  },
  titleConflict: {
    color: '#92400E',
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
    lineHeight: 18,
    color: BrandColors.textMuted,
  },
});
