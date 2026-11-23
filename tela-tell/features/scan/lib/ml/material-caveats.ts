import { SUB37_TAXONOMY, type Taxonomy } from '@/features/scan/lib/ml/taxonomy';

// Safety registry for the 37-subclass work. It is only used when the subclass switches in
// model-config.ts are on, so nothing here reaches the live app yet.
//
// A subclass name describes a fabric type or look. It does not prove what the fiber is.
// Every subclass starts as "unverified". Nothing may be marked "verified" until the data
// owner has confirmed in writing, with evidence, how its fiber content was established.

export type VerificationStatus = 'unverified' | 'verified';

// How much the app may say about a result that includes this subclass:
//   withhold: "Material unclear". The parent fabric is not named as the answer, and fiber,
//             health, environmental and label information is hidden.
//   caution:  a middle tier for look-alike fabrics (satin, charmeuse, felt). The parent is shown
//             only as a possible match, marked "not confirmed", with no natural-fiber claim.
//   caveat:   everything else. Advice may show, with the card note that types are not confirmed.
export type AdviceMode = 'withhold' | 'caution' | 'caveat';

export type CaveatIssue =
  | 'natural-vs-synthetic'
  | 'genuine-vs-imitation'
  | 'name-ambiguous'
  | 'fiber-unconfirmed';

// Where our knowledge of the material comes from. None of these is a verification.
//   unknown:   no information
//   name_only: the sample was only called by this name
//   seller:    a seller said so
//   testimony: our own team said so, without a test
export type EvidenceLevel = 'unknown' | 'name_only' | 'seller' | 'testimony';

// Whether a synthetic or imitation material can be ruled out.
//   reported: our team reported the sample as synthetic or imitation (still not a fiber test)
//   possible: a synthetic look-alike cannot be ruled out
//   none:     nothing recorded
export type SyntheticCaution = 'reported' | 'possible' | 'none';

export type MaterialCaveat = {
  subclassId: string;
  verification: VerificationStatus;
  advice: AdviceMode;
  issue: CaveatIssue;
  evidence: EvidenceLevel;
  syntheticCaution: SyntheticCaution;
  // For the app owners. Not user-facing text.
  note: string;
  // Hedged text that may be shown to people. Never names a fiber as the answer.
  userNote: string | null;
};

export class MaterialCaveatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MaterialCaveatError';
  }
}

type CaveatDetails = Omit<MaterialCaveat, 'subclassId'>;

const DEFAULT_CAVEAT: CaveatDetails = {
  verification: 'unverified',
  advice: 'caveat',
  issue: 'fiber-unconfirmed',
  evidence: 'unknown',
  syntheticCaution: 'none',
  note: "How this fabric type's fiber content was established has not been confirmed by the data owner.",
  userNote: null,
};

export const MATERIAL_CAVEAT_OVERRIDES: Readonly<Record<string, CaveatDetails>> = {
  'Silk/Synthetic Silk Velvet': {
    verification: 'unverified',
    advice: 'withhold',
    issue: 'natural-vs-synthetic',
    evidence: 'testimony',
    syntheticCaution: 'reported',
    note:
      'Team testimony: a synthetic velvet, exact fiber unknown. It sits under Silk (natural) in the taxonomy, which is not appropriate. ' +
      'Do not state "not plastic", silk shedding, or any other fiber fact.',
    userNote: 'Our samples of this type were recorded as a synthetic velvet. The exact fiber is not known.',
  },
  'Leather/Leatherette': {
    verification: 'unverified',
    advice: 'withhold',
    issue: 'genuine-vs-imitation',
    evidence: 'testimony',
    syntheticCaution: 'reported',
    note:
      "Team testimony: imitation leather. Genuine leather exists in the team's collection but is missing from the dataset, so the model cannot tell real from imitation. " +
      "The app's Leather information describes tanned animal hide. Do not present hide or leather-care facts.",
    userNote: "Our samples of this type were recorded as imitation leather. The scan can't tell real leather from imitation.",
  },
  'Suede/Suede Gamusa': {
    verification: 'unverified',
    advice: 'withhold',
    issue: 'name-ambiguous',
    evidence: 'name_only',
    syntheticCaution: 'possible',
    note:
      'Called suede with no independent check of the material. A synthetic suede-like fabric cannot be ruled out. ' +
      'Confirm the physical material before showing any fiber advice.',
    userNote: 'Our samples of this type were called suede, but the material was not independently checked. It may not be real suede.',
  },
  'Silk/Charmeuse Silk': {
    verification: 'unverified',
    advice: 'caution',
    issue: 'fiber-unconfirmed',
    evidence: 'seller',
    syntheticCaution: 'possible',
    note: 'Seller said silk; actual fiber unknown. Charmeuse is a weave and can be silk or synthetic.',
    userNote: "Charmeuse is a weave. It can be made from silk or from synthetic fibers, and the scan can't tell which.",
  },
  'Silk/Satin Silk': {
    verification: 'unverified',
    advice: 'caution',
    issue: 'fiber-unconfirmed',
    evidence: 'seller',
    syntheticCaution: 'possible',
    note: 'Seller said silk; actual fiber unknown. Satin is a weave and can be silk or synthetic.',
    userNote: "Satin is a weave. It can be made from silk or from synthetic fibers, and the scan can't tell which.",
  },
  'Wool/Wool Felt': {
    verification: 'unverified',
    advice: 'caution',
    issue: 'fiber-unconfirmed',
    evidence: 'testimony',
    syntheticCaution: 'possible',
    note: 'Team belief that it is wool, not tested. Felt can be wool or synthetic.',
    userNote: "Felt can be made from wool or from synthetic fibers, and the scan can't tell which.",
  },
};

export function buildMaterialCaveats(
  taxonomy: Taxonomy,
  overrides: Readonly<Record<string, CaveatDetails>>,
): ReadonlyMap<string, MaterialCaveat> {
  const known = new Set(taxonomy.subclasses.map((entry) => entry.id));
  for (const id of Object.keys(overrides)) {
    if (!known.has(id)) {
      throw new MaterialCaveatError(`"${id}" has a caveat but is not in the subclass list.`);
    }
  }
  const caveats = new Map<string, MaterialCaveat>();
  for (const entry of taxonomy.subclasses) {
    const details = overrides[entry.id] ?? DEFAULT_CAVEAT;
    caveats.set(entry.id, Object.freeze({ subclassId: entry.id, ...details }));
  }
  return caveats;
}

export const MATERIAL_CAVEATS: ReadonlyMap<string, MaterialCaveat> = buildMaterialCaveats(
  SUB37_TAXONOMY,
  MATERIAL_CAVEAT_OVERRIDES,
);

// An id the app does not know is treated as the most cautious case.
export function getMaterialCaveat(subclassId: string): MaterialCaveat {
  return (
    MATERIAL_CAVEATS.get(subclassId) ?? {
      subclassId,
      verification: 'unverified',
      advice: 'withhold',
      issue: 'name-ambiguous',
      evidence: 'unknown',
      syntheticCaution: 'possible',
      note: 'This subclass is not in the 37-subclass list.',
      userNote: "The scan can't tell what this material is.",
    }
  );
}

// True only for the "Material unclear" tier.
export function isFiberAdviceWithheld(subclassId: string): boolean {
  return getMaterialCaveat(subclassId).advice === 'withhold';
}
