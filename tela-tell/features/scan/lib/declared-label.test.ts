import { buildMislabeling } from '@/features/scan/lib/create-scan-record';
import { evaluateDeclaredLabel } from '@/features/scan/lib/declared-label';

const cottonScan = [
  { material: 'Cotton', percentage: 72 },
  { material: 'Linen', percentage: 20 },
  { material: 'Polyester', percentage: 5 },
];

describe('evaluateDeclaredLabel', () => {
  it('has nothing to say when no label was entered', () => {
    expect(evaluateDeclaredLabel('Cotton', '', cottonScan).status).toBe('none');
    expect(evaluateDeclaredLabel('Cotton', '   ', cottonScan).status).toBe('none');
    expect(evaluateDeclaredLabel('Cotton', null, cottonScan).status).toBe('none');
  });

  it('matches when the declared fiber is the scan top match', () => {
    expect(evaluateDeclaredLabel('Cotton', '100% Cotton', cottonScan).status).toBe('match');
  });

  it('matches a blend when every fiber has a clear share', () => {
    expect(evaluateDeclaredLabel('Cotton', 'Cotton / Linen blend', cottonScan).status).toBe(
      'match',
    );
  });

  it('flags a mismatch when the declared fiber is absent from the top 3', () => {
    const result = evaluateDeclaredLabel('Cotton', '100% Silk', cottonScan);
    expect(result.status).toBe('mismatch');
    expect(result.missing).toEqual(['Silk']);
  });

  it('does not call a faint hit a clean match, and does not raise a false alarm either', () => {
    const result = evaluateDeclaredLabel('Cotton', '95% Cotton 5% Polyester', cottonScan);
    expect(result.status).toBe('weak');
    expect(result.weak).toEqual([{ fabric: 'Polyester', percentage: 5 }]);
  });

  it('treats a secondary declared fiber under 2% as weak (not a false mismatch) when the top prediction aligns with the label', () => {
    const scan = [
      { material: 'Cotton', percentage: 98 },
      { material: 'Rayon', percentage: 1 },
    ];
    const result = evaluateDeclaredLabel('Cotton', '60% Cotton / 40% Rayon', scan);
    expect(result.status).toBe('weak');
    expect(result.missing).toEqual(['Rayon']);
    expect(result.message).toMatch(/picks one main fabric/i);
    expect(result.message).not.toMatch(/small share/i);
    expect(buildMislabeling('Cotton', '60% Cotton / 40% Rayon', scan).detected).toBe(false);
  });

  it('still flags mismatch when a single declared fiber or every declared fiber differs from the top prediction', () => {
    const scan = [
      { material: 'Cotton', percentage: 98 },
      { material: 'Rayon', percentage: 1 },
    ];
    expect(evaluateDeclaredLabel('Cotton', '100% Rayon', scan).status).toBe('mismatch');
    const polyScan = [{ material: 'Polyester', percentage: 90 }, { material: 'Nylon', percentage: 10 }];
    const multiDiff = evaluateDeclaredLabel('Polyester', '60% Cotton / 40% Linen', polyScan);
    expect(multiDiff.status).toBe('mismatch');
    expect(multiDiff.missing).toEqual(['Cotton', 'Linen']);
    expect(buildMislabeling('Polyester', '60% Cotton / 40% Linen', polyScan).detected).toBe(true);
  });

  it('recognizes common tag names for supported fibers', () => {
    const rayonScan = [{ material: 'Rayon', percentage: 80 }];
    expect(evaluateDeclaredLabel('Rayon', '100% Viscose', rayonScan).status).toBe('match');
    expect(evaluateDeclaredLabel('Linen', 'Flax', [{ material: 'Linen', percentage: 90 }]).status).toBe(
      'match',
    );
    expect(
      evaluateDeclaredLabel('Nylon', 'Polyamide', [{ material: 'Nylon', percentage: 90 }]).status,
    ).toBe('match');
  });

  it('never reports "matches" for a label it cannot read', () => {
    const cashmere = evaluateDeclaredLabel('Cotton', '100% Cashmere', cottonScan);
    expect(cashmere.status).toBe('unreadable');
    expect(cashmere.unsupported).toEqual(['cashmere']);

    expect(evaluateDeclaredLabel('Cotton', 'asdf 123', cottonScan).status).toBe('unreadable');
  });

  it('does not treat imitation leather as leather, and explains the genuine-vs-imitation visual limit', () => {
    const scan = [{ material: 'Leather', percentage: 85 }];
    const pu = evaluateDeclaredLabel('Leather', 'PU leather', scan);
    expect(pu.status).toBe('unreadable');
    expect(pu.unsupported).toEqual(['pu leather']);
    expect(pu.message).toMatch(/genuine versus imitation/i);
    expect(pu.message).not.toMatch(/can't recognize/i);

    const leatherette = evaluateDeclaredLabel('Leather', 'Leatherette', scan);
    expect(leatherette.status).toBe('unreadable');
    expect(leatherette.unsupported).toEqual(['leatherette']);
    expect(leatherette.message).toMatch(/genuine versus imitation/i);

    expect(evaluateDeclaredLabel('Leather', 'Genuine leather', scan).status).toBe('match');
  });

  describe('when the scan itself is unsure', () => {
    const unsureScan = [
      { material: 'Cotton', percentage: 45 },
      { material: 'Rayon', percentage: 35 },
      { material: 'Linen', percentage: 20 },
    ];

    it('does not call a missing declared fiber a mismatch', () => {
      const result = evaluateDeclaredLabel('Cotton', '100% Silk', unsureScan);
      expect(result.status).toBe('unsure');
      expect(result.missing).toEqual(['Silk']);
      expect(result.title).not.toMatch(/mislabel/i);
      expect(result.message).toMatch(/care tag/i);
      expect(evaluateDeclaredLabel('Cotton', '100% Silk', cottonScan).status).toBe('mismatch');
    });

    it('does not confirm a label either, even when the declared fiber is the top guess', () => {
      const result = evaluateDeclaredLabel('Cotton', '100% Cotton', unsureScan);
      expect(result.status).toBe('unsure');
      expect(result.missing).toEqual([]);
      expect(result.message).toMatch(/either way/);
      expect(evaluateDeclaredLabel('Cotton', '100% Cotton', cottonScan).status).toBe('match');
    });

    it('still says nothing without a label, and still cannot read an unreadable one', () => {
      expect(evaluateDeclaredLabel('Cotton', '', unsureScan).status).toBe('none');
      expect(evaluateDeclaredLabel('Cotton', '100% Cashmere', unsureScan).status).toBe('unreadable');
    });

    it('does not set the stored mislabel flag', () => {
      expect(buildMislabeling('Cotton', '100% Silk', unsureScan).detected).toBe(false);
      expect(buildMislabeling('Cotton', '100% Silk', cottonScan).detected).toBe(true);
    });
  });

  it('checks the fibers it knows and says so when part of a label cannot be checked', () => {
    const result = evaluateDeclaredLabel('Cotton', 'Cotton 80% / Cashmere 20%', cottonScan);
    expect(result.status).toBe('match');
    expect(result.message).toMatch(/cashmere/i);
  });

  it('returns unsure and blocks mislabeling when hierarchicalDisagreement is true', () => {
    const split = [
      { material: 'Cotton', percentage: 80 },
      { material: 'Rayon', percentage: 20 },
    ];
    const check = evaluateDeclaredLabel('Cotton', '100% Silk', split, { hierarchicalDisagreement: true });
    expect(check.status).toBe('unsure');
    expect(buildMislabeling('Cotton', '100% Silk', split, { hierarchicalDisagreement: true }).detected).toBe(false);
  });
});
