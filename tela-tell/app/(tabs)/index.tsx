import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ChevronRight,
  Droplets,
  Leaf,
  ScanLine,
  Shirt,
} from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow, heroCardShadow, primaryButtonShadow } from '@/constants/shadows';
import { STATUS_COLORS } from '@/constants/status-colors';
import { FABRIC_REFERENCES } from '@/data/fabrics/fabric-references';
import { type SupportedFabric } from '@/data/fabrics/fabrics';
import { getFiberSlug } from '@/data/fabrics/fiber-profiles';
import { type RecentScanPreview } from '@/data/scans/mock-data';
import { getRecentScans } from '@/db/scans';
import { ScanHistoryCard } from '@/features/history/components/scan-history-card';

const WHY_SHED_ART = require('@/assets/images/why-shed-hero.jpg') as ImageSourcePropType;
const FAST_FASHION_ART = require('@/assets/images/fast-fashion-hero.jpg') as ImageSourcePropType;

const FEATURED_FABRICS: readonly SupportedFabric[] = [
  'Cotton',
  'Silk',
  'Polyester',
  'Linen',
  'Abaca',
  'Wool',
];

type DailyTip = {
  title: string;
  body: string;
  href: Href;
  image?: ImageSourcePropType;
  statBadge?: { value: string; caption: string };
};

const DAILY_TIPS: readonly DailyTip[] = [
  {
    title: 'Cut microfiber shedding',
    body: 'Cold, gentle wash cycles and air drying help reduce synthetic fiber shedding.',
    href: '/why-synthetics-shed' as Href,
    image: WHY_SHED_ART,
  },
  {
    title: 'Satin is a weave, not a fiber',
    body: 'Satin and charmeuse weaves can look nearly identical in real silk and polyester.',
    href: '/(tabs)/fabrics/silk' as Href,
    image: FABRIC_REFERENCES.Silk.image,
  },
  {
    title: 'Fast fashion in numbers',
    body: 'Clothing production roughly doubled in 15 years while wears per garment fell 36%.',
    href: '/fast-fashion' as Href,
    statBadge: { value: '~2×', caption: 'more clothes' },
  },
  {
    title: 'Philippine native fiber',
    body: 'Abaca comes from Musa textilis leaf sheaths and is valued for strength and texture.',
    href: '/(tabs)/fabrics/abaca' as Href,
    image: FABRIC_REFERENCES.Abaca.image,
  },
  {
    title: 'Wear clothes longer',
    body: 'Repairing small tears and keeping garments in rotation helps lower textile waste.',
    href: '/fast-fashion' as Href,
    image: FAST_FASHION_ART,
  },
];

