import { LinearGradient } from 'expo-linear-gradient';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import {
  CircleCheck,
  CircleHelp,
  ShieldAlert,
} from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow, primaryButtonShadow } from '@/constants/shadows';
import type { MaterialEligibilityResult } from '@/features/scan/lib/ml/model1/types';

type Props = {
  result: MaterialEligibilityResult | null;
  onContinue: () => void;
  onRescan: () => void;
  onDismiss: () => void;
  experimentalGallery?: boolean;
  galleryCheckFailed?: boolean;
};

const GALLERY_COPY = {
  fabric: {
    title: 'Fabric Detected',
    message: 'This photo looks like fabric. Continue to fabric identification?',
  },
  non_fabric: {
    title: 'Not a Fabric',
    message: "This doesn't look like fabric. Try another photo.",
  },
  uncertain: {
    title: 'Choose Another Photo',
    message: 'Use a close-up that fills the frame with fabric.',
  },
};

const LIVE_COPY = {
  fabric: { title: 'Fabric', message: 'Fabric detected. Continue to identification.' },
  non_fabric: {
    title: 'Not a Fabric',
    message: 'Make sure the 200× lens is resting flat on the fabric, then rescan.',
  },
  uncertain: {
    title: 'Rescan Fabric',
    message: 'Fill the frame with fabric, hold the phone steady, and try again.',
  },
};

export function MaterialEligibilityDialog({
  result,
  onContinue,
  onRescan,
  onDismiss,
  experimentalGallery = false,
  galleryCheckFailed = false,
}: Props) {
  const { width, fontScale } = useWindowDimensions();
  const stackActions = width <= 360 || fontScale >= 1.3;
  const route = result?.route ?? 'uncertain';
  const isFabric = route === 'fabric';
  const isNonFabric = route === 'non_fabric';
  const { title, message } = galleryCheckFailed
    ? { title: 'Could Not Check Photo', message: 'Choose another photo and try again.' }
    : (experimentalGallery ? GALLERY_COPY : LIVE_COPY)[route];
  const canContinue = !galleryCheckFailed && isFabric;
  const color = isFabric ? '#15803D' : isNonFabric ? '#B91C1C' : '#A16207';
  const background = isFabric ? '#DCFCE7' : isNonFabric ? '#FEE2E2' : '#FEF3C7';
  const Icon = isFabric ? CircleCheck : isNonFabric ? ShieldAlert : CircleHelp;

  return (
    <Modal
      visible={result !== null || galleryCheckFailed}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
      accessibilityViewIsModal>
      <View style={styles.root}>
        <View style={styles.backdrop} />
        <View style={[styles.card, faintCardShadow()]}>
          <View style={[styles.iconWrap, { backgroundColor: background }]}>
            <Icon size={27} color={color} strokeWidth={2.25} />
          </View>
          <ScrollView
            style={styles.copyScroll}
            contentContainerStyle={styles.copyContent}
            showsVerticalScrollIndicator={false}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.message}>{message}</Text>
          </ScrollView>

          <View style={[styles.actions, stackActions && styles.actionsStacked]}>
            <Pressable
              style={({ pressed }) => [
                styles.rescanButton,
                stackActions && styles.stackedAction,
                pressed && styles.pressed,
              ]}
              onPress={onRescan}
              accessibilityRole="button"
              accessibilityLabel={experimentalGallery ? 'Choose another photo' : 'Rescan'}>
              <Text style={styles.rescanText}>
                {experimentalGallery ? 'Choose Another Photo' : 'Rescan'}
              </Text>
            </Pressable>

            {canContinue ? (
              <Pressable
                style={({ pressed }) => [
                  styles.continueWrap,
                  stackActions && styles.stackedAction,
                  pressed && styles.pressed,
                ]}
                onPress={onContinue}
                accessibilityRole="button"
                accessibilityLabel="Confirm fabric and continue to identification">
                <LinearGradient
                  colors={[BrandColors.gradientStart, BrandColors.primary, BrandColors.primaryDark]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={[styles.continueButton, primaryButtonShadow()]}>
                  <Text style={styles.continueText}>
                    {experimentalGallery ? 'Identify Fabric' : 'Continue'}
                  </Text>
                </LinearGradient>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  card: {
    width: '100%',
    maxWidth: 340,
    maxHeight: '88%',
    alignItems: 'center',
    borderRadius: 24,
    backgroundColor: BrandColors.white,
    paddingHorizontal: 22,
    paddingVertical: 24,
  },
  iconWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontFamily: Fonts.bold,
    fontSize: 20,
    lineHeight: 27,
    color: BrandColors.text,
  },
  message: {
    marginTop: 7,
    fontFamily: Fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    color: '#526A75',
  },
  copyScroll: {
    width: '100%',
    flexShrink: 1,
  },
  copyContent: {
    alignItems: 'center',
  },
  actions: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 20,
  },
  actionsStacked: {
    flexDirection: 'column-reverse',
  },
  stackedAction: {
    flex: 0,
    width: '100%',
  },
  rescanButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: BrandColors.inputBackground,
  },
  rescanText: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: BrandColors.text,
  },
  continueWrap: { flex: 1 },
  continueButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  continueText: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: BrandColors.white,
  },
  pressed: { opacity: 0.88 },
});

