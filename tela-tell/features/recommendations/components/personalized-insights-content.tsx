import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, type Href } from 'expo-router';
import type { FC, ReactNode } from 'react';
import { useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  ChevronRight,
  CircleCheck,
  CircleX,
  Heart,
  Info,
  Sparkles,
  type IconProps,
} from '@/components/ui/lucide-icons';
import { Calendar } from 'lucide-react-native';
import { InfoButton } from '@/components/ui/info-button';
import { InfoSheet } from '@/components/ui/info-sheet';
import { DRESSING_CONTEXT_ICONS } from '@/features/profile/dressing-context-icons';
import { AllergyAlertCard } from '@/features/results/components/allergy-alert-card';
import {
  getInsightsSetupItems,
  getPreferenceMatch,
  type InsightsSetupItem,
  type PreferenceMatchResult,
} from '@/features/recommendations/lib/personalized-insights';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow } from '@/constants/shadows';
import { STATUS_COLORS } from '@/constants/status-colors';
import { SUPPORTED_FABRICS, type SupportedFabric } from '@/data/fabrics/fabrics';
import { getAllergyAlert } from '@/data/fabrics/fabric-allergies';
import {
  getDressingContextFits,
  type DressingContextFit,
  type DressingContextFitStatus,
} from '@/data/preferences/dressing-context-fit';
import { WEATHER_CONTEXT_OPTIONS } from '@/data/preferences/occasion-weather';
import type { FabricComposition } from '@/data/scans/mock-data';
import {
  getUserPreferencesSnapshot,
  subscribeUserPreferences,
} from '@/features/profile/lib/user-preferences';

type PersonalizedInsightsContentProps = {
  dominantFabric: string;
  detectedCompositions?: FabricComposition[];
};

const STATUS_STYLES: Record<
  DressingContextFitStatus,
  { label: string; text: string; background: string }
> = {
  great: { label: 'Great', text: STATUS_COLORS.good.accent, background: STATUS_COLORS.good.pill },
  okay: { label: 'Okay', text: BrandColors.primaryDark, background: BrandColors.inputBackground },
  poor: { label: 'Less ideal', text: STATUS_COLORS.caution.accent, background: STATUS_COLORS.caution.pill },
};

const STATUS_ICON: Record<DressingContextFitStatus, { icon: FC<IconProps> }> = {
  great: { icon: CircleCheck },
  okay: { icon: Info },
  poor: { icon: CircleX },
};

const TOP_GREAT_PATTERN = /, the top-predicted fiber, is a strong match\.$/;
const TOP_POOR_PREFIX_PATTERN = /^.+?, the top-predicted fiber, is less ideal here\.\s*/;

function formatFitSummary(fit: DressingContextFit): string | null {
  if (fit.status === 'great' && TOP_GREAT_PATTERN.test(fit.summary)) {
    return null;
  }
  if (fit.status === 'poor' && TOP_POOR_PREFIX_PATTERN.test(fit.summary)) {
    return fit.summary.replace(TOP_POOR_PREFIX_PATTERN, '').trim();
  }
  return fit.summary;
}

function resolveSupportedFabricName(name: string): SupportedFabric | null {
  const needle = name.trim().toLowerCase();
  return SUPPORTED_FABRICS.find((item) => item.toLowerCase() === needle) ?? null;
}

function SectionBlock({
  title,
  children,
  onInfoPress,
}: {
  title: string;
  children: ReactNode;
  onInfoPress?: () => void;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionLabel}>{title}</Text>
        {onInfoPress ? (
          <InfoButton onPress={onInfoPress} accessibilityLabel={`About ${title.toLowerCase()}`} />
        ) : null}
      </View>
      {children}
    </View>
  );
}

