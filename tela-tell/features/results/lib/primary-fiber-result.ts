import { getFabricCategory, resolveFabricAlias } from '@/data/fabrics/fabrics';
import type { CompositionInput } from '@/data/scans/scan-confidence';

export type PrimaryFiberResult = {
  fiber: string;
  confidence?: number;
  classification: 'Synthetic' | 'Not Synthetic';
};

export function getPrimaryFiberResult(
  dominantFabric: string,
  compositions: CompositionInput[] | null | undefined,
  options?: { forceSynthetic?: boolean },
): PrimaryFiberResult | null {
  const ranked = [...(compositions ?? [])].sort((a, b) => b.percentage - a.percentage);
  const fiber =
    resolveFabricAlias(dominantFabric) ??
    resolveFabricAlias(ranked[0]?.material ?? '');

  if (!fiber) return null;

  const category = getFabricCategory(fiber);
  if (!category) return null;

  const prediction =
    ranked.find((item) => resolveFabricAlias(item.material) === fiber) ?? ranked[0];

  return {
    fiber,
    confidence: prediction?.percentage,
    classification:
      options?.forceSynthetic || category === 'Synthetic' ? 'Synthetic' : 'Not Synthetic',
  };
}
