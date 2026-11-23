import type { SupportedFabric } from '@/data/fabrics/fabrics';
import type { InfoSection } from '@/data/fabrics/assessment-disclaimers';
import { getMaterialCaveat, type SyntheticCaution } from '@/features/scan/lib/ml/material-caveats';
import { SUB37_TAXONOMY } from '@/features/scan/lib/ml/taxonomy';
import { resolveMaterialSafety, type MaterialSafety } from '@/features/scan/lib/material-safety';

// What the "Possible matches" card on the Results screen shows, worked out without any screen code.
// The card is hidden unless the switches in model-config.ts are on AND the scan came from the
// approved 37-output model AND the main fabric is not uncertain AND the saved data is valid.
//
// How careful to be is decided by material-safety.ts, over all shown subclasses:
//   unclear: "Material unclear" (a disputed subclass is among the matches)
//   caution: "Not confirmed" (a look-alike fabric is among the matches)
//   none:    the ordinary card
//
// Two different scores can be on one screen, so each is labelled:
//   main fabric score: the share of the model's prediction across all fabrics
//   possible match score: the relative share among the types of the selected main fabric only
// Neither is fiber composition.

export type SubclassFlag ='unclear' | 'caution' | null;

export type SubclassCardRow = {
  id: string;
  name: string;
  // Score inside the top main fabric, 0 to 100. Not fiber composition.
  // null when the main fabric has only one type in our list: a score of 100% would say nothing.
  percent: number | null;
  flag: SubclassFlag;
};

export type SubclassCardModel = {
  parent: SupportedFabric;
  rows: SubclassCardRow[];
  safety: MaterialSafety;
  // True when the main fabric has only one type in our list, so no score is shown.
  singleType: boolean;
  // A line under the heading, only for a single-type fabric (no score to show). Otherwise null.
  scoreCaption: string | null;
  // True whenever the usual fiber, health and environmental information must be hidden.
  adviceWithheld: boolean;
  // What the photo preview says instead of a fiber name; null for an ordinary card.
  headline: string | null;
  headlineSubtitle: string | null;
  // Paragraphs for the notice box; empty for an ordinary card.
  notices: string[];
  syntheticCaution: SyntheticCaution;
};

// The explanations live behind the (i) buttons. Only a short tag stays on the screen.
const INFO_SECTIONS: InfoSection[] = [
  {
    heading: 'Main fabric scores',
    body: "Each is the model's prediction share across all fabrics. Not fiber composition.",
  },
  {
    heading: 'Possible match scores',
    body: 'Each is the relative prediction share among the types of the selected main fabric only, so it is not comparable with the main fabric score. Not fiber composition either.',
  },
  {
    heading: 'A high score is not certainty',
    body: `Our list has ${SUB37_TAXONOMY.subclasses.length} fabric types. If your fabric is not one of them, the closest listed type is still shown, and its score can be high anyway. A very high score only means the other listed types scored much lower, not that this is your fabric.`,
  },
  {
    heading: 'Not confirmed',
    body: 'Possible matches are not confirmed. A name describes a kind of fabric or its look, and similar fabrics can be made from different fibers. Check the care tag.',
  },
];

export const SUBCLASS_CARD_COPY = {
  // Headings of the two lists in this mode. The second names the selected main fabric.
  mainHeading: 'TOP 3 MAIN FABRIC PREDICTIONS',
  title: (parent: string) => `POSSIBLE ${parent.toUpperCase()} SUBTYPES`,
  // The only line that can appear under the heading: why there is no score for a single-type fabric.
  singleTypeCaption: (parent: string) => `Only one ${parent} type in our list, so no score.`,
  // Added to the (i) sheet of the main fabric card in this mode.
  mainScoreInfoSection: {
    heading: 'Two kinds of scores',
    body: "Main fabric scores are the model's prediction share across all fabrics. Possible match scores, below, are the relative share among the types of the selected main fabric only. Neither is fiber composition.",
  } as InfoSection,
  materialUnclearPill: 'Material unclear',
  notConfirmedPill: 'Not confirmed',
  unclearHeadline: 'Material unclear',
  cautionHeadline: 'Material not confirmed',
  headlineSubtitle: 'Possible matches only',
  unclearLead: 'Material unclear. These are possible matches, not a confirmed material.',
  cautionLead: 'Not confirmed. These are possible matches, not a confirmed fiber.',
  hiddenInfo: 'Health and environmental information is hidden. Check the care tag.',
  syntheticReported: 'This may be a synthetic or imitation material. The exact fiber is not known.',
  syntheticPossible: "A synthetic look-alike can't be ruled out.",
  infoTitle: 'About these scores',
  infoSections: INFO_SECTIONS,
};

type BuildInput = {
  enabled: boolean;
  approvedModelVersion: string | null;
  dominantFabric: string;
  subclasses: unknown;
  isUnsure: boolean;
};

export function buildSubclassCardModel(input: BuildInput): SubclassCardModel | null {
  const { safety, saved, syntheticCaution } = resolveMaterialSafety(input);
  if (!saved) {
    return null;
  }

  const singleType = SUB37_TAXONOMY.indicesByParent[saved.parent].length === 1;
  const scoreCaption = singleType ? SUBCLASS_CARD_COPY.singleTypeCaption(saved.parent) : null;

  const rows: SubclassCardRow[] = saved.items.map((item) => {
    const advice = getMaterialCaveat(item.id).advice;
    return {
      id: item.id,
      name: item.name,
      percent: singleType ? null : item.score,
      flag: advice === 'withhold' ? 'unclear' : advice === 'caution' ? 'caution' : null,
    };
  });

  if (safety === 'none') {
    return {
      parent: saved.parent,
      rows,
      safety,
      singleType,
      scoreCaption,
      adviceWithheld: false,
      headline: null,
      headlineSubtitle: null,
      notices: [],
      syntheticCaution,
    };
  }

  const userNotes: string[] = [];
  for (const item of saved.items) {
    const caveat = getMaterialCaveat(item.id);
    if (caveat.advice !== 'caveat' && caveat.userNote && !userNotes.includes(caveat.userNote)) {
      userNotes.push(caveat.userNote);
    }
  }
  const syntheticLine =
    syntheticCaution === 'reported'
      ? SUBCLASS_CARD_COPY.syntheticReported
      : syntheticCaution === 'possible'
        ? SUBCLASS_CARD_COPY.syntheticPossible
        : null;

  return {
    parent: saved.parent,
    rows,
    safety,
    singleType,
    scoreCaption,
    adviceWithheld: true,
    headline: safety === 'unclear' ? SUBCLASS_CARD_COPY.unclearHeadline : SUBCLASS_CARD_COPY.cautionHeadline,
    headlineSubtitle: SUBCLASS_CARD_COPY.headlineSubtitle,
    notices: [
      safety === 'unclear' ? SUBCLASS_CARD_COPY.unclearLead : SUBCLASS_CARD_COPY.cautionLead,
      ...userNotes,
      ...(syntheticLine ? [syntheticLine] : []),
      SUBCLASS_CARD_COPY.hiddenInfo,
    ],
    syntheticCaution,
  };
}

// How the Results screen hides existing sections. With no card (every switch off) this gives
// back exactly the old behavior: advice is hidden only when the scan is unsure.
export function resolveAdviceVisibility(
  isUnsure: boolean,
  card: SubclassCardModel | null,
): { hideAdvice: boolean; hideFiberPreview: boolean } {
  const withheld = card?.adviceWithheld === true;
  return { hideAdvice: isUnsure || withheld, hideFiberPreview: withheld };
}
