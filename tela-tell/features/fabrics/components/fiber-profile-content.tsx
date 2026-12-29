import { useRef, useState, type FC, type ReactNode } from 'react';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InfoButton } from '@/components/ui/info-button';
import { InfoSheet } from '@/components/ui/info-sheet';

import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Layers,
  Leaf,
  Recycle,
  Search,
  Shirt,
  Sparkles,
  X,
  type IconProps,
} from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow } from '@/constants/shadows';
import { STATUS_COLORS } from '@/constants/status-colors';
import { ALTERNATIVE_OPTIONS, ECO_GUIDE, getReduceSteps } from '@/data/fabrics/eco-guide';
import { FABRIC_REFERENCES } from '@/data/fabrics/fabric-references';
import {
  FIBER_PROFILE_EDUCATION,
  PROFILE_IDENTIFICATION_REMINDER,
  PROFILE_REFERENCE_CAPTION,
} from '@/data/fabrics/fiber-profile-education';
import type { FiberProfile } from '@/data/fabrics/fiber-profiles';
import {
  FABRIC_CATEGORY_COLORS,
  FABRIC_REGISTRY,
  resolveFabricAlias,
  type SupportedFabric,
} from '@/data/fabrics/fabrics';
import {
  FIBER_SHEDDING_INFO,
  getFiberSheddingSheet,
  type FiberSheddingValue,
} from '@/data/fabrics/shedding-why';
import {
  getParentSubtypeSummary,
  type FabricSubtypeItem,
  type SubtypeStatus,
} from '@/features/fabrics/lib/fabric-subtypes';

type FiberProfileContentProps = {
  profile: FiberProfile;
  showHero?: boolean;
  hideIdentityCard?: boolean;
  predicted?: boolean;
  headerContent?: ReactNode | ((openReference: () => void, categoryPill?: ReactNode) => ReactNode);
  onIdentityHiddenChange?: (hidden: boolean) => void;
  onSelectSimilarFabric?: (fabric: SupportedFabric) => void;
  onBack?: () => void;
};

type ProfileTab = 'about' | 'look' | 'care';
const MUTED_TEXT = '#4F6671';
const TOP_BAR_HEIGHT = 52;
const PHOTO_WINDOW_HEIGHT = 228;
const SHEET_OVERLAP = 26;

const PROFILE_TABS: { key: ProfileTab; label: string }[] = [
  { key: 'about', label: 'About' },
  { key: 'look', label: 'Look' },
  { key: 'care', label: 'Care' },
];

const FIBER_SOURCE_SHORT: Record<SupportedFabric, string> = {
  Cotton: 'Cotton plant',
  Wool: 'Sheep fleece',
  Silk: 'Silkworm cocoon',
  Linen: 'Flax stem',
  Polyester: 'Synthetic polymer (PET)',
  Nylon: 'Synthetic polyamide',
  Acrylic: 'Acrylic polymer',
  Spandex: 'Elastic polyurethane',
  Rayon: 'Processed wood pulp',
  Leather: 'Tanned animal hide',
  Suede: 'Buffed split hide',
  Abaca: 'Philippine abaca plant',
};

function capitalizeFirst(value: string): string {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : trimmed;
}

type SubtypeChipTone = {
  bg: string;
  border: string;
  text: string;
};

function subtypeChipTone(status: SubtypeStatus): SubtypeChipTone {
  if (status === 'synthetic') {
    return {
      bg: STATUS_COLORS.alert.tint,
      border: STATUS_COLORS.alert.border,
      text: STATUS_COLORS.alert.accent,
    };
  }
  if (status === 'check_tag') {
    return {
      bg: STATUS_COLORS.caution.tint,
      border: STATUS_COLORS.caution.border,
      text: STATUS_COLORS.caution.accent,
    };
  }
  return {
    bg: STATUS_COLORS.good.tint,
    border: STATUS_COLORS.good.border,
    text: STATUS_COLORS.good.accent,
  };
}

type SubtypeGroup = {
  status: SubtypeStatus;
  label: string;
  dotColor: string;
  chipTone: SubtypeChipTone;
  items: readonly FabricSubtypeItem[];
};

