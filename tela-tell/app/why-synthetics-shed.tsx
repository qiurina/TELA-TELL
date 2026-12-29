import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';

import {
  Info,
  Leaf,
  TriangleAlert,
} from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow, heroCardShadow } from '@/constants/shadows';
import { STATUS_COLORS } from '@/constants/status-colors';
import {
  SHEDDING_COMPARE,
  SHEDDING_EASY_TIPS,
  SHEDDING_EXPLAINER_TITLE,
  SHEDDING_FACTORS,
  SHEDDING_HERO,
  type SheddingFactorIcon,
} from '@/data/fabrics/shedding-explainer';
import { ProfileScreenShell } from '@/features/profile/components/profile-screen-shell';
import { ProfileSectionLabel } from '@/features/profile/components/profile-section-label';

const HERO_ILLUSTRATION = require('@/assets/images/why-shed-hero.jpg') as ImageSourcePropType;

const FACTOR_IMAGES: Record<SheddingFactorIcon, ImageSourcePropType> = {
  layers: require('@/assets/images/shed-factor-weaves.jpg') as ImageSourcePropType,
  droplets: require('@/assets/images/shed-factor-water.jpg') as ImageSourcePropType,
  wind: require('@/assets/images/shed-factor-dryer.jpg') as ImageSourcePropType,
  shirt: require('@/assets/images/shed-factor-wear.jpg') as ImageSourcePropType,
};

