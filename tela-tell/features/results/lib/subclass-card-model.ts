import type { SupportedFabric } from '@/data/fabrics/fabrics';
import type { InfoSection } from '@/data/fabrics/assessment-disclaimers';
import {
  getMaterialCaveat,
  type SyntheticCaution,
  type SyntheticMaterialOverride,
} from '@/features/scan/lib/ml/material-caveats';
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
// Two score cards can appear on one screen, both on the same overall prediction scale:
//   main fabric score:    summed share of the model's prediction for each main fabric
//   possible match score: each subtype's overall share of the model's prediction (<= its main fabric)
// Neither is fiber composition.

export type SubclassFlag = 'unclear' | 'caution' | 'synthetic' | null;

export type SubclassCardRow = {
  id: string;
  name: string;
  // Overall share across all subclasses (0 to 100), falling back to within-parent score for older
  // saved scans that predate jointPercent. Not fiber composition.
  // null when the main fabric has only one type in our list: a bare score would add no choice.
  percent: number | null;
  flag: SubclassFlag;
};

export type SubclassCardModel = {
  parent: SupportedFabric;
  rows: SubclassCardRow[];
  // True when rows display overall joint prediction percentages; false for older saved scans.
  usesJointScores: boolean;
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
  // Optional quiet advisory note on an ordinary card (e.g., satin/charmeuse/felt look-alikes).
  lookAlikeNote: string | null;
  syntheticCaution: SyntheticCaution;
  // Non-null when the top predicted subclass is classified as synthetic under a non-synthetic parent.
  syntheticMaterial: SyntheticMaterialOverride | null;
};

// The explanations live behind the (i) buttons. Only a short tag stays on the screen.
const INFO_SECTIONS: InfoSection[] = [
  {
    heading: 'Subtype scores',
    body: "Each score is that type's share of the overall prediction across all fabrics, so it never exceeds the main fabric score above. Not fiber composition.",
  },
  {
    heading: 'A high score is not certainty',
    body: `Our list has ${SUB37_TAXONOMY.subclasses.length} fabric types. If your fabric is not one of them, the closest listed type can still score high. Matches describe fabric look, not confirmed fiber content.`,
  },
];

export const SUBCLASS_CARD_COPY = {
  // Headings of the two lists in this mode. The second names the selected main fabric.
  mainHeading: 'TOP 3 MAIN FABRIC PREDICTIONS',
  title: (parent: string) => `POSSIBLE ${parent.toUpperCase()} SUBTYPES`,
  // The only line that can appear under the heading: why there is no score for a single-type fabric.
  singleTypeCaption: (parent: string) => `Only one ${parent} type in our list, so no score.`,
  // Added to the (i) sheet of the main fabric card when explicitly requested.
  mainScoreInfoSection: {
    heading: 'Two kinds of scores',
    body: "Main fabric scores sum the model's prediction across each fabric's subtypes. Possible match scores, below, show each subtype's share of that same overall prediction. Neither is fiber composition.",
  } as InfoSection,
  materialUnclearPill: 'Material unclear',
  notConfirmedPill: 'Not confirmed',
  syntheticPill: 'Synthetic',
  unclearHeadline: 'Material unclear',
  cautionHeadline: 'Check care tag',
  unclearNoticeTitle: 'Material unclear',
  cautionNoticeTitle: 'Verify on care tag',
  headlineSubtitle: 'Fiber not confirmed',
  unclearLead: 'These are possible matches, not a confirmed material.',
  cautionLead: 'These are possible matches, not a confirmed fiber.',
  hiddenInfo: 'Health and eco details are hidden when the fiber is not confirmed.',
  syntheticReported: 'This may be a synthetic or imitation fabric, so check the care tag.',
  syntheticPossible: 'A synthetic look-alike cannot be ruled out.',
  infoTitle: 'About these scores',
  infoSections: INFO_SECTIONS,
};

