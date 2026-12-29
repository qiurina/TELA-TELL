import { SUPPORTED_FABRICS } from '@/data/fabrics/fabrics';
import {
  formatSubtypePreview,
  getFabricSubtypes,
  getParentSubtypeSummary,
} from '@/features/fabrics/lib/fabric-subtypes';

describe('fabric-subtypes (Fiber Guide taxonomy sync)', () => {
  it('covers all 12 parent fabrics and all 37 active taxonomy entries', () => {
    const total = SUPPORTED_FABRICS.reduce(
      (sum, fabric) => sum + getFabricSubtypes(fabric).length,
      0,
    );
    expect(total).toBe(37);
    for (const fabric of SUPPORTED_FABRICS) {
      expect(getFabricSubtypes(fabric).length).toBeGreaterThan(0);
    }
  });

  it('marks Suede Gamusa and Leatherette as Synthetic faux so Fiber Guide matches Scan Results', () => {
    const suede = getParentSubtypeSummary('Suede');
    expect(suede.allSyntheticOverrides).toBe(true);
    expect(suede.catalogBadgeLabel).toBe('Synthetic faux');
    expect(suede.items).toEqual([
      expect.objectContaining({ name: 'Suede Gamusa', status: 'synthetic', badgeLabel: 'Synthetic' }),
    ]);

    const leather = getParentSubtypeSummary('Leather');
    expect(leather.allSyntheticOverrides).toBe(true);
    expect(leather.catalogBadgeLabel).toBe('Synthetic faux');
    expect(leather.items).toEqual([
      expect.objectContaining({ name: 'Leatherette', status: 'synthetic', badgeLabel: 'Synthetic' }),
    ]);
  });

  it('reflects mixed natural, check-tag, and synthetic types under Silk and Wool', () => {
    const silk = getParentSubtypeSummary('Silk');
    expect(silk.hasMixedOrCaveat).toBe(true);
    expect(silk.catalogBadgeLabel).toBe('Includes faux & satin');
    expect(silk.items.find((item) => item.name === 'Synthetic Silk Velvet')?.status).toBe('synthetic');
    expect(silk.items.find((item) => item.name === 'Satin Silk')?.status).toBe('check_tag');
    expect(silk.items.find((item) => item.name === 'Jacquard Silk')?.status).toBe('not_plastic');

    const wool = getParentSubtypeSummary('Wool');
    expect(wool.hasMixedOrCaveat).toBe(true);
    expect(wool.catalogBadgeLabel).toBe('Check tag on felt');
    expect(wool.items.find((item) => item.name === 'Wool Felt')?.status).toBe('check_tag');
    expect(wool.items.find((item) => item.name === 'Wool Tweed')?.status).toBe('not_plastic');
  });

  it('keeps Rayon non-contradictory (Not plastic) and synthetics labeled with shedding estimates', () => {
    expect(getParentSubtypeSummary('Rayon').catalogBadgeLabel).toBe('Not plastic');
    expect(getParentSubtypeSummary('Polyester').catalogBadgeLabel).toBe('Est. High shedding');
    expect(getParentSubtypeSummary('Nylon').catalogBadgeLabel).toBe('Est. Mod. shedding');
    expect(getParentSubtypeSummary('Cotton').catalogBadgeLabel).toBe('Not plastic');
  });

  it('formats concise non-repetitive preview strings for catalog cards', () => {
    const cotton = getFabricSubtypes('Cotton');
    expect(formatSubtypePreview(cotton, 'Cotton')).toBe('Corduroy, Denim, Flannel +5 more');
    const suede = getFabricSubtypes('Suede');
    expect(formatSubtypePreview(suede, 'Suede')).toBe('Suede Gamusa');
  });
});
