export const SHEDDING_EXPLAINER_TITLE = 'Why synthetics shed';

export type ExplainerItem = { text: string; sourceIds?: string[] };

export type ExplainerSection = {
  heading: string;
  items: ExplainerItem[];
};

export const SHEDDING_EXPLAINER_INTRO =
  'A short guide to how and why some fabrics release tiny fibers, what the studies found, and what the estimate in the app means.';

export const SHEDDING_HERO = {
  title: 'How clothes shed tiny fibers',
  subtitle: 'Washing, drying, and everyday wear loosen tiny fibers. Here is what matters most.',
} as const;

export const SHEDDING_COMPARE = {
  synthetic: {
    label: 'Synthetic',
    examples: 'Polyester, Nylon, Acrylic',
    summary: 'Releases plastic microfibers that persist in water and did not break down in lab tests.',
  },
  natural: {
    label: 'Natural',
    examples: 'Cotton, Wool, Linen',
    summary: 'Sheds natural lint too, not plastic. Cotton and rayon broke down much faster in lab water tests.',
  },
  takeaway: 'Both shed lint in the wash, but only synthetics release plastic microfibers.',
} as const;

export type SheddingFactorIcon = 'layers' | 'droplets' | 'wind' | 'shirt';

export type SheddingFactor = {
  icon: SheddingFactorIcon;
  title: string;
  body: string;
};

export const SHEDDING_FACTORS: readonly SheddingFactor[] = [
  {
    icon: 'layers',
    title: 'Loose weaves',
    body: 'Thick fleece and open knits shed more than tight weaves.',
  },
  {
    icon: 'droplets',
    title: 'Hot water',
    body: 'Hotter washes and high water ratios pull loose more fibers.',
  },
  {
    icon: 'wind',
    title: 'Tumble drying',
    body: 'Dryer tumbling shakes synthetic fibers loose into the air.',
  },
  {
    icon: 'shirt',
    title: 'Wear & age',
    body: 'Rubbing and age change how much a piece sheds over time.',
  },
] as const;

export const SHEDDING_EASY_TIPS: readonly string[] = [
  'Wash full loads on a cool, shorter cycle.',
  'Air dry when you can instead of tumble drying.',
  'Check care tags on fleece, knits, and stretchy pieces.',
] as const;

export type ExplainerPoint = {
  lead: string;
  tag: string;
  icon: 'droplets' | 'layers' | 'sparkles' | 'shirt';
  body: string;
};

export const SHEDDING_STUDY_POINTS: readonly ExplainerPoint[] = [
  {
    lead: 'Synthetic wash tests',
    tag: 'Lab washes',
    icon: 'droplets',
    body: 'Polyester, acrylic, and nylon all released plastic fibers, though amounts varied by fabric.',
  },
  {
    lead: 'Structure matters',
    tag: 'Weave vs. knit',
    icon: 'layers',
    body: 'Woven nylon shed less than polyester fleece, showing weave and knit matter too.',
  },
  {
    lead: 'Stretch blends',
    tag: '2-10% spandex',
    icon: 'sparkles',
    body: 'Cotton with more spandex shed more fibers in wash tests.',
  },
  {
    lead: 'Mixed fabrics',
    tag: 'Varies by test',
    icon: 'shirt',
    body: 'Blend studies disagree because each tested different fabrics and wash setups.',
  },
] as const;

export const SHEDDING_ESTIMATE_VISUAL = {
  levelsCaption: 'General guide from selected lab studies, not a fiber count of your item.',
  confidenceBadge: '82% match',
  confidenceTitle: 'Confidence is not blend %',
  confidenceBody: 'Shows visual match confidence, not how much of that fiber is in the garment.',
  notes: [
    {
      icon: 'tag' as const,
      title: 'Unstudied & look-alike fabrics',
      body: 'Silk, linen, abaca, leather, and suede lack wash studies here, and faux hides can look real.',
    },
    {
      icon: 'shield' as const,
      title: 'Not medical advice',
      body: 'Covers fiber shedding only and makes no claim about personal health effects.',
    },
  ],
} as const;

