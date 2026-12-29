import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo, useState } from 'react';
import { useRouter, type Href } from 'expo-router';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ChevronRight,
  Droplets,
  Microscope,
  Shirt,
  X,
} from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow, heroCardShadow } from '@/constants/shadows';
import { GUIDE_SOURCES } from '@/data/fabrics/eco-guide';
import { FIBER_PROFILE_SOURCES } from '@/data/fabrics/fiber-profile-sources';
import { SOURCE_LIST, sourceLabel } from '@/data/fabrics/source-registry';
import { ModelInfoCard } from '@/features/profile/components/model-info-card';
import { ProfileScreenShell } from '@/features/profile/components/profile-screen-shell';
import { ProfileSectionLabel } from '@/features/profile/components/profile-section-label';

const APP_LOGO = require('@/assets/images/LOGO.png');

const TRUST_CHIPS = ['100% Offline', '200× Macro', 'No Account'] as const;

const HOW_IT_WORKS_STEPS = [
  {
    number: '1',
    title: 'Clip and scan',
    body: 'Place the 200× lens flat on the fabric at 1× zoom.',
  },
  {
    number: '2',
    title: 'See results',
    body: 'View fabric matches, shedding notes, and label checks.',
  },
  {
    number: '3',
    title: 'Check the care tag',
    body: 'Photo scans are estimates, not lab tests.',
  },
] as const;

type SourceGroupKey = 'scientific' | 'guide' | 'profile';

type SourceSheetItem = {
  id: string;
  badge: string;
  title: string;
  meta: string;
  url: string;
};

type SourceGroup = {
  key: SourceGroupKey;
  title: string;
  subtitle: string;
  items: SourceSheetItem[];
};

function cleanCitationText(text: string): string {
  return text.replace(/\s*[—–]\s*/g, ', ');
}

