import {
  getFabricCategory,
  type SupportedFabric,
} from '@/data/fabrics/fabrics';
import { getFiberHealthRiskLevel, type HealthRiskLevel } from '@/data/fabrics/synthetic-health-risk';
import { getMaterialCaveat } from '@/features/scan/lib/ml/material-caveats';
import { SUB37_TAXONOMY, type Taxonomy } from '@/features/scan/lib/ml/taxonomy';

export type SubtypeStatus = 'not_plastic' | 'synthetic' | 'check_tag';

export type FabricSubtypeItem = {
  id: string;
  name: string;
  parent: SupportedFabric;
  status: SubtypeStatus;
  badgeLabel: string;
  note: string | null;
};

export type ParentSubtypeSummary = {
  items: readonly FabricSubtypeItem[];
  hasMixedOrCaveat: boolean;
  allSyntheticOverrides: boolean;
  catalogBadgeLabel: string;
  catalogBadgeTone: HealthRiskLevel;
  catalogAccessibilityLabel: string;
};

function classifySubtype(
  id: string,
  parent: SupportedFabric,
): { status: SubtypeStatus; badgeLabel: string; note: string | null } {
  const caveat = getMaterialCaveat(id);
  if (caveat.syntheticMaterial) {
    return {
      status: 'synthetic',
      badgeLabel: 'Synthetic',
      note: caveat.userNote ?? caveat.syntheticMaterial.reason,
    };
  }
  if (caveat.advice === 'caution' || caveat.syntheticCaution === 'possible') {
    return {
      status: 'check_tag',
      badgeLabel: 'Check tag',
      note: caveat.userNote,
    };
  }
  const parentCategory = getFabricCategory(parent);
  if (parentCategory === 'Synthetic') {
    return {
      status: 'synthetic',
      badgeLabel: 'Synthetic',
      note: null,
    };
  }
  return {
    status: 'not_plastic',
    badgeLabel: 'Not plastic',
    note: null,
  };
}

export function getFabricSubtypes(
  parent: SupportedFabric,
  taxonomy: Taxonomy = SUB37_TAXONOMY,
): readonly FabricSubtypeItem[] {
  const indices = taxonomy.indicesByParent[parent] ?? [];
  return indices.map((index) => {
    const entry = taxonomy.subclasses[index];
    const classified = classifySubtype(entry.id, parent);
    return {
      id: entry.id,
      name: entry.name,
      parent,
      ...classified,
    };
  });
}

export function getParentSubtypeSummary(
  parent: SupportedFabric,
  taxonomy: Taxonomy = SUB37_TAXONOMY,
): ParentSubtypeSummary {
  const items = getFabricSubtypes(parent, taxonomy);
  const parentCategory = getFabricCategory(parent);
  const statuses = new Set(items.map((item) => item.status));
  const hasNotes = items.some((item) => item.note !== null);
  const hasMixedOrCaveat = statuses.size > 1 || hasNotes;
  const allSyntheticOverrides =
    parentCategory !== 'Synthetic' &&
    items.length > 0 &&
    items.every((item) => item.status === 'synthetic');

  if (parentCategory === 'Synthetic') {
    const riskLevel = getFiberHealthRiskLevel(parent);
    if (riskLevel === 'high') {
      return {
        items,
        hasMixedOrCaveat,
        allSyntheticOverrides: false,
        catalogBadgeLabel: 'Est. High shedding',
        catalogBadgeTone: 'high',
        catalogAccessibilityLabel: 'Estimated microplastic shedding: High',
      };
    }
    return {
      items,
      hasMixedOrCaveat,
      allSyntheticOverrides: false,
      catalogBadgeLabel: 'Est. Mod. shedding',
      catalogBadgeTone: 'moderate',
      catalogAccessibilityLabel: 'Estimated microplastic shedding: Moderate',
    };
  }

  if (allSyntheticOverrides) {
    return {
      items,
      hasMixedOrCaveat: true,
      allSyntheticOverrides: true,
      catalogBadgeLabel: 'Synthetic faux',
      catalogBadgeTone: 'moderate',
      catalogAccessibilityLabel: 'Scanned type in this group is a synthetic faux material',
    };
  }

  if (statuses.has('synthetic') && statuses.has('not_plastic')) {
    const label =
      parentCategory === 'Animal material'
        ? 'Genuine & faux'
        : parent === 'Silk'
          ? 'Includes faux & satin'
          : 'Includes synthetic';
    return {
      items,
      hasMixedOrCaveat: true,
      allSyntheticOverrides: false,
      catalogBadgeLabel: label,
      catalogBadgeTone: 'moderate',
      catalogAccessibilityLabel: 'Includes both natural and synthetic fabric types',
    };
  }

  if (statuses.has('check_tag')) {
    return {
      items,
      hasMixedOrCaveat: true,
      allSyntheticOverrides: false,
      catalogBadgeLabel: parent === 'Wool' ? 'Check tag on felt' : 'Check care tag',
      catalogBadgeTone: 'moderate',
      catalogAccessibilityLabel: 'Includes fabric types that require checking the care tag',
    };
  }

  return {
    items,
    hasMixedOrCaveat,
    allSyntheticOverrides: false,
    catalogBadgeLabel: 'Not plastic',
    catalogBadgeTone: 'low',
    catalogAccessibilityLabel: 'Not a plastic fiber when pure',
  };
}

function trimParentWord(name: string, parent: SupportedFabric): string {
  if (name === 'Suede Gamusa' || name === 'Viscose Rayon') {
    return name;
  }
  const prefix = new RegExp(`^${parent}\\s+`, 'i');
  const suffix = new RegExp(`\\s+${parent}$`, 'i');
  const trimmed = name.replace(prefix, '').replace(suffix, '').trim();
  return trimmed.length > 0 ? trimmed : name;
}

export function formatSubtypePreview(
  items: readonly FabricSubtypeItem[],
  parent?: SupportedFabric,
  limit = 3,
): string {
  if (items.length === 0) return '';
  const names = items
    .slice(0, limit)
    .map((item) => (parent ? trimParentWord(item.name, parent) : item.name));
  const remaining = items.length - names.length;
  return remaining > 0 ? `${names.join(', ')} +${remaining} more` : names.join(', ');
}
