import type { FC } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChevronRight, type IconProps } from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Type } from '@/constants/typography';

export function CardLink({
  label,
  onPress,
  icon: Icon,
}: {
  label: string;
  onPress: () => void;
  icon?: FC<IconProps>;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}>
      <View style={styles.left}>
        {Icon ? <Icon size={15} color={BrandColors.primaryDark} strokeWidth={2.2} /> : null}
        <Text style={[Type.link, styles.label]}>{label}</Text>
      </View>
      <ChevronRight size={16} color={BrandColors.primaryDark} strokeWidth={2.25} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 12,
    paddingBottom: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BrandColors.borderLight,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  label: {
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.72,
  },
});
