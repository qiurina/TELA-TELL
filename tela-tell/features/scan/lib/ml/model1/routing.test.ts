import {
  routeEligibilityScore,
  routeThreeCaptures,
} from '@/features/scan/lib/ml/model1/routing';

describe('Model 1 frozen routing', () => {
  it('uses the frozen inclusive score boundaries', () => {
    expect(routeEligibilityScore(0)).toBe('non_fabric');
    expect(routeEligibilityScore(0.1)).toBe('non_fabric');
    expect(routeEligibilityScore(0.100001)).toBe('uncertain');
    expect(routeEligibilityScore(0.699999)).toBe('uncertain');
    expect(routeEligibilityScore(0.7)).toBe('fabric');
    expect(routeEligibilityScore(1)).toBe('fabric');
    expect(routeEligibilityScore(Number.NaN)).toBe('uncertain');
  });

  it('requires unanimous decisions from exactly three captures', () => {
    expect(routeThreeCaptures(['fabric', 'fabric', 'fabric'])).toBe('fabric');
    expect(routeThreeCaptures(['non_fabric', 'non_fabric', 'non_fabric'])).toBe('non_fabric');
    expect(routeThreeCaptures(['fabric', 'fabric', 'uncertain'])).toBe('uncertain');
    expect(routeThreeCaptures(['fabric', 'fabric'])).toBe('uncertain');
    expect(routeThreeCaptures(['non_fabric', 'non_fabric', 'non_fabric', 'non_fabric'])).toBe(
      'uncertain',
    );
  });
});

