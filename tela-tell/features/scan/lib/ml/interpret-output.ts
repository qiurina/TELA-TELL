import type { FabricComposition, ScanSubclasses } from '@/data/scans/mock-data';
import { MODEL_LABELS } from '@/features/scan/lib/ml/constants';
import type { ModelPlan } from '@/features/scan/lib/ml/model-config';
import { scoresToCompositions } from '@/features/scan/lib/ml/scores';
import { summarizeSubclassScores, validateSubclassScores } from '@/features/scan/lib/ml/subclass-scores';
import { buildScanSubclasses } from '@/features/scan/lib/scan-subclasses';

export type InterpretedOutput = {
  // Always the 12 main fabrics, best first, at most 3.
  compositions: FabricComposition[];
  // Only for the 37-output model.
  subclasses?: ScanSubclasses;
};

// Turns the model's averaged scores into the app's result.
//   legacy12: exactly what the app has always done (12 scores, top 3 main fabrics).
//   sub37:    37 scores -> 12 main-fabric scores by summing each fabric's subclasses, plus the top 3
//             subclasses of the top fabric.
// A model whose output does not match the plan is refused, never guessed at.
export function interpretModelOutput({
  scores,
  scoreSets,
  plan,
}: {
  scores: ArrayLike<number>;
  scoreSets: readonly ArrayLike<number>[];
  plan: ModelPlan;
}): InterpretedOutput {
  if (plan.mode === 'legacy12') {
    return { compositions: scoresToCompositions(scores, MODEL_LABELS).slice(0, 3) };
  }

  for (const photoScores of scoreSets) {
    validateSubclassScores(photoScores);
  }
  const summary = summarizeSubclassScores(scores);
  const subclasses = buildScanSubclasses(summary, plan.version);
  return {
    compositions: summary.mainFabrics,
    ...(subclasses ? { subclasses } : {}),
  };
}