export default function WhySyntheticsShedScreen() {
  const good = STATUS_COLORS.good;

  return (
    <ProfileScreenShell title={SHEDDING_EXPLAINER_TITLE} showBack>
      {/* 1. Modern Teal Gradient Hero Card */}
      <LinearGradient
        colors={['#3E849E', '#5EA9C0', '#8BD0E0']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.heroCard, heroCardShadow()]}>
        <View style={styles.heroGlowTop} pointerEvents="none" />
        <View style={styles.heroGlowBottom} pointerEvents="none" />
        <View style={styles.heroRow}>
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>{SHEDDING_HERO.title}</Text>
            <Text style={styles.heroSubtitle}>{SHEDDING_HERO.subtitle}</Text>
          </View>
          <View style={styles.heroArtFrame}>
            <Image
              source={HERO_ILLUSTRATION}
              style={styles.heroImage}
              contentFit="contain"
              accessibilityLabel="Illustration of knitted fabric releasing tiny fibers and water droplets"
            />
          </View>
        </View>
      </LinearGradient>

      {/* 2. Side-by-Side Comparison: Synthetic vs Natural */}
      <View style={styles.section}>
        <ProfileSectionLabel title="Synthetic vs. natural" />
        <View style={styles.compareRow}>
          <LinearGradient
            colors={['#FEF2F2', '#FFFFFF']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.compareCard,
              faintCardShadow(),
              { borderColor: STATUS_COLORS.alert.border },
            ]}>
            <View style={[styles.compareIcon, { backgroundColor: STATUS_COLORS.alert.pill }]}>
              <TriangleAlert size={16} color={STATUS_COLORS.alert.accent} strokeWidth={2.25} />
            </View>
            <Text style={[styles.compareTitle, { color: STATUS_COLORS.alert.accent }]}>
              {SHEDDING_COMPARE.synthetic.label}
            </Text>
            <Text style={styles.compareExamples}>{SHEDDING_COMPARE.synthetic.examples}</Text>
            <Text style={styles.compareBody}>{SHEDDING_COMPARE.synthetic.summary}</Text>
          </LinearGradient>

          <LinearGradient
            colors={['#ECFDF5', '#FFFFFF']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.compareCard,
              faintCardShadow(),
              { borderColor: good.border },
            ]}>
            <View style={[styles.compareIcon, { backgroundColor: good.pill }]}>
              <Leaf size={16} color={good.accent} strokeWidth={2.25} />
            </View>
            <Text style={[styles.compareTitle, { color: good.accent }]}>
              {SHEDDING_COMPARE.natural.label}
            </Text>
            <Text style={styles.compareExamples}>{SHEDDING_COMPARE.natural.examples}</Text>
            <Text style={styles.compareBody}>{SHEDDING_COMPARE.natural.summary}</Text>
          </LinearGradient>
        </View>

        <View style={[styles.takeawayBar, faintCardShadow()]}>
          <View style={styles.takeawayIcon}>
            <Info size={14} color={BrandColors.primaryDark} strokeWidth={2.25} />
          </View>
          <Text style={styles.takeawayText}>{SHEDDING_COMPARE.takeaway}</Text>
        </View>
      </View>

      {/* 3. 2x2 Visual Factor Grid */}
      <View style={styles.section}>
        <ProfileSectionLabel title="What increases shedding" />
        <View style={styles.factorGrid}>
          {SHEDDING_FACTORS.map((factor) => (
            <View key={factor.title} style={[styles.factorCard, faintCardShadow()]}>
              <Image
                source={FACTOR_IMAGES[factor.icon]}
                style={styles.factorImage}
                contentFit="contain"
                cachePolicy="memory-disk"
                accessibilityLabel={factor.title}
              />
              <Text style={styles.factorTitle}>{factor.title}</Text>
              <Text style={styles.factorBody}>{factor.body}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* 4. Quick Actionable Tips */}
      <View style={styles.section}>
        <ProfileSectionLabel title="Easy ways to shed less" />
        <View style={[styles.groupedCard, faintCardShadow()]}>
          {SHEDDING_EASY_TIPS.map((tip, index) => (
            <View
              key={tip}
              style={[
                styles.tipRow,
                index < SHEDDING_EASY_TIPS.length - 1 && styles.rowDivider,
              ]}>
              <View style={styles.stepBadge}>
                <Text style={styles.stepBadgeText}>{index + 1}</Text>
              </View>
              <Text style={styles.tipText}>{tip}</Text>
            </View>
          ))}
        </View>
      </View>
    </ProfileScreenShell>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: 22,
    padding: 18,
    overflow: 'hidden',
    position: 'relative',
  },
  heroGlowTop: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    top: -60,
    right: -30,
  },
  heroGlowBottom: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(126, 197, 219, 0.18)',
    bottom: -55,
    left: -25,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroCopy: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  heroArtFrame: {
    width: 96,
    height: 96,
    borderRadius: 18,
    overflow: 'hidden',
    padding: 4,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.55)',
    backgroundColor: '#EDF6F8',
    flexShrink: 0,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroTitle: {
    fontFamily: Fonts.bold,
    fontSize: 18,
    lineHeight: 24,
    color: BrandColors.white,
    letterSpacing: -0.2,
  },
  heroSubtitle: {
    fontFamily: Fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(255, 255, 255, 0.86)',
  },
  section: {
    gap: 8,
  },
  compareRow: {
    flexDirection: 'row',
    gap: 10,
  },
  compareCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  compareIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compareTitle: {
    fontFamily: Fonts.bold,
    fontSize: 14.5,
  },
  compareExamples: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    color: BrandColors.textMuted,
  },
  compareBody: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 17.5,
    color: BrandColors.text,
  },
  takeawayBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: BrandColors.white,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
  },
  takeawayIcon: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: BrandColors.inputBackground,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  takeawayText: {
    flex: 1,
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    lineHeight: 18,
    color: BrandColors.text,
  },
  factorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  factorCard: {
    width: '48.2%',
    flexGrow: 1,
    backgroundColor: BrandColors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    padding: 14,
    alignItems: 'center',
    gap: 7,
  },
  factorImage: {
    width: 56,
    height: 56,
    marginBottom: 2,
  },
  factorTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 13.5,
    color: BrandColors.text,
    textAlign: 'center',
  },
  factorBody: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: BrandColors.textMuted,
    textAlign: 'center',
  },
  groupedCard: {
    backgroundColor: BrandColors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    overflow: 'hidden',
  },
  rowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BrandColors.borderLight,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: BrandColors.inputBackground,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stepBadgeText: {
    fontFamily: Fonts.bold,
    fontSize: 12,
    color: BrandColors.primaryDark,
  },
  tipText: {
    flex: 1,
    fontFamily: Fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    color: BrandColors.text,
  },
});
