import { LinearGradient } from 'expo-linear-gradient';
import type { FC } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Leaf, Layers, Sparkles, type IconProps } from '@/components/ui/lucide-icons';
import { ScanAnotherButton } from '@/features/results/components/scan-another-button';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';

type QuickActionProps = {
  icon: FC<IconProps>;
  label: string;
  gradient: readonly [string, string];
  borderColor: string;
  iconColor: string;
  onPress: () => void;
};

function QuickActionButton({
  icon: Icon,
  label,
  gradient,
  borderColor,
  iconColor,
  onPress,
}: QuickActionProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.actionItem, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}>
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.iconCircle, { borderColor }]}>
        <Icon size={20} color={iconColor} strokeWidth={2.15} />
      </LinearGradient>
      <Text style={styles.actionLabel} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

type ResultsExploreActionsProps = {
  onProfile: () => void;
  onEcoTips: () => void;
  onPersonalizedInsights: () => void;
  onScanAgain: () => void;
  showFiberDetails?: boolean;
  showScanButton?: boolean;
};

export function ResultsExploreActions({
  onProfile,
  onEcoTips,
  onPersonalizedInsights,
  onScanAgain,
  showFiberDetails = true,
  showScanButton = true,
}: ResultsExploreActionsProps) {
  if (!showFiberDetails && !showScanButton) {
    return null;
  }

  return (
    <View style={styles.section}>
      {showFiberDetails ? (
        <View style={styles.actionRow}>
          <QuickActionButton
            icon={Layers}
            label="Profile"
            gradient={['#E2F3F5', '#F4FAFB']}
            borderColor="#C9E5EA"
            iconColor={BrandColors.primaryDark}
            onPress={onProfile}
          />
          <QuickActionButton
            icon={Leaf}
            label="Eco tips"
            gradient={['#E6F6EE', '#F6FCF9']}
            borderColor="#CDE8D8"
            iconColor="#15803D"
            onPress={onEcoTips}
          />
          <QuickActionButton
            icon={Sparkles}
            label="Insights"
            gradient={['#FEF1D7', '#FFFBF2']}
            borderColor="#F2DDB5"
            iconColor="#B45309"
            onPress={onPersonalizedInsights}
          />
        </View>
      ) : null}

      {showScanButton ? <ScanAnotherButton onPress={onScanAgain} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 16,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: BrandColors.borderLight,
  },
  actionItem: {
    flex: 1,
    alignItems: 'center',
    gap: 7,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 12.5,
    color: BrandColors.text,
  },
  pressed: {
    opacity: 0.72,
  },
});
