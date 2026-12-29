import type { ImageSourcePropType } from 'react-native';

import type { SupportedFabric } from '@/data/fabrics/fabrics';
import type { GarmentCondition } from '@/data/scans/garment-condition';
import type { UnsureReason } from '@/data/scans/scan-confidence';
import type { FiberBadge } from '@/features/results/lib/fiber-badge';
import type { DeclaredLabelStatus } from '@/features/scan/lib/declared-label';
import type { LightingReading, LightingWarning } from '@/features/scan/lib/ml/lighting';
import type {
  EligibilityWorkflow,
  MaterialEligibilityResult,
} from '@/features/scan/lib/ml/model1/types';

export type FabricComposition = {
  material: string;
  percentage: number;
};

export type CareInstruction = {
  text: string;
  recommended: boolean;
};

export type FabricProfile = {
  texture: string;
  weave: string;
  breathability: string;
  durability: string;
  stretch: string;
  careInstructions: CareInstruction[];
  useCases: string[];
};

export type SuitabilityLevel = 'Excellent' | 'Good' | 'Fair' | 'Poor';

export type GarmentPurposeItem = {
  purpose: string;
  suitability: SuitabilityLevel;
  note: string;
};

export type EcoClaimKind = 'fact' | 'certification' | 'benefit' | 'tradeoff';

export type EcoClaim = {
  kind: EcoClaimKind;
  text: string;
  sourceIds?: string[];
  aspect?: string;
  basisOnly?: boolean;
};

export type ScanRecommendations = {
  garmentPurposes: GarmentPurposeItem[];
};

export type CaptureType = 'live_camera' | 'system_camera' | 'gallery';

export type SharpnessCheckStatus = 'passed' | 'overridden' | 'unchecked';

export type ScanEligibilityMeta = MaterialEligibilityResult & {
  lensConfirmed: boolean;
  model1Approved: boolean;
  model1Evaluated: boolean;
  workflow: EligibilityWorkflow;
  userConfirmedModel2: boolean;
};

export type MaterialCheckStatus = 'prototype_fabric' | 'unverified' | 'unavailable';

export type ScanCaptureMeta = {
  captureType: CaptureType;
  clipOnLens?: boolean;
  zoomFactor?: number;
  modelVersion: string;
  burstCount: number;
  inferenceMs: number;
  totalMs: number;
  sharpness: number | null;
  sharpnessPerPhoto?: (number | null)[];
  sharpnessCheck: SharpnessCheckStatus;
  lighting?: {
    perPhoto: (LightingReading | null)[];
    warnings: LightingWarning[];
  };
  eligibility?: ScanEligibilityMeta;
};

export type ConstructionKind = 'knit' | 'woven' | 'other' | 'unknown';

export type ScanTesterFields = {
  careLabelComposition?: string;
  construction?: ConstructionKind;
  colour?: string;
  garmentId?: string;
};

// Optional and not shown anywhere yet. Saved next to the main-fabric result, never inside
// `compositions`. These are model prediction scores, not fiber composition.
export type ScanSubclassItem = {
  // Exact label from the 37-subclass taxonomy, "Parent/Name".
  id: string;
  name: string;
  // Score inside the selected main fabric, 0 to 100.
  score: number;
  // Overall share across all subclasses, 0 to 100 (optional for older saved scans).
  jointPercent?: number;
};

export type ScanSubclasses = {
  // Which taxonomy the ids belong to; anything else is ignored.
  taxonomyId: string;
  // Version of the model that produced the scores.
  modelVersion: string;
  // The selected main fabric; must equal the scan's dominant fabric.
  parent: SupportedFabric;
  // Best first, 1 to 3 items.
  items: ScanSubclassItem[];
  // True when the single highest-scoring subclass belongs to a different parent than `parent`.
  hierarchicalDisagreement?: boolean;
};

export type ScanResult = {
  id: string;
  createdAt?: string;
  dominantFabric: string;
  compositions: FabricComposition[];
  confidence: number;
  scannedAt: string;
  scannedAtDate: string;
  sellerLabel?: string;
  imageUri?: string | null;
  garmentCondition?: GarmentCondition;
  capture?: ScanCaptureMeta;
  testerFields?: ScanTesterFields;
  subclasses?: ScanSubclasses;
  mislabeling: {
    detected: boolean;
    title: string;
    message: string;
  };
  profile: FabricProfile;
  recommendations: ScanRecommendations;
};

export function resolveScanId(rawId: string | string[] | undefined): string {
  if (Array.isArray(rawId)) {
    return rawId[0] ?? '';
  }

  return rawId ?? '';
}

export type RecentScanPreview = {
  id: string;
  primaryFabric: string;
  composition: string;
  scannedAt: string;
  scannedAtDate: string;
  mislabeling: boolean;
  fiberBadgeKind?: FiberBadge['kind'] | null;
  labelStatus?: DeclaredLabelStatus;
  unsure?: boolean;
  unsureReason?: UnsureReason | null;
  // Set only when the material is unclear or not confirmed. The card then shows no "Not synthetic"
  // or "Label matches" claim and calls the result a possible AI match.
  materialSafety?: 'caution' | 'unclear';
  closestCandidates?: { material: string; percentage: number }[];
  captureType?: CaptureType | null;
  materialCheckStatus?: MaterialCheckStatus;
  sellerLabel?: string;
  image: ImageSourcePropType;
  isFavorite?: boolean;
  deletedAt?: string | null;
  daysRemaining?: number;
};
