import { SUPPORTED_FABRICS, type SupportedFabric } from '@/data/fabrics/fabrics';
import {
  getMaterialCaveat,
  type AdviceMode,
  type CaveatIssue,
  type VerificationStatus,
} from '@/features/scan/lib/ml/material-caveats';
import { scoresToCompositions, type ScoredLabel } from '@/features/scan/lib/ml/scores';
import { SUB37_TAXONOMY, type Taxonomy } from '@/features/scan/lib/ml/taxonomy';

// Phase 1 of the 37-subclass work: pure functions only. Nothing in the scan workflow,
// Results, History or the database calls them yet (see subclass-phase1-guards.test.ts).
//
// All numbers here are model prediction scores. They are not fiber composition.

export const DEFAULT_MAIN_FABRIC_LIMIT = 3;
export const DEFAULT_SUBCLASS_LIMIT = 3;

// Same tolerances as scoresToCompositions, so both paths accept and refuse the same output.
const MAX_SCORE = 1.0001;
const SUM_TOLERANCE = 0.05;

export class SubclassOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SubclassOutputError';
  }
}

export type SubclassPrediction = {
  id: string;
  name: string;
  parent: SupportedFabric;
  // Position in the model's 37 outputs.
  index: number;
  // Share inside the selected main fabric, 0 to 1.
  withinParentScore: number;
  withinParentPercent: number;
  // Share of all 37 scores, 0 to 1 (and rounded 0 to 100). This is what the Results card shows.
  jointScore: number;
  jointPercent: number;
  verification: VerificationStatus;
  advice: AdviceMode;
  issue: CaveatIssue;
};

export type SubclassSummary = {
  // Top main fabrics, in the app's existing 12-class format.
  mainFabrics: ScoredLabel[];
  selectedFabric: SupportedFabric;
  subclasses: SubclassPrediction[];
  // False when the selected main fabric has only one subclass.
  hasSubclassChoice: boolean;
  // True when ANY of the shown subclasses is flagged ("withhold" or "caution"), or none could be
  // ranked. The exact tier is worked out in features/scan/lib/material-safety.ts.
  fiberAdviceWithheld: boolean;
  // True when the single highest-scoring subclass belongs to a different parent than `selectedFabric`.
  hierarchicalDisagreement: boolean;
};

function assertLimit(limit: number, label: string): void {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new SubclassOutputError(`${label} must be a whole number of at least 1.`);
  }
}

// Returns the sum of the scores, after checking every one of them.
function checkedTotal(scores: ArrayLike<number>, taxonomy: Taxonomy): number {
  if (scores == null || typeof scores.length !== 'number') {
    throw new SubclassOutputError('The model output is missing.');
  }
  const expected = taxonomy.subclasses.length;
  if (scores.length !== expected) {
    throw new SubclassOutputError(
      `The model outputs ${scores.length} scores but the subclass list has ${expected}. ` +
        'Use a model trained on the same 37 subclasses, in the same order.',
    );
  }

  let total = 0;
  for (let i = 0; i < scores.length; i += 1) {
    const value = scores[i];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_SCORE) {
      throw new SubclassOutputError(
        'The model output is not a probability distribution (was it exported without softmax?).',
      );
    }
    total += value;
  }
  if (Math.abs(total - 1) > SUM_TOLERANCE) {
    throw new SubclassOutputError(
      `The subclass scores sum to ${total.toFixed(3)} instead of 1 (was it exported without softmax?).`,
    );
  }
  return total;
}

export function validateSubclassScores(
  scores: ArrayLike<number>,
  taxonomy: Taxonomy = SUB37_TAXONOMY,
): void {
  checkedTotal(scores, taxonomy);
}

// Mean of several photos' 37 scores (one per burst photo). Returns a new array.
export function averageSubclassScores(
  scoreSets: readonly ArrayLike<number>[],
  taxonomy: Taxonomy = SUB37_TAXONOMY,
): number[] {
  if (!Array.isArray(scoreSets) || scoreSets.length === 0) {
    throw new SubclassOutputError('There are no scores to average.');
  }
  const averaged = new Array<number>(taxonomy.subclasses.length).fill(0);
  for (const scores of scoreSets) {
    checkedTotal(scores, taxonomy);
    for (let i = 0; i < averaged.length; i += 1) {
      averaged[i] += scores[i];
    }
  }
  return averaged.map((sum) => sum / scoreSets.length);
}

// Adds up each main fabric's subclass scores. Matches by name, never by position, because the
// labels file is alphabetical and the app's own order is not. Shares sum to 1.
export function rollUpToMainFabrics(
  scores: ArrayLike<number>,
  taxonomy: Taxonomy = SUB37_TAXONOMY,
): Record<SupportedFabric, number> {
  const total = checkedTotal(scores, taxonomy);
  const rolled = {} as Record<SupportedFabric, number>;
  for (const fabric of SUPPORTED_FABRICS) {
    let sum = 0;
    for (const index of taxonomy.indicesByParent[fabric]) {
      sum += scores[index];
    }
    rolled[fabric] = sum / total;
  }
  return rolled;
}

