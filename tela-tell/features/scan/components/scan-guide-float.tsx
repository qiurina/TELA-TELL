import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Check, CircleCheck, Info, X } from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';

const LENS_ILLUSTRATION = require('@/assets/images/howtoscan.png');
const MACRO_SAMPLE = require('@/assets/images/testfabric.jpg');

type VisualExample = {
  id: 'good' | 'blurry' | 'dark';
  badge: string;
  caption: string;
  isGood: boolean;
  blurRadius?: number;
  darken?: boolean;
};

const VISUAL_EXAMPLES: VisualExample[] = [
  {
    id: 'good',
    badge: 'Good',
    caption: 'Sharp & flat',
    isGood: true,
  },
  {
    id: 'blurry',
    badge: 'Blurry',
    caption: 'Rest lens flat',
    isGood: false,
    blurRadius: 6,
  },
  {
    id: 'dark',
    badge: 'Too dark',
    caption: 'Turn on LED',
    isGood: false,
    darken: true,
  },
];

const QUALITY_CHECKLIST = [
  'Clip the 200× lens squarely over your main back camera',
  'Rest the lens collar flat on the fabric at 1× zoom',
  'Turn on the lens LED or fill light if dim',
  'Hold steady until individual threads look sharp',
];

type ScanGuideFloatProps = {
  visible: boolean;
  onDismiss: () => void;
  onShow: () => void;
  topOffset?: number;
};

export function ScanGuideFloat({ visible, onDismiss, onShow, topOffset = 12 }: ScanGuideFloatProps) {
  return (
    <>
      {!visible ? (
        <Pressable
          style={[styles.infoButton, { top: topOffset }]}
          onPress={onShow}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Show scan quality guide"
          testID="scan-guide-show-button">
          <Info size={16} color={BrandColors.white} strokeWidth={2.5} />
        </Pressable>
      ) : null}

      {visible ? (
        <>
          <Pressable
            style={styles.backdrop}
            onPress={onDismiss}
            accessibilityRole="button"
            accessibilityLabel="Dismiss scan quality guide"
          />
          <View style={styles.cardWrap} pointerEvents="box-none">
            <View style={styles.card} testID="scan-guide-card">
              <View style={styles.cardHeader}>
                <Image
                  source={LENS_ILLUSTRATION}
                  style={styles.headerIllustration}
                  contentFit="contain"
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                />
                <View style={styles.headerText}>
                  <Text style={styles.cardTitle}>200× Lens Scan Guide</Text>
                  <Text style={styles.cardSubtitle}>Match the sharp macro example below</Text>
                </View>
                <Pressable
                  onPress={onDismiss}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss guide">
                  <X size={16} color="rgba(255,255,255,0.85)" strokeWidth={2.5} />
                </Pressable>
              </View>

              <View style={styles.examplesRow}>
                {VISUAL_EXAMPLES.map((example) => (
                  <View key={example.id} style={styles.exampleItem}>
                    <View
                      style={[
                        styles.thumbFrame,
                        example.isGood ? styles.thumbFrameGood : styles.thumbFrameBad,
                      ]}>
                      <Image
                        source={MACRO_SAMPLE}
                        style={styles.thumbImage}
                        contentFit="cover"
                        blurRadius={example.blurRadius}
                        accessibilityLabel={`${example.badge}: ${example.caption}`}
                      />
                      {example.darken ? <View style={styles.darkOverlay} pointerEvents="none" /> : null}
                      <View
                        style={[
                          styles.badge,
                          example.isGood ? styles.badgeGood : styles.badgeBad,
                        ]}>
                        {example.isGood ? (
                          <Check size={10} color={BrandColors.white} strokeWidth={3} />
                        ) : (
                          <X size={10} color={BrandColors.white} strokeWidth={3} />
                        )}
                        <Text style={styles.badgeText}>{example.badge}</Text>
                      </View>
                    </View>
                    <Text style={styles.exampleCaption} numberOfLines={1}>
                      {example.caption}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={styles.checklist}>
                {QUALITY_CHECKLIST.map((item) => (
                  <View key={item} style={styles.checkRow}>
                    <CircleCheck size={15} color={BrandColors.gradientStart} strokeWidth={2.25} />
                    <Text style={styles.checkText}>{item}</Text>
                  </View>
                ))}
              </View>

              <Pressable
                style={({ pressed }) => [styles.gotItButton, pressed && styles.gotItPressed]}
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel="Got it, start scanning"
                testID="scan-guide-got-it">
                <Text style={styles.gotItText}>Got it</Text>
              </Pressable>
            </View>
          </View>
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  infoButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  cardWrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: 'rgba(15, 23, 32, 0.9)',
    borderRadius: 20,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIllustration: {
    width: 34,
    height: 34,
  },
  headerText: {
    flex: 1,
    gap: 1,
  },
  cardTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: BrandColors.white,
  },
  cardSubtitle: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.72)',
  },
  examplesRow: {
    flexDirection: 'row',
    gap: 8,
  },
  exampleItem: {
    flex: 1,
    gap: 5,
    alignItems: 'center',
  },
  thumbFrame: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1.5,
    backgroundColor: '#101820',
  },
  thumbFrameGood: {
    borderColor: '#4ADE80',
  },
  thumbFrameBad: {
    borderColor: '#F87171',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  darkOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
  },
  badge: {
    position: 'absolute',
    top: 5,
    left: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeGood: {
    backgroundColor: 'rgba(22, 163, 74, 0.92)',
  },
  badgeBad: {
    backgroundColor: 'rgba(220, 38, 38, 0.92)',
  },
  badgeText: {
    fontFamily: Fonts.semiBold,
    fontSize: 10,
    color: BrandColors.white,
    lineHeight: 12,
  },
  exampleCaption: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.88)',
    textAlign: 'center',
  },
  checklist: {
    gap: 7,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkText: {
    flex: 1,
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255, 255, 255, 0.92)',
  },
  gotItButton: {
    marginTop: 2,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gotItPressed: {
    opacity: 0.88,
  },
  gotItText: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: BrandColors.white,
  },
});
