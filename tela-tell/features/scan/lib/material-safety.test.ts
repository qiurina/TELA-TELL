import type { ScanSubclasses } from '@/data/scans/mock-data';
import { assessShownSubclasses, resolveMaterialSafety } from '@/features/scan/lib/material-safety';
import { SUB37_TAXONOMY_ID } from '@/features/scan/lib/scan-subclasses';

const VERSION = 'sub37-test-1';
const ON = { enabled: true, approvedModelVersion: VERSION };

function saved(parent: string, ids: string[], modelVersion = VERSION): ScanSubclasses {
  return {
    taxonomyId: SUB37_TAXONOMY_ID,
    modelVersion,
    parent,
    items: ids.map((id, index) => ({ id, name: id.split('/')[1], score: 60 - index * 20 })),
  } as ScanSubclasses;
}

const item = (id: string) => ({ id });

describe('assessShownSubclasses', () => {
  it('finds nothing to flag for no subclasses, or for ordinary ones', () => {
    expect(assessShownSubclasses([])).toEqual({
      safety: 'none',
      syntheticCaution: 'none',
      syntheticMaterial: null,
    });
    expect(
      assessShownSubclasses([item('Cotton/Cotton Denim'), item('Silk/Jacquard Silk'), item('Silk/Mikado Silk')]),
    ).toEqual({ safety: 'none', syntheticCaution: 'none', syntheticMaterial: null });
  });

  it.each([
    ['Silk/Charmeuse Silk'],
    ['Silk/Satin Silk'],
    ['Wool/Wool Felt'],
  ])('keeps %s non-blocking (safety none) so full results show with a look-alike note', (id) => {
    expect(assessShownSubclasses([item(id)])).toEqual({
      safety: 'none',
      syntheticCaution: 'none',
      syntheticMaterial: null,
    });
  });

  it.each([
    ['Silk/Synthetic Silk Velvet', 'Synthetic Silk Velvet'],
    ['Leather/Leatherette', 'Leatherette'],
    ['Suede/Suede Gamusa', 'Suede Gamusa'],
  ])('returns a syntheticMaterial override when %s is the top subclass', (id, label) => {
    const result = assessShownSubclasses([item(id)]);
    expect(result.safety).toBe('none');
    expect(result.syntheticMaterial?.label).toBe(label);
  });

  it('flags a synthetic subclass in second or third place behind a natural top subclass as caution', () => {
    for (const position of [1, 2]) {
      const items = [item('Silk/Jacquard Silk'), item('Silk/Mikado Silk'), item('Silk/Shantung Silk')];
      items[position] = item('Silk/Synthetic Silk Velvet');
      expect(assessShownSubclasses(items).safety).toBe('caution');
      expect(assessShownSubclasses(items).syntheticMaterial).toBeNull();
      expect(assessShownSubclasses(items).syntheticCaution).toBe('reported');
    }
  });

  it('does not downgrade a confident natural top subclass for a minor (< 20%) secondary synthetic tail', () => {
    const minorTail = assessShownSubclasses([
      { id: 'Silk/Jacquard Silk', score: 92, jointPercent: 92 },
      { id: 'Silk/Synthetic Silk Velvet', score: 8, jointPercent: 8 },
    ]);
    expect(minorTail).toEqual({
      safety: 'none',
      syntheticCaution: 'none',
      syntheticMaterial: null,
    });

    const strongCompetitor = assessShownSubclasses([
      { id: 'Silk/Jacquard Silk', score: 75, jointPercent: 75 },
      { id: 'Silk/Synthetic Silk Velvet', score: 25, jointPercent: 25 },
    ]);
    expect(strongCompetitor.safety).toBe('caution');
    expect(strongCompetitor.syntheticCaution).toBe('reported');
  });

  it('keeps Synthetic Silk Velvet as synthetic when top, and flags caution when secondary behind Satin Silk', () => {
    expect(assessShownSubclasses([item('Silk/Satin Silk'), item('Silk/Synthetic Silk Velvet')]).safety).toBe('caution');
    expect(assessShownSubclasses([item('Silk/Synthetic Silk Velvet'), item('Silk/Satin Silk')]).safety).toBe('none');
    expect(assessShownSubclasses([item('Silk/Synthetic Silk Velvet'), item('Silk/Satin Silk')]).syntheticMaterial?.label).toBe('Synthetic Silk Velvet');
  });

  it('reports reported synthetic caution when a synthetic subclass is secondary behind a natural weave', () => {
    expect(
      assessShownSubclasses([item('Silk/Satin Silk'), item('Silk/Synthetic Silk Velvet')]).syntheticCaution,
    ).toBe('reported');
  });

  it('treats an unknown id as the most cautious case', () => {
    expect(assessShownSubclasses([item('Hemp/Hemp Canvas')]).safety).toBe('unclear');
    expect(assessShownSubclasses([item('')]).safety).toBe('unclear');
  });
});

describe('resolveMaterialSafety', () => {
  const NOT_SHOWN = { safety: 'none', saved: null, syntheticCaution: 'none', syntheticMaterial: null };
  const FLAGGED = saved('Leather', ['Leather/Leatherette']);

  function resolve(overrides: Partial<Parameters<typeof resolveMaterialSafety>[0]> = {}) {
    return resolveMaterialSafety({
      ...ON,
      dominantFabric: 'Leather',
      subclasses: FLAGGED,
      isUnsure: false,
      ...overrides,
    });
  }

  it('returns the checked data and syntheticMaterial override for a synthetic subclass from the approved model', () => {
    const result = resolve();
    expect(result.safety).toBe('none');
    expect(result.saved).toEqual(FLAGGED);
    expect(result.syntheticMaterial?.label).toBe('Leatherette');
  });

  it('returns no flag for an ordinary valid scan, but still returns its data', () => {
    const result = resolve({ dominantFabric: 'Cotton', subclasses: saved('Cotton', ['Cotton/Cotton Denim']) });
    expect(result.safety).toBe('none');
    expect(result.saved?.parent).toBe('Cotton');
  });

  it('shows nothing when the switch is off or no approved model is known', () => {
    expect(resolve({ enabled: false })).toEqual(NOT_SHOWN);
    expect(resolve({ approvedModelVersion: null })).toEqual(NOT_SHOWN);
  });

  it('shows nothing for an unsure scan', () => {
    expect(resolve({ isUnsure: true })).toEqual(NOT_SHOWN);
  });

  it('shows nothing for data from another model version, or for the wrong fabric', () => {
    expect(resolve({ subclasses: saved('Leather', ['Leather/Leatherette'], 'sub37-other') })).toEqual(NOT_SHOWN);
    expect(resolve({ dominantFabric: 'Wool' })).toEqual(NOT_SHOWN);
    expect(resolve({ dominantFabric: 'Hemp' })).toEqual(NOT_SHOWN);
    expect(resolve({ dominantFabric: '' })).toEqual(NOT_SHOWN);
  });

  it.each([undefined, null, 'text', 5, [], {}, { ...FLAGGED, taxonomyId: 'x' }, saved('Leather', ['Leather/Leatherette', 'Leather/Leatherette'])])(
    'shows nothing for missing or invalid subclass data: %p',
    (subclasses) => {
      expect(resolve({ subclasses })).toEqual(NOT_SHOWN);
    },
  );
});