// The 12 main-fabric scores in the app's existing order (SUPPORTED_FABRICS).
export function mainFabricScoresInAppOrder(
  scores: ArrayLike<number>,
  taxonomy: Taxonomy = SUB37_TAXONOMY,
): number[] {
  const rolled = rollUpToMainFabrics(scores, taxonomy);
  return SUPPORTED_FABRICS.map((fabric) => rolled[fabric]);
}

// Same output format as the existing 12-class path, because it uses the same function.
export function rankMainFabrics(
  scores: ArrayLike<number>,
  taxonomy: Taxonomy = SUB37_TAXONOMY,
  limit: number = DEFAULT_MAIN_FABRIC_LIMIT,
): ScoredLabel[] {
  assertLimit(limit, 'The main fabric limit');
  return scoresToCompositions(mainFabricScoresInAppOrder(scores, taxonomy), SUPPORTED_FABRICS).slice(
    0,
    limit,
  );
}

// The main fabric the existing app would show as the top result. It comes from the summed
// scores, never from the single highest subclass.
export function selectMainFabric(
  scores: ArrayLike<number>,
  taxonomy: Taxonomy = SUB37_TAXONOMY,
): SupportedFabric {
  return rankMainFabrics(scores, taxonomy, 1)[0].material as SupportedFabric;
}

// True when the single highest-scoring subclass across the entire taxonomy belongs to a different
// parent fabric than `selectedFabric` (ties go to the lower model index).
export function hasHierarchicalDisagreement(
  scores: ArrayLike<number>,
  selectedFabric: SupportedFabric,
  taxonomy: Taxonomy = SUB37_TAXONOMY,
): boolean {
  checkedTotal(scores, taxonomy);
  let topIndex = 0;
  let topScore = -Infinity;
  for (let i = 0; i < scores.length; i += 1) {
    if (scores[i] > topScore) {
      topScore = scores[i];
      topIndex = i;
    }
  }
  return taxonomy.subclasses[topIndex].parent !== selectedFabric;
}

// Top subclasses inside one main fabric. Scores are re-based so the main fabric's subclasses
// add up to 1. Ties go to the lower model index. Subclasses that round to 0% are left out.
export function rankSubclasses(
  scores: ArrayLike<number>,
  parent: SupportedFabric,
  taxonomy: Taxonomy = SUB37_TAXONOMY,
  limit: number = DEFAULT_SUBCLASS_LIMIT,
): SubclassPrediction[] {
  assertLimit(limit, 'The subclass limit');
  const total = checkedTotal(scores, taxonomy);
  if (!Object.prototype.hasOwnProperty.call(taxonomy.indicesByParent, parent)) {
    throw new SubclassOutputError(`"${String(parent)}" is not one of the app's main fabrics.`);
  }

  const indices = taxonomy.indicesByParent[parent];
  const parentTotal = indices.reduce((sum, index) => sum + scores[index], 0);
  if (parentTotal <= 0) {
    return [];
  }

  return indices
    .map((index) => ({
      index,
      within: scores[index] / parentTotal,
      joint: scores[index] / total,
    }))
    .sort((a, b) => b.within - a.within || a.index - b.index)
    .map(({ index, within, joint }): SubclassPrediction => {
      const entry = taxonomy.subclasses[index];
      const caveat = getMaterialCaveat(entry.id);
      return {
        id: entry.id,
        name: entry.name,
        parent: entry.parent,
        index,
        withinParentScore: within,
        withinParentPercent: Math.round(within * 100),
        jointScore: joint,
        jointPercent: Math.round(joint * 100),
        verification: caveat.verification,
        advice: caveat.advice,
        issue: caveat.issue,
      };
    })
    .filter((prediction) => prediction.withinParentPercent > 0)
    .slice(0, limit);
}

export function summarizeSubclassScores(
  scores: ArrayLike<number>,
  taxonomy: Taxonomy = SUB37_TAXONOMY,
  options: { mainFabricLimit?: number; subclassLimit?: number } = {},
): SubclassSummary {
  const mainFabrics = rankMainFabrics(scores, taxonomy, options.mainFabricLimit);
  const selectedFabric = mainFabrics[0].material as SupportedFabric;
  const subclasses = rankSubclasses(scores, selectedFabric, taxonomy, options.subclassLimit);
  const hierarchicalDisagreement = hasHierarchicalDisagreement(scores, selectedFabric, taxonomy);

  return {
    mainFabrics,
    selectedFabric,
    subclasses,
    hasSubclassChoice: taxonomy.indicesByParent[selectedFabric].length > 1,
    fiberAdviceWithheld: subclasses.length === 0 || subclasses.some((item) => item.advice !== 'caveat'),
    hierarchicalDisagreement,
  };
}
