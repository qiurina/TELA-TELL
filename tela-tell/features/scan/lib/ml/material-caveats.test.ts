import {
  buildMaterialCaveats,
  getMaterialCaveat,
  isFiberAdviceWithheld,
  MATERIAL_CAVEAT_OVERRIDES,
  MATERIAL_CAVEATS,
  MaterialCaveatError,
} from '@/features/scan/lib/ml/material-caveats';
import { SUB37_TAXONOMY } from '@/features/scan/lib/ml/taxonomy';

const SYNTHETIC_SUBCLASSES = ['Leather/Leatherette', 'Silk/Synthetic Silk Velvet', 'Suede/Suede Gamusa'];
const LOOK_ALIKE = ['Silk/Charmeuse Silk', 'Silk/Satin Silk', 'Wool/Wool Felt'];

describe('material caveats', () => {
  it('has one entry for every one of the 37 subclasses and nothing else', () => {
    expect([...MATERIAL_CAVEATS.keys()].sort()).toEqual(
      SUB37_TAXONOMY.subclasses.map((entry) => entry.id).sort(),
    );
    expect(MATERIAL_CAVEATS.size).toBe(37);
  });

  it('keeps every one of the 37 subclasses unverified, because no material has been confirmed', () => {
    for (const caveat of MATERIAL_CAVEATS.values()) {
      expect(caveat.verification).toBe('unverified');
    }
  });

  it('marks the three synthetic-under-natural/animal subclasses with syntheticMaterial overrides', () => {
    const syntheticIds = [...MATERIAL_CAVEATS.values()]
      .filter((caveat) => caveat.syntheticMaterial !== null)
      .map((caveat) => caveat.subclassId)
      .sort();
    expect(syntheticIds).toEqual(SYNTHETIC_SUBCLASSES);
  });

  it('keeps Charmeuse Silk, Satin Silk and Wool Felt non-blocking (caveat) with possible synthetic look-alike notes', () => {
    const lookAlikes = [...MATERIAL_CAVEATS.values()]
      .filter((caveat) => caveat.syntheticCaution === 'possible' && caveat.advice === 'caveat')
      .map((caveat) => caveat.subclassId)
      .sort();
    expect(lookAlikes).toEqual(LOOK_ALIKE);
  });

  it('gives every other subclass the default tier', () => {
    const flagged = new Set([...SYNTHETIC_SUBCLASSES, ...LOOK_ALIKE]);
    for (const caveat of MATERIAL_CAVEATS.values()) {
      if (!flagged.has(caveat.subclassId)) {
        expect(caveat.advice).toBe('caveat');
        expect(caveat.issue).toBe('fiber-unconfirmed');
        expect(caveat.evidence).toBe('unknown');
        expect(caveat.syntheticCaution).toBe('none');
        expect(caveat.syntheticMaterial).toBeNull();
        expect(caveat.userNote).toBeNull();
      }
    }
  });

  it('records why each overridden subclass is classified as synthetic', () => {
    expect(getMaterialCaveat('Silk/Synthetic Silk Velvet').issue).toBe('natural-vs-synthetic');
    expect(getMaterialCaveat('Leather/Leatherette').issue).toBe('genuine-vs-imitation');
    expect(getMaterialCaveat('Suede/Suede Gamusa').issue).toBe('natural-vs-synthetic');
  });

  it('records the source of what we know, and none of it is a verification', () => {
    expect(getMaterialCaveat('Silk/Synthetic Silk Velvet').evidence).toBe('testimony');
    expect(getMaterialCaveat('Leather/Leatherette').evidence).toBe('testimony');
    expect(getMaterialCaveat('Suede/Suede Gamusa').evidence).toBe('testimony');
    expect(getMaterialCaveat('Silk/Charmeuse Silk').evidence).toBe('seller');
    expect(getMaterialCaveat('Silk/Satin Silk').evidence).toBe('seller');
    expect(getMaterialCaveat('Wool/Wool Felt').evidence).toBe('testimony');
  });

  it('marks synthetic-classified subclasses as reported synthetic and look-alike weaves as possible', () => {
    for (const id of SYNTHETIC_SUBCLASSES) {
      expect(getMaterialCaveat(id).syntheticCaution).toBe('reported');
    }
    for (const id of LOOK_ALIKE) {
      expect(getMaterialCaveat(id).syntheticCaution).toBe('possible');
    }
  });

  it('classifies any subclass whose name says synthetic, imitation or leatherette as syntheticMaterial', () => {
    const risky = /synthetic|imitation|faux|vegan|artificial|pleather|leatherette|-ette\b/i;
    const flagged = SUB37_TAXONOMY.subclasses.filter((entry) => risky.test(entry.name));
    expect(flagged.length).toBeGreaterThan(0);
    for (const entry of flagged) {
      expect(getMaterialCaveat(entry.id).syntheticMaterial).not.toBeNull();
    }
  });

  it('classifies every sub37 Leather and Suede subclass as syntheticMaterial so animal-hide claims are never shown', () => {
    for (const entry of SUB37_TAXONOMY.subclasses) {
      if (entry.parent === 'Leather' || entry.parent === 'Suede') {
        expect(getMaterialCaveat(entry.id).syntheticMaterial).not.toBeNull();
      }
    }
  });

  it('gives every flagged subclass a hedged note for people, with no natural/animal-hide claim', () => {
    for (const id of [...SYNTHETIC_SUBCLASSES, ...LOOK_ALIKE]) {
      const note = getMaterialCaveat(id).userNote;
      expect(note).toEqual(expect.any(String));
      expect(note).not.toMatch(
        /is (genuine|real|natural)|100%|not plastic|pure|authentic|certified|verified/i,
      );
    }
  });

  it('keeps the owner notes for what is and is not known', () => {
    for (const caveat of MATERIAL_CAVEATS.values()) {
      expect(caveat.note.length).toBeGreaterThan(10);
    }
    expect(getMaterialCaveat('Leather/Leatherette').note).toMatch(/Genuine leather/);
  });

  it('treats an id it does not know as the most cautious case', () => {
    for (const id of ['Hemp/Hemp Canvas', '', 'Cotton Denim', 'cotton/cotton denim', '__proto__']) {
      const caveat = getMaterialCaveat(id);
      expect(caveat.advice).toBe('withhold');
      expect(caveat.verification).toBe('unverified');
      expect(caveat.syntheticCaution).toBe('possible');
      expect(isFiberAdviceWithheld(id)).toBe(true);
    }
  });

  it('only the "Material unclear" tier counts as withheld, not look-alike weaves', () => {
    for (const id of LOOK_ALIKE) {
      expect(isFiberAdviceWithheld(id)).toBe(false);
    }
  });

  it('cannot be changed at run time', () => {
    expect(Object.isFrozen(getMaterialCaveat('Cotton/Cotton Denim'))).toBe(true);
  });

  it('refuses a caveat written for a subclass that does not exist (a typo guard)', () => {
    expect(() =>
      buildMaterialCaveats(SUB37_TAXONOMY, {
        ...MATERIAL_CAVEAT_OVERRIDES,
        'Silk/Synthetic Silk Velvt': MATERIAL_CAVEAT_OVERRIDES['Silk/Synthetic Silk Velvet'],
      }),
    ).toThrow(MaterialCaveatError);
    expect(() =>
      buildMaterialCaveats(SUB37_TAXONOMY, {
        'Silk/Synthetic Silk Velvt': MATERIAL_CAVEAT_OVERRIDES['Silk/Synthetic Silk Velvet'],
      }),
    ).toThrow(/"Silk\/Synthetic Silk Velvt" has a caveat but is not in the subclass list/);
  });
});