function SetupChecklist({ items }: { items: InsightsSetupItem[] }) {
  const router = useRouter();
  if (items.length === 0) {
    return null;
  }

  return (
    <View style={styles.setupBlock}>
      <Text style={styles.setupHint}>Finish setup for fuller insights</Text>
      <View style={styles.setupRow}>
        {items.map((item) => (
          <Pressable
            key={item.key}
            style={({ pressed }) => [styles.setupChip, pressed && styles.pressed]}
            onPress={() => router.push(item.href)}
            accessibilityRole="button"
            accessibilityLabel={`Set up ${item.label}`}>
            <Text style={styles.setupChipText}>{item.label}</Text>
            <ChevronRight size={12} color={BrandColors.primaryDark} strokeWidth={2.5} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function ContextFitRow({
  fit,
  isLast,
  groupKey,
}: {
  fit: DressingContextFit;
  isLast: boolean;
  groupKey: 'weather' | 'occasion';
}) {
  const router = useRouter();
  const Icon = DRESSING_CONTEXT_ICONS[fit.context] ?? Calendar;
  const statusCfg = STATUS_STYLES[fit.status];
  const StatusIcon = STATUS_ICON[fit.status].icon;
  const summary = formatFitSummary(fit);
  const showAlternatives = fit.status !== 'great' && fit.alternatives.length > 0;
  const alternatives = showAlternatives ? fit.alternatives.slice(0, 3) : [];
  const altReason = showAlternatives ? fit.alternatives[0]?.reason : null;
  const isCompactRow = !summary && alternatives.length === 0;
  const iconBg = groupKey === 'weather' ? '#FEF3C7' : '#F3E8FF';
  const iconColor = groupKey === 'weather' ? '#D97706' : '#7C3AED';

  return (
    <View
      style={[
        styles.fitRow,
        isCompactRow && styles.fitRowCompact,
        !isLast && styles.fitRowBorder,
      ]}>
      <View style={[styles.fitIconWrap, { backgroundColor: iconBg }]}>
        <Icon size={15} color={iconColor} strokeWidth={2.15} />
      </View>

      <View style={styles.fitBody}>
        <View style={styles.fitHeaderRow}>
          <Text style={styles.fitLabel}>{fit.label}</Text>
          <View style={[styles.statusBadge, { backgroundColor: statusCfg.background }]}>
            <StatusIcon size={11} color={statusCfg.text} strokeWidth={2.5} />
            <Text style={[styles.statusBadgeText, { color: statusCfg.text }]}>
              {statusCfg.label}
            </Text>
          </View>
        </View>

        {summary ? <Text style={styles.fitSummary}>{summary}</Text> : null}

        {alternatives.length > 0 ? (
          <View style={styles.altBlock}>
            <Text style={styles.altHeading}>Try instead</Text>
            <View style={styles.altChips}>
              {alternatives.map((alt) => {
                const target = resolveSupportedFabricName(alt.fabric);
                if (target) {
                  return (
                    <Pressable
                      key={alt.fabric}
                      style={({ pressed }) => [styles.altChip, pressed && styles.pressed]}
                      onPress={() => router.push(`/(tabs)/fabrics/${target.toLowerCase()}` as Href)}
                      accessibilityRole="button"
                      accessibilityLabel={`View ${target} fiber profile`}>
                      <Text style={styles.altChipText}>{alt.fabric}</Text>
                      <ChevronRight size={11} color={BrandColors.textMuted} strokeWidth={2.4} />
                    </Pressable>
                  );
                }
                return (
                  <View key={alt.fabric} style={styles.altChip}>
                    <Text style={styles.altChipText}>{alt.fabric}</Text>
                  </View>
                );
              })}
            </View>
            {altReason ? <Text style={styles.altReason}>{altReason}</Text> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function ContextFitGroups({ fits }: { fits: DressingContextFit[] }) {
  const weatherIds = new Set(WEATHER_CONTEXT_OPTIONS.map((item) => item.id));
  const weatherFits = fits.filter((fit) => weatherIds.has(fit.context));
  const occasionFits = fits.filter((fit) => !weatherIds.has(fit.context));

  const groups: { key: 'weather' | 'occasion'; title: string; items: DressingContextFit[] }[] = [
    { key: 'weather' as const, title: 'Weather', items: weatherFits },
    { key: 'occasion' as const, title: 'Occasion', items: occasionFits },
  ].filter((group) => group.items.length > 0);

  return (
    <View style={styles.fitGroups}>
      {groups.map((group) => (
        <View key={group.key} style={styles.fitGroup}>
          {groups.length > 1 ? <Text style={styles.fitGroupLabel}>{group.title}</Text> : null}
          <View style={[styles.fitCard, faintCardShadow()]}>
            {group.items.map((fit, index) => (
              <ContextFitRow
                key={fit.context}
                fit={fit}
                groupKey={group.key}
                isLast={index === group.items.length - 1}
              />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function ProfileSummaryStrip({ match }: { match: PreferenceMatchResult }) {
  const hasMatch = match.matched.length > 0;
  const prefSub = hasMatch
    ? match.matched.map((item) => item.fabric).join(', ')
    : match.unmatchedPreferred.slice(0, 2).join(', ');

  return (
    <View style={styles.summaryRow}>
      <LinearGradient
        colors={['#E8F6EE', '#F9FDFA']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.summaryTile, styles.summaryTileGood, faintCardShadow()]}>
        <View style={[styles.summaryIcon, { backgroundColor: '#DCF2E4' }]}>
          <CircleCheck size={15} color={STATUS_COLORS.good.accent} strokeWidth={2.25} />
        </View>
        <Text style={styles.summaryKicker}>SENSITIVITIES</Text>
        <Text style={styles.summaryValue}>No match</Text>
        <Text style={styles.summarySub} numberOfLines={2}>
          Not on your list
        </Text>
      </LinearGradient>

      <LinearGradient
        colors={hasMatch ? ['#E8F6EE', '#F9FDFA'] : ['#F5F8FA', '#FFFFFF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.summaryTile,
          hasMatch ? styles.summaryTileGood : null,
          faintCardShadow(),
        ]}>
        <View
          style={[
            styles.summaryIcon,
            { backgroundColor: hasMatch ? '#DCF2E4' : '#FDF2F8' },
          ]}>
          {hasMatch ? (
            <CircleCheck size={15} color={STATUS_COLORS.good.accent} strokeWidth={2.25} />
          ) : (
            <Heart size={15} color="#DB2777" strokeWidth={2.15} />
          )}
        </View>
        <Text style={styles.summaryKicker}>FAVORITES</Text>
        <Text style={styles.summaryValue}>{hasMatch ? 'In your list' : 'Not in list'}</Text>
        <Text style={styles.summarySub} numberOfLines={2}>
          {hasMatch ? prefSub : `Usually ${prefSub}`}
        </Text>
      </LinearGradient>
    </View>
  );
}

function PreferenceMatchRow({ match }: { match: PreferenceMatchResult }) {
  const hasMatch = match.matched.length > 0;
  const matchLine = match.matched
    .map((item) =>
      typeof item.percentage === 'number' ? `${item.fabric} ${item.percentage}%` : item.fabric,
    )
    .join(' · ');

  return (
    <View style={[styles.preferenceCard, faintCardShadow()]}>
      <View
        style={[
          styles.preferenceIconWrap,
          hasMatch && styles.preferenceIconWrapMatched,
        ]}>
        {hasMatch ? (
          <CircleCheck size={16} color={STATUS_COLORS.good.accent} strokeWidth={2.25} />
        ) : (
          <Heart size={16} color={BrandColors.textMuted} strokeWidth={2.15} />
        )}
      </View>
      <View style={styles.preferenceBody}>
        <Text style={styles.preferenceTitle}>
          {hasMatch ? 'Matches your list' : 'Not in your list'}
        </Text>
        <Text style={styles.preferenceText}>
          {hasMatch
            ? matchLine
            : `You usually look for ${match.unmatchedPreferred.slice(0, 3).join(', ')}.`}
        </Text>
      </View>
    </View>
  );
}

export function PersonalizedInsightsContent({
  dominantFabric,
  detectedCompositions,
}: PersonalizedInsightsContentProps) {
  const [fitInfoOpen, setFitInfoOpen] = useState(false);
  const preferences = useSyncExternalStore(
    subscribeUserPreferences,
    getUserPreferencesSnapshot,
    getUserPreferencesSnapshot,
  );
  const compositions = detectedCompositions ?? [];

  const allergyAlert = getAllergyAlert(
    preferences.sensitiveFabrics,
    dominantFabric,
    compositions,
  );
  const dressingFits = getDressingContextFits(
    preferences.dressingContexts ?? [],
    dominantFabric,
    compositions,
  );
  const preferenceMatch = getPreferenceMatch(
    preferences.preferredFabrics,
    dominantFabric,
    compositions,
  );
  const setupItems = getInsightsSetupItems(preferences);
  const hasDressingContexts = (preferences.dressingContexts ?? []).length > 0;
  const hasSensitivities = preferences.sensitiveFabrics.length > 0;
  const showSensitivities = hasSensitivities && Boolean(allergyAlert);
  const showFit = hasDressingContexts && dressingFits.length > 0;
  const showPreference = preferenceMatch.hasPreferredList;
  const useCompactProfileStrip =
    showSensitivities && showPreference && !allergyAlert?.conflictDetected;
  const cleanFabricName = dominantFabric.replace(/\s*dominant\s*/i, '').trim();

  return (
    <View style={styles.container}>
      {cleanFabricName ? (
        <View style={styles.contextHeader}>
          <Sparkles size={14} color={BrandColors.primaryDark} strokeWidth={2.2} />
          <Text style={styles.contextHeaderText}>Insights for {cleanFabricName}</Text>
        </View>
      ) : null}

      <SetupChecklist items={setupItems} />

      {useCompactProfileStrip ? (
        <SectionBlock title="YOUR PROFILE">
          <ProfileSummaryStrip match={preferenceMatch} />
        </SectionBlock>
      ) : (
        <>
          {showSensitivities ? (
            <SectionBlock title="SENSITIVITIES">
              <AllergyAlertCard alert={allergyAlert!} />
            </SectionBlock>
          ) : null}

          {showPreference ? (
            <SectionBlock title="FAVORITES">
              <PreferenceMatchRow match={preferenceMatch} />
            </SectionBlock>
          ) : null}
        </>
      )}

      {showFit ? (
        <SectionBlock title="WEATHER & OCCASION" onInfoPress={() => setFitInfoOpen(true)}>
          <InfoSheet
            visible={fitInfoOpen}
            title="About weather & occasion"
            message="Practical guidance based on general fiber properties, not a test of this garment."
            onClose={() => setFitInfoOpen(false)}
          />
          <ContextFitGroups fits={dressingFits} />
        </SectionBlock>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 20,
  },
  contextHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#E6F4F7',
    borderWidth: 1,
    borderColor: '#C9E5EA',
  },
  contextHeaderText: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: BrandColors.primaryDark,
  },
  section: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  sectionLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    letterSpacing: 1,
    color: BrandColors.textMuted,
  },
  setupBlock: {
    gap: 8,
  },
  setupHint: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: BrandColors.textMuted,
  },
  setupRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  setupChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BrandColors.border,
    backgroundColor: BrandColors.white,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  setupChipText: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: BrandColors.primaryDark,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  summaryTile: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    padding: 14,
    gap: 4,
    overflow: 'hidden',
  },
  summaryTileGood: {
    borderColor: '#CDE8D8',
  },
  summaryIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  summaryKicker: {
    fontFamily: Fonts.semiBold,
    fontSize: 10,
    letterSpacing: 0.8,
    color: BrandColors.textMuted,
  },
  summaryValue: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: BrandColors.text,
  },
  summarySub: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: BrandColors.textMuted,
  },
  fitGroups: {
    gap: 14,
  },
  fitGroup: {
    gap: 6,
  },
  fitGroupLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    color: BrandColors.textMuted,
    paddingHorizontal: 2,
  },
  fitCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    backgroundColor: BrandColors.white,
    paddingHorizontal: 14,
  },
  fitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 14,
  },
  fitRowCompact: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  fitRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BrandColors.borderLight,
  },
  fitIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: BrandColors.inputBackground,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  fitBody: {
    flex: 1,
    gap: 6,
    minWidth: 0,
  },
  fitHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fitLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: BrandColors.text,
    flex: 1,
  },
  fitSummary: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: BrandColors.textMuted,
  },
  altBlock: {
    gap: 6,
    paddingTop: 2,
  },
  altHeading: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    letterSpacing: 0.4,
    color: BrandColors.textMuted,
  },
  altChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  altChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BrandColors.border,
    backgroundColor: BrandColors.white,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  altChipText: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    color: BrandColors.text,
  },
  altReason: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: BrandColors.textMuted,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    flexShrink: 0,
  },
  statusBadgeText: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
  },
  preferenceCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    backgroundColor: BrandColors.white,
    padding: 14,
  },
  preferenceIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandColors.inputBackground,
    flexShrink: 0,
  },
  preferenceIconWrapMatched: {
    backgroundColor: STATUS_COLORS.good.tint,
  },
  preferenceBody: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  preferenceTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: BrandColors.text,
  },
  preferenceText: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: BrandColors.textMuted,
  },
  pressed: {
    opacity: 0.78,
  },
});
