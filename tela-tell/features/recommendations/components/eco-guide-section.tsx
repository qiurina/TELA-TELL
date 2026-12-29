import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { InfoSheet } from '@/components/ui/info-sheet';
import { ChevronRight, CircleCheck, Droplets, Leaf, Recycle } from '@/components/ui/lucide-icons';
import { SectionLabel } from '@/components/ui/section-label';
import { StatusCard } from '@/components/ui/status-card';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { STATUS_COLORS } from '@/constants/status-colors';
import { Type } from '@/constants/typography';
import {
  ALTERNATIVE_OPTIONS,
  ECO_GUIDE_HOW_TO_READ,
  ECO_GUIDE_USE_NOTE,
  getReduceSteps,
  type FiberEcoGuide,
} from '@/data/fabrics/eco-guide';
import { SUPPORTED_FABRICS, type SupportedFabric } from '@/data/fabrics/fabrics';
import {
  SUSTAINABLE_CHOICES_CLAIMS,
  SUSTAINABLE_CHOICES_KEEP_IN_MIND,
  WHY_REUSE_HELPS_TITLE,
} from '@/data/fabrics/sustainable-choices';

function resolveAlternativeProfile(option: string): SupportedFabric | null {
  const head = option.split(' · ')[0]?.trim().toLowerCase();
  if (!head) return null;
  return SUPPORTED_FABRICS.find((item) => item.toLowerCase() === head) ?? null;
}

