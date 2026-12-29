export type MaterialEligibilityRoute = 'fabric' | 'non_fabric' | 'uncertain';

export type MaterialEligibilityReason =
  | 'model_scores'
  | 'capture_count'
  | 'lens_unconfirmed'
  | 'capture_domain'
  | 'quality_unchecked'
  | 'quality_overridden';

export type LegacyEligibilityReason = Exclude<
  MaterialEligibilityReason,
  'model_scores' | 'lens_unconfirmed'
>;

export type EligibilityWorkflow =
  | 'verified_200x_model1'
  | 'live_assumed_200x_model1'
  | 'model1_uncertain_user_confirmed'
  | 'gallery_model1_fabric_user_confirmed'
  | 'gallery_model1_uncertain_user_confirmed'
  | 'legacy_user_confirmed';

export type CaptureEligibilityPrediction = {
  capture: number;
  score: number;
  route: MaterialEligibilityRoute;
};

export type MaterialEligibilityResult = {
  candidateId: string;
  modelVersion: string;
  modelSha256: string;
  nonFabricMax: number;
  fabricMin: number;
  captureCount: number;
  captures: CaptureEligibilityPrediction[];
  route: MaterialEligibilityRoute;
  reason: MaterialEligibilityReason;
  inferenceMs: number;
  totalMs: number;
  researchOnly: true;
};

