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

import { CircleCheck } from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow, primaryButtonShadow } from '@/constants/shadows';
import { ScanDetailsPanel } from '@/features/scan/components/scan-actions';

type Props = {
  visible: boolean;
  savedSellerLabel?: string | null;
  onAddLabel: () => void;
  onOpenPreferences: () => void;
  onContinue: () => void;
  onRescan: () => void;
  onDismiss: () => void;
  experimentalGallery?: boolean;
};

export function FabricConfirmationSheet({
  visible,
  savedSellerLabel,
  onAddLabel,
  onOpenPreferences,
  onContinue,
  onRescan,
  onDismiss,
  experimentalGallery = false,
}: Props) {
  const { fontScale } = useWindowDimensions();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onDismiss}
      accessibilityViewIsModal>
      <View style={styles.root}>
        <Pressable
          style={styles.backdrop}
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Close fabric confirmation"
        />

        <View style={[styles.sheet, faintCardShadow()]}>
          <View style={styles.handle} />
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}>
            <View style={styles.headingRow}>
              <View style={styles.iconWrap}>
                <CircleCheck size={23} color="#15803D" strokeWidth={2.25} />
              </View>
              <View style={styles.headingCopy}>
                <Text style={styles.title}>Fabric Detected</Text>
                <Text style={styles.message}>Ready for fabric identification.</Text>
              </View>
            </View>

            {experimentalGallery ? (
              <Text style={styles.galleryNote}>
                Gallery photos use a single-photo material check. Review the photo before continuing.
              </Text>
            ) : null}

            <ScanDetailsPanel
              savedSellerLabel={savedSellerLabel}
              onAddLabel={onAddLabel}
              onOpenPreferences={onOpenPreferences}
              expanded
              onExpandedChange={() => {}}
              variant="sheet"
            />

            <Pressable
              style={({ pressed }) => [styles.continueWrap, pressed && styles.pressed]}
              onPress={onContinue}
              accessibilityRole="button"
              accessibilityLabel="Identify fabric">
              <LinearGradient
                colors={[
                  BrandColors.gradientStart,
                  BrandColors.primary,
                  BrandColors.primaryDark,
                ]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={[styles.continueButton, primaryButtonShadow()]}>
                <Text style={styles.continueText}>Identify Fabric</Text>
              </LinearGradient>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.rescanButton,
                fontScale >= 1.3 && styles.rescanButtonLargeText,
                pressed && styles.pressed,
              ]}
              onPress={onRescan}
              accessibilityRole="button"
              accessibilityLabel={experimentalGallery ? 'Choose another Gallery image' : 'Rescan'}>
              <Text style={styles.rescanText}>
                {experimentalGallery ? 'Choose Another' : 'Rescan'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.48)',
  },
  sheet: {
    width: '100%',
    maxHeight: '90%',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    backgroundColor: BrandColors.white,
    paddingTop: 10,
    paddingBottom: 10,
  },
  handle: {
    width: 44,
    height: 4,
    alignSelf: 'center',
    borderRadius: 999,
    backgroundColor: BrandColors.border,
    marginBottom: 4,
  },
  scroll: {
    width: '100%',
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 18,
    gap: 14,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DCFCE7',
  },
  headingCopy: {
    flex: 1,
    gap: 1,
  },
  title: {
    fontFamily: Fonts.bold,
    fontSize: 18,
    lineHeight: 24,
    color: BrandColors.text,
  },
  message: {
    marginTop: 2,
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: BrandColors.textMuted,
  },
  galleryNote: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 18,
    color: BrandColors.textMuted,
  },
  continueWrap: {
    width: '100%',
  },
  continueButton: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    paddingHorizontal: 16,
  },
  continueText: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: BrandColors.white,
    textAlign: 'center',
  },
  rescanButton: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: 'transparent',
    paddingHorizontal: 16,
  },
  rescanButtonLargeText: {
    minHeight: 52,
  },
  rescanText: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: BrandColors.textMuted,
  },
  pressed: {
    opacity: 0.88,
  },
});