type BuildInput = {
  enabled: boolean;
  approvedModelVersion: string | null;
  approvedModelVersions?: readonly string[];
  dominantFabric: string;
  subclasses: unknown;
  isUnsure: boolean;
};

export function buildSubclassCardModel(input: BuildInput): SubclassCardModel | null {
  const { safety, saved, syntheticCaution, syntheticMaterial } = resolveMaterialSafety(input);
  if (!saved || saved.hierarchicalDisagreement === true) {
    return null;
  }

  const singleType = SUB37_TAXONOMY.indicesByParent[saved.parent].length === 1;
  const scoreCaption = singleType ? SUBCLASS_CARD_COPY.singleTypeCaption(saved.parent) : null;
  const usesJointScores = saved.items.length > 0 && saved.items.every((item) => typeof item.jointPercent === 'number');

  const rows: SubclassCardRow[] = saved.items.map((item) => {
    const caveat = getMaterialCaveat(item.id);
    const advice = caveat.advice;
    const displayPercent = item.jointPercent ?? item.score;
    return {
      id: item.id,
      name: item.name,
      percent: singleType ? null : displayPercent,
      flag:
        advice === 'withhold'
          ? 'unclear'
          : advice === 'caution'
            ? 'caution'
            : caveat.syntheticMaterial
              ? 'synthetic'
              : null,
    };
  });

  if (safety === 'none') {
    const lookAlikeNotes: string[] = [];
    if (!syntheticMaterial) {
      for (const item of saved.items) {
        const caveat = getMaterialCaveat(item.id);
        if (
          caveat.syntheticCaution === 'possible' &&
          !caveat.syntheticMaterial &&
          caveat.userNote &&
          !lookAlikeNotes.includes(caveat.userNote)
        ) {
          lookAlikeNotes.push(caveat.userNote);
        }
      }
    }
    return {
      parent: saved.parent,
      rows,
      usesJointScores,
      safety,
      singleType,
      scoreCaption,
      adviceWithheld: false,
      headline: null,
      headlineSubtitle: null,
      notices: [],
      lookAlikeNote: lookAlikeNotes.length > 0 ? lookAlikeNotes.join(' ') : null,
      syntheticCaution,
      syntheticMaterial,
    };
  }

  const userNotes: string[] = [];
  for (const item of saved.items) {
    const caveat = getMaterialCaveat(item.id);
    if (
      (caveat.advice !== 'caveat' || caveat.syntheticMaterial) &&
      caveat.userNote &&
      !userNotes.includes(caveat.userNote)
    ) {
      userNotes.push(caveat.userNote);
    }
  }
  const notesAlreadyMentionSynthetic = userNotes.some((note) => /synthetic/i.test(note));
  const syntheticLine =
    syntheticCaution === 'reported'
      ? SUBCLASS_CARD_COPY.syntheticReported
      : syntheticCaution === 'possible' && !notesAlreadyMentionSynthetic
        ? SUBCLASS_CARD_COPY.syntheticPossible
        : null;

  const reasonParts = [
    ...userNotes,
    ...(syntheticLine ? [syntheticLine] : []),
  ];
  const primaryNotice =
    reasonParts.length > 0
      ? reasonParts.join(' ')
      : safety === 'unclear'
        ? SUBCLASS_CARD_COPY.unclearLead
        : SUBCLASS_CARD_COPY.cautionLead;

  return {
    parent: saved.parent,
    rows,
    usesJointScores,
    safety,
    singleType,
    scoreCaption,
    adviceWithheld: true,
    headline:
      safety === 'unclear' ? SUBCLASS_CARD_COPY.unclearHeadline : `Possible ${saved.parent}`,
    headlineSubtitle: SUBCLASS_CARD_COPY.headlineSubtitle,
    notices: [primaryNotice, SUBCLASS_CARD_COPY.hiddenInfo],
    lookAlikeNote: null,
    syntheticCaution,
    syntheticMaterial: null,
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