function getDailyTip(): DailyTip {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return DAILY_TIPS[Math.abs(dayOfYear) % DAILY_TIPS.length];
}

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [recentScans, setRecentScans] = useState<RecentScanPreview[]>([]);
  const [loading, setLoading] = useState(true);

  const dailyTip = getDailyTip();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        try {
          const list = await getRecentScans(5);
          if (!active) return;
          setRecentScans(list);
        } catch (error) {
          console.error('[TELA-TELL] Failed to load recent scans:', error);
        } finally {
          if (active) {
            setLoading(false);
          }
        }
      })();
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={[BrandColors.gradientStart, BrandColors.primary, BrandColors.primaryDark]}
        style={styles.headerGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />

      <View style={[styles.page, { paddingTop: insets.top + 4 }]}>
        <View style={styles.topRow}>
          <Text style={styles.brand}>Tela-Tell</Text>
        </View>

        <View style={styles.sheet}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetContent}>
            <LinearGradient
              colors={['#1E4F63', '#3A7C96', '#6CBAD0']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.heroCard, heroCardShadow()]}>
              <View style={styles.heroGlowTop} pointerEvents="none" />
              <View style={styles.heroGlowBottom} pointerEvents="none" />
              <View style={styles.heroContent}>
                <View style={styles.heroLeft}>
                  <Text style={styles.heroTitle}>Know what you are buying</Text>
                  <Text style={styles.heroTagline}>Scan it. Know it. Buy Right.</Text>
                  <Pressable
                    style={({ pressed }) => [
                      styles.scanButtonWrap,
                      pressed && styles.scanButtonPressed,
                    ]}
                    onPress={() => router.push('/scan')}
                    accessibilityRole="button"
                    accessibilityLabel="Scan Now"
                    accessibilityHint="Opens the camera to scan a fabric">
                    <View style={[styles.scanButton, primaryButtonShadow()]}>
                      <ScanLine size={18} color="#1E4F63" strokeWidth={2.5} />
                      <Text style={styles.scanButtonText} numberOfLines={1}>
                        Scan Now
                      </Text>
                    </View>
                  </Pressable>
                </View>
                <View style={styles.heroReticle}>
                  <View style={[styles.reticleCorner, styles.reticleTL]} pointerEvents="none" />
                  <View style={[styles.reticleCorner, styles.reticleTR]} pointerEvents="none" />
                  <View style={[styles.reticleCorner, styles.reticleBL]} pointerEvents="none" />
                  <View style={[styles.reticleCorner, styles.reticleBR]} pointerEvents="none" />
                  <Image
                    source={require('@/assets/images/clothes.svg')}
                    style={styles.heroImage}
                    contentFit="contain"
                  />
                </View>
              </View>
            </LinearGradient>

            {/* Quick Guides (#2) */}
            <View style={styles.quickRow}>
              <Pressable
                style={({ pressed }) => [styles.quickPress, pressed && styles.pressed]}
                onPress={() => router.push('/why-synthetics-shed' as Href)}
                accessibilityRole="button"
                accessibilityLabel="Why fabrics shed. Microplastic guide">
                <LinearGradient
                  colors={['#E2F3F5', '#F3FAFB']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[styles.quickCard, styles.quickCardTeal, faintCardShadow()]}>
                  <View style={styles.quickWatermark} pointerEvents="none">
                    <Droplets size={52} color="rgba(58, 119, 146, 0.09)" strokeWidth={1.75} />
                  </View>
                  <View style={styles.quickTop}>
                    <View style={[styles.quickIcon, { backgroundColor: '#DCF3F1' }]}>
                      <Droplets size={16} color={BrandColors.primaryDark} strokeWidth={2.25} />
                    </View>
                    <ChevronRight size={15} color={BrandColors.primaryDark} strokeWidth={2.25} />
                  </View>
                  <View style={styles.quickCopy}>
                    <Text style={styles.quickTitle} numberOfLines={1}>
                      Why fabrics shed
                    </Text>
                    <Text style={styles.quickSub} numberOfLines={1}>
                      Microplastic guide
                    </Text>
                  </View>
                </LinearGradient>
              </Pressable>

              <Pressable
                style={({ pressed }) => [styles.quickPress, pressed && styles.pressed]}
                onPress={() => router.push('/fast-fashion' as Href)}
                accessibilityRole="button"
                accessibilityLabel="Fast fashion. Why wearing longer matters">
                <LinearGradient
                  colors={['#FEF1D7', '#FFFBF2']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[styles.quickCard, styles.quickCardAmber, faintCardShadow()]}>
                  <View style={styles.quickWatermark} pointerEvents="none">
                    <Shirt size={52} color="rgba(180, 83, 9, 0.09)" strokeWidth={1.75} />
                  </View>
                  <View style={styles.quickTop}>
                    <View style={[styles.quickIcon, { backgroundColor: '#FDECC8' }]}>
                      <Shirt size={16} color="#B45309" strokeWidth={2.25} />
                    </View>
                    <ChevronRight size={15} color="#B45309" strokeWidth={2.25} />
                  </View>
                  <View style={styles.quickCopy}>
                    <Text style={styles.quickTitle} numberOfLines={1}>
                      Fast fashion
                    </Text>
                    <Text style={styles.quickSub} numberOfLines={1}>
                      Wear clothes longer
                    </Text>
                  </View>
                </LinearGradient>
              </Pressable>
            </View>

            {/* Explore Fabrics Full-Bleed Macro Swatch Strip (#3) */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Explore Fabrics</Text>
              <Pressable
                onPress={() => router.push('/(tabs)/fabrics' as Href)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="See all fabrics">
                <Text style={styles.seeAll}>See all</Text>
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.swatchScroll}
              contentContainerStyle={styles.swatchRow}>
              {FEATURED_FABRICS.map((fabric) => {
                const ref = FABRIC_REFERENCES[fabric];
                return (
                  <Pressable
                    key={fabric}
                    style={({ pressed }) => [styles.swatchItem, pressed && styles.pressed]}
                    onPress={() => router.push(`/(tabs)/fabrics/${getFiberSlug(fabric)}` as Href)}
                    accessibilityRole="button"
                    accessibilityLabel={`View ${fabric} profile`}>
                    <View style={[styles.swatchImageWrap, faintCardShadow()]}>
                      <Image
                        source={ref.image}
                        style={styles.swatchImage}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                      />
                    </View>
                    <Text style={styles.swatchName} numberOfLines={1}>
                      {fabric}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Daily Backed Tip Editorial Photo Card (#1) */}
            <Pressable
              style={({ pressed }) => [styles.tipPress, pressed && styles.pressed]}
              onPress={() => router.push(dailyTip.href)}
              accessibilityRole="button"
              accessibilityLabel={`Good to know: ${dailyTip.title}`}>
              <LinearGradient
                colors={['#E6F6EE', '#F7FCFA']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.tipCard, faintCardShadow()]}>
                {dailyTip.image ? (
                  <View style={styles.tipThumbWrap}>
                    <Image
                      source={dailyTip.image}
                      style={styles.tipThumb}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                    />
                  </View>
                ) : dailyTip.statBadge ? (
                  <LinearGradient
                    colors={[BrandColors.primaryLight, BrandColors.primaryDark]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.tipStatTile}>
                    <Text style={styles.tipStatValue}>{dailyTip.statBadge.value}</Text>
                    <Text style={styles.tipStatCaption}>{dailyTip.statBadge.caption}</Text>
                  </LinearGradient>
                ) : null}

                <View style={styles.tipContent}>
                  <View style={styles.tipHeader}>
                    <View style={styles.tipBadge}>
                      <Leaf size={11} color={STATUS_COLORS.good.accent} strokeWidth={2.4} />
                      <Text style={styles.tipKicker}>GOOD TO KNOW</Text>
                    </View>
                    <ChevronRight size={15} color={STATUS_COLORS.good.accent} strokeWidth={2.25} />
                  </View>
                  <Text style={styles.tipTitle} numberOfLines={1}>
                    {dailyTip.title}
                  </Text>
                  <Text style={styles.tipBody} numberOfLines={2}>
                    {dailyTip.body}
                  </Text>
                </View>
              </LinearGradient>
            </Pressable>

            {/* Recent Scans */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Recent Scans</Text>
              <Pressable
                onPress={() => router.push('/history')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="See all scans">
                <Text style={styles.seeAll}>See all</Text>
              </Pressable>
            </View>

            <View style={styles.recentList}>
              {recentScans.length > 0 ? (
                recentScans.map((scan) => (
                  <ScanHistoryCard
                    key={scan.id}
                    scan={scan}
                    onPress={() => router.push(`/results/${scan.id}` as Href)}
                  />
                ))
              ) : loading ? (
                <View style={styles.loading}>
                  <ActivityIndicator color={BrandColors.primary} />
                </View>
              ) : (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>No scans yet</Text>
                  <Text style={styles.emptyText}>
                    Tap Scan Now above to identify your first fabric.
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BrandColors.primary,
  },
  headerGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 260,
  },
  page: {
    flex: 1,
  },
  topRow: {
    paddingHorizontal: 24,
    marginBottom: 8,
  },
  brand: {
    fontFamily: Fonts.bold,
    fontSize: 20,
    color: BrandColors.white,
    letterSpacing: -0.3,
  },
  sheet: {
    flex: 1,
    backgroundColor: BrandColors.white,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },
  sheetContent: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 32,
    flexGrow: 1,
  },
  heroCard: {
    borderRadius: 24,
    padding: 20,
    overflow: 'hidden',
    position: 'relative',
  },
  heroGlowTop: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    top: -65,
    right: -35,
  },
  heroGlowBottom: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: 'rgba(126, 197, 219, 0.18)',
    bottom: -60,
    left: -30,
  },
  heroContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroLeft: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  heroTitle: {
    fontFamily: Fonts.bold,
    fontSize: 20,
    color: BrandColors.white,
    lineHeight: 26,
    letterSpacing: -0.3,
  },
  heroTagline: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255, 255, 255, 0.84)',
  },
  heroReticle: {
    width: 108,
    height: 118,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    position: 'relative',
    flexShrink: 0,
  },
  reticleCorner: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderColor: 'rgba(255, 255, 255, 0.62)',
  },
  reticleTL: {
    top: 0,
    left: 0,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderTopLeftRadius: 10,
  },
  reticleTR: {
    top: 0,
    right: 0,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderTopRightRadius: 10,
  },
  reticleBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderBottomLeftRadius: 10,
  },
  reticleBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderBottomRightRadius: 10,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  scanButtonWrap: {
    width: '100%',
    marginTop: 6,
  },
  scanButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: BrandColors.white,
  },
  scanButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  scanButtonText: {
    flexShrink: 1,
    fontFamily: Fonts.bold,
    color: '#1E4F63',
    fontSize: 14,
    textAlign: 'center',
  },
  quickRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  quickPress: {
    flex: 1,
  },
  quickCard: {
    borderRadius: 18,
    padding: 13,
    borderWidth: 1,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  quickCardTeal: {
    borderColor: '#C9E5EA',
  },
  quickCardAmber: {
    borderColor: '#F2DDB5',
  },
  quickWatermark: {
    position: 'absolute',
    right: -6,
    bottom: -8,
  },
  quickTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quickIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickCopy: {
    gap: 1,
  },
  quickTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 13.5,
    color: BrandColors.text,
  },
  quickSub: {
    fontFamily: Fonts.regular,
    fontSize: 11.5,
    color: BrandColors.textMuted,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 22,
    marginBottom: 12,
  },
  sectionTitle: {
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: BrandColors.text,
  },
  seeAll: {
    fontFamily: Fonts.semiBold,
    fontSize: 13.5,
    color: BrandColors.primary,
  },
  swatchScroll: {
    marginHorizontal: -20,
    flexGrow: 0,
    flexShrink: 0,
  },
  swatchRow: {
    paddingHorizontal: 20,
    paddingVertical: 2,
    gap: 12,
  },
  swatchItem: {
    width: 112,
    alignItems: 'center',
    gap: 8,
  },
  swatchImageWrap: {
    width: 112,
    height: 112,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: BrandColors.inputBackground,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
  },
  swatchImage: {
    width: '100%',
    height: '100%',
  },
  swatchName: {
    fontFamily: Fonts.semiBold,
    fontSize: 13.5,
    color: BrandColors.text,
    textAlign: 'center',
  },
  tipPress: {
    marginTop: 14,
  },
  tipCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: '#CDE8D8',
    overflow: 'hidden',
  },
  tipThumbWrap: {
    width: 78,
    height: 78,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: BrandColors.white,
    borderWidth: 1,
    borderColor: 'rgba(205, 232, 216, 0.7)',
    flexShrink: 0,
  },
  tipThumb: {
    width: '100%',
    height: '100%',
  },
  tipStatTile: {
    width: 78,
    height: 78,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    flexShrink: 0,
  },
  tipStatValue: {
    fontFamily: Fonts.bold,
    fontSize: 22,
    color: BrandColors.white,
    lineHeight: 26,
  },
  tipStatCaption: {
    fontFamily: Fonts.medium,
    fontSize: 9.5,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
  },
  tipContent: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  tipHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  tipBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
  },
  tipKicker: {
    fontFamily: Fonts.semiBold,
    fontSize: 9.5,
    letterSpacing: 0.6,
    color: STATUS_COLORS.good.accent,
  },
  tipTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: BrandColors.text,
    marginTop: 1,
  },
  tipBody: {
    fontFamily: Fonts.regular,
    fontSize: 12.5,
    lineHeight: 17.5,
    color: BrandColors.textMuted,
  },
  recentList: {
    gap: 10,
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    backgroundColor: '#FAFCFD',
    padding: 18,
    alignItems: 'center',
    gap: 4,
  },
  emptyTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: BrandColors.text,
  },
  emptyText: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: BrandColors.textMuted,
    textAlign: 'center',
  },
  loading: {
    paddingVertical: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
});
