import { describeModelConfiguration, MODEL_INFO_COPY } from '@/features/profile/lib/model-info';
import type { ModelPlan } from '@/features/scan/lib/ml/model-config';

const ORIGINAL_VERSION = 'efficientnet-lite0-grayscale-6a47bf37';
const DEV_VERSION = 'efficientnet-lite0-sub37-dev-2af94c56';

const LEGACY: ModelPlan = { mode: 'legacy12' };
const SUB37: ModelPlan = { mode: 'sub37', version: DEV_VERSION, loadAsset: () => 1 };

function describe_(requestedMode: 'legacy12' | 'sub37', plan: ModelPlan) {
  return describeModelConfiguration({ requestedMode, plan, originalVersion: ORIGINAL_VERSION });
}

describe('describeModelConfiguration', () => {
  it('says the original 12-class model, with its version, when that is configured', () => {
    const info = describe_('legacy12', LEGACY);
    expect(info.title).toBe('Model');
    expect(info.rows).toEqual([
      { label: 'Configured model', value: 'Original 12-class model' },
      { label: 'Version', value: ORIGINAL_VERSION },
    ]);
    expect(info.notes).toEqual([MODEL_INFO_COPY.settingNote]);
  });

  it('says the development 37-subclass model, with its development version, when that is configured', () => {
    const info = describe_('sub37', SUB37);
    expect(info.rows).toEqual([
      { label: 'Configured model', value: 'Development 37-subclass model' },
      { label: 'Version', value: DEV_VERSION },
    ]);
    expect(info.notes).toEqual([MODEL_INFO_COPY.developmentNote, MODEL_INFO_COPY.settingNote]);
  });

  it('says the development model is for testing only and not validated', () => {
    expect(MODEL_INFO_COPY.developmentNote).toBe('For development testing only. Results are not validated.');
  });

  it('says plainly when the development model was asked for but the original is used instead', () => {
    const info = describe_('sub37', LEGACY);
    expect(info.rows[0].value).toBe('Original 12-class model');
    expect(info.rows[1].value).toBe(ORIGINAL_VERSION);
    expect(info.notes).toEqual([MODEL_INFO_COPY.unavailableNote, MODEL_INFO_COPY.settingNote]);
  });

  it('never shows the development version while the original model is the one configured', () => {
    for (const requested of ['legacy12', 'sub37'] as const) {
      expect(JSON.stringify(describe_(requested, LEGACY))).not.toContain(DEV_VERSION);
    }
  });

  it('says it describes the setting and does not claim the model loaded, ran or works', () => {
    expect(MODEL_INFO_COPY.settingNote).toBe("This shows the app's setting. It does not check that the model loaded.");
    for (const info of [describe_('legacy12', LEGACY), describe_('sub37', SUB37), describe_('sub37', LEGACY)]) {
      const withoutSettingNote = JSON.stringify([info.title, info.rows, info.notes.filter((n) => n !== MODEL_INFO_COPY.settingNote)]);
      expect(withoutSettingNote).not.toMatch(/\bloaded\b|\bloads\b|running|working|ready|active|verified|approved|accurate/i);
      expect(info.notes).toContain(MODEL_INFO_COPY.settingNote);
    }
  });

  it('keeps it short: two rows and at most two notes', () => {
    for (const info of [describe_('legacy12', LEGACY), describe_('sub37', SUB37), describe_('sub37', LEGACY)]) {
      expect(info.rows).toHaveLength(2);
      expect(info.notes.length).toBeLessThanOrEqual(2);
    }
  });
});
