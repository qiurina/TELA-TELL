import type { SupportedFabric } from '@/data/fabrics/fabrics';
import {
  buildSensitivityCaution,
  SENSITIVITY_CAUTION_COPY,
} from '@/features/results/lib/sensitivity-caution';

const COMPOSITIONS = [
  { material: 'Silk', percentage: 80 },
  { material: 'Cotton', percentage: 20 },
];

function build(
  sensitiveFabrics: SupportedFabric[],
  overrides: Partial<Parameters<typeof buildSensitivityCaution>[0]> = {},
) {
  return buildSensitivityCaution({
    sensitiveFabrics,
    dominantFabric: 'Silk',
    compositions: COMPOSITIONS,
    safety: 'unclear',
    syntheticCaution: 'reported',
    ...overrides,
  });
}

describe('buildSensitivityCaution', () => {
  it('has nothing to say for an ordinary result', () => {
    expect(build(['Silk'], { safety: 'none' })).toBeNull();
  });

  it('has nothing to say when the person has no sensitivity list', () => {
    expect(build([])).toBeNull();
  });

  it('keeps the usual reminder when a predicted main fabric is on the list', () => {
    const result = build(['Silk']);
    expect(result?.alert?.conflictDetected).toBe(true);
    expect(result?.alert?.sensitiveFabric).toBe('Silk');
  });

  it('keeps the reminder for a sensitive fabric that is only a secondary match', () => {
    expect(build(['Cotton'])?.alert?.conflictDetected).toBe(true);
  });

  it('never gives the all-clear "no match" card, because nothing can be cleared', () => {
    const result = build(['Wool']);
    expect(result?.alert).toBeNull();
    for (const sensitive of [['Wool'], ['Linen'], ['Polyester'], ['Silk'], ['Cotton', 'Leather']] as SupportedFabric[][]) {
      const alert = build(sensitive)?.alert;
      expect(alert == null || alert.conflictDetected === true).toBe(true);
    }
  });

  it('always explains that matching is paused, for "material unclear"', () => {
    for (const sensitive of [['Wool'], ['Silk'], ['Polyester']] as SupportedFabric[][]) {
      expect(build(sensitive)?.notices[0]).toBe(SENSITIVITY_CAUTION_COPY.unclear);
    }
    expect(SENSITIVITY_CAUTION_COPY.unclear).toMatch(/paused/i);
    expect(SENSITIVITY_CAUTION_COPY.unclear).toMatch(/material is unclear/i);
  });

  it('uses the paused wording for the middle tier', () => {
    const result = build(['Wool'], { safety: 'caution', syntheticCaution: 'possible' });
    expect(result?.notices[0]).toBe(SENSITIVITY_CAUTION_COPY.caution);
    expect(SENSITIVITY_CAUTION_COPY.caution).toMatch(/until this fiber is confirmed/i);
  });

  it('warns about a possible synthetic or imitation material only when the list includes synthetic fibers', () => {
    expect(build(['Polyester'])?.notices).toEqual([
      SENSITIVITY_CAUTION_COPY.unclear,
      SENSITIVITY_CAUTION_COPY.syntheticReported,
    ]);
    expect(build(['Wool'])?.notices).toEqual([SENSITIVITY_CAUTION_COPY.unclear]);
  });

  it.each(['Polyester', 'Nylon', 'Acrylic', 'Spandex', 'Rayon'] as SupportedFabric[])(
    'treats %s on the list as a reason for the synthetic caution',
    (fabric) => {
      expect(build([fabric])?.notices).toContain(SENSITIVITY_CAUTION_COPY.syntheticReported);
    },
  );

  it.each(['Cotton', 'Wool', 'Silk', 'Linen', 'Leather', 'Suede', 'Abaca'] as SupportedFabric[])(
    'does not add the synthetic caution for %s alone',
    (fabric) => {
      const notices = build([fabric])?.notices ?? [];
      expect(notices).not.toContain(SENSITIVITY_CAUTION_COPY.syntheticReported);
      expect(notices).not.toContain(SENSITIVITY_CAUTION_COPY.syntheticPossible);
    },
  );

  it('says only that a look-alike cannot be ruled out when synthetic is merely possible', () => {
    expect(build(['Nylon'], { safety: 'caution', syntheticCaution: 'possible' })?.notices).toEqual([
      SENSITIVITY_CAUTION_COPY.caution,
      SENSITIVITY_CAUTION_COPY.syntheticPossible,
    ]);
  });

  it('adds no synthetic caution when nothing about synthetic is recorded', () => {
    expect(build(['Nylon'], { syntheticCaution: 'none' })?.notices).toEqual([SENSITIVITY_CAUTION_COPY.unclear]);
  });

  it('never states that the material is safe, natural or fine', () => {
    const copy = Object.values(SENSITIVITY_CAUTION_COPY).join('\n');
    expect(copy).not.toMatch(/\bsafe\b|natural|hypoallergenic|no conflict|nothing found|all clear/i);
  });

  it('warns users with synthetic sensitivities on syntheticMaterialOverride even when safety is none', () => {
    expect(
      build(['Polyester'], { safety: 'none', syntheticMaterialOverride: true }),
    ).toEqual({
      alert: null,
      notices: [SENSITIVITY_CAUTION_COPY.syntheticReported],
    });
    expect(
      build(['Cotton'], { safety: 'none', syntheticMaterialOverride: true }),
    ).toBeNull();
  });
});
