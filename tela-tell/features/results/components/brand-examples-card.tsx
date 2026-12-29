import { StyleSheet, Text, View } from 'react-native';

import { Disclosure } from '@/components/ui/disclosure';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';

export const BRAND_EXAMPLES_DISCLAIMER =
  "These brands have documented products containing this material. This does not identify your item's brand or certify a brand's sustainability. Check the garment label before buying.";

export function BrandExamplesCard({ brands }: { brands: readonly string[] }) {
  return (
    <Disclosure
      title="Brand Examples"
      subtitle="Brands with documented products containing this material.">
      <View style={styles.chips}>
        {brands.map((brand) => (
          <Text key={brand} style={styles.chip}>{brand}</Text>
        ))}
      </View>
      <Text style={styles.note}>{BRAND_EXAMPLES_DISCLAIMER}</Text>
    </Disclosure>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BrandColors.border,
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: BrandColors.white,
    color: BrandColors.text,
    fontFamily: Fonts.semiBold,
    fontSize: 12.5,
    lineHeight: 18,
  },
  note: {
    color: BrandColors.textMuted,
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 19,
  },
});