function groupSubtypes(
  items: readonly FabricSubtypeItem[],
  isAnimalHide: boolean,
): SubtypeGroup[] {
  const specs: { status: SubtypeStatus; label: string; dotColor: string }[] = [
    {
      status: 'not_plastic',
      label: isAnimalHide ? 'GENUINE HIDE' : 'NATURAL',
      dotColor: STATUS_COLORS.good.accent,
    },
    {
      status: 'check_tag',
      label: 'CAN BE SYNTHETIC LOOK-ALIKE',
      dotColor: STATUS_COLORS.caution.accent,
    },
    {
      status: 'synthetic',
      label: 'SYNTHETIC',
      dotColor: STATUS_COLORS.alert.accent,
    },
  ];
  return specs
    .map((spec) => ({
      ...spec,
      chipTone: subtypeChipTone(spec.status),
      items: items.filter((item) => item.status === spec.status),
    }))
    .filter((group) => group.items.length > 0);
}

function sheddingPillStyle(value: FiberSheddingValue) {
  if (value === 'High') {
    return { bg: STATUS_COLORS.alert.pill, text: STATUS_COLORS.alert.accent };
  }
  if (value === 'Moderate') {
    return { bg: STATUS_COLORS.caution.pill, text: STATUS_COLORS.caution.accent };
  }
  return { bg: BrandColors.inputBackground, text: MUTED_TEXT };
}

