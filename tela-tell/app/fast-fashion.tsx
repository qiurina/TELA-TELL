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
  Shirt,
  TriangleAlert,
} from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow, heroCardShadow } from '@/constants/shadows';
import { STATUS_COLORS } from '@/constants/status-colors';
import {
  FAST_FASHION_KEEP_IN_MIND,
  FAST_FASHION_TITLE,
} from '@/data/fabrics/fast-fashion-background';
import { ProfileScreenShell } from '@/features/profile/components/profile-screen-shell';
import { ProfileSectionLabel } from '@/features/profile/components/profile-section-label';

const HERO_ILLUSTRATION = require('@/assets/images/fast-fashion-hero.jpg') as ImageSourcePropType;

const PICTURE_CARDS: readonly {
  title: string;
  body: string;
  image: ImageSourcePropType;
}[] = [
  {
    title: 'Rising impact',
    body: 'Estimated impact of buying clothes and shoes rose from 1.0 to 1.3B tonnes CO2e in 15 years.',
    image: require('@/assets/images/checklabel.png') as ImageSourcePropType,
  },
  {
    title: 'Look past the tag',
    body: 'Fabric alone does not make a buy eco-friendly. Quality and how often you wear it matter too.',
    image: require('@/assets/images/analyzefabric.png') as ImageSourcePropType,
  },
  {
    title: 'Wear it longer',
    body: 'Wearing garments more often lowers production emissions by cutting demand for new ones.',
    image: require('@/assets/images/shed-factor-wear.jpg') as ImageSourcePropType,
  },
  {
    title: 'Resell or donate',
    body: 'Reusing clothes usually beats throwing them away, mainly when it replaces buying new.',
    image: require('@/assets/images/scananywhere.png') as ImageSourcePropType,
  },
];

const EASY_HABITS: readonly string[] = [
  'Buy pieces you will wear often instead of single-use trends',
  'Check seams, weave density, and care tags before buying',
  'Mend small tears, loose hems, and missing buttons early',
  'Swap, resell, or donate wearable clothes so they stay in use',
];

export default function FastFashionScreen() {
  const alert = STATUS_COLORS.alert;
  const caution = STATUS_COLORS.caution;

  return (
    <ProfileScreenShell title={FAST_FASHION_TITLE} showBack>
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
            <Text style={styles.heroTitle}>Why wearing clothes longer matters</Text>
            <Text style={styles.heroSubtitle}>
              Fast fashion turns out more clothes at low prices, so each piece gets worn far less.
            </Text>
          </View>
          <View style={styles.heroArtFrame}>
            <Image
              source={HERO_ILLUSTRATION}
              style={styles.heroImage}
              contentFit="contain"
              accessibilityLabel="3D stack of folded colorful clothes"
            />
          </View>
        </View>
      </LinearGradient>

      {/* 2. Side-by-Side Comparison: By the numbers */}
      <View style={styles.section}>
        <ProfileSectionLabel title="By the numbers" />
        <View style={styles.compareRow}>
          <LinearGradient
            colors={['#FEF2F2', '#FFFFFF']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.compareCard,
              faintCardShadow(),
              { borderColor: alert.border },
            ]}>
            <View style={[styles.compareIcon, { backgroundColor: alert.pill }]}>
              <Shirt size={16} color={alert.accent} strokeWidth={2.25} />
            </View>
            <Text style={[styles.statBig, { color: alert.accent }]}>~2×</Text>
            <Text style={styles.compareLabel}>Clothes made</Text>
            <Text style={styles.compareBody}>
              Global clothing production roughly doubled in the 15 years before 2017.
            </Text>
          </LinearGradient>

          <LinearGradient
            colors={['#FFFBEB', '#FFFFFF']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.compareCard,
              faintCardShadow(),
              { borderColor: caution.border },
            ]}>
            <View style={[styles.compareIcon, { backgroundColor: caution.pill }]}>
              <TriangleAlert size={16} color={caution.accent} strokeWidth={2.25} />
            </View>
            <Text style={[styles.statBig, { color: caution.accent }]}>-36%</Text>
            <Text style={styles.compareLabel}>Wears per item</Text>
            <Text style={styles.compareBody}>
              Average times a garment gets worn fell 36% over the same 15-year period.
            </Text>
          </LinearGradient>
        </View>

        <View style={[styles.takeawayBar, faintCardShadow()]}>
          <View style={styles.takeawayIcon}>
            <Info size={14} color={BrandColors.primaryDark} strokeWidth={2.25} />
          </View>
          <Text style={styles.takeawayText}>
            Buying fewer clothes and wearing them longer matters alongside which fabric you pick.
          </Text>
        </View>
      </View>

      {/* 3. 2x2 Visual Grid */}
      <View style={styles.section}>
        <ProfileSectionLabel title="The bigger picture" />
        <View style={styles.factorGrid}>
          {PICTURE_CARDS.map((item) => (
            <View key={item.title} style={[styles.factorCard, faintCardShadow()]}>
              <Image
                source={item.image}
                style={styles.factorImage}
                contentFit="contain"
                cachePolicy="memory-disk"
                accessibilityLabel={item.title}
              />
              <Text style={styles.factorTitle}>{item.title}</Text>
              <Text style={styles.factorBody}>{item.body}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* 4. Numbered Actionable Habits */}
      <View style={styles.section}>
        <ProfileSectionLabel title="Easy habits that help" />
        <View style={[styles.groupedCard, faintCardShadow()]}>
          {EASY_HABITS.map((habit, index) => (
            <View
              key={habit}
              style={[
                styles.tipRow,
                index < EASY_HABITS.length - 1 && styles.rowDivider,
              ]}>
              <View style={styles.stepBadge}>
                <Text style={styles.stepBadgeText}>{index + 1}</Text>
              </View>
              <Text style={styles.tipText}>{habit}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* 5. Keep in mind note */}
      <View style={[styles.caveatCard, { backgroundColor: caution.tint, borderColor: caution.border }]}>
        <View style={styles.caveatHeader}>
          <TriangleAlert size={14} color={caution.accent} strokeWidth={2.25} />
          <Text style={[styles.caveatKicker, { color: caution.accent }]}>KEEP IN MIND</Text>
        </View>
        <Text style={styles.caveatBody}>{FAST_FASHION_KEEP_IN_MIND}</Text>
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
    backgroundColor: BrandColors.white,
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
    color: 'rgba(255, 255, 255, 0.88)',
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
    gap: 5,
  },
  compareIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statBig: {
    fontFamily: Fonts.bold,
    fontSize: 24,
    lineHeight: 28,
    marginTop: 2,
  },
  compareLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    color: BrandColors.text,
  },
  compareBody: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: BrandColors.textMuted,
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
  caveatCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  caveatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  caveatKicker: {
    fontFamily: Fonts.bold,
    fontSize: 11,
    letterSpacing: 0.7,
  },
  caveatBody: {
    fontFamily: Fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: BrandColors.text,
  },
});
