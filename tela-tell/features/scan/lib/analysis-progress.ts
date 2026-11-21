export type AnalysisProgress =
  | { stage: 'loading_eligibility_model' }
  | { stage: 'checking_eligibility_photo'; photo: number; photos: number }
  | { stage: 'loading_model' }
  | { stage: 'reading_photo'; photo: number; photos: number }
  | { stage: 'saving' };

export type AnalysisProgressListener = (progress: AnalysisProgress) => void;

export function analysisProgressTitle(progress: AnalysisProgress | null): string {
  if (
    progress?.stage === 'loading_eligibility_model' ||
    progress?.stage === 'checking_eligibility_photo'
  ) {
    return 'Checking material...';
  }
  if (progress?.stage === 'saving') return 'Saving Scan';
  return 'Identifying Fabric';
}

export function analysisProgressFraction(progress: AnalysisProgress | null): number {
  if (!progress) return 0.05;
  switch (progress.stage) {
    case 'loading_eligibility_model':
      return 0.1;
    case 'checking_eligibility_photo':
      return 0.2 + 0.65 * ((progress.photo - 1) / Math.max(1, progress.photos));
    case 'loading_model':
      return 0.1;
    case 'reading_photo':
      return 0.2 + 0.65 * ((progress.photo - 1) / Math.max(1, progress.photos));
    case 'saving':
      return 0.92;
  }
}

export function analysisProgressLabel(progress: AnalysisProgress | null): string {
  if (progress?.stage === 'loading_eligibility_model') return 'Preparing your photo...';
  if (progress?.stage === 'checking_eligibility_photo') {
    return progress.photos > 1 ? `Photo ${progress.photo} of ${progress.photos}` : 'Checking photo...';
  }
  if (!progress || progress.stage === 'loading_model') return 'Preparing the fabric identifier…';
  if (progress.stage === 'saving') return 'Saving your scan…';
  return progress.photos > 1
    ? `Identifying fabric · photo ${progress.photo} of ${progress.photos}`
    : 'Identifying fabric…';
}
