import {
  MODEL1_FABRIC_MIN,
  MODEL1_NON_FABRIC_MAX,
  MODEL1_REQUIRED_CAPTURES,
} from '@/features/scan/lib/ml/model1/constants';
import type { MaterialEligibilityRoute } from '@/features/scan/lib/ml/model1/types';

export function routeEligibilityScore(score: number): MaterialEligibilityRoute {
  if (!Number.isFinite(score)) return 'uncertain';
  if (score <= MODEL1_NON_FABRIC_MAX) return 'non_fabric';
  if (score >= MODEL1_FABRIC_MIN) return 'fabric';
  return 'uncertain';
}

export function routeThreeCaptures(
  routes: MaterialEligibilityRoute[],
): MaterialEligibilityRoute {
  if (routes.length !== MODEL1_REQUIRED_CAPTURES) return 'uncertain';
  if (routes.every((route) => route === 'fabric')) return 'fabric';
  if (routes.every((route) => route === 'non_fabric')) return 'non_fabric';
  return 'uncertain';
}