function SourcesSheet({
  group,
  onClose,
}: {
  group: SourceGroup | null;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  return (
    <Modal
      visible={group !== null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      accessibilityViewIsModal>
      <View style={styles.sheetRoot}>
        <Pressable
          style={styles.sheetBackdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close sources"
        />
        {group ? (
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 18 }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={styles.sheetHeaderTitleRow}>
                <Text style={styles.sheetTitle}>{group.title}</Text>
                <View style={styles.countPill}>
                  <Text style={styles.countPillText}>{group.items.length}</Text>
                </View>
              </View>
              <Pressable
                style={({ pressed }) => [styles.sheetClose, pressed && styles.rowPressed]}
                onPress={onClose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close">
                <X size={18} color={BrandColors.textMuted} strokeWidth={2.25} />
              </Pressable>
            </View>
            <ScrollView
              style={{ maxHeight: windowHeight * 0.62 }}
              contentContainerStyle={styles.sheetList}
              showsVerticalScrollIndicator={false}>
              {group.items.map((item, index) => (
                <Pressable
                  key={item.id}
                  style={({ pressed }) => [
                    styles.sourceRow,
                    index > 0 && styles.sourceRowDivider,
                    pressed && styles.rowPressed,
                  ]}
                  onPress={() => {
                    Linking.openURL(item.url).catch(() => {});
                  }}
                  accessibilityRole="link"
                  accessibilityLabel={`Open ${item.badge}: ${item.title}`}>
                  <View style={styles.sourceBadge}>
                    <Text style={styles.sourceBadgeText}>{item.badge}</Text>
                  </View>
                  <View style={styles.sourceCopy}>
                    <Text style={styles.sourceTitle} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <Text style={styles.sourceMeta} numberOfLines={1}>
                      {item.meta}
                    </Text>
                  </View>
                  <ChevronRight size={15} color={BrandColors.textMuted} strokeWidth={2.25} />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

export default function AboutScreen() {
  const router = useRouter();
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const [showModelInfo, setShowModelInfo] = useState(false);
  const [activeGroupKey, setActiveGroupKey] = useState<SourceGroupKey | null>(null);

  const sourceGroups = useMemo<SourceGroup[]>(
    () => [
      {
        key: 'scientific',
        title: 'Scientific studies',
        subtitle: 'Shedding and health',
        items: SOURCE_LIST.map((source, index) => ({
          id: source.id,
          badge: String(index + 1),
          title: cleanCitationText(source.title),
          meta: cleanCitationText(sourceLabel(source)),
          url: source.url,
        })),
      },
      {
        key: 'guide',
        title: 'Eco tips',
        subtitle: 'Care and shedding tips',
        items: Object.values(GUIDE_SOURCES).map((source) => ({
          id: source.id,
          badge: source.id,
          title: cleanCitationText(source.title),
          meta: cleanCitationText(source.citation),
          url: source.url,
        })),
      },
      {
        key: 'profile',
        title: 'Fabric profiles',
        subtitle: 'Fiber facts and care',
        items: Object.values(FIBER_PROFILE_SOURCES).map((source, index) => ({
          id: `${source.url}-${index}`,
          badge: `P${index + 1}`,
          title: cleanCitationText(source.title),
          meta: cleanCitationText(source.publisher),
          url: source.url,
        })),
      },
    ],
    [],
  );

  const activeGroup = useMemo(
    () => sourceGroups.find((group) => group.key === activeGroupKey) ?? null,
    [activeGroupKey, sourceGroups],
  );

  return (
    <ProfileScreenShell title="About TELA-TELL" showBack>
      <SourcesSheet group={activeGroup} onClose={() => setActiveGroupKey(null)} />

      {/* 1. Airy Teal Brand Hero Card */}
      <LinearGradient
        colors={['#3E849E', '#5EA9C0', '#8BD0E0']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.heroCard, heroCardShadow()]}>
        <View style={styles.heroGlowTop} pointerEvents="none" />
        <View style={styles.heroGlowBottom} pointerEvents="none" />
        <View style={styles.logoWrap}>
          <Image
            source={APP_LOGO}
            style={styles.logoImage}
            contentFit="cover"
            accessibilityLabel="TELA-TELL logo"
          />
        </View>
        <Text style={styles.heroTitle}>TELA-TELL</Text>
        <Text style={styles.heroTagline}>Know your fabric before you buy</Text>
        <View style={styles.trustRow}>
          {TRUST_CHIPS.map((chip) => (
            <View key={chip} style={styles.trustChip}>
              <Text style={styles.trustChipText}>{chip}</Text>
            </View>
          ))}
        </View>
      </LinearGradient>

      {/* 2. How It Works: 1 clean card, 3 scannable steps */}
      <View style={styles.section}>
        <ProfileSectionLabel title="How it works" />
        <View style={[styles.groupedCard, faintCardShadow()]}>
          {HOW_IT_WORKS_STEPS.map((step, index) => (
            <View
              key={step.number}
              style={[
                styles.stepRow,
                index < HOW_IT_WORKS_STEPS.length - 1 && styles.groupedRowDivider,
              ]}>
              <View style={styles.stepBadge}>
                <Text style={styles.stepBadgeText}>{step.number}</Text>
              </View>
              <View style={styles.stepCopy}>
                <Text style={styles.rowTitle}>{step.title}</Text>
                <Text style={styles.stepBody}>{step.body}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      {/* 3. Learn More: links to full Why Synthetics Shed & Fast Fashion guides */}
      <View style={styles.section}>
        <ProfileSectionLabel title="Learn more" />
        <View style={[styles.groupedCard, faintCardShadow()]}>
          <Pressable
            style={({ pressed }) => [
              styles.learnRow,
              styles.groupedRowDivider,
              pressed && styles.rowPressed,
            ]}
            onPress={() => router.push('/why-synthetics-shed' as Href)}
            accessibilityRole="button"
            accessibilityLabel="Why synthetics shed">
            <View style={[styles.rowIconWrap, { backgroundColor: '#E2F3F5' }]}>
              <Droplets size={18} color={BrandColors.primaryDark} strokeWidth={2.25} />
            </View>
            <View style={styles.accordionTitleBlock}>
              <Text style={styles.rowTitle}>Why synthetics shed</Text>
              <Text style={styles.rowSubtitle}>How synthetic clothes release microfibers</Text>
            </View>
            <ChevronRight size={18} color={BrandColors.textMuted} strokeWidth={2.25} />
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.learnRow, pressed && styles.rowPressed]}
            onPress={() => router.push('/fast-fashion' as Href)}
            accessibilityRole="button"
            accessibilityLabel="Fast fashion">
            <View style={[styles.rowIconWrap, { backgroundColor: '#FEF1D7' }]}>
              <Shirt size={18} color="#B45309" strokeWidth={2.25} />
            </View>
            <View style={styles.accordionTitleBlock}>
              <Text style={styles.rowTitle}>Fast fashion</Text>
              <Text style={styles.rowSubtitle}>Why wearing clothes longer matters</Text>
            </View>
            <ChevronRight size={18} color={BrandColors.textMuted} strokeWidth={2.25} />
          </Pressable>
        </View>
      </View>

      {/* 4. Research & Sources: compact rows that open a scrollable sheet */}
      <View style={styles.section}>
        <ProfileSectionLabel title="Research & sources" />
        <View style={[styles.groupedCard, faintCardShadow()]}>
          {sourceGroups.map((group, index) => (
            <Pressable
              key={group.key}
              style={({ pressed }) => [
                styles.sourceCategoryRow,
                index < sourceGroups.length - 1 && styles.groupedRowDivider,
                pressed && styles.rowPressed,
              ]}
              onPress={() => setActiveGroupKey(group.key)}
              accessibilityRole="button"
              accessibilityLabel={`${group.title}, ${group.items.length} sources`}>
              <View style={styles.accordionTitleBlock}>
                <Text style={styles.rowTitle}>{group.title}</Text>
                <Text style={styles.rowSubtitle}>{group.subtitle}</Text>
              </View>
              <View style={styles.countPill}>
                <Text style={styles.countPillText}>{group.items.length}</Text>
              </View>
              <ChevronRight size={18} color={BrandColors.textMuted} strokeWidth={2.25} />
            </Pressable>
          ))}
        </View>
      </View>

      {/* 5. Quiet Technical Footer */}
      <View style={styles.section}>
        <View style={[styles.groupedCard, faintCardShadow()]}>
          <Pressable
            style={({ pressed }) => [styles.modelToggle, pressed && styles.rowPressed]}
            onPress={() => setShowModelInfo((prev) => !prev)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showModelInfo }}
            accessibilityLabel="Model and technical info">
            <View style={[styles.rowIconWrap, { backgroundColor: '#EEF2FF' }]}>
              <Microscope size={17} color="#4F46E5" strokeWidth={2.25} />
            </View>
            <Text style={[styles.rowTitle, styles.modelToggleTitle]}>Model & technical info</Text>
            <View style={[styles.chevron, showModelInfo && styles.chevronExpanded]}>
              <ChevronRight size={18} color={BrandColors.textMuted} strokeWidth={2.25} />
            </View>
          </Pressable>
          {showModelInfo ? (
            <View style={styles.modelBody}>
              <ModelInfoCard />
            </View>
          ) : null}
        </View>
      </View>

      <Text style={styles.version}>Version {version}</Text>
    </ProfileScreenShell>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingVertical: 22,
    alignItems: 'center',
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  heroGlowTop: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    top: -55,
    right: -35,
  },
  heroGlowBottom: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    bottom: -50,
    left: -30,
  },
  logoWrap: {
    width: 68,
    height: 68,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: BrandColors.white,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.72)',
    marginBottom: 4,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  heroTitle: {
    fontFamily: Fonts.bold,
    fontSize: 21,
    color: BrandColors.white,
    letterSpacing: 0.4,
  },
  heroTagline: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.9)',
  },
  trustRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  trustChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.34)',
  },
  trustChipText: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    color: BrandColors.white,
  },
  section: {
    gap: 6,
  },
  groupedCard: {
    backgroundColor: BrandColors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    overflow: 'hidden',
  },
  groupedRowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BrandColors.borderLight,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#E2F3F5',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  stepBadgeText: {
    fontFamily: Fonts.bold,
    fontSize: 12,
    color: BrandColors.primaryDark,
  },
  stepCopy: {
    flex: 1,
    gap: 2,
  },
  stepBody: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: BrandColors.textMuted,
  },
  learnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  sourceCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  countPill: {
    backgroundColor: '#E6F4F7',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 2,
    minWidth: 30,
    alignItems: 'center',
  },
  countPillText: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    color: BrandColors.primaryDark,
  },
  rowIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: BrandColors.lavenderCard,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: BrandColors.text,
  },
  rowSubtitle: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: BrandColors.textMuted,
  },
  rowPressed: {
    opacity: 0.78,
  },
  accordionTitleBlock: {
    flex: 1,
    gap: 2,
  },
  chevron: {
    padding: 2,
  },
  chevronExpanded: {
    transform: [{ rotate: '90deg' }],
  },
  modelToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  modelToggleTitle: {
    flex: 1,
  },
  modelBody: {
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  version: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: BrandColors.textMuted,
    textAlign: 'center',
    marginTop: 4,
  },
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  sheet: {
    backgroundColor: BrandColors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: 18,
    gap: 10,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: BrandColors.border,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sheetHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  sheetTitle: {
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: BrandColors.text,
  },
  sheetClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: BrandColors.lavenderCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetList: {
    paddingBottom: 6,
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
  },
  sourceRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BrandColors.borderLight,
  },
  sourceBadge: {
    minWidth: 34,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: BrandColors.lavenderCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceBadgeText: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    color: BrandColors.primaryDark,
  },
  sourceCopy: {
    flex: 1,
    gap: 2,
  },
  sourceTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    lineHeight: 18,
    color: BrandColors.text,
  },
  sourceMeta: {
    fontFamily: Fonts.regular,
    fontSize: 11.5,
    color: BrandColors.textMuted,
  },
});
