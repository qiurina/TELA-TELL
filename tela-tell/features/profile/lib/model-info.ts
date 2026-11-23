import type { ModelMode, ModelPlan } from '@/features/scan/lib/ml/model-config';

// What Settings → About says about the model setting. It describes how the app is CONFIGURED.
// It never says the model loaded or ran, because only the setting is checked here.

export const MODEL_INFO_COPY = {
  title: 'Model',
  modelLabel: 'Configured model',
  versionLabel: 'Version',
  original: 'Original 12-class model',
  development: 'Development 37-subclass model',
  developmentNote: 'For development testing only. Results are not validated.',
  unavailableNote: 'The development model was requested but is not available, so the original model is used.',
  settingNote: "This shows the app's setting. It does not check that the model loaded.",
};

export type ModelInfo = {
  title: string;
  rows: { label: string; value: string }[];
  notes: string[];
};

export function describeModelConfiguration(input: {
  requestedMode: ModelMode;
  plan: ModelPlan;
  originalVersion: string;
}): ModelInfo {
  if (input.plan.mode === 'sub37') {
    return {
      title: MODEL_INFO_COPY.title,
      rows: [
        { label: MODEL_INFO_COPY.modelLabel, value: MODEL_INFO_COPY.development },
        { label: MODEL_INFO_COPY.versionLabel, value: input.plan.version },
      ],
      notes: [MODEL_INFO_COPY.developmentNote, MODEL_INFO_COPY.settingNote],
    };
  }

  const fellBack = input.requestedMode === 'sub37';
  return {
    title: MODEL_INFO_COPY.title,
    rows: [
      { label: MODEL_INFO_COPY.modelLabel, value: MODEL_INFO_COPY.original },
      { label: MODEL_INFO_COPY.versionLabel, value: input.originalVersion },
    ],
    notes: [...(fellBack ? [MODEL_INFO_COPY.unavailableNote] : []), MODEL_INFO_COPY.settingNote],
  };
}
