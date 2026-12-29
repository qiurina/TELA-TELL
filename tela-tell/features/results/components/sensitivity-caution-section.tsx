import { useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Shield } from '@/components/ui/lucide-icons';
import { SectionLabel } from '@/components/ui/section-label';
import { StatusCard } from '@/components/ui/status-card';
import { Type } from '@/constants/typography';
import type { FabricComposition } from '@/data/scans/mock-data';
import {
  getUserPreferencesSnapshot,
  subscribeUserPreferences,
} from '@/features/profile/lib/user-preferences';
import { AllergyAlertCard } from '@/features/results/components/allergy-alert-card';
import {
  buildSensitivityCaution,
  SENSITIVITY_CAUTION_COPY,
} from '@/features/results/lib/sensitivity-caution';
import type { SyntheticCaution } from '@/features/scan/lib/ml/material-caveats';
import type { MaterialSafety } from '@/features/scan/lib/material-safety';

type SensitivityCautionSectionProps = {
  dominantFabric: string;
  compositions: FabricComposition[];
  safety: MaterialSafety;
  syntheticCaution: SyntheticCaution;
  syntheticMaterialOverride?: boolean;
};

// Shown instead of the usual health advisory when the material is unclear or not confirmed,
// or alongside a synthetic override when the user's sensitivity list includes synthetic fibers.
// Renders nothing if the person has no relevant sensitivity.
export function SensitivityCautionSection({
  dominantFabric,
  compositions,
  safety,
  syntheticCaution,
  syntheticMaterialOverride = false,
}: SensitivityCautionSectionProps) {
  const preferences = useSyncExternalStore(
    subscribeUserPreferences,
    getUserPreferencesSnapshot,
    getUserPreferencesSnapshot,
  );

  const caution = buildSensitivityCaution({
    sensitiveFabrics: preferences.sensitiveFabrics,
    dominantFabric,
    compositions,
    safety,
    syntheticCaution,
    syntheticMaterialOverride,
  });
  if (!caution) {
    return null;
  }

  return (
    <View style={styles.section}>
      <SectionLabel title={SENSITIVITY_CAUTION_COPY.label} />
      {caution.alert ? <AllergyAlertCard alert={caution.alert} /> : null}
      <StatusCard
        icon={Shield}
        tone="caution"
        title={SENSITIVITY_CAUTION_COPY.title}
        pillLabel={SENSITIVITY_CAUTION_COPY.pill}>
        {caution.notices.map((text) => (
          <Text key={text} style={Type.body}>
            {text}
          </Text>
        ))}
      </StatusCard>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10,
  },
});
