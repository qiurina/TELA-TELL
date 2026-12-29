import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { ChevronRight } from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { sourceLabel, type Source } from '@/data/fabrics/source-registry';

function openReference(url: string) {
  Linking.openURL(url).catch(() => {});
}

export function ReferenceItem({ source, number }: { source: Source; number: number }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      onPress={() => openReference(source.url)}
      accessibilityRole="link"
      accessibilityLabel={`Open reference ${number}: ${source.title}`}>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{number}</Text>
      </View>
      <View style={styles.copy}>
        <Text style={styles.title} numberOfLines={2}>
          {source.title}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {sourceLabel(source)}
        </Text>
      </View>
      <ChevronRight size={15} color={BrandColors.textMuted} strokeWidth={2.25} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  pressed: {
    opacity: 0.78,
  },
  badge: {
    minWidth: 26,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: BrandColors.lavenderCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    color: BrandColors.primaryDark,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Fonts.semiBold,
    fontSize: 12.5,
    lineHeight: 17,
    color: BrandColors.text,
  },
  meta: {
    fontFamily: Fonts.regular,
    fontSize: 11.5,
    color: BrandColors.textMuted,
  },
});
