import type { ModelMode, ModelPlan } from '@/features/scan/lib/ml/model-config';

// Describes which fabric model the app is set up to use in Settings → About.
// It never claims the model has loaded or been validated.

export const MODEL_INFO_COPY = {
  modelLabel: 'Scanner',
  versionLabel: 'Build',
  original: 'Standard 12-fabric model',
  development: 'Preview 37-fabric model',
  developmentNote: 'Preview build for testing.',
  unavailableNote: 'Preview model unavailable. Using the standard model.',
};

export type ModelInfo = {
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
      rows: [
        { label: MODEL_INFO_COPY.modelLabel, value: MODEL_INFO_COPY.development },
        { label: MODEL_INFO_COPY.versionLabel, value: input.plan.version },
      ],
      notes: [MODEL_INFO_COPY.developmentNote],
    };
  }

  const fellBack = input.requestedMode === 'sub37';
  return {
    rows: [
      { label: MODEL_INFO_COPY.modelLabel, value: MODEL_INFO_COPY.original },
      { label: MODEL_INFO_COPY.versionLabel, value: input.originalVersion },
    ],
    notes: fellBack ? [MODEL_INFO_COPY.unavailableNote] : [],
  };
}