function ProfileTabs({
  active,
  onSelect,
}: {
  active: ProfileTab;
  onSelect: (tab: ProfileTab) => void;
}) {
  return (
    <View style={styles.tabTrack}>
      {PROFILE_TABS.map((tab) => {
        const isActive = tab.key === active;

        return (
          <Pressable
            key={tab.key}
            onPress={() => onSelect(tab.key)}
            style={({ pressed }) => [
              styles.tabSegment,
              isActive && styles.tabSegmentActive,
              pressed && !isActive && styles.tabSegmentPressed,
            ]}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}>
            <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function SectionLabel({ children }: { children: string }) {
  return <Text accessibilityRole="header" style={styles.sectionLabel}>{children}</Text>;
}

function CardHeading({ children }: { children: string }) {
  return <Text accessibilityRole="header" style={styles.cardHeading}>{children}</Text>;
}

function IconBlock({
  icon: Icon,
  title,
  iconBg,
  iconColor,
  children,
  onInfoPress,
  infoAccessibilityLabel,
}: {
  icon: FC<IconProps>;
  title: string;
  iconBg?: string;
  iconColor?: string;
  children: ReactNode;
  onInfoPress?: () => void;
  infoAccessibilityLabel?: string;
}) {
  return (
    <View style={styles.iconBlock}>
      <View style={[styles.iconTile, iconBg ? { backgroundColor: iconBg } : null]}>
        <Icon size={16} color={iconColor ?? BrandColors.primaryDark} strokeWidth={2.25} />
      </View>
      <View style={styles.iconBlockBody}>
        <View style={styles.iconBlockTitleRow}>
          <CardHeading>{title}</CardHeading>
          {onInfoPress ? (
            <InfoButton onPress={onInfoPress} accessibilityLabel={infoAccessibilityLabel ?? title} />
          ) : null}
        </View>
        {children}
      </View>
    </View>
  );
}

const NON_LAUNDRY_MATERIALS = new Set<SupportedFabric>(['Leather', 'Suede', 'Abaca']);

const REDUNDANT_CARE_STEP_PATTERN =
  /^(?:use the care label|follow care label|follow delicate-care instructions|use a suede brush)$/i;

function getProfileReduceSteps(fabric: SupportedFabric, isSynthetic: boolean): string[] {
  const guide = ECO_GUIDE[fabric];
  const steps = NON_LAUNDRY_MATERIALS.has(fabric)
    ? guide.reduceShedding
        .split(';')
        .map((part) => part.trim().replace(/\.$/, ''))
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    : getReduceSteps(guide, isSynthetic);
  return steps.filter((step) => !REDUNDANT_CARE_STEP_PATTERN.test(step.trim()));
}

export function FiberProfileContent({
  profile,
  showHero = true,
  hideIdentityCard = false,
  headerContent,
  onIdentityHiddenChange,
  onSelectSimilarFabric,
  onBack,
}: FiberProfileContentProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('about');
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [limitsOpen, setLimitsOpen] = useState(false);
  const [sheddingOpen, setSheddingOpen] = useState(false);
  const [subtypesInfoOpen, setSubtypesInfoOpen] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(new Animated.Value(0)).current;
  const scrollOffset = useRef(0);
  const identityBottom = useRef(0);
  const identityHidden = useRef<boolean | null>(null);
  const insets = useSafeAreaInsets();
  const content = FIBER_PROFILE_EDUCATION[profile.fabric];
  const reference = FABRIC_REFERENCES[profile.fabric];
  const category = FABRIC_REGISTRY.find((item) => item.name === profile.fabric)?.category;
  const categoryStyle = category ? FABRIC_CATEGORY_COLORS[category] : null;
  const sheddingInfo = FIBER_SHEDDING_INFO[profile.fabric];
  const sheddingTone = sheddingPillStyle(sheddingInfo.value);
  const alternatives = ALTERNATIVE_OPTIONS[profile.fabric] ?? [];
  const isSynthetic = category === 'Synthetic';
  const reduceSteps = getProfileReduceSteps(profile.fabric, isSynthetic);
  const reuseTip = ECO_GUIDE[profile.fabric].reuse;
  const sourceShort = FIBER_SOURCE_SHORT[profile.fabric];
  const subtypeSummary = getParentSubtypeSummary(profile.fabric);
  const subtypeGroups = subtypeSummary.hasMixedOrCaveat
    ? groupSubtypes(subtypeSummary.items, category === 'Animal material')
    : [];
  const subtypeNotes = subtypeSummary.items.filter(
    (item): item is FabricSubtypeItem & { note: string } => Boolean(item.note),
  );

  const hasParallaxBar = showHero && Boolean(onBack);
  const topBarTotalHeight = hasParallaxBar ? insets.top + TOP_BAR_HEIGHT : 0;
  const parallaxBgHeight = topBarTotalHeight + PHOTO_WINDOW_HEIGHT + SHEET_OVERLAP;

  const parallaxTranslateY = scrollY.interpolate({
    inputRange: [-120, 0, PHOTO_WINDOW_HEIGHT],
    outputRange: [0, 0, -PHOTO_WINDOW_HEIGHT * 0.45],
    extrapolate: 'clamp',
  });
  const parallaxScale = scrollY.interpolate({
    inputRange: [-120, 0],
    outputRange: [1.18, 1],
    extrapolateRight: 'clamp',
  });
  const photoDimOpacity = scrollY.interpolate({
    inputRange: [0, PHOTO_WINDOW_HEIGHT * 0.85],
    outputRange: [0, 0.42],
    extrapolate: 'clamp',
  });
  const topBarBgOpacity = scrollY.interpolate({
    inputRange: [PHOTO_WINDOW_HEIGHT - 14, PHOTO_WINDOW_HEIGHT + 10],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const photoBtnOpacity = scrollY.interpolate({
    inputRange: [PHOTO_WINDOW_HEIGHT - 14, PHOTO_WINDOW_HEIGHT + 10],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const topBarTitleOpacity = scrollY.interpolate({
    inputRange: [PHOTO_WINDOW_HEIGHT + 4, PHOTO_WINDOW_HEIGHT + 36],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  function reportIdentityVisibility(offset: number) {
    const hidden = identityBottom.current > 0 && offset >= identityBottom.current;
    if (hidden !== identityHidden.current) {
      identityHidden.current = hidden;
      onIdentityHiddenChange?.(hidden);
    }
  }

  function selectTab(tab: ProfileTab) {
    if (tab === activeTab) return;
    setActiveTab(tab);
    scrollRef.current?.scrollTo({ y: Math.min(scrollOffset.current, identityBottom.current), animated: false });
  }

  const similarLabels = content.look.similarAppearances.text
    .replace(/\.$/, '')
    .split(/,\s*(?:and\s+)?|\s+and\s+/)
    .map(capitalizeFirst);
  const careRows = content.care.flatMap(({ text }) => text.split('. ').map((sentence, index, sentences) =>
    index < sentences.length - 1 ? `${sentence}.` : sentence));

  const categoryPill = categoryStyle ? (
    <View
      style={[
        styles.categoryPill,
        {
          backgroundColor: categoryStyle.background,
          borderColor: categoryStyle.border,
        },
      ]}>
      <Text style={[styles.categoryText, { color: categoryStyle.text }]}>{content.classification.text}</Text>
    </View>
  ) : (
    <Text style={styles.fiberType}>{content.classification.text}</Text>
  );

  return (
    <View style={styles.root}>
      {/* Background edge-to-edge parallax swatch photo */}
      {showHero ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.parallaxBackdrop,
            {
              height: parallaxBgHeight,
              transform: [{ translateY: parallaxTranslateY }, { scale: parallaxScale }],
            },
          ]}>
          <Image source={reference.image} style={styles.parallaxImage} contentFit="cover" accessible={false} />
          <LinearGradient
            colors={['rgba(15, 23, 30, 0.42)', 'transparent', 'rgba(15, 23, 30, 0.46)']}
            locations={[0, 0.42, 1]}
            style={StyleSheet.absoluteFillObject}
          />
          <Animated.View
            style={[
              StyleSheet.absoluteFillObject,
              styles.parallaxDimmer,
              { opacity: photoDimOpacity },
            ]}
          />
        </Animated.View>
      ) : null}

      {/* Floating top navigation bar (transparent over photo → fades to solid white on scroll) */}
      {hasParallaxBar ? (
        <View style={[styles.topBar, { paddingTop: insets.top, height: topBarTotalHeight }]}>
          <Animated.View
            pointerEvents="none"
            style={[styles.topBarSolidBg, { opacity: topBarBgOpacity }]}
          />
          <Pressable
            style={({ pressed }) => [styles.topBarBtnSlot, pressed && styles.pressed]}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Go back">
            <Animated.View style={[styles.topBarCircleOverlay, { opacity: photoBtnOpacity }]}>
              <ChevronLeft size={22} color={BrandColors.white} strokeWidth={2.4} />
            </Animated.View>
            <Animated.View style={[styles.topBarPlainOverlay, { opacity: topBarBgOpacity }]}>
              <ChevronLeft size={24} color={BrandColors.primaryDark} strokeWidth={2.4} />
            </Animated.View>
          </Pressable>

          <Animated.Text
            style={[styles.topBarTitle, { opacity: topBarTitleOpacity }]}
            numberOfLines={1}>
            {content.displayName}
          </Animated.Text>

          <Pressable
            style={({ pressed }) => [styles.topBarBtnSlot, pressed && styles.pressed]}
            onPress={() => setReferenceOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Enlarge ${content.displayName} reference image`}>
            <Animated.View style={[styles.topBarCircleOverlay, { opacity: photoBtnOpacity }]}>
              <Search size={17} color={BrandColors.white} strokeWidth={2.35} />
            </Animated.View>
            <Animated.View style={[styles.topBarPlainOverlay, { opacity: topBarBgOpacity }]}>
              <Search size={19} color={BrandColors.primaryDark} strokeWidth={2.35} />
            </Animated.View>
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        testID="fiber-profile-scroll"
        stickyHeaderIndices={[1]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(event) => {
          const y = event.nativeEvent.contentOffset.y;
          scrollY.setValue(y);
          scrollOffset.current = y;
          reportIdentityVisibility(y);
        }}>
        <View
          style={showHero ? styles.parallaxIdentity : styles.profileHeader}
          testID="fiber-profile-identity"
          onLayout={(event) => {
            const { y, height } = event.nativeEvent.layout;
            identityBottom.current = y + height;
            reportIdentityVisibility(scrollOffset.current);
          }}>
          {typeof headerContent === 'function'
            ? headerContent(() => setReferenceOpen(true), categoryPill)
            : headerContent}

          {showHero ? (
            <>
              {/* Tappable window revealing the parallax photo behind it */}
              <Pressable
                style={styles.photoWindow}
                onPress={() => setReferenceOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={
                  hasParallaxBar
                    ? `View full ${content.displayName} swatch`
                    : `Enlarge ${content.displayName} reference image`
                }>
                {!hasParallaxBar ? (
                  <View style={styles.inlineZoomBtn}>
                    <Search size={15} color={BrandColors.white} strokeWidth={2.35} />
                  </View>
                ) : null}
              </Pressable>

              {/* Rising white rounded sheet top */}
              <View style={styles.sheetTop}>
                <View style={styles.sheetHandle} />
                <View style={styles.identityRow}>
                  <Text style={styles.fabricName}>{content.displayName}</Text>
                  {categoryPill}
                </View>
              </View>
            </>
          ) : hideIdentityCard ? null : (
            <View style={[styles.compactHeroCard, faintCardShadow()]}>
              <View style={styles.identityRow}>
                <Text style={styles.fabricName}>{content.displayName}</Text>
                {categoryPill}
              </View>
            </View>
          )}
        </View>

        <View style={styles.tabsSurface}>
          <ProfileTabs active={activeTab} onSelect={selectTab} />
        </View>

        <View
          style={[
            styles.tabBody,
            { paddingBottom: Math.max(insets.bottom + 24, 36) },
          ]}>
          {activeTab === 'about' ? (
            <>
              {/* At-a-glance backed strip */}
              <View style={styles.glanceRow}>
                <View style={[styles.glanceTile, faintCardShadow()]}>
                  <View style={styles.glanceTop}>
                    <View
                      style={[
                        styles.smallIconTile,
                        { backgroundColor: isSynthetic ? '#E2F3F5' : '#E6F6EE' },
                      ]}>
                      {isSynthetic ? (
                        <Layers size={14} color={BrandColors.primaryDark} strokeWidth={2.25} />
                      ) : (
                        <Leaf size={14} color={STATUS_COLORS.good.accent} strokeWidth={2.25} />
                      )}
                    </View>
                    <Text style={styles.glanceLabel}>Source</Text>
                  </View>
                  <Text style={styles.glanceValue} numberOfLines={2}>
                    {sourceShort}
                  </Text>
                </View>

                <Pressable
                  style={({ pressed }) => [styles.glanceTile, faintCardShadow(), pressed && styles.pressed]}
                  onPress={() => setSheddingOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel={`Fiber shedding: ${sheddingInfo.value}. Tap for study details.`}>
                  <View style={styles.glanceTop}>
                    <View style={[styles.smallIconTile, { backgroundColor: '#E2F3F5' }]}>
                      <Droplets size={14} color={BrandColors.primaryDark} strokeWidth={2.25} />
                    </View>
                    <Text style={styles.glanceLabel}>Shedding</Text>
                    <ChevronRight size={13} color={BrandColors.textMuted} strokeWidth={2.25} />
                  </View>
                  <View style={[styles.sheddingPill, { backgroundColor: sheddingTone.bg }]}>
                    <Text style={[styles.sheddingPillText, { color: sheddingTone.text }]}>
                      {sheddingInfo.value}
                    </Text>
                  </View>
                </Pressable>
              </View>

              {/* What it is */}
              <View style={[styles.textCard, faintCardShadow()]}>
                <IconBlock
                  icon={Layers}
                  title="What it is"
                  iconBg="#E2F3F5"
                  iconColor={BrandColors.primaryDark}>
                  <Text style={styles.description}>{content.about.description.text}</Text>
                </IconBlock>
              </View>

              {/* Active scanner fabric types (synced from model taxonomy & caveats) */}
              {subtypeSummary.items.length > 0 ? (
                <View style={[styles.textCard, faintCardShadow()]}>
                  <View style={styles.subtypesHeader}>
                    <View style={[styles.iconTile, { backgroundColor: '#EEF2FF' }]}>
                      <Camera size={16} color="#4F46E5" strokeWidth={2.25} />
                    </View>
                    <View style={styles.subtypesHeaderCopy}>
                      <View style={styles.subtypesTitleRow}>
                        <CardHeading>Types this app scans</CardHeading>
                        <View style={styles.subtypeCountPill}>
                          <Text style={styles.subtypeCountText}>{subtypeSummary.items.length}</Text>
                        </View>
                      </View>
                    </View>
                    {subtypeNotes.length > 0 ? (
                      <InfoButton
                        onPress={() => setSubtypesInfoOpen(true)}
                        accessibilityLabel="About scanned types"
                      />
                    ) : null}
                  </View>

                  {subtypeSummary.hasMixedOrCaveat ? (
                    <View style={styles.subtypeGroups}>
                      {subtypeGroups.map((group) => (
                        <View key={group.status} style={styles.subtypeGroup}>
                          <View style={styles.subtypeGroupHeader}>
                            <View style={[styles.subtypeDot, { backgroundColor: group.dotColor }]} />
                            <Text style={styles.subtypeGroupLabel}>{group.label}</Text>
                          </View>
                          <View style={styles.chipWrap}>
                            {group.items.map((item) => (
                              <View
                                key={item.id}
                                style={[
                                  styles.altChip,
                                  {
                                    backgroundColor: group.chipTone.bg,
                                    borderColor: group.chipTone.border,
                                  },
                                ]}>
                                <Text style={[styles.altChipText, { color: group.chipTone.text }]}>
                                  {item.name}
                                </Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <View style={styles.chipWrap}>
                      {subtypeSummary.items.map((item) => {
                        const chipTone = subtypeChipTone(item.status);
                        return (
                          <View
                            key={item.id}
                            style={[
                              styles.altChip,
                              {
                                backgroundColor: chipTone.bg,
                                borderColor: chipTone.border,
                              },
                            ]}>
                            <Text style={[styles.altChipText, { color: chipTone.text }]}>
                              {item.name}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              ) : null}

              {/* Backed key properties */}
              <View style={[styles.textCard, faintCardShadow()]}>
                <IconBlock
                  icon={Sparkles}
                  title="Key properties"
                  iconBg="#F3E8FF"
                  iconColor="#7C3AED">
                  <View style={styles.propertyList}>
                    {content.about.properties.map((property, index) => (
                      <View
                        key={property.text}
                        style={[styles.propertyRow, index > 0 && styles.propertyRowDivider]}>
                        <View style={styles.propertyCheck}>
                          <Check size={12} color={BrandColors.primaryDark} strokeWidth={2.5} />
                        </View>
                        <Text style={styles.propertyText}>{property.text}</Text>
                      </View>
                    ))}
                  </View>
                </IconBlock>
              </View>

              {/* Backed alternative options */}
              {alternatives.length > 0 ? (
                <View style={[styles.textCard, faintCardShadow()]}>
                  <IconBlock
                    icon={Recycle}
                    title="Alternative options"
                    iconBg="#E6F6EE"
                    iconColor="#15803D">
                    <View style={styles.chipWrap}>
                      {alternatives.map((option) => (
                        <View key={option} style={styles.altChip}>
                          <Text style={styles.altChipText}>{option}</Text>
                        </View>
                      ))}
                    </View>
                  </IconBlock>
                </View>
              ) : null}
            </>
          ) : null}

          {activeTab === 'look' ? (
            <>
              <View style={[styles.textCard, faintCardShadow()]}>
                <IconBlock
                  icon={Camera}
                  title="In photos"
                  iconBg="#E2F3F5"
                  iconColor={BrandColors.primaryDark}
                  onInfoPress={() => setLimitsOpen(true)}
                  infoAccessibilityLabel="Identification limits">
                  <Text style={styles.description}>{content.look.photos.text}</Text>
                </IconBlock>
                <View style={styles.divider} />
                <IconBlock
                  icon={Shirt}
                  title="When handled"
                  iconBg="#FEF1D7"
                  iconColor="#B45309">
                  <Text style={styles.description}>{content.look.handling.text}</Text>
                </IconBlock>
              </View>
              <View style={styles.section}>
                <SectionLabel>Similar appearances</SectionLabel>
                <View style={styles.chipWrap} accessible accessibilityLabel={content.look.similarAppearances.text}>
                  {similarLabels.map((label) => {
                    const resolved = resolveFabricAlias(label);
                    const canNavigate = Boolean(
                      onSelectSimilarFabric && resolved && resolved !== profile.fabric,
                    );
                    if (canNavigate && resolved) {
                      return (
                        <Pressable
                          key={label}
                          style={({ pressed }) => [
                            styles.comparisonChipLinked,
                            pressed && styles.pressed,
                          ]}
                          onPress={() => onSelectSimilarFabric?.(resolved)}
                          accessibilityRole="button"
                          accessibilityLabel={`View ${resolved} profile`}>
                          <Text style={styles.comparisonTextLinked}>{label}</Text>
                          <ChevronRight size={13} color={BrandColors.primaryDark} strokeWidth={2.25} />
                        </Pressable>
                      );
                    }
                    return (
                      <View key={label} style={styles.comparisonChip}>
                        <Text style={styles.comparisonText}>{label}</Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            </>
          ) : null}

          {activeTab === 'care' ? (
            <>
              <View style={[styles.textCard, faintCardShadow()]}>
                <View style={styles.careCardHeader}>
                  <View style={[styles.iconTile, { backgroundColor: '#FEF1D7' }]}>
                    <Shirt size={16} color="#B45309" strokeWidth={2.25} />
                  </View>
                  <CardHeading>Care tips</CardHeading>
                </View>
                <View style={styles.careList}>
                  {careRows.map((text, index) => (
                    <View
                      key={text}
                      style={[styles.stepRow, index > 0 && styles.stepRowDivider]}>
                      <View style={styles.propertyCheck}>
                        <Check size={12} color={BrandColors.primaryDark} strokeWidth={2.5} />
                      </View>
                      <Text style={styles.listText}>{text}</Text>
                    </View>
                  ))}
                </View>
              </View>

              {reduceSteps.length > 0 ? (
                <View style={[styles.textCard, faintCardShadow()]}>
                  <View style={styles.careCardHeader}>
                    <View style={[styles.iconTile, { backgroundColor: '#E2F3F5' }]}>
                      <Droplets size={16} color={BrandColors.primaryDark} strokeWidth={2.25} />
                    </View>
                    <CardHeading>Reduce fiber shedding</CardHeading>
                  </View>
                  <View style={styles.careList}>
                    {reduceSteps.map((tip, index) => (
                      <View
                        key={tip}
                        style={[styles.stepRow, index > 0 && styles.stepRowDivider]}>
                        <View style={styles.stepBadge}>
                          <Text style={styles.stepBadgeText}>{index + 1}</Text>
                        </View>
                        <Text style={styles.listText}>{tip}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              <View style={[styles.textCard, faintCardShadow()]}>
                <IconBlock
                  icon={Recycle}
                  title="Reuse & extend life"
                  iconBg="#E6F6EE"
                  iconColor="#15803D">
                  <Text style={styles.description}>{reuseTip}</Text>
                </IconBlock>
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>

      <Modal
        visible={referenceOpen}
        animationType="fade"
        onRequestClose={() => setReferenceOpen(false)}
        accessibilityViewIsModal>
        <View style={[styles.imageViewer, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20 }]}>
          <View style={styles.viewerHeader}>
            <Text style={styles.viewerTitle}>{content.displayName} reference</Text>
            <Pressable
              style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
              onPress={() => setReferenceOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Close reference image">
              <X size={24} color={BrandColors.text} strokeWidth={2.25} />
            </Pressable>
          </View>
          <Image
            source={reference.image}
            style={styles.viewerImage}
            contentFit="contain"
            accessibilityLabel={`${content.displayName} example reference swatch`}
          />
          <Text style={styles.caption}>{PROFILE_REFERENCE_CAPTION}</Text>
        </View>
      </Modal>

      <InfoSheet
        visible={limitsOpen}
        title="Identification limits"
        message={`${content.look.limitations.text}\n\n${PROFILE_IDENTIFICATION_REMINDER.text}`}
        onClose={() => setLimitsOpen(false)}
      />

      <InfoSheet
        visible={sheddingOpen}
        title={`${content.displayName} shedding`}
        icon={Droplets}
        sections={getFiberSheddingSheet(profile.fabric)}
        onClose={() => setSheddingOpen(false)}
      />

      {subtypeNotes.length > 0 ? (
        <InfoSheet
          visible={subtypesInfoOpen}
          title="About scanned types"
          icon={Camera}
          sections={subtypeNotes.map((item) => ({
            heading: item.name,
            body: item.note,
          }))}
          onClose={() => setSubtypesInfoOpen(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BrandColors.white,
  },
  parallaxBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
    backgroundColor: BrandColors.inputBackground,
  },
  parallaxImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  parallaxDimmer: {
    backgroundColor: '#0F171E',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    zIndex: 10,
  },
  topBarSolidBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: BrandColors.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BrandColors.borderLight,
  },
  topBarBtnSlot: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarCircleOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 18,
    backgroundColor: 'rgba(15, 23, 30, 0.44)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarPlainOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: BrandColors.primaryDark,
    marginHorizontal: 10,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  parallaxIdentity: {
    backgroundColor: 'transparent',
  },
  photoWindow: {
    height: PHOTO_WINDOW_HEIGHT,
    justifyContent: 'flex-end',
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  inlineZoomBtn: {
    position: 'absolute',
    top: 12,
    right: 14,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(15, 23, 30, 0.46)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTop: {
    backgroundColor: BrandColors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 6,
    gap: 10,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: BrandColors.border,
  },
  profileHeader: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    gap: 14,
  },
  compactHeroCard: {
    backgroundColor: BrandColors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    padding: 16,
    gap: 8,
  },
  identityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  fabricName: {
    fontFamily: Fonts.bold,
    fontSize: 24,
    color: BrandColors.text,
    letterSpacing: -0.3,
  },
  caption: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 18,
    color: MUTED_TEXT,
  },
  fiberType: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: MUTED_TEXT,
  },
  categoryPill: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
  },
  categoryText: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 0.3,
  },
  description: {
    fontFamily: Fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: BrandColors.text,
  },
  tabsSurface: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    backgroundColor: BrandColors.white,
    zIndex: 1,
  },
  tabTrack: {
    flexDirection: 'row',
    backgroundColor: '#F3F7F9',
    borderRadius: 12,
    padding: 3,
    gap: 3,
  },
  tabSegment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    minHeight: 44,
    borderRadius: 9,
  },
  tabSegmentActive: {
    backgroundColor: '#E6F4F7',
    borderWidth: 1,
    borderColor: '#C9E5EA',
  },
  tabSegmentPressed: {
    opacity: 0.7,
  },
  tabLabel: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: MUTED_TEXT,
  },
  tabLabelActive: {
    fontFamily: Fonts.semiBold,
    color: BrandColors.primaryDark,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 11.5,
    lineHeight: 16,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: BrandColors.textMuted,
    paddingHorizontal: 2,
  },
  cardHeading: {
    fontFamily: Fonts.semiBold,
    fontSize: 13.5,
    lineHeight: 19,
    color: BrandColors.text,
  },
  tabBody: {
    flexGrow: 1,
    backgroundColor: BrandColors.white,
    paddingHorizontal: 16,
    gap: 14,
  },
  glanceRow: {
    flexDirection: 'row',
    gap: 10,
  },
  glanceTile: {
    flex: 1,
    backgroundColor: BrandColors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    padding: 13,
    gap: 8,
  },
  glanceTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  smallIconTile: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: BrandColors.inputBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glanceLabel: {
    flex: 1,
    fontFamily: Fonts.semiBold,
    fontSize: 11.5,
    color: MUTED_TEXT,
  },
  glanceValue: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    lineHeight: 18,
    color: BrandColors.text,
  },
  sheddingPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  sheddingPillText: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
  },
  textCard: {
    backgroundColor: BrandColors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    gap: 14,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: BrandColors.border,
  },
  propertyList: {
    gap: 10,
    marginTop: 2,
  },
  propertyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  propertyRowDivider: {
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BrandColors.borderLight,
  },
  propertyCheck: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: BrandColors.inputBackground,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  propertyText: {
    flex: 1,
    fontFamily: Fonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: BrandColors.text,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  altChip: {
    backgroundColor: BrandColors.white,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BrandColors.border,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  altChipText: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: BrandColors.text,
  },
  subtypesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  subtypesHeaderCopy: {
    flex: 1,
  },
  subtypesTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  subtypeCountPill: {
    backgroundColor: BrandColors.inputBackground,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  subtypeCountText: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    color: BrandColors.primaryDark,
  },
  subtypeGroups: {
    gap: 14,
  },
  subtypeGroup: {
    gap: 8,
  },
  subtypeGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subtypeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  subtypeGroupLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    color: MUTED_TEXT,
  },
  comparisonChip: {
    maxWidth: '100%',
    backgroundColor: BrandColors.inputBackground,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  comparisonChipLinked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
    backgroundColor: BrandColors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BrandColors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  comparisonText: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    lineHeight: 19,
    color: MUTED_TEXT,
  },
  comparisonTextLinked: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    lineHeight: 19,
    color: BrandColors.primaryDark,
  },
  iconBlock: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconTile: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandColors.inputBackground,
  },
  iconBlockBody: {
    flex: 1,
    gap: 6,
  },
  iconBlockTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  careCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  careList: {
    gap: 11,
  },
  listText: {
    flex: 1,
    fontFamily: Fonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: BrandColors.text,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  stepRowDivider: {
    paddingTop: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BrandColors.borderLight,
  },
  stepBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandColors.inputBackground,
    marginTop: 1,
    flexShrink: 0,
  },
  stepBadgeText: {
    fontFamily: Fonts.semiBold,
    fontSize: 11.5,
    color: BrandColors.primaryDark,
  },
  pressed: {
    opacity: 0.7,
  },
  imageViewer: {
    flex: 1,
    backgroundColor: BrandColors.white,
    paddingHorizontal: 20,
    gap: 16,
  },
  viewerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  viewerTitle: {
    flex: 1,
    fontFamily: Fonts.semiBold,
    fontSize: 18,
    color: BrandColors.text,
  },
  closeButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: BrandColors.inputBackground,
  },
  viewerImage: {
    flex: 1,
    width: '100%',
    minHeight: 0,
  },
});