export function EcoGuideSection({
  fiber,
  guide,
  isSynthetic,
}: {
  fiber: SupportedFabric;
  guide: FiberEcoGuide;
  isSynthetic: boolean;
}) {
  const router = useRouter();
  const [readOpen, setReadOpen] = useState(false);
  const [reuseInfoOpen, setReuseInfoOpen] = useState(false);
  const [whyReuseOpen, setWhyReuseOpen] = useState(false);
  const reduceSteps = getReduceSteps(guide, isSynthetic);

  return (
    <View style={styles.root}>
      <InfoSheet
        visible={reuseInfoOpen}
        title="About reusing"
        sections={[{ heading: 'Keep in mind', body: SUSTAINABLE_CHOICES_KEEP_IN_MIND }]}
        icon={Recycle}
        tone="caution"
        onClose={() => setReuseInfoOpen(false)}
      />
      <InfoSheet
        visible={readOpen}
        title="About these tips"
        sections={[
          { heading: "What the scan can't tell", body: ECO_GUIDE_HOW_TO_READ },
          { heading: 'Good to know', body: ECO_GUIDE_USE_NOTE },
        ]}
        onClose={() => setReadOpen(false)}
      />

      <SectionLabel title="ECO TIPS" onInfoPress={() => setReadOpen(true)} infoAccessibilityLabel="About these tips" />

      <StatusCard
        icon={Droplets}
        tone="neutral"
        iconBg="#E2F3F5"
        iconColor={BrandColors.primaryDark}
        title="Reduce shedding">
        <View style={styles.stepList}>
          {reduceSteps.map((step, index) => (
            <View
              key={step}
              style={[
                styles.stepRow,
                index === 0 && styles.stepRowFirst,
                index === reduceSteps.length - 1 && styles.stepRowLast,
                index < reduceSteps.length - 1 && styles.stepRowDivider,
              ]}>
              <View style={styles.stepIconWrap}>
                <CircleCheck size={15} color={STATUS_COLORS.good.accent} strokeWidth={2.25} />
              </View>
              <Text style={[Type.body, styles.stepText]}>{step}</Text>
            </View>
          ))}
        </View>
      </StatusCard>

      <StatusCard
        icon={Leaf}
        tone="neutral"
        iconBg="#E6F6EE"
        iconColor="#15803D"
        title="Better-fit alternative">
        <View style={styles.chips}>
          {ALTERNATIVE_OPTIONS[fiber].map((option) => {
            const targetFabric = resolveAlternativeProfile(option);
            if (targetFabric) {
              return (
                <Pressable
                  key={option}
                  style={({ pressed }) => [styles.chip, styles.chipInteractive, pressed && styles.pressed]}
                  onPress={() => router.push(`/(tabs)/fabrics/${targetFabric.toLowerCase()}` as Href)}
                  accessibilityRole="button"
                  accessibilityLabel={`View ${targetFabric} fiber profile`}>
                  <Leaf size={13} color="#15803D" strokeWidth={2.25} />
                  <Text style={styles.chipText}>{option}</Text>
                  <ChevronRight size={13} color="#15803D" strokeWidth={2.25} />
                </Pressable>
              );
            }
            return (
              <View key={option} style={styles.chip}>
                <Leaf size={13} color="#15803D" strokeWidth={2.25} />
                <Text style={styles.chipText}>{option}</Text>
              </View>
            );
          })}
        </View>
        <Text style={Type.body}>{guide.alternative.reason}</Text>
      </StatusCard>

      <StatusCard
        icon={Recycle}
        tone="neutral"
        iconBg="#FEF1D7"
        iconColor="#B45309"
        title="Reuse it"
        onInfoPress={() => setReuseInfoOpen(true)}
        infoAccessibilityLabel="About reusing">
        <Text style={Type.body}>{guide.reuse}</Text>
        <View style={styles.divider} />
        <Pressable
          style={({ pressed }) => [styles.accordionToggle, pressed && styles.pressed]}
          onPress={() => setWhyReuseOpen((prev) => !prev)}
          accessibilityRole="button"
          accessibilityState={{ expanded: whyReuseOpen }}
          accessibilityLabel={WHY_REUSE_HELPS_TITLE}>
          <Text style={styles.accordionLabel}>{WHY_REUSE_HELPS_TITLE}</Text>
          <View style={whyReuseOpen ? styles.chevronOpen : undefined}>
            <ChevronRight size={15} color={BrandColors.primaryDark} strokeWidth={2.25} />
          </View>
        </Pressable>
        {whyReuseOpen ? (
          <View style={styles.claimList}>
            {SUSTAINABLE_CHOICES_CLAIMS.map((claim, index) => (
              <View
                key={claim.text}
                style={[
                  styles.stepRow,
                  index === 0 && styles.stepRowFirst,
                  index === SUSTAINABLE_CHOICES_CLAIMS.length - 1 && styles.stepRowLast,
                  index < SUSTAINABLE_CHOICES_CLAIMS.length - 1 && styles.stepRowDivider,
                ]}>
                <View style={styles.stepIconWrap}>
                  <CircleCheck size={15} color={STATUS_COLORS.good.accent} strokeWidth={2.25} />
                </View>
                <Text style={[Type.body, styles.stepText]}>
                  <Text style={styles.claimAspect}>{claim.aspect}: </Text>
                  {claim.text}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </StatusCard>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 12,
  },
  stepList: {
    gap: 0,
  },
  claimList: {
    gap: 0,
    paddingTop: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: BrandColors.borderLight,
  },
  claimAspect: {
    fontFamily: Fonts.semiBold,
    color: BrandColors.text,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 9,
  },
  stepRowFirst: {
    paddingTop: 0,
  },
  stepRowLast: {
    paddingBottom: 0,
  },
  stepRowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BrandColors.borderLight,
  },
  stepIconWrap: {
    marginTop: 2,
    flexShrink: 0,
  },
  stepText: {
    flex: 1,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#F2FBF6',
    borderWidth: 1,
    borderColor: '#CDE8D8',
  },
  chipInteractive: {
    paddingRight: 9,
  },
  chipText: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    lineHeight: 18,
    color: BrandColors.text,
  },
  accordionToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  accordionLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: BrandColors.primaryDark,
  },
  chevronOpen: {
    transform: [{ rotate: '90deg' }],
  },
  pressed: {
    opacity: 0.78,
  },
});
