import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { InfoSheet } from '@/components/ui/info-sheet';
import { SectionLabel } from '@/components/ui/section-label';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { STATUS_COLORS } from '@/constants/status-colors';
import {
  SUBCLASS_CARD_COPY,
  type SubclassCardModel,
} from '@/features/results/lib/subclass-card-model';

// Up to 3 possible matches within the top main fabric. Shown only when the switches in
// model-config.ts allow it, so nothing here reaches the live app yet.
// Nothing sits under the heading except the single-type line; the explanations are in the (i) sheet. When the material is disputed or not confirmed, a notice stays visible and says so once.
export function SubclassCard({ model }: { model: SubclassCardModel }) {
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <View style={styles.card} testID="subclass-card">
      <InfoSheet
        visible={infoOpen}
        title={SUBCLASS_CARD_COPY.infoTitle}
        sections={SUBCLASS_CARD_COPY.infoSections}
        onClose={() => setInfoOpen(false)}
      />

      <View style={styles.heading}>
        <SectionLabel
          title={SUBCLASS_CARD_COPY.title(model.parent)}
          onInfoPress={() => setInfoOpen(true)}
          infoAccessibilityLabel="About these scores"
        />
        {model.scoreCaption ? <Text style={styles.caption}>{model.scoreCaption}</Text> : null}
      </View>

      <View style={styles.list}>
        {model.rows.map((row) => (
          <View
            key={row.id}
            style={styles.row}
            accessible
            accessibilityLabel={
              row.percent === null
                ? `${row.name}, the only type in our list for this fabric`
                : `${row.name}, ${row.percent} percent share within this fabric`
            }>
            <View style={styles.rowHeader}>
              <View style={styles.nameRow}>
                <Text style={styles.name}>{row.name}</Text>
                {row.flag ? (
                  <View style={styles.pill}>
                    <Text style={styles.pillText}>
                      {row.flag === 'unclear'
                        ? SUBCLASS_CARD_COPY.materialUnclearPill
                        : SUBCLASS_CARD_COPY.notConfirmedPill}
                    </Text>
                  </View>
                ) : null}
              </View>
              {row.percent !== null ? <Text style={styles.percentage}>{row.percent}%</Text> : null}
            </View>
            {row.percent !== null ? (
              <View style={styles.track}>
                <LinearGradient
                  colors={[BrandColors.gradientStart, BrandColors.gradientEnd]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={[styles.fill, { width: `${row.percent}%` }]}
                />
              </View>
            ) : null}
          </View>
        ))}
      </View>

      {model.notices.length > 0 ? (
        <View style={styles.notice} accessibilityRole="alert">
          {model.notices.map((text) => (
            <Text key={text} style={styles.noticeText}>
              {text}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 14,
  },
  heading: {
    gap: 2,
  },
  caption: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 17,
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
  nameRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    minWidth: 0,
  },
  name: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: BrandColors.text,
  },
  pill: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    backgroundColor: STATUS_COLORS.caution.pill,
  },
  pillText: {
    fontFamily: Fonts.medium,
    fontSize: 10,
    lineHeight: 13,
    color: STATUS_COLORS.caution.accent,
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
    backgroundColor: BrandColors.lavenderCard,
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  notice: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: STATUS_COLORS.caution.border,
    backgroundColor: STATUS_COLORS.caution.tint,
    padding: 12,
    gap: 6,
  },
  noticeText: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: STATUS_COLORS.caution.accent,
  },
});
