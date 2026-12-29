import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Shield } from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { STATUS_COLORS } from '@/constants/status-colors';

type ResultAdviceBlockedProps = {
  scanId: string;
  title: string;
  message: string;
};

export function ResultAdviceBlocked({ scanId, title, message }: ResultAdviceBlockedProps) {
  const router = useRouter();

  const handleBackToResults = () => {
    if (typeof router.canGoBack === 'function' && router.canGoBack()) {
      router.back();
    } else if (scanId) {
      router.replace(`/results/${scanId}` as Href);
    } else {
      router.replace('/(tabs)/history' as Href);
    }
  };

  return (
    <View style={styles.container} testID="result-advice-blocked">
      <View style={styles.card} accessibilityRole="alert">
        <View style={styles.iconWrap}>
          <Shield size={22} color={STATUS_COLORS.caution.accent} strokeWidth={2.2} />
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>
      </View>
      <Pressable
        onPress={handleBackToResults}
        accessibilityRole="button"
        accessibilityLabel="Back to scan results"
        hitSlop={12}
        style={styles.button}>
        <Text style={styles.buttonText}>Back to scan results</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 16,
    backgroundColor: BrandColors.white,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: 10,
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: STATUS_COLORS.caution.border,
    backgroundColor: STATUS_COLORS.caution.tint,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: STATUS_COLORS.caution.pill,
  },
  title: {
    fontFamily: Fonts.semiBold,
    fontSize: 16,
    color: STATUS_COLORS.caution.accent,
    textAlign: 'center',
  },
  message: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: STATUS_COLORS.caution.accent,
    textAlign: 'center',
  },
  button: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  buttonText: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: BrandColors.primary,
  },
});
