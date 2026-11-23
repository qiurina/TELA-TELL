import { StyleSheet, Text, View } from 'react-native';

import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow } from '@/constants/shadows';
import { describeModelConfiguration } from '@/features/profile/lib/model-info';
import { MODEL_VERSION } from '@/features/scan/lib/ml/constants';
import { ACTIVE_MODEL_PLAN, MODEL_MODE } from '@/features/scan/lib/ml/model-config';

// A small card at the end of Settings → About. It shows the app's model setting, not proof that
// the model loaded.
export function ModelInfoCard() {
  const info = describeModelConfiguration({
    requestedMode: MODEL_MODE,
    plan: ACTIVE_MODEL_PLAN,
    originalVersion: MODEL_VERSION,
  });

  return (
    <View style={[styles.card, faintCardShadow()]} testID="model-info-card">
      <Text style={styles.title}>{info.title}</Text>
      {info.rows.map((row) => (
        <View key={row.label} style={styles.row} accessible accessibilityLabel={`${row.label}: ${row.value}`}>
          <Text style={styles.label}>{row.label}</Text>
          <Text style={styles.value}>{row.value}</Text>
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
  card: {
    gap: 6,
    backgroundColor: BrandColors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
  },
  title: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: BrandColors.primaryDark,
  },
  row: {
    gap: 1,
  },
  label: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: BrandColors.textMuted,
  },
  value: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    lineHeight: 19,
    color: BrandColors.text,
  },
  note: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 18,
    color: BrandColors.textMuted,
  },
});
