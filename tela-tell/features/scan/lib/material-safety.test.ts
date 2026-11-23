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
    expect(assessShownSubclasses([])).toEqual({ safety: 'none', syntheticCaution: 'none' });
    expect(
      assessShownSubclasses([item('Cotton/Cotton Denim'), item('Silk/Jacquard Silk'), item('Silk/Mikado Silk')]),
    ).toEqual({ safety: 'none', syntheticCaution: 'none' });
  });

  it.each([
    ['Silk/Charmeuse Silk', 'possible'],
    ['Silk/Satin Silk', 'possible'],
    ['Wool/Wool Felt', 'possible'],
  ])('flags %s as "caution"', (id, synthetic) => {
    expect(assessShownSubclasses([item(id)])).toEqual({ safety: 'caution', syntheticCaution: synthetic });
  });

  it.each([
    ['Silk/Synthetic Silk Velvet', 'reported'],
    ['Leather/Leatherette', 'reported'],
    ['Suede/Suede Gamusa', 'possible'],
  ])('flags %s as "unclear"', (id, synthetic) => {
    expect(assessShownSubclasses([item(id)])).toEqual({ safety: 'unclear', syntheticCaution: synthetic });
  });

  it('checks every shown subclass, in any position', () => {
    for (const position of [0, 1, 2]) {
      const items = [item('Silk/Jacquard Silk'), item('Silk/Mikado Silk'), item('Silk/Shantung Silk')];
      items[position] = item('Silk/Synthetic Silk Velvet');
      expect(assessShownSubclasses(items).safety).toBe('unclear');
      items[position] = item('Silk/Satin Silk');
      expect(assessShownSubclasses(items).safety).toBe('caution');
    }
  });

  it('lets the stricter tier win, whatever the order', () => {
    expect(assessShownSubclasses([item('Silk/Satin Silk'), item('Silk/Synthetic Silk Velvet')]).safety).toBe('unclear');
    expect(assessShownSubclasses([item('Silk/Synthetic Silk Velvet'), item('Silk/Satin Silk')]).safety).toBe('unclear');
  });

  it('reports the strongest synthetic caution among the flagged subclasses only', () => {
    expect(
      assessShownSubclasses([item('Silk/Satin Silk'), item('Silk/Synthetic Silk Velvet')]).syntheticCaution,
    ).toBe('reported');
    expect(assessShownSubclasses([item('Cotton/Cotton Denim'), item('Silk/Satin Silk')]).syntheticCaution).toBe('possible');
  });

  it('treats an unknown id as the most cautious case', () => {
    expect(assessShownSubclasses([item('Hemp/Hemp Canvas')]).safety).toBe('unclear');
    expect(assessShownSubclasses([item('')]).safety).toBe('unclear');
  });
});

describe('resolveMaterialSafety', () => {
  const NOT_SHOWN = { safety: 'none', saved: null, syntheticCaution: 'none' };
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

  it('returns the checked data and the tier for a valid scan from the approved model', () => {
    const result = resolve();
    expect(result.safety).toBe('unclear');
    expect(result.saved).toEqual(FLAGGED);
    expect(result.syntheticCaution).toBe('reported');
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
