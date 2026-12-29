export type InfoSection = { heading: string; body: string };

export const FIBER_GUIDANCE_CAPTION =
  'General guidance for the predicted fiber types, not measured on your garment.';

export const SHEDDING_CAPTION =
  'General guidance for the predicted fiber type, not a measurement of your garment.';

export const SHEDDING_SHEET_TITLE = 'Shedding estimate';

export const LABEL_CHECK_SHEET_TITLE = 'Label check';

export const LABEL_CHECK_SHEET_SECTIONS: InfoSection[] = [
  {
    heading: 'What it does',
    body: "Compares the seller's stated label with the model's top visual fabric prediction.",
  },
  {
    heading: "What it isn't",
    body: "Proof. Photos can be misread, and a scan can't confirm fiber content or blend percentages.",
  },
];

export const COMPOSITION_SHEET_TITLE = 'About these percentages';

export const COMPOSITION_SHEET_SECTIONS: InfoSection[] = [
  {
    heading: 'What they are',
    body: 'How confident the model is in each main fabric prediction.',
  },
  {
    heading: "What they aren't",
    body: "How much of each fiber is in the garment. The scan can't see blends, and fabrics can look alike in photos, so the top match can be wrong.",
  },
];
