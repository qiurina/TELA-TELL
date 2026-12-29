import { StyleSheet, Text, View } from 'react-native';

import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { describeModelConfiguration } from '@/features/profile/lib/model-info';
import { MODEL_VERSION } from '@/features/scan/lib/ml/constants';
import { ACTIVE_MODEL_PLAN, MODEL_MODE } from '@/features/scan/lib/ml/model-config';

// Compact technical details inside Settings → About.
export function ModelInfoCard() {
  const info = describeModelConfiguration({
    requestedMode: MODEL_MODE,
    plan: ACTIVE_MODEL_PLAN,
    originalVersion: MODEL_VERSION,
  });

  return (
    <View style={styles.container} testID="model-info-card">
      {info.rows.map((row) => (
        <View
          key={row.label}
          style={styles.row}
          accessible
          accessibilityLabel={`${row.label}: ${row.value}`}>
          <Text style={styles.label}>{row.label}</Text>
          <Text style={styles.value} selectable>
            {row.value}
          </Text>
        </View>
      ))}
      {info.notes.map((note) => (
        <Text key={note} style={styles.note}>
          {note}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BrandColors.borderLight,
  },
  row: {
    gap: 1,
  },
  label: {
    fontFamily: Fonts.regular,
    fontSize: 11.5,
    color: BrandColors.textMuted,
  },
  value: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    color: BrandColors.text,
  },
  note: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: BrandColors.textMuted,
  },
});
