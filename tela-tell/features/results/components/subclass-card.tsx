import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { InfoSheet } from '@/components/ui/info-sheet';
import { Info, Tag, TriangleAlert } from '@/components/ui/lucide-icons';
import { SectionLabel } from '@/components/ui/section-label';
import { StatusCard } from '@/components/ui/status-card';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { STATUS_COLORS } from '@/constants/status-colors';
import { Type } from '@/constants/typography';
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
                : model.usesJointScores
                  ? `${row.name}, ${row.percent} percent prediction score`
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
                        : row.flag === 'synthetic'
                          ? SUBCLASS_CARD_COPY.syntheticPill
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

      {model.lookAlikeNote && model.notices.length === 0 ? (
        <View style={styles.lookAlikeNote}>
          <Info size={15} color={STATUS_COLORS.caution.accent} strokeWidth={2.25} />
          <Text style={styles.lookAlikeNoteText}>{model.lookAlikeNote}</Text>
        </View>
      ) : null}

      {model.notices.length > 0 ? (
        <View accessibilityRole="alert">
          <StatusCard
            icon={model.safety === 'unclear' ? TriangleAlert : Tag}
            tone="caution"
            title={
              model.safety === 'unclear'
                ? SUBCLASS_CARD_COPY.unclearNoticeTitle
                : SUBCLASS_CARD_COPY.cautionNoticeTitle
            }>
            <View style={styles.noticeBody}>
              {model.notices.map((text, index) => (
                <Text
                  key={text}
                  style={
                    index === model.notices.length - 1 && model.notices.length > 1
                      ? styles.noticeFootnote
                      : Type.body
                  }>
                  {text}
                </Text>
              ))}
            </View>
          </StatusCard>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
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
    backgroundColor: BrandColors.inputBackground,
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  lookAlikeNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: STATUS_COLORS.caution.tint,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: STATUS_COLORS.caution.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  lookAlikeNoteText: {
    flex: 1,
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    lineHeight: 18,
    color: STATUS_COLORS.caution.accent,
  },
  noticeBody: {
    gap: 8,
  },
  noticeFootnote: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    lineHeight: 17,
    color: BrandColors.textMuted,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BrandColors.borderLight,
  },
});