export const SHEDDING_EXPLAINER_SECTIONS: ExplainerSection[] = [
  {
    heading: 'Why fabrics shed',
    items: [
      {
        text: 'Washing, drying and wearing can pull tiny fibers loose from fabric. Synthetic fabrics are made of plastic-based fibers, so the fibers that come off them are plastic (microplastics).',
        sourceIds: ['napper-thompson-2016', 'karkkainen-2021', 'de-falco-2020'],
      },
      {
        text: 'Natural fibers like cotton and wool can shed fibers too, and in some of the fabrics and conditions tested, cotton released as much or more fiber by weight than polyester. That is not a ranking, and cotton and wool fibers are not plastic.',
        sourceIds: ['vassilenko-2021', 'lant-2020', 'zambrano-2019', 'fernandes-2024', 'gundogdu-2026'],
      },
      {
        text: 'Three things are separate: how much fiber a fabric sheds, what the fibers are made of, and how long they last in the environment. Fiber weight alone does not show plastic pollution or environmental impact.',
        sourceIds: ['zambrano-2019', 'vassilenko-2021'],
      },
      {
        text: 'In lab tests, cotton and rayon yarns biodegraded under the conditions tested (about 50% in seawater, over 70% in lake water and sludge) while polyester did not appreciably degrade. The authors say this shows potential, not what happens in every environment.',
        sourceIds: ['zambrano-2019', 'zambrano-2020'],
      },
    ],
  },
  {
    heading: 'What affects shedding',
    items: [
      {
        text: 'In the studies, some thick fabrics and some loosely knitted (open, stretchy) fabrics, such as fleece, released more fibers than tightly woven ones.',
        sourceIds: ['vassilenko-2021', 'carney-almroth-2018', 'de-falco-2020'],
      },
      {
        text: 'Washing mattered too. Fuller loads and cycles that use less water for the load released fewer fibers, and hotter water increased release from knitted cotton, rayon and polyester fabrics.',
        sourceIds: ['lant-2020', 'kelly-2019', 'zambrano-2019'],
      },
      {
        text: "Studies differ on whether worn clothes shed more. In real-use studies, older garments and worn shirts released more fibers, while in one test a polyester fleece's release fell after repeated washing.",
        sourceIds: ['fernandes-2024', 'lara-2025', 'lant-2020', 'carney-almroth-2018'],
      },
    ],
  },
  {
    heading: 'What studies found',
    items: [
      {
        text: 'Polyester, acrylic and nylon fabrics released tiny plastic fibers in lab washing tests. The amounts varied a lot between fabrics, and only some acrylic fabrics have been tested.',
        sourceIds: ['napper-thompson-2016', 'vassilenko-2021', 'carney-almroth-2018'],
      },
      {
        text: 'In one comparison, woven nylon released fewer fibers than mostly polyester fleece, but the fabrics were made differently, so the fiber alone may not explain it.',
        sourceIds: ['vassilenko-2021'],
      },
      {
        text: 'In the tested cotton fabrics with spandex, all released tiny fibers during washing, and those with more spandex released more. Some of the fibers released were spandex. Stretch fabrics usually contain about 2-10% spandex, and more in compression wear and shapewear. That is a general range, not a measurement of your garment.',
        sourceIds: ['rathinamoorthy-2023', 'azevedo-2025-elastane'],
      },
      {
        text: 'Studies of fabrics that mix fibers disagree because they used different materials and methods.',
        sourceIds: ['napper-thompson-2016', 'zhang-2025'],
      },
      {
        text: 'The cooler, shorter wash tip comes from studies that changed the temperature and the wash time together, so they cannot say which one made the difference. A separate study found that hotter water increased release from knitted fabrics. Tumble drying also released fibers in a study of synthetic textiles. Its heat was not tested.',
        sourceIds: ['lant-2020', 'cotton-2020', 'zambrano-2019', 'karkkainen-2021'],
      },
    ],
  },
  {
    heading: 'What the estimate means',
    items: [
      {
        text: "The shedding estimate follows the app's top fiber prediction. The prediction may be wrong.",
      },
      {
        text: 'The confidence percentage shows how sure the app is about its prediction. It does not show how much of that fiber is in the garment.',
      },
      {
        text: 'The app cannot see or measure how many tiny fibers your garment releases. These are lab tests of particular fabrics and washes.',
      },
      {
        text: 'We did not find laundry studies on silk, linen, abaca, leather or suede in our current references, so they do not show how much these shed. That is not evidence that they do not shed. Genuine leather and suede are animal hide, not plastic, but some imitations contain synthetic polymers and the app cannot confirm whether a scanned material is genuine or imitation.',
      },
      {
        text: "High, Moderate and Low are the app's estimates based on selected studies, not an established scientific ranking. No study we checked compares all four fibers.",
      },
      {
        text: 'This page covers shedding only. It makes no claim about health effects and is not medical advice.',
      },
    ],
  },
];

export const SHEDDING_REFERENCES_HEADING = 'References';

export const SHEDDING_REFERENCE_IDS: string[] = [
  'napper-thompson-2016',
  'de-falco-2019',
  'carney-almroth-2018',
  'vassilenko-2021',
  'karkkainen-2021',
  'rathinamoorthy-2023',
  'zhang-2025',
  'de-falco-2020',
  'persson-2026',
  'azevedo-2025-elastane',
  'kelly-2019',
  'lant-2020',
  'zambrano-2019',
  'zambrano-2020',
  'fernandes-2024',
  'lara-2025',
  'cotton-2020',
  'gundogdu-2026',
  'earthday-fashion-guide-2021',
  'earthday-care-toolkit',
  'emf-new-textiles-economy-2017',
];

export const SHEDDING_EXPLAINER_FOOTNOTE =
  'Numbers in brackets match the full References list on the About screen.';
