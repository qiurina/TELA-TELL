import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { showAlert } from '@/components/ui/alert-dialog';
import { Check, Microscope, X } from '@/components/ui/lucide-icons';
import { BrandColors } from '@/constants/brand';
import { Fonts } from '@/constants/fonts';
import type {
  ConstructionKind,
  ScanCaptureMeta,
  ScanTesterFields,
} from '@/data/scans/mock-data';
import { updateScanTesterFields } from '@/db/scans';
import { describeScanDetails } from '@/features/results/lib/scan-details';
import {
  CONSTRUCTION_OPTIONS,
  normalizeTesterFields,
  TESTER_FIELD_MAX_LENGTH,
} from '@/features/results/lib/tester-fields';

type TestDetailsCardProps = {
  visible: boolean;
  onClose: () => void;
  scanId: string;
  capture?: ScanCaptureMeta | null;
  testerFields?: ScanTesterFields;
  onSaved?: () => void;
};

export function TestDetailsCard({
  visible,
  onClose,
  scanId,
  capture,
  testerFields,
  onSaved,
}: TestDetailsCardProps) {
  const [garmentId, setGarmentId] = useState(testerFields?.garmentId ?? '');
  const [careLabelComposition, setCareLabelComposition] = useState(
    testerFields?.careLabelComposition ?? '',
  );
  const [colour, setColour] = useState(testerFields?.colour ?? '');
  const [construction, setConstruction] = useState<ConstructionKind | undefined>(
    testerFields?.construction,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setGarmentId(testerFields?.garmentId ?? '');
    setCareLabelComposition(testerFields?.careLabelComposition ?? '');
    setColour(testerFields?.colour ?? '');
    setConstruction(testerFields?.construction);
    setSavedNotice(false);
  }, [
    visible,
    scanId,
    testerFields?.garmentId,
    testerFields?.careLabelComposition,
    testerFields?.colour,
    testerFields?.construction,
  ]);

  const details = useMemo(() => describeScanDetails(capture), [capture]);

  const subtitle = useMemo(() => {
    if (!details.recorded || !capture) {
      return 'Capture metrics & field-test notes';
    }
    const parts = [details.summary, `${capture.inferenceMs} ms model`, `${capture.totalMs} ms total`];
    if (capture.zoomFactor !== undefined) {
      parts.push(`${capture.zoomFactor.toFixed(1)}× zoom`);
    }
    return parts.join(' · ');
  }, [capture, details.recorded, details.summary]);

  if (!visible) {
    return null;
  }

  const handleSave = async () => {
    if (isSaving || !scanId) return;
    setIsSaving(true);
    setSavedNotice(false);
    try {
      const normalized = normalizeTesterFields({
        garmentId,
        careLabelComposition,
        colour,
        construction,
      });
      const updated = await updateScanTesterFields(scanId, normalized);
      if (!updated) {
        showAlert('Could not save test notes', 'This scan could not be updated.');
        return;
      }
      setSavedNotice(true);
      onSaved?.();
    } catch {
      showAlert('Could not save test notes', 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}>
      <View style={styles.root} testID="test-details-modal">
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close test details"
        />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardView}
          pointerEvents="box-none">
          <View style={styles.sheet} testID="test-details-body">
            <View style={styles.handle} />

            <View style={styles.header}>
              <View style={styles.headerIcon}>
                <Microscope size={16} color={BrandColors.primaryDark} strokeWidth={2.25} />
              </View>
              <View style={styles.headerText}>
                <Text style={styles.title}>Test Details & Notes</Text>
                <Text style={styles.subtitle} numberOfLines={2}>
                  {subtitle}
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close test details"
                testID="test-details-close">
                <X size={20} color={BrandColors.textMuted} strokeWidth={2.25} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}>
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Capture Summary</Text>
                {details.rows.map((row) => (
                  <View key={row.label} style={styles.metricRow}>
                    <Text style={styles.metricLabel}>{row.label}</Text>
                    <Text style={styles.metricValue}>{row.value}</Text>
                  </View>
                ))}
              </View>

              {details.technical.length > 0 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Technical Readings</Text>
                  {details.technical.map((row) => (
                    <View key={row.label} style={styles.metricRow}>
                      <Text style={styles.metricLabel}>{row.label}</Text>
                      <Text style={styles.metricValue}>{row.value}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Field-Test Notes</Text>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Garment / Specimen ID</Text>
                  <TextInput
                    style={styles.input}
                    value={garmentId}
                    onChangeText={(text) => {
                      setGarmentId(text);
                      setSavedNotice(false);
                    }}
                    maxLength={TESTER_FIELD_MAX_LENGTH.garmentId}
                    placeholder="e.g. UKAY-014"
                    placeholderTextColor={BrandColors.textMuted}
                    testID="tester-garment-id-input"
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Care-label composition (as printed)</Text>
                  <TextInput
                    style={styles.input}
                    value={careLabelComposition}
                    onChangeText={(text) => {
                      setCareLabelComposition(text);
                      setSavedNotice(false);
                    }}
                    maxLength={TESTER_FIELD_MAX_LENGTH.careLabelComposition}
                    placeholder="e.g. 65% Polyester, 35% Cotton"
                    placeholderTextColor={BrandColors.textMuted}
                    testID="tester-care-label-input"
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Fabric construction</Text>
                  <View style={styles.chipRow}>
                    {CONSTRUCTION_OPTIONS.map((option) => {
                      const active = construction === option.value;
                      return (
                        <Pressable
                          key={option.value}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => {
                            setConstruction((prev) =>
                              prev === option.value ? undefined : option.value,
                            );
                            setSavedNotice(false);
                          }}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          testID={`tester-construction-${option.value}`}>
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {option.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Garment colour</Text>
                  <TextInput
                    style={styles.input}
                    value={colour}
                    onChangeText={(text) => {
                      setColour(text);
                      setSavedNotice(false);
                    }}
                    maxLength={TESTER_FIELD_MAX_LENGTH.colour}
                    placeholder="e.g. Navy blue"
                    placeholderTextColor={BrandColors.textMuted}
                    testID="tester-colour-input"
                  />
                </View>

                <Pressable
                  style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
                  onPress={() => void handleSave()}
                  disabled={isSaving}
                  accessibilityRole="button"
                  testID="tester-save-button">
                  {savedNotice ? (
                    <View style={styles.saveInner}>
                      <Check size={15} color={BrandColors.white} strokeWidth={2.5} />
                      <Text style={styles.saveButtonText}>Test Notes Saved</Text>
                    </View>
                  ) : (
                    <Text style={styles.saveButtonText}>
                      {isSaving ? 'Saving...' : 'Save Test Notes'}
                    </Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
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
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  keyboardView: {
    maxHeight: '84%',
    width: '100%',
  },
  sheet: {
    backgroundColor: BrandColors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    maxHeight: '100%',
    overflow: 'hidden',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: BrandColors.borderLight,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: BrandColors.borderLight,
  },
  headerIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandColors.lavenderCard,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: BrandColors.primaryDark,
  },
  subtitle: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: BrandColors.textMuted,
  },
  body: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 28,
    gap: 16,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: BrandColors.textMuted,
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  metricLabel: {
    flex: 1,
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: BrandColors.textMuted,
  },
  metricValue: {
    flex: 1,
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: BrandColors.text,
    textAlign: 'right',
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: BrandColors.text,
  },
  input: {
    borderWidth: 1,
    borderColor: BrandColors.border,
    borderRadius: 10,
    backgroundColor: BrandColors.inputBackground,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: BrandColors.text,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BrandColors.border,
    backgroundColor: BrandColors.white,
  },
  chipActive: {
    borderColor: BrandColors.primaryDark,
    backgroundColor: BrandColors.lavenderCard,
  },
  chipText: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: BrandColors.textMuted,
  },
  chipTextActive: {
    color: BrandColors.primaryDark,
  },
  saveButton: {
    marginTop: 4,
    borderRadius: 10,
    backgroundColor: BrandColors.primaryDark,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  saveButtonText: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: BrandColors.white,
  },
});
