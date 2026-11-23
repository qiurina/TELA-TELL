import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';

import { resolveFabricAlias, SUPPORTED_FABRICS } from '@/data/fabrics/fabrics';
import {
  buildTaxonomy,
  findSubclass,
  SUB37_LABELS_SHA256,
  SUB37_SUBCLASS_COUNT,
  SUB37_TAXONOMY,
  TaxonomyError,
} from '@/features/scan/lib/ml/taxonomy';

const LABELS_PATH = join(__dirname, '../../../../assets/models/sub37/labels_sub37.json');

const EXPECTED_COUNTS: Record<string, number> = {
  Abaca: 2,
  Acrylic: 2,
  Cotton: 8,
  Leather: 1,
  Linen: 3,
  Nylon: 3,
  Polyester: 4,
  Rayon: 1,
  Silk: 6,
  Spandex: 3,
  Suede: 1,
  Wool: 3,
};

type RawLabels = {
  subclasses: unknown[];
  classes: unknown[];
  sub2cls: unknown[];
  input_size?: unknown;
  [key: string]: unknown;
};

function fresh(): RawLabels {
  return JSON.parse(readFileSync(LABELS_PATH, 'utf8')) as RawLabels;
}

describe('labels_sub37.json asset', () => {
  it('is the data owner file, unchanged (SHA-256 with line endings normalised)', () => {
    const text = readFileSync(LABELS_PATH, 'utf8').replace(/\r\n/g, '\n');
    expect(createHash('sha256').update(text, 'utf8').digest('hex')).toBe(SUB37_LABELS_SHA256);
  });
});

describe('SUB37_TAXONOMY', () => {
  it('has 37 subclasses in file order, numbered 0 to 36', () => {
    expect(SUB37_TAXONOMY.subclasses).toHaveLength(SUB37_SUBCLASS_COUNT);
    SUB37_TAXONOMY.subclasses.forEach((entry, position) => {
      expect(entry.index).toBe(position);
    });
    expect(SUB37_TAXONOMY.subclasses[0].id).toBe('Abaca/Abaca Burlap');
    expect(SUB37_TAXONOMY.subclasses[36].id).toBe('Wool/Wool Tweed');
  });

  it('covers exactly the 12 main fabrics the app already supports', () => {
    expect(Object.keys(SUB37_TAXONOMY.indicesByParent).sort()).toEqual([...SUPPORTED_FABRICS].sort());
  });

  it('has the expected number of subclasses under each main fabric', () => {
    for (const fabric of SUPPORTED_FABRICS) {
      expect(SUB37_TAXONOMY.indicesByParent[fabric]).toHaveLength(EXPECTED_COUNTS[fabric]);
    }
  });

  it('lists every subclass under exactly one main fabric', () => {
    const all = SUPPORTED_FABRICS.flatMap((fabric) => [...SUB37_TAXONOMY.indicesByParent[fabric]]);
    expect([...all].sort((a, b) => a - b)).toEqual(Array.from({ length: 37 }, (_, i) => i));
  });

  it('builds each id as "Parent/Name" and the parent matches', () => {
    for (const entry of SUB37_TAXONOMY.subclasses) {
      expect(entry.id).toBe(`${entry.parent}/${entry.name}`);
      expect(SUPPORTED_FABRICS).toContain(entry.parent);
      expect(SUB37_TAXONOMY.indicesByParent[entry.parent]).toContain(entry.index);
    }
  });

  it('keeps the file order (alphabetical), which differs from the app order', () => {
    const labels = fresh();
    expect(labels.classes).toEqual([...(labels.classes as string[])].sort());
    expect(labels.classes).not.toEqual([...SUPPORTED_FABRICS]);
  });

  it('is frozen so nothing can change the mapping at run time', () => {
    expect(Object.isFrozen(SUB37_TAXONOMY)).toBe(true);
    expect(Object.isFrozen(SUB37_TAXONOMY.subclasses)).toBe(true);
    expect(Object.isFrozen(SUB37_TAXONOMY.subclasses[0])).toBe(true);
    expect(Object.isFrozen(SUB37_TAXONOMY.indicesByParent.Cotton)).toBe(true);
  });

  it('finds a subclass by its exact id and nothing else', () => {
    expect(findSubclass('Cotton/Cotton Denim')?.parent).toBe('Cotton');
    expect(findSubclass('cotton/cotton denim')).toBeUndefined();
    expect(findSubclass('Cotton Denim')).toBeUndefined();
    expect(findSubclass('')).toBeUndefined();
  });
});

describe('subclass names compared with the app fabric-name matcher', () => {
  // The app's existing matcher strips "leatherette" as imitation, so it finds no fabric at all.
  const KNOWN_NAME_MISMATCHES: Record<string, string | null> = {
    'Leather/Leatherette': null,
  };

  it('resolves every subclass name to its own main fabric, except the listed mismatches', () => {
    const mismatches: Record<string, string | null> = {};
    for (const entry of SUB37_TAXONOMY.subclasses) {
      const resolved = resolveFabricAlias(entry.name);
      if (resolved !== entry.parent) {
        mismatches[entry.id] = resolved;
      }
    }
    expect(mismatches).toEqual(KNOWN_NAME_MISMATCHES);
  });
});

