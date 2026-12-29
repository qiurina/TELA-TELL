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
  it('shows the standard 12-fabric model and its build when default is configured', () => {
    const info = describe_('legacy12', LEGACY);
    expect(info.rows).toEqual([
      { label: 'Scanner', value: 'Standard 12-fabric model' },
      { label: 'Build', value: ORIGINAL_VERSION },
    ]);
    expect(info.notes).toEqual([]);
  });

  it('shows the preview 37-fabric model and a short testing note when configured', () => {
    const info = describe_('sub37', SUB37);
    expect(info.rows).toEqual([
      { label: 'Scanner', value: 'Preview 37-fabric model' },
      { label: 'Build', value: DEV_VERSION },
    ]);
    expect(info.notes).toEqual([MODEL_INFO_COPY.developmentNote]);
  });

  it('notes plainly when the preview model was asked for but the standard model is used', () => {
    const info = describe_('sub37', LEGACY);
    expect(info.rows[0].value).toBe('Standard 12-fabric model');
    expect(info.rows[1].value).toBe(ORIGINAL_VERSION);
    expect(info.notes).toEqual([MODEL_INFO_COPY.unavailableNote]);
  });

  it('never shows the preview version while the standard model is the one configured', () => {
    for (const requested of ['legacy12', 'sub37'] as const) {
      expect(JSON.stringify(describe_(requested, LEGACY))).not.toContain(DEV_VERSION);
    }
  });

  it('never claims the model loaded, ran, or is verified', () => {
    for (const info of [describe_('legacy12', LEGACY), describe_('sub37', SUB37), describe_('sub37', LEGACY)]) {
      expect(JSON.stringify([info.rows, info.notes])).not.toMatch(
        /\bloaded\b|\bloads\b|running|working|ready|active|verified|approved|accurate/i,
      );
    }
  });

  it('keeps it concise: two rows and at most one note', () => {
    for (const info of [describe_('legacy12', LEGACY), describe_('sub37', SUB37), describe_('sub37', LEGACY)]) {
      expect(info.rows).toHaveLength(2);
      expect(info.notes.length).toBeLessThanOrEqual(1);
    }
  });
});
