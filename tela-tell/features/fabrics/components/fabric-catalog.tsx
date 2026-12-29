import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ChevronRight, Search } from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow } from '@/constants/shadows';
import { FABRIC_REFERENCES } from '@/data/fabrics/fabric-references';
import { getFiberSlug } from '@/data/fabrics/fiber-profiles';
import {
  FABRIC_CATEGORY_COLORS,
  FABRIC_REGISTRY,
  type FabricCategory,
  type SupportedFabric,
} from '@/data/fabrics/fabrics';
import {
  formatSubtypePreview,
  getFabricSubtypes,
} from '@/features/fabrics/lib/fabric-subtypes';

const CATEGORY_PILL_LABELS: Record<FabricCategory, string> = {
  Natural: 'Natural',
  Synthetic: 'Synthetic',
  'Semi-synthetic': 'Semi-synthetic',
  'Animal material': 'Animal / Faux',
  'Philippine native': 'Philippine',
};

type CatalogGroupKey = 'natural' | 'synthetic' | 'other';
type CatalogFilter = 'all' | CatalogGroupKey;

const CATALOG_GROUPS: {
  key: CatalogGroupKey;
  title: string;
  fabrics: readonly SupportedFabric[];
}[] = [
  {
    key: 'natural',
    title: 'NATURAL',
    fabrics: ['Cotton', 'Linen', 'Wool', 'Silk', 'Abaca'],
  },
  {
    key: 'synthetic',
    title: 'SYNTHETIC',
    fabrics: ['Polyester', 'Nylon', 'Acrylic', 'Spandex'],
  },
  {
    key: 'other',
    title: 'PROCESSED & HIDE / FAUX',
    fabrics: ['Rayon', 'Leather', 'Suede'],
  },
];

const FILTER_OPTIONS: { value: CatalogFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'natural', label: 'Natural' },
  { value: 'synthetic', label: 'Synthetic' },
  { value: 'other', label: 'Other' },
];

function matchesFabricSearch(fabric: SupportedFabric, query: string) {
  const trimmed = query.trim().toLowerCase();

  if (!trimmed) {
    return true;
  }

  const reference = FABRIC_REFERENCES[fabric];
  const subtypeMatch = getFabricSubtypes(fabric).some((item) =>
    item.name.toLowerCase().includes(trimmed),
  );

  return (
    fabric.toLowerCase().includes(trimmed) ||
    reference.lookFor.toLowerCase().includes(trimmed) ||
    reference.textureNote.toLowerCase().includes(trimmed) ||
    subtypeMatch
  );
}

function FabricSearchBar({
  value,
  onChangeText,
}: {
  value: string;
  onChangeText: (text: string) => void;
}) {
  return (
    <View style={styles.searchBar}>
      <Search size={16} color={BrandColors.textMuted} strokeWidth={2} />
      <TextInput
        style={styles.searchInput}
        placeholder="Search fibers or fabric types..."
        placeholderTextColor={BrandColors.textMuted}
        value={value}
        onChangeText={onChangeText}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel="Search fibers"
      />
    </View>
  );
}