describe('buildTaxonomy accepts the real file', () => {
  it('accepts the file without the optional input_size', () => {
    const raw = fresh();
    delete raw.input_size;
    expect(buildTaxonomy(raw).subclasses).toHaveLength(37);
  });
});

describe('buildTaxonomy rejects a wrong or damaged file', () => {
  const cases: [string, (raw: RawLabels) => void, RegExp][] = [
    ['36 subclasses', (raw) => { raw.subclasses.pop(); raw.sub2cls.pop(); }, /Expected 37 subclasses but found 36/],
    ['38 subclasses', (raw) => { raw.subclasses.push('Wool/Wool Boucle'); raw.sub2cls.push(11); }, /Expected 37 subclasses but found 38/],
    ['sub2cls shorter than subclasses', (raw) => { raw.sub2cls.pop(); }, /"sub2cls" has 36 entries/],
    ['11 main fabrics', (raw) => { raw.classes.pop(); }, /Expected 12 main fabrics but found 11/],
    ['13 main fabrics', (raw) => { raw.classes.push('Hemp'); }, /Expected 12 main fabrics but found 13/],
    ['a main fabric the app does not support', (raw) => { raw.classes[0] = 'Hemp'; }, /"Hemp" is not one of the app's main fabrics/],
    ['a main fabric that is not text', (raw) => { raw.classes[0] = 7; }, /"7" is not one of the app's main fabrics/],
    ['a main fabric listed twice', (raw) => { raw.classes[1] = raw.classes[0]; }, /listed twice/],
    ['a subclass listed twice', (raw) => { raw.subclasses[1] = raw.subclasses[0]; }, /Subclass "Abaca\/Abaca Burlap" is listed twice/],
    ['a subclass that is not text', (raw) => { raw.subclasses[3] = 42; }, /Subclass 3 is not text/],
    ['a subclass with no slash', (raw) => { raw.subclasses[5] = 'Cotton Denim'; }, /must look like "Parent\/Name"/],
    ['a subclass with two slashes', (raw) => { raw.subclasses[5] = 'Cotton/Cotton/Denim'; }, /must look like "Parent\/Name"/],
    ['a subclass with an empty name', (raw) => { raw.subclasses[5] = 'Cotton/'; }, /must look like "Parent\/Name"/],
    ['a subclass with an empty parent', (raw) => { raw.subclasses[5] = '/Cotton Denim'; }, /must look like "Parent\/Name"/],
    ['a subclass with extra spaces', (raw) => { raw.subclasses[5] = 'Cotton/Cotton Denim '; }, /must look like "Parent\/Name"/],
    ['a negative main fabric number', (raw) => { raw.sub2cls[0] = -1; }, /invalid main fabric number/],
    ['a main fabric number past the end', (raw) => { raw.sub2cls[0] = 12; }, /invalid main fabric number/],
    ['a fractional main fabric number', (raw) => { raw.sub2cls[0] = 1.5; }, /invalid main fabric number/],
    ['a main fabric number given as text', (raw) => { raw.sub2cls[0] = '0'; }, /invalid main fabric number/],
    ['a missing main fabric number', (raw) => { raw.sub2cls[0] = null; }, /invalid main fabric number/],
    ['a NaN main fabric number', (raw) => { raw.sub2cls[0] = NaN; }, /invalid main fabric number/],
    ['two subclasses pointing at the wrong parents', (raw) => { [raw.sub2cls[0], raw.sub2cls[2]] = [raw.sub2cls[2], raw.sub2cls[0]]; }, /is mapped to "Acrylic" but its label says "Abaca"/],
    ['Leatherette moved under Suede', (raw) => { raw.sub2cls[12] = 10; }, /"Leather\/Leatherette" is mapped to "Suede" but its label says "Leather"/],
    ['an input size that is not 224 x 224', (raw) => { raw.input_size = [320, 320]; }, /224 x 224/],
    ['an input size given as text', (raw) => { raw.input_size = '224'; }, /224 x 224/],
  ];

  it.each(cases)('refuses %s', (_name, mutate, message) => {
    const raw = fresh();
    mutate(raw);
    expect(() => buildTaxonomy(raw)).toThrow(TaxonomyError);
    expect(() => buildTaxonomy(raw)).toThrow(message);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['text', 'labels'],
    ['a number', 37],
    ['a list', []],
  ])('refuses %s instead of an object', (_name, value) => {
    expect(() => buildTaxonomy(value)).toThrow(/must be a JSON object/);
  });

  it.each(['subclasses', 'classes', 'sub2cls'])('refuses a file with "%s" missing', (key) => {
    const raw = fresh();
    delete raw[key];
    expect(() => buildTaxonomy(raw)).toThrow(/needs "subclasses", "classes" and "sub2cls" lists/);
  });

  it.each(['subclasses', 'classes', 'sub2cls'])('refuses a file where "%s" is not a list', (key) => {
    const raw = fresh();
    raw[key] = 'not a list';
    expect(() => buildTaxonomy(raw)).toThrow(TaxonomyError);
  });
});
