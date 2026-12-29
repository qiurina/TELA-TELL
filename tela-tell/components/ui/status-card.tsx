import { LinearGradient } from 'expo-linear-gradient';
import type { FC, ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { InfoButton } from '@/components/ui/info-button';
import type { IconProps } from '@/components/ui/lucide-icons';
import { StatusIcon } from '@/components/ui/status-icon';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow } from '@/constants/shadows';
import { STATUS_COLORS, type StatusTone } from '@/constants/status-colors';
import { Type } from '@/constants/typography';

type StatusCardProps = {
  icon: FC<IconProps>;
  tone: StatusTone;
  title: string;
  pillLabel?: string;
  iconBg?: string;
  iconColor?: string;
  gradientColors?: readonly [string, string];
  borderColor?: string;
  onInfoPress?: () => void;
  infoAccessibilityLabel?: string;
  children?: ReactNode;
};

export function StatusCard({
  icon,
  tone,
  title,
  pillLabel,
  iconBg,
  iconColor,
  gradientColors,
  borderColor,
  onInfoPress,
  infoAccessibilityLabel,
  children,
}: StatusCardProps) {
  const colors = STATUS_COLORS[tone];
  const inner = (
    <>
      <View style={[styles.header, pillLabel ? styles.headerWithPill : null]}>
        <StatusIcon icon={icon} tone={tone} bgColor={iconBg} iconColor={iconColor} />
        <View style={styles.titleCol}>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          {pillLabel ? (
            <View style={[styles.pill, { backgroundColor: colors.pill }]}>
              <Text style={[styles.pillText, { color: colors.accent }]} numberOfLines={1}>
                {pillLabel}
              </Text>
            </View>
          ) : null}
        </View>
        {onInfoPress ? (
          <InfoButton
            onPress={onInfoPress}
            accessibilityLabel={infoAccessibilityLabel ?? 'More information'}
          />
        ) : null}
      </View>

      {children}
    </>
  );

  if (gradientColors) {
    return (
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.card,
          borderColor ? { borderColor } : null,
          faintCardShadow(),
        ]}>
        {inner}
      </LinearGradient>
    );
  }

  return (
    <View style={[styles.card, borderColor ? { borderColor } : null, faintCardShadow()]}>
      {inner}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    backgroundColor: BrandColors.white,
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerWithPill: {
    alignItems: 'flex-start',
  },
  titleCol: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  title: {
    ...Type.cardTitle,
  },
  pill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  pillText: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
  },
});
