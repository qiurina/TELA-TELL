import labelsJson from '@/assets/models/sub37/labels_sub37.json';

import { SUPPORTED_FABRICS, type SupportedFabric } from '@/data/fabrics/fabrics';

// Phase 1 of the 37-subclass work. Nothing in the scan workflow imports this file yet;
// subclass-phase1-guards.test.ts fails if anything does.

// SHA-256 of assets/models/sub37/labels_sub37.json with line endings normalised to LF.
// It is the data owner's file: do not edit it by hand.
export const SUB37_LABELS_SHA256 =
  'f8afc42efa80acc2873711636b61b23907d616cdc130b7e473793a8c648b506f';

export const SUB37_SUBCLASS_COUNT = 37;

export class TaxonomyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TaxonomyError';
  }
}

export type SubclassEntry = {
  // Position in the model's output vector.
  index: number;
  // Exact label from the file, "Parent/Name".
  id: string;
  // One of the app's 12 main fabrics.
  parent: SupportedFabric;
  name: string;
};

export type Taxonomy = {
  subclasses: readonly SubclassEntry[];
  indicesByParent: Readonly<Record<SupportedFabric, readonly number[]>>;
};

function fail(message: string): never {
  throw new TaxonomyError(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Checks the whole file. Any doubt throws, so a bad file can never give a wrong mapping.
export function buildTaxonomy(raw: unknown): Taxonomy {
  if (!isRecord(raw)) {
    fail('The labels file must be a JSON object.');
  }
  const { subclasses, classes, sub2cls, input_size: inputSize } = raw;

  if (!Array.isArray(subclasses) || !Array.isArray(classes) || !Array.isArray(sub2cls)) {
    fail('The labels file needs "subclasses", "classes" and "sub2cls" lists.');
  }
  if (subclasses.length !== SUB37_SUBCLASS_COUNT) {
    fail(`Expected ${SUB37_SUBCLASS_COUNT} subclasses but found ${subclasses.length}.`);
  }
  if (sub2cls.length !== subclasses.length) {
    fail(`"sub2cls" has ${sub2cls.length} entries but there are ${subclasses.length} subclasses.`);
  }
  if (classes.length !== SUPPORTED_FABRICS.length) {
    fail(`Expected ${SUPPORTED_FABRICS.length} main fabrics but found ${classes.length}.`);
  }
  if (inputSize !== undefined) {
    const sizeOk =
      Array.isArray(inputSize) && inputSize.length === 2 && inputSize[0] === 224 && inputSize[1] === 224;
    if (!sizeOk) {
      fail('The labels file must declare an input size of 224 x 224.');
    }
  }

  const supported = new Set<string>(SUPPORTED_FABRICS);
  const classNames: string[] = [];
  for (const name of classes) {
    if (typeof name !== 'string' || !supported.has(name)) {
      fail(`"${String(name)}" is not one of the app's main fabrics.`);
    }
    if (classNames.includes(name)) {
      fail(`Main fabric "${name}" is listed twice.`);
    }
    classNames.push(name);
  }

  const seenIds = new Set<string>();
  const entries: SubclassEntry[] = subclasses.map((id: unknown, index: number) => {
    if (typeof id !== 'string') {
      fail(`Subclass ${index} is not text.`);
    }
    const parts = id.split('/');
    if (parts.length !== 2 || parts.some((part) => part.length === 0 || part !== part.trim())) {
      fail(`Subclass "${id}" must look like "Parent/Name" with no extra spaces.`);
    }
    if (seenIds.has(id)) {
      fail(`Subclass "${id}" is listed twice.`);
    }
    seenIds.add(id);

    const classIndex: unknown = sub2cls[index];
    if (
      typeof classIndex !== 'number' ||
      !Number.isInteger(classIndex) ||
      classIndex < 0 ||
      classIndex >= classNames.length
    ) {
      fail(`Subclass "${id}" points at an invalid main fabric number.`);
    }
    const mappedParent = classNames[classIndex];
    if (mappedParent !== parts[0]) {
      fail(`Subclass "${id}" is mapped to "${mappedParent}" but its label says "${parts[0]}".`);
    }

    return Object.freeze({ index, id, parent: mappedParent as SupportedFabric, name: parts[1] });
  });

  const indicesByParent = Object.fromEntries(
    SUPPORTED_FABRICS.map((fabric) => [fabric, [] as number[]]),
  ) as Record<SupportedFabric, number[]>;
  for (const entry of entries) {
    indicesByParent[entry.parent].push(entry.index);
  }
  for (const fabric of SUPPORTED_FABRICS) {
    if (indicesByParent[fabric].length === 0) {
      fail(`Main fabric "${fabric}" has no subclass.`);
    }
    Object.freeze(indicesByParent[fabric]);
  }

  return Object.freeze({
    subclasses: Object.freeze(entries),
    indicesByParent: Object.freeze(indicesByParent),
  });
}

export const SUB37_TAXONOMY: Taxonomy = buildTaxonomy(labelsJson);

export function findSubclass(
  id: string,
  taxonomy: Taxonomy = SUB37_TAXONOMY,
): SubclassEntry | undefined {
  return taxonomy.subclasses.find((entry) => entry.id === id);
}
