import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type LayoutChangeEvent,
} from 'react-native';

import { InfoSheet } from '@/components/ui/info-sheet';
import { Info, ScanLine } from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import { faintCardShadow } from '@/constants/shadows';

const SLIDE_HEIGHT = 320;

type FabricPhotoPreviewProps = {
  imageUri?: string | null;
  detectedFabric?: string;
  detectedSubtitle?: string;
  primaryClassification?: 'Synthetic' | 'Not Synthetic';
  predictedFiber?: string;
  predictionConfidence?: number;
  referenceImage?: ImageSourcePropType | null;
  referenceTitle?: string;
  scanCaption?: string;
};

export function FabricPhotoPreview({
  imageUri,
  detectedFabric,
  detectedSubtitle,
  primaryClassification,
  predictedFiber,
  predictionConfidence,
  referenceImage,
  referenceTitle,
  scanCaption,
}: FabricPhotoPreviewProps) {
  const [slideWidth, setSlideWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showClassificationInfo, setShowClassificationInfo] = useState(false);
  const detectedLabel = primaryClassification ?? detectedFabric?.trim() ?? '';
  const showDetection = Boolean(detectedLabel);
  const subtitle = detectedSubtitle?.trim() ?? '';
  const fiberLabel = predictedFiber?.trim() ?? '';
  const confidenceLabel =
    typeof predictionConfidence === 'number'
      ? `${Math.round(predictionConfidence)}% confidence score`
      : '';
  const hasReference = Boolean(referenceImage);
  const canSwipe = hasReference && slideWidth > 0;
  const referenceLabel = referenceTitle
    ? `Reference: ${referenceTitle}`
    : 'Reference';
  const footerCaption = scanCaption?.trim() || (hasReference ? 'Your scan' : '');
  const showFooter = Boolean(footerCaption || showDetection);

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextWidth = Math.round(event.nativeEvent.layout.width);
    if (nextWidth > 0 && nextWidth !== slideWidth) {
      setSlideWidth(nextWidth);
    }
  };

  const handleScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (slideWidth <= 0) {
      return;
    }
    const nextIndex = Math.round(event.nativeEvent.contentOffset.x / slideWidth);
    setActiveIndex(nextIndex);
  };

  const scanSlide = (
    <View style={[styles.slide, slideWidth > 0 ? { width: slideWidth } : styles.slideFill]}>
      {imageUri ? (
        <>
          <Image source={{ uri: imageUri }} style={styles.image} contentFit="cover" />
        </>
      ) : (
        <View style={styles.placeholder}>
          <ScanLine size={52} color={BrandColors.textMuted} strokeWidth={1.5} />
          <Text style={styles.placeholderText}>Scanned fabric photo</Text>
          <Text style={styles.placeholderHint}>Close-up capture from your phone camera</Text>
        </View>
      )}

      {showFooter ? (
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.78)']} style={styles.footerGradient}>
          {footerCaption ? <Text style={styles.slideCaption}>{footerCaption}</Text> : null}
          {showDetection ? (
            <View style={styles.classificationRow}>
              <Text style={styles.detectedLabel}>{detectedLabel}</Text>
              {primaryClassification && fiberLabel ? (
                <Pressable
                  onPress={() => setShowClassificationInfo(true)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="About the classification"
                  style={({ pressed }) => [
                    styles.infoButton,
                    pressed && styles.infoButtonPressed,
                  ]}>
                  <Info size={16} color={BrandColors.white} strokeWidth={2.25} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {fiberLabel ? (
            <Text style={styles.fiberPrediction}>Fiber prediction: {fiberLabel}</Text>
          ) : null}
          {confidenceLabel ? (
            <Text style={styles.detectedSubtitle}>{confidenceLabel}</Text>
          ) : showDetection && subtitle ? (
            <Text style={styles.detectedSubtitle}>{subtitle}</Text>
          ) : null}
        </LinearGradient>
      ) : null}
    </View>
  );

  const referenceSlide = (
    <View style={[styles.slide, { width: slideWidth }]}>
      {referenceImage ? (
        <Image source={referenceImage} style={styles.image} contentFit="cover" />
      ) : null}

      <LinearGradient colors={['transparent', 'rgba(0,0,0,0.78)']} style={styles.footerGradient}>
        <Text style={styles.slideCaption}>{referenceLabel}</Text>
        {showDetection ? <Text style={styles.detectedLabel}>{detectedLabel}</Text> : null}
        {fiberLabel ? (
          <Text style={styles.fiberPrediction}>Fiber prediction: {fiberLabel}</Text>
        ) : null}
        {confidenceLabel ? (
          <Text style={styles.detectedSubtitle}>{confidenceLabel}</Text>
        ) : showDetection && subtitle ? (
          <Text style={styles.detectedSubtitle}>{subtitle}</Text>
        ) : null}
      </LinearGradient>
    </View>
  );

  return (
    <View style={[styles.container, faintCardShadow()]} onLayout={handleLayout}>
      {canSwipe ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={handleScrollEnd}
          decelerationRate="fast"
          style={styles.pager}>
          {scanSlide}
          {referenceSlide}
        </ScrollView>
      ) : (
        scanSlide
      )}

      {hasReference ? (
        <View style={styles.dots} pointerEvents="none">
          <View style={[styles.dot, activeIndex === 0 && styles.dotActive]} />
          <View style={[styles.dot, activeIndex === 1 && styles.dotActive]} />
        </View>
      ) : null}

      {primaryClassification && fiberLabel ? (
        <InfoSheet
          visible={showClassificationInfo}
          title="About this classification"
          message={`This scan's top match is ${fiberLabel} (${primaryClassification.toLowerCase()}). The percentage is a confidence score, not actual fiber composition.`}
          icon={Info}
          onClose={() => setShowClassificationInfo(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: BrandColors.inputBackground,
    borderWidth: 1,
    borderColor: BrandColors.borderLight,
    minHeight: SLIDE_HEIGHT,
    position: 'relative',
  },
  pager: {
    minHeight: SLIDE_HEIGHT,
  },
  slide: {
    minHeight: SLIDE_HEIGHT,
    height: SLIDE_HEIGHT,
    position: 'relative',
    backgroundColor: '#101820',
    overflow: 'hidden',
  },
  slideFill: {
    width: '100%',
  },
  image: {
    width: '100%',
    height: SLIDE_HEIGHT,
  },
  placeholder: {
    flex: 1,
    minHeight: SLIDE_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 24,
  },
  placeholderText: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: BrandColors.text,
  },
  placeholderHint: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: BrandColors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  footerGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 52,
    paddingBottom: 30,
  },
  slideCaption: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.78)',
    marginBottom: 4,
  },
  detectedLabel: {
    fontFamily: Fonts.bold,
    fontSize: 23,
    color: BrandColors.white,
    lineHeight: 29,
    letterSpacing: -0.2,
  },
  classificationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  infoButtonPressed: {
    opacity: 0.72,
  },
  fiberPrediction: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: BrandColors.white,
    lineHeight: 20,
    marginTop: 5,
  },
  detectedSubtitle: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.88)',
    lineHeight: 18,
    marginTop: 3,
  },
  dots: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  dotActive: {
    backgroundColor: BrandColors.white,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