function CategoryFilterBar({
  selected,
  onSelect,
}: {
  selected: CatalogFilter;
  onSelect: (value: CatalogFilter) => void;
}) {
  return (
    <ScrollView
      horizontal
      nestedScrollEnabled
      showsHorizontalScrollIndicator={false}
      style={styles.filterScroll}
      contentContainerStyle={styles.filterRow}>
      {FILTER_OPTIONS.map(({ value, label }) => {
        const isSelected = selected === value;

        return (
          <Pressable
            key={value}
            onPress={() => onSelect(value)}
            style={({ pressed }) => [
              styles.filterPill,
              isSelected ? styles.filterPillActive : styles.filterPillInactive,
              pressed && styles.filterPillPressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}>
            <Text
              style={[
                styles.filterPillText,
                isSelected ? styles.filterPillTextActive : styles.filterPillTextInactive,
              ]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function FabricCard({ fabric }: { fabric: SupportedFabric }) {
  const router = useRouter();
  const reference = FABRIC_REFERENCES[fabric];
  const category = FABRIC_REGISTRY.find((item) => item.name === fabric)?.category;
  const categoryStyle = category ? FABRIC_CATEGORY_COLORS[category] : null;
  const subtypes = getFabricSubtypes(fabric);
  const subtypePreview = formatSubtypePreview(subtypes, fabric);
  const countText = subtypes.length === 1 ? '1 type' : `${subtypes.length} types`;

  const handlePress = () => {
    router.push(`/(tabs)/fabrics/${getFiberSlug(fabric)}` as Href);
  };

  return (
    <Pressable
      style={({ pressed }) => [styles.card, faintCardShadow(), pressed && styles.pressed]}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`Open ${fabric} profile`}>
      <Image
        source={reference.image}
        style={styles.referenceImage}
        contentFit="cover"
        accessibilityLabel={`${fabric} reference swatch`}
      />

      <View style={styles.copyColumn}>
        <View style={styles.titleRow}>
          <Text style={styles.fabricName}>{fabric}</Text>
          <Text style={styles.typeCount}>{`· ${countText}`}</Text>
        </View>

        {category && categoryStyle ? (
          <View
            style={[
              styles.categoryPill,
              {
                backgroundColor: categoryStyle.background,
                borderColor: categoryStyle.border,
              },
            ]}>
            <Text style={[styles.categoryPillText, { color: categoryStyle.text }]}>
              {CATEGORY_PILL_LABELS[category]}
            </Text>
          </View>
        ) : null}

        <Text style={styles.detailText} numberOfLines={2}>
          {subtypePreview || reference.lookFor}
        </Text>
      </View>

      <ChevronRight size={15} color={BrandColors.textMuted} strokeWidth={2.25} />
    </Pressable>
  );
}

export function FabricCatalog() {
  const [selectedFilter, setSelectedFilter] = useState<CatalogFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const grouped = useMemo(
    () =>
      CATALOG_GROUPS.filter(
        (group) => selectedFilter === 'all' || selectedFilter === group.key,
      )
        .map((group) => ({
          key: group.key,
          title: group.title,
          fabrics: group.fabrics.filter((fabric) => matchesFabricSearch(fabric, searchQuery)),
        }))
        .filter((section) => section.fabrics.length > 0),
    [searchQuery, selectedFilter],
  );

  return (
    <View style={styles.root}>
      <FabricSearchBar value={searchQuery} onChangeText={setSearchQuery} />
      <CategoryFilterBar selected={selectedFilter} onSelect={setSelectedFilter} />
      {grouped.length > 0 ? (
        grouped.map(({ key, title, fabrics }) => (
          <View key={key} style={styles.section}>
            {selectedFilter === 'all' ? (
              <Text style={styles.sectionLabel}>{title}</Text>
            ) : null}
            <View style={styles.list}>
              {fabrics.map((fabric) => (
                <FabricCard key={fabric} fabric={fabric} />
              ))}
            </View>
          </View>
        ))
      ) : (
        <Text style={styles.emptyText}>No fibers match your search.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 16,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: BrandColors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BrandColors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.regular,
    fontSize: 14,
    color: BrandColors.text,
    padding: 0,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 2,
  },
  filterScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  filterPill: {
    borderRadius: 999,
    paddingHorizontal: 15,
    paddingVertical: 7,
    borderWidth: 1,
    alignSelf: 'center',
    flexShrink: 0,
  },
  filterPillInactive: {
    backgroundColor: BrandColors.white,
    borderColor: BrandColors.border,
  },
  filterPillActive: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  filterPillPressed: {
    opacity: 0.85,
  },
  filterPillText: {
    fontFamily: Fonts.semiBold,
    fontSize: 12.5,
    letterSpacing: 0.2,
  },
  filterPillTextInactive: {
    color: BrandColors.textMuted,
  },
  filterPillTextActive: {
    color: BrandColors.white,
  },
  section: {
    gap: 10,
  },
  sectionLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 11.5,
    letterSpacing: 0.8,
    color: BrandColors.textMuted,
  },
  list: {
    gap: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BrandColors.white,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    gap: 12,
  },
  referenceImage: {
    width: 68,
    height: 68,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    backgroundColor: BrandColors.inputBackground,
    flexShrink: 0,
  },
  copyColumn: {
    flex: 1,
    gap: 5,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  fabricName: {
    fontFamily: Fonts.bold,
    fontSize: 15,
    color: BrandColors.text,
  },
  typeCount: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: BrandColors.textMuted,
  },
  categoryPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
  },
  categoryPillText: {
    fontFamily: Fonts.semiBold,
    fontSize: 10,
    letterSpacing: 0.2,
  },
  detailText: {
    fontFamily: Fonts.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: BrandColors.textMuted,
  },
  emptyText: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: BrandColors.textMuted,
    textAlign: 'center',
    paddingVertical: 24,
  },
  pressed: {
    opacity: 0.85,
  },
});
