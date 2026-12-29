import type { FC } from 'react';
import { StyleSheet, View } from 'react-native';

import type { IconProps } from '@/components/ui/lucide-icons';
import { STATUS_COLORS, type StatusTone } from '@/constants/status-colors';

type StatusIconProps = {
  icon: FC<IconProps>;
  tone: StatusTone;
  bgColor?: string;
  iconColor?: string;
};

export function StatusIcon({ icon: Icon, tone, bgColor, iconColor }: StatusIconProps) {
  const colors = STATUS_COLORS[tone];

  return (
    <View style={[styles.wrap, { backgroundColor: bgColor ?? colors.tint }]}>
      <Icon size={16} color={iconColor ?? colors.accent} strokeWidth={2.25} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
