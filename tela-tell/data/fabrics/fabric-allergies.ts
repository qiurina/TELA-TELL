import { resolveSupportedFabric } from '@/data/fabrics/fabric-references';
import { resolveAllFabricAliases, resolveFabricAlias, type SupportedFabric } from '@/data/fabrics/fabrics';
import { getSignificantFibers, TRACE_DETECTION_MIN_PERCENT } from '@/data/scans/scan-confidence';
import type { FabricComposition } from '@/data/scans/mock-data';

// Basis: DermNet [25], Reich & Warshaw 2010 [26].
export const SENSITIVITY_CAVEAT =
  'A photo cannot confirm fiber content or detect dyes and finishes, which commonly cause clothing-related allergic reactions. Check the label, as suggested alternatives are not guaranteed suitable for you.';

function listNames(names: string[]): string {
  if (names.length <= 1) {
    return names[0] ?? '';
  }
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function buildSensitivityMessage(matches: SupportedFabric[], topFiber: SupportedFabric | null): string {
  const others = matches.filter((fiber) => fiber !== topFiber);
  const plural = others.length > 1;
  if (topFiber && matches.includes(topFiber)) {
    const lead = `This scan's top-predicted fiber, ${topFiber}, is on your sensitivity list.`;
    return others.length > 0
      ? `${lead} ${listNames(others)} also ${plural ? 'appear' : 'appears'} among its predictions and ${plural ? 'are' : 'is'} on your list.`
      : lead;
  }
  return `${listNames(others)} ${plural ? 'appear' : 'appears'} among this scan's predictions and ${plural ? 'are' : 'is'} on your sensitivity list.`;
}

export type HypoallergenicAlternative = {
  name: string;
  note: string;
};

export type AllergyAlert = {
  sensitiveFabric: SupportedFabric;
  detectedFabric: string;
  conflictDetected: boolean;
  message: string;
  alternatives: HypoallergenicAlternative[];
  conflictFibers?: { fabric: SupportedFabric; percentage?: number }[];
};

const DEFAULT_ALTERNATIVES: HypoallergenicAlternative[] = [
  { name: 'Cotton', note: 'Breathable, and the plant fiber itself rarely triggers reactions on its own' },
  { name: 'Linen', note: 'Airy weave with low irritation in hot, humid weather' },
  { name: 'Abaca', note: 'Philippine plant fiber for breathable alternatives' },
];

const FABRIC_ALTERNATIVES: Partial<Record<SupportedFabric, HypoallergenicAlternative[]>> = {
  Cotton: [
    { name: 'Linen', note: 'Breathable natural weave with a crisp hand-feel' },
    { name: 'Tencel / lyocell', note: 'Soft drape with moisture-wicking comfort' },
  ],
  Linen: [
    { name: 'Cotton', note: 'Soft everyday option when linen feels too coarse' },
    { name: 'Tencel / lyocell', note: 'Fluid drape without linen stiffness' },
  ],
  Abaca: [
    { name: 'Cotton', note: 'Softer hand-feel for everyday comfort' },
    { name: 'Linen', note: 'Similar breathability with a familiar weave' },
  ],
  Wool: [
    { name: 'Cotton', note: 'Breathable, and the plant fiber itself rarely triggers reactions on its own' },
    { name: 'Linen', note: 'Breathable with low irritation in hot, humid weather' },
  ],
  Silk: [
    { name: 'Cotton', note: 'Soft natural option without silk protein fibers' },
    { name: 'Linen', note: 'Crisp and breathable for tropical climates' },
    { name: 'Tencel / lyocell', note: 'A man-made fiber made from plant cellulose' },
  ],
  Polyester: [
    { name: 'Cotton', note: 'Natural fiber less likely to trap heat and sweat' },
    { name: 'Linen', note: 'Airy weave with low synthetic content' },
    { name: 'Abaca', note: 'Philippine plant fiber for breathable alternatives' },
  ],
  Nylon: [
    { name: 'Cotton', note: 'Natural fiber less likely to trap heat and sweat' },
    { name: 'Linen', note: 'Airy weave with low synthetic content' },
    { name: 'Abaca', note: 'Philippine plant fiber for breathable alternatives' },
  ],
  Acrylic: [
    { name: 'Cotton', note: 'Natural fiber less likely to trap heat and sweat' },
    { name: 'Linen', note: 'Airy weave with low synthetic content' },
    { name: 'Abaca', note: 'Philippine plant fiber for breathable alternatives' },
  ],
  Rayon: [
    { name: 'Cotton', note: 'Natural fiber less likely to trap heat and sweat' },
    { name: 'Linen', note: 'Airy weave with low synthetic content' },
    { name: 'Abaca', note: 'Philippine plant fiber for breathable alternatives' },
  ],
  Spandex: [
    { name: 'Cotton', note: 'Natural fiber without tight synthetic stretch' },
    { name: 'Linen', note: 'Breathable alternative when stretch is not required' },
    { name: 'Loose rayon', note: 'Flowy drape without elastic compression on skin' },
  ],
  Leather: [
    { name: 'Cotton canvas', note: 'Plant-based alternative for bags and outer layers' },
    { name: 'Linen', note: 'Breathable natural option for warm climates' },
    { name: 'Abaca', note: 'Philippine plant fiber for structured formal pieces' },
  ],
  Suede: [
    { name: 'Cotton canvas', note: 'Plant-based alternative without animal hide' },
    { name: 'Linen', note: 'Breathable natural option for warm climates' },
    { name: 'Microfiber', note: 'Synthetic suede-like finish without animal material' },
  ],
};

function topMaterial(compositions: FabricComposition[]): string {
  const sorted = [...compositions].sort((a, b) => b.percentage - a.percentage);
  return sorted[0]?.material?.toLowerCase() ?? '';
}

function formatDetectedFabric(dominantFabric: string, compositions: FabricComposition[]): string {
  const fabric = resolveSupportedFabric(dominantFabric, compositions);
  if (fabric) {
    return fabric;
  }

  const cleaned = dominantFabric.replace(/\s*dominant\s*/i, '').trim();
  return cleaned || 'this material';
}

function resolveScanFibers(
  dominantFabric: string,
  compositions: FabricComposition[],
): { fabric: SupportedFabric; percentage?: number }[] {
  const significant = getSignificantFibers(compositions, TRACE_DETECTION_MIN_PERCENT);
  const resolved: { fabric: SupportedFabric; percentage?: number }[] = [];

  for (const item of significant) {
    const fabric = resolveFabricAlias(item.material);
    if (!fabric || resolved.some((entry) => entry.fabric === fabric)) {
      continue;
    }
    resolved.push({ fabric, percentage: item.percentage });
  }

  if (resolved.length === 0) {
    const top = topMaterial(compositions);
    const fromDominant = resolveFabricAlias(dominantFabric);
    const fromTop = resolveFabricAlias(top);
    if (fromDominant) {
      resolved.push({ fabric: fromDominant });
    } else if (fromTop) {
      resolved.push({ fabric: fromTop });
    }
  }

  return resolved;
}

function alternativeMatchesFabric(alternativeName: string, fabric: SupportedFabric): boolean {
  return resolveAllFabricAliases(alternativeName).includes(fabric);
}

function filterAlternatives(
  alternatives: HypoallergenicAlternative[],
  excludeFabrics: SupportedFabric[],
): HypoallergenicAlternative[] {
  const filtered = alternatives.filter(
    (alternative) =>
      !excludeFabrics.some((fabric) => alternativeMatchesFabric(alternative.name, fabric)),
  );

  if (filtered.length > 0) {
    return filtered;
  }

  return DEFAULT_ALTERNATIVES.filter(
    (alternative) =>
      !excludeFabrics.some((fabric) => alternativeMatchesFabric(alternative.name, fabric)),
  );
}

function getAlternatives(
  fabric: SupportedFabric,
  excludeFabrics: SupportedFabric[] = [],
  syntheticOverride = false,
): HypoallergenicAlternative[] {
  const raw = FABRIC_ALTERNATIVES[fabric] ?? DEFAULT_ALTERNATIVES;
  const base = syntheticOverride
    ? raw.filter((item) => !/microfiber|synthetic/i.test(`${item.name} ${item.note}`))
    : raw;
  return filterAlternatives(base, excludeFabrics);
}

export function getAllergyAlert(
  sensitiveFabrics: SupportedFabric[],
  dominantFabric: string,
  compositions: FabricComposition[] = [],
  options?: { syntheticOverride?: boolean },
): AllergyAlert | null {
  if (sensitiveFabrics.length === 0) {
    return null;
  }

  const detectedFabric = formatDetectedFabric(dominantFabric, compositions);
  const scanFibers = resolveScanFibers(dominantFabric, compositions);
  const conflictFibers = scanFibers.filter((item) => sensitiveFabrics.includes(item.fabric));
  const matchedSensitive = conflictFibers[0]?.fabric;

  if (!matchedSensitive) {
    return {
      sensitiveFabric: sensitiveFabrics[0],
      detectedFabric,
      conflictDetected: false,
      message: 'No conflict',
      alternatives: getAlternatives(
        sensitiveFabrics[0],
        sensitiveFabrics,
        Boolean(options?.syntheticOverride),
      ),
    };
  }

  return {
    sensitiveFabric: matchedSensitive,
    detectedFabric,
    conflictDetected: true,
    message: buildSensitivityMessage(
      conflictFibers.map((item) => item.fabric),
      resolveFabricAlias(dominantFabric),
    ),
    alternatives: getAlternatives(
      matchedSensitive,
      sensitiveFabrics,
      Boolean(options?.syntheticOverride),
    ),
    conflictFibers,
  };
}
