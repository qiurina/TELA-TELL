// Kept outside app/ so Expo Router never treats this Jest file as a route.
import type { ReactElement } from 'react';

import ResultsScreen from '@/app/results/[scanId]';
import type { ScanCaptureMeta, ScanResult, ScanSubclasses } from '@/data/scans/mock-data';
import { resolveResultAdviceGate } from '@/features/results/lib/result-advice-gate';
import { SUBCLASS_CARD_COPY } from '@/features/results/lib/subclass-card-model';
import { SUB37_TAXONOMY_ID } from '@/features/scan/lib/scan-subclasses';

type TestInstance = {
  props: Record<string, unknown>;
  findAllByType: (type: string) => TestInstance[];
  findAll: (predicate: (node: TestInstance) => boolean) => TestInstance[];
};
type TestRenderer = { root: TestInstance; toJSON: () => unknown; unmount: () => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  create: (element: ReactElement) => TestRenderer;
};

// The first render compiles the whole screen, which can take longer than 5 seconds on a cold cache.
jest.setTimeout(30000);

// Every card and section is a plain marker, so these tests see which ones the screen chooses to show.
jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  useLocalSearchParams: () => ({ scanId: 'scan_1' }),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
let mockAppPackage = 'com.telatell.app';
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { get expoConfig() { return { android: { package: mockAppPackage } }; } },
}));
jest.mock('@/components/ui/not-found-fallback', () => ({ NotFoundFallback: 'NotFoundFallback' }));
jest.mock('@/components/ui/alert-dialog', () => ({ showAlert: jest.fn() }));
jest.mock('@/components/ui/confirm-dialog', () => ({ ConfirmDialog: 'ConfirmDialog' }));
jest.mock('@/components/ui/section-label', () => ({ SectionLabel: 'SectionLabel' }));
jest.mock('@/features/results/components/composition-card', () => ({ CompositionCard: 'CompositionCard' }));
jest.mock('@/features/results/components/fabric-photo-preview', () => ({ FabricPhotoPreview: 'FabricPhotoPreview' }));
jest.mock('@/features/results/components/results-explore-actions', () => ({ ResultsExploreActions: 'ResultsExploreActions' }));
jest.mock('@/features/results/components/results-screen-header', () => ({ ResultsScreenHeader: 'ResultsScreenHeader' }));
jest.mock('@/features/results/components/scan-another-button', () => ({ ScanAnotherButton: 'ScanAnotherButton' }));
jest.mock('@/features/results/components/scan-confidence-banner', () => ({ ScanConfidenceBanner: 'ScanConfidenceBanner' }));
jest.mock('@/features/results/components/seller-comparison-card', () => ({ SellerComparisonCard: 'SellerComparisonCard' }));
jest.mock('@/features/results/components/health-advisory-section', () => ({ HealthAdvisorySection: 'HealthAdvisorySection' }));
jest.mock('@/features/results/components/sustainability-card', () => ({ SustainabilityCard: 'SustainabilityCard' }));
jest.mock('@/features/results/components/test-details-card', () => ({ TestDetailsCard: 'TestDetailsCard' }));
jest.mock('@/features/results/components/subclass-card', () => ({ SubclassCard: 'SubclassCard' }));
jest.mock('@/features/results/components/brand-examples-card', () => ({ BrandExamplesCard: 'BrandExamplesCard' }));
jest.mock('@/features/results/components/sensitivity-caution-section', () => ({
  SensitivityCautionSection: 'SensitivityCautionSection',
}));
jest.mock('@/db/scans', () => ({
  deleteScan: jest.fn(),
  isScanFavorite: jest.fn(async () => false),
  setScanFavorite: jest.fn(),
}));

let mockResult: ScanResult | undefined;
jest.mock('@/features/results/hooks/use-scan-result', () => ({
  useScanResult: () => ({ scanId: 'scan_1', result: mockResult, isLoading: false, reload: jest.fn(async () => undefined) }),
}));

// The only thing changed in the real settings: the subclass card switch.
let mockSubclassUi: { enabled: boolean; approvedModelVersion: string | null } = {
  enabled: false,
  approvedModelVersion: null,
};
jest.mock('@/features/scan/lib/ml/model-config', () => {
  const mocked = { ...jest.requireActual('@/features/scan/lib/ml/model-config') };
  // A getter, so each test can change it. (A getter inside an object literal would be copied once.)
  Object.defineProperty(mocked, 'SUBCLASS_UI', { get: () => mockSubclassUi, enumerable: true });
  return mocked;
});

const VERSION = 'sub37-test-1';
const savedBrandFlag = process.env.EXPO_PUBLIC_BRAND_EXAMPLES;

function subclasses(parent: string, items: { id: string; score: number }[], modelVersion = VERSION): ScanSubclasses {
  return {
    taxonomyId: SUB37_TAXONOMY_ID,
    modelVersion,
    parent,
    items: items.map((item) => ({ ...item, name: item.id.split('/')[1] })),
  } as ScanSubclasses;
}

function scan(overrides: Partial<ScanResult> = {}): ScanResult {
  return {
    id: 'scan_1',
    dominantFabric: 'Cotton',
    compositions: [
      { material: 'Cotton', percentage: 80 },
      { material: 'Linen', percentage: 20 },
    ],
    confidence: 80,
    scannedAt: '12:00 PM',
    scannedAtDate: '2026-10-01',
    mislabeling: { detected: false, title: '', message: '' },
    profile: {} as ScanResult['profile'],
    recommendations: { garmentPurposes: [] },
    ...overrides,
  };
}

function flagged(parent: string, items: [string, number][]): ScanResult {
  return scan({
    dominantFabric: parent,
    compositions: [
      { material: parent, percentage: 90 },
      { material: 'Cotton', percentage: 10 },
    ],
    confidence: 90,
    subclasses: subclasses(parent, items.map(([id, score]) => ({ id, score }))),
  });
}

const COTTON_SUBCLASSES = subclasses('Cotton', [
  { id: 'Cotton/Cotton Denim', score: 60 },
  { id: 'Cotton/Cotton Twill', score: 30 },
  { id: 'Cotton/Cotton Jersey', score: 10 },
]);

const UNSURE = {
  compositions: [
    { material: 'Cotton', percentage: 40 },
    { material: 'Wool', percentage: 35 },
  ],
  confidence: 40,
};

const LEATHERETTE = flagged('Leather', [['Leather/Leatherette', 100]]);

let renderer: TestRenderer | undefined;

afterEach(async () => {
  await act(async () => {
    renderer?.unmount();
  });
  renderer = undefined;
  mockAppPackage = 'com.telatell.app';
  if (savedBrandFlag === undefined) delete process.env.EXPO_PUBLIC_BRAND_EXAMPLES;
  else process.env.EXPO_PUBLIC_BRAND_EXAMPLES = savedBrandFlag;
  mockSubclassUi = { enabled: false, approvedModelVersion: null };
});

async function render(result: ScanResult): Promise<TestRenderer> {
  mockResult = result;
  await act(async () => {
    renderer = create(<ResultsScreen />);
  });
  return renderer as TestRenderer;
}

function find(tree: TestRenderer, type: string): TestInstance | undefined {
  return tree.root.findAllByType(type)[0];
}

function turnOn() {
  mockSubclassUi = { enabled: true, approvedModelVersion: VERSION };
}

const LIVE_CAPTURE: ScanCaptureMeta = {
  captureType: 'live_camera',
  modelVersion: VERSION,
  burstCount: 3,
  inferenceMs: 20,
  totalMs: 30,
  sharpness: 500,
  sharpnessCheck: 'passed',
  eligibility: {
    candidateId: 'gate', modelVersion: 'gate-v1', modelSha256: 'hash',
    nonFabricMax: 0.1, fabricMin: 0.7, captureCount: 3,
    captures: [1, 2, 3].map((capture) => ({ capture, score: 0.9, route: 'fabric' })),
    route: 'fabric', reason: 'model_scores', inferenceMs: 10, totalMs: 20, researchOnly: true,
    lensConfirmed: false, model1Approved: false, model1Evaluated: true, userConfirmedModel2: true,
    workflow: 'live_assumed_200x_model1',
  },
};

function enableInternalBrandExamples() {
  turnOn();
  mockAppPackage = 'com.telatell.app.internal';
  process.env.EXPO_PUBLIC_BRAND_EXAMPLES = 'true';
}

describe('optional Brand Examples', () => {
  it.each(['flag off', 'normal app', 'legacy12'] as const)('omits examples with %s', async (mode) => {
    enableInternalBrandExamples();
    if (mode === 'flag off') delete process.env.EXPO_PUBLIC_BRAND_EXAMPLES;
    if (mode === 'normal app') mockAppPackage = 'com.telatell.app';
    if (mode === 'legacy12') mockSubclassUi = { enabled: false, approvedModelVersion: null };

    const tree = await render(scan({ capture: LIVE_CAPTURE, subclasses: COTTON_SUBCLASSES }));
    expect(find(tree, 'BrandExamplesCard')).toBeUndefined();
    expect(find(tree, 'CompositionCard')).toBeDefined();
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(false);
  });

  it.each([
    ['Cotton', 'Cotton/Cotton Jersey', ['Bench', 'Penshoppe', 'UNIQLO', 'H&M']],
    ['Polyester', 'Polyester/Polyester Chiffon', ['Bench', 'Penshoppe', 'UNIQLO', 'H&M', 'Nike']],
    ['Linen', 'Linen/Dobby Linen', ['UNIQLO', 'H&M']],
    ['Abaca', 'Abaca/Abaca Sinamay', ['Kultura']],
  ] as const)('shows %s examples below the subtype card and before the unchanged advisory', async (parent, id, brands) => {
    enableInternalBrandExamples();
    const result = flagged(parent, [[id, 100]]);
    result.capture = LIVE_CAPTURE;
    result.compositions = [
      { material: 'Wool', percentage: 10 },
      { material: parent, percentage: 90 },
    ];
    const tree = await render(result);
    expect(find(tree, 'BrandExamplesCard')?.props.brands).toEqual(brands);
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(false);
    const contents = JSON.stringify(tree.toJSON());
    expect(contents.indexOf('"type":"CompositionCard"')).toBeLessThan(contents.indexOf('"type":"SubclassCard"'));
    expect(contents.indexOf('"type":"SubclassCard"')).toBeLessThan(contents.indexOf('"type":"BrandExamplesCard"'));
    expect(contents.indexOf('"type":"BrandExamplesCard"')).toBeLessThan(contents.indexOf('"type":"HealthAdvisorySection"'));
  });

  it.each([
    { name: 'Leather', result: LEATHERETTE },
    { name: 'Suede', result: flagged('Suede', [['Suede/Suede Gamusa', 100]]) },
    {
      name: 'a lower-ranked Synthetic Silk Velvet subtype',
      result: flagged('Silk', [['Silk/Shantung Silk', 60], ['Silk/Synthetic Silk Velvet', 40]]),
    },
    { name: 'Unsure', result: scan({ ...UNSURE, subclasses: COTTON_SUBCLASSES }) },
    { name: 'an empty composition list', result: scan({ compositions: [], subclasses: COTTON_SUBCLASSES }) },
    {
      name: 'an unsupported main prediction',
      result: scan({ compositions: [{ material: 'Cashmere', percentage: 90 }], subclasses: COTTON_SUBCLASSES }),
    },
    {
      name: 'inconsistent top main prediction',
      result: scan({ compositions: [{ material: 'Linen', percentage: 90 }], subclasses: COTTON_SUBCLASSES }),
    },
    { name: 'missing subtype data', result: scan() },
  ])('hides examples for $name', async ({ result }) => {
    enableInternalBrandExamples();
    const tree = await render({ ...result, capture: LIVE_CAPTURE });
    expect(find(tree, 'BrandExamplesCard')).toBeUndefined();
  });

  it.each([
    { name: 'an old scan without provenance', capture: undefined },
    { name: 'Gallery', capture: { ...LIVE_CAPTURE, captureType: 'gallery' } },
    { name: 'a partial burst', capture: { ...LIVE_CAPTURE, burstCount: 2 } },
    { name: 'an inconsistent Model 2 version', capture: { ...LIVE_CAPTURE, modelVersion: 'legacy' } },
    {
      name: 'an unverified continuation',
      capture: {
        ...LIVE_CAPTURE,
        eligibility: { ...LIVE_CAPTURE.eligibility!, workflow: 'model1_uncertain_user_confirmed' },
      },
    },
    {
      name: 'no Identify Fabric confirmation',
      capture: {
        ...LIVE_CAPTURE, eligibility: { ...LIVE_CAPTURE.eligibility!, userConfirmedModel2: false },
      },
    },
    {
      name: 'a conflicting per-photo material decision',
      capture: {
        ...LIVE_CAPTURE,
        eligibility: {
          ...LIVE_CAPTURE.eligibility!,
          captures: [1, 2, 3].map((capture) => ({
            capture, score: capture === 2 ? 0.3 : 0.9, route: 'fabric',
          })),
        },
      },
    },
  ] satisfies { name: string; capture: ScanCaptureMeta | undefined }[])(
    'hides examples for $name',
    async ({ capture }) => {
      enableInternalBrandExamples();
      const tree = await render(scan({ capture, subclasses: COTTON_SUBCLASSES }));
      expect(find(tree, 'BrandExamplesCard')).toBeUndefined();
    },
  );
});

describe('Results screen with every switch off (the shipped state)', () => {
  it('looks exactly the same with or without saved subclass data', async () => {
    const without = JSON.stringify((await render(scan())).toJSON());
    await act(async () => {
      renderer?.unmount();
    });
    const withData = JSON.stringify((await render(scan({ subclasses: COTTON_SUBCLASSES }))).toJSON());
    expect(withData).toBe(without);
  });

  it('shows the usual sections for a clear scan, and no subclass card or sensitivity caution', async () => {
    const tree = await render(scan({ subclasses: COTTON_SUBCLASSES }));
    expect(find(tree, 'CompositionCard')).toBeDefined();
    expect(find(tree, 'CompositionCard')?.props.materialSafety).toBeUndefined();
    expect(find(tree, 'CompositionCard')?.props.heading).toBeUndefined();
    expect(find(tree, 'CompositionCard')?.props.extraInfoSections).toBeUndefined();
    expect(find(tree, 'SubclassCard')).toBeUndefined();
    expect(find(tree, 'SensitivityCautionSection')).toBeUndefined();
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(false);
    expect(find(tree, 'SustainabilityCard')).toBeDefined();
    expect(find(tree, 'SellerComparisonCard')).toBeDefined();
    expect(find(tree, 'ResultsExploreActions')?.props.showFiberDetails).toBe(true);
    const preview = find(tree, 'FabricPhotoPreview');
    expect(preview?.props.primaryClassification).toBe('Not Synthetic');
    expect(preview?.props.predictedFiber).toBe('Cotton');
    expect(preview?.props.detectedFabric).toBeUndefined();
  });

  it('hides the same sections for an unsure scan as before, and no subclass card', async () => {
    const tree = await render(scan({ ...UNSURE, subclasses: COTTON_SUBCLASSES }));
    expect(find(tree, 'SubclassCard')).toBeUndefined();
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(true);
    expect(find(tree, 'SustainabilityCard')).toBeUndefined();
    expect(find(tree, 'SellerComparisonCard')).toBeUndefined();
    expect(find(tree, 'ResultsExploreActions')?.props.showFiberDetails).toBe(false);
  });

  it('is unchanged for a scan that holds disputed subclass data: the old app would show the same', async () => {
    for (const result of [
      LEATHERETTE,
      flagged('Silk', [['Silk/Synthetic Silk Velvet', 100]]),
      flagged('Silk', [['Silk/Charmeuse Silk', 100]]),
    ]) {
      const withData = JSON.stringify((await render(result)).toJSON());
      await act(async () => {
        renderer?.unmount();
      });
      const { subclasses: _removed, ...plain } = result;
      const without = JSON.stringify((await render(plain as ScanResult)).toJSON());
      await act(async () => {
        renderer?.unmount();
      });
      expect(withData).toBe(without);
    }
  });
});

describe('Results screen with the subclass card on: clear scores (test only)', () => {
  it('gives the main fabric list its own heading, shows no caption, and avoids duplicating subtype explanations in the top (i) sheet', async () => {
    turnOn();
    const tree = await render(scan({ subclasses: COTTON_SUBCLASSES }));
    expect(find(tree, 'CompositionCard')?.props.heading).toBe(SUBCLASS_CARD_COPY.mainHeading);
    expect(find(tree, 'CompositionCard')?.props.extraInfoSections).toBeUndefined();
    expect((find(tree, 'SubclassCard')?.props.model as { scoreCaption: string | null }).scoreCaption).toBeNull();
  });

  it('keeps the main fabric rows exactly as they were: same compositions, same title, same order', async () => {
    turnOn();
    const result = scan({ subclasses: COTTON_SUBCLASSES });
    const tree = await render(result);
    expect(find(tree, 'CompositionCard')?.props.compositions).toEqual(result.compositions);
  });

  it('shows a fabric with only one type without a score, and keeps its advice', async () => {
    turnOn();
    const tree = await render(
      scan({
        dominantFabric: 'Rayon',
        compositions: [{ material: 'Rayon', percentage: 80 }, { material: 'Cotton', percentage: 20 }],
        subclasses: subclasses('Rayon', [{ id: 'Rayon/Viscose Rayon', score: 100 }]),
      }),
    );
    const model = find(tree, 'SubclassCard')?.props.model as {
      singleType: boolean;
      rows: { percent: number | null }[];
      scoreCaption: string;
    };
    expect(model.singleType).toBe(true);
    expect(model.rows.map((row) => row.percent)).toEqual([null]);
    expect(model.scoreCaption).toBe('Only one Rayon type in our list, so no score.');
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(false);
    expect(find(tree, 'SustainabilityCard')).toBeDefined();
  });

  it('classifies a single-type synthetic subclass (Leatherette) as Synthetic with no score and hides animal-hide sustainability', async () => {
    turnOn();
    const tree = await render(LEATHERETTE);
    const model = find(tree, 'SubclassCard')?.props.model as {
      singleType: boolean;
      safety: string;
      syntheticMaterial: { label: string } | null;
      rows: { percent: number | null; flag: string | null }[];
    };
    expect(model.singleType).toBe(true);
    expect(model.rows).toEqual([expect.objectContaining({ percent: null, flag: 'synthetic' })]);
    expect(model.safety).toBe('none');
    expect(model.syntheticMaterial?.label).toBe('Leatherette');
    expect(find(tree, 'FabricPhotoPreview')?.props.primaryClassification).toBe('Synthetic');
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(false);
    expect(find(tree, 'HealthAdvisorySection')?.props.healthRisk).not.toBeNull();
    expect(find(tree, 'SustainabilityCard')).toBeUndefined();
  });
});

describe('Results screen with the subclass card on: an ordinary result (test only)', () => {
  it('adds the card under the Top 3 main fabrics and leaves everything else as it was', async () => {
    turnOn();
    const tree = await render(scan({ subclasses: COTTON_SUBCLASSES }));
    const card = find(tree, 'SubclassCard');
    expect((card?.props.model as { parent: string; safety: string; rows: unknown[] }).parent).toBe('Cotton');
    expect((card?.props.model as { safety: string }).safety).toBe('none');
    expect((card?.props.model as { rows: unknown[] }).rows).toHaveLength(3);
    expect(find(tree, 'CompositionCard')?.props.compositions).toEqual(scan().compositions);
    expect(find(tree, 'CompositionCard')?.props.materialSafety).toBeUndefined();
    expect(find(tree, 'SensitivityCautionSection')).toBeUndefined();
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(false);
    expect(find(tree, 'SustainabilityCard')).toBeDefined();
    expect(find(tree, 'ResultsExploreActions')?.props.showFiberDetails).toBe(true);
    const preview = find(tree, 'FabricPhotoPreview');
    expect(preview?.props.primaryClassification).toBe('Not Synthetic');
    expect(preview?.props.detectedFabric).toBeUndefined();
  });

  it('keeps advice for silk subclasses that were not flagged', async () => {
    turnOn();
    const tree = await render(
      flagged('Silk', [['Silk/Jacquard Silk', 60], ['Silk/Mikado Silk', 25], ['Silk/Shantung Silk', 15]]),
    );
    expect(find(tree, 'SubclassCard')).toBeDefined();
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(false);
    expect(find(tree, 'SensitivityCautionSection')).toBeUndefined();
  });
});

describe('Results screen with the subclass card on: hidden states (test only)', () => {
  it('hides the card when the main fabric is uncertain', async () => {
    turnOn();
    const tree = await render(scan({ ...UNSURE, subclasses: COTTON_SUBCLASSES }));
    expect(find(tree, 'SubclassCard')).toBeUndefined();
    expect(find(tree, 'SensitivityCautionSection')).toBeUndefined();
  });

  it('hides the card for an old scan with no subclass data', async () => {
    turnOn();
    expect(find(await render(scan()), 'SubclassCard')).toBeUndefined();
  });

  it('hides everything for data from a different model version, or invalid data', async () => {
    turnOn();
    const otherVersion = await render(
      scan({ subclasses: subclasses('Leather', [{ id: 'Leather/Leatherette', score: 100 }], 'sub37-other'), dominantFabric: 'Leather' }),
    );
    expect(find(otherVersion, 'SubclassCard')).toBeUndefined();
    expect(find(otherVersion, 'SensitivityCautionSection')).toBeUndefined();
    await act(async () => {
      renderer?.unmount();
    });
    const invalid = await render(scan({ subclasses: { ...COTTON_SUBCLASSES, taxonomyId: 'x' } }));
    expect(find(invalid, 'SubclassCard')).toBeUndefined();
  });
});

describe('Results screen with subclass-driven synthetic classification (test only)', () => {
  it.each([
    ['Leather', 'Leather/Leatherette', 'Leatherette'],
    ['Silk', 'Silk/Synthetic Silk Velvet', 'Synthetic Silk Velvet'],
    ['Suede', 'Suede/Suede Gamusa', 'Suede Gamusa'],
  ])('classifies %s as Synthetic with health risk advisory and hides natural/animal eco cards (%s)', async (parent, id, label) => {
    turnOn();
    const result = flagged(parent, [[id, 100]]);
    const tree = await render(result);

    const model = find(tree, 'SubclassCard')?.props.model as {
      safety: string;
      adviceWithheld: boolean;
      syntheticMaterial: { label: string } | null;
    };
    expect(model.safety).toBe('none');
    expect(model.adviceWithheld).toBe(false);
    expect(model.syntheticMaterial?.label).toBe(label);

    const preview = find(tree, 'FabricPhotoPreview');
    expect(preview?.props.primaryClassification).toBe('Synthetic');
    expect(preview?.props.predictedFiber).toBe(`${parent} · ${label}`);
    expect(preview?.props.referenceImage).toBeUndefined();

    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(false);
    expect(find(tree, 'HealthAdvisorySection')?.props.healthRisk).not.toBeNull();
    expect(find(tree, 'HealthAdvisorySection')?.props.onReduceShedding).toBeUndefined();
    expect(find(tree, 'HealthAdvisorySection')?.props.syntheticOverride).toBe(true);
    expect(find(tree, 'SustainabilityCard')).toBeUndefined();
    expect(find(tree, 'SellerComparisonCard')).toBeDefined();
    expect(find(tree, 'ResultsExploreActions')?.props.showFiberDetails).toBe(false);
    expect(find(tree, 'SensitivityCautionSection')).toBeUndefined();
  });

  it('falls back to caution when a synthetic subclass is second behind a natural top subclass', async () => {
    turnOn();
    const tree = await render(flagged('Silk', [['Silk/Jacquard Silk', 60], ['Silk/Synthetic Silk Velvet', 40]]));
    expect(find(tree, 'CompositionCard')?.props.materialSafety).toBe('caution');
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(true);
    expect(find(tree, 'FabricPhotoPreview')?.props.detectedFabric).toBe('Possible Silk');
    expect(find(tree, 'SensitivityCautionSection')).toBeUndefined();
  });

  it('falls back to caution when a synthetic subclass is third behind natural subclasses', async () => {
    turnOn();
    const tree = await render(
      flagged('Silk', [['Silk/Jacquard Silk', 50], ['Silk/Mikado Silk', 30], ['Silk/Synthetic Silk Velvet', 20]]),
    );
    expect(find(tree, 'CompositionCard')?.props.materialSafety).toBe('caution');
    expect(find(tree, 'SustainabilityCard')).toBeUndefined();
  });
});

describe('Results screen with the subclass card on: look-alike weaves (Charmeuse, Satin, Wool Felt)', () => {
  it.each([
    ['Silk', 'Silk/Charmeuse Silk'],
    ['Silk', 'Silk/Satin Silk'],
    ['Wool', 'Wool/Wool Felt'],
  ])('shows full %s results with a quiet look-alike note instead of blocking (%s)', async (parent, id) => {
    turnOn();
    const result = flagged(parent, [[id, 100]]);
    const tree = await render(result);

    const model = find(tree, 'SubclassCard')?.props.model as { safety: string; lookAlikeNote: string | null };
    expect(model.safety).toBe('none');
    expect(model.lookAlikeNote).toEqual(expect.any(String));
    expect(find(tree, 'CompositionCard')?.props.materialSafety).toBeUndefined();
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(false);
    expect(find(tree, 'SustainabilityCard')).toBeDefined();
    expect(find(tree, 'SellerComparisonCard')).toBeDefined();
    expect(find(tree, 'ResultsExploreActions')?.props.showFiberDetails).toBe(true);
    expect(find(tree, 'SensitivityCautionSection')).toBeUndefined();
  });

  it('keeps full results when Satin Silk is third among shown matches', async () => {
    turnOn();
    const tree = await render(
      flagged('Silk', [['Silk/Jacquard Silk', 50], ['Silk/Mikado Silk', 30], ['Silk/Satin Silk', 20]]),
    );
    expect(find(tree, 'CompositionCard')?.props.materialSafety).toBeUndefined();
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(false);
  });
});

describe('Results screen: shared advice gate for missing, invalid, or unknown sub37 metadata', () => {
  const findNotice = (tree: TestRenderer) =>
    tree.root.findAll((node: TestInstance) => node.props?.testID === 'advice-withheld-notice')[0];

  it.each([
    {
      name: 'approved sub37 scan with stripped/missing subclasses',
      result: scan({ capture: LIVE_CAPTURE, subclasses: undefined }),
    },
    {
      name: 'unknown subclass under supported parent',
      result: scan({
        capture: LIVE_CAPTURE,
        subclasses: subclasses('Cotton', [{ id: 'Cotton/Unknown Weave', score: 100 }]),
      }),
    },
    {
      name: 'unsupported subclass id',
      result: scan({
        capture: LIVE_CAPTURE,
        subclasses: subclasses('Cotton', [{ id: 'Hemp/Hemp Canvas', score: 100 }]),
      }),
    },
    {
      name: 'invalid taxonomy id',
      result: scan({
        capture: LIVE_CAPTURE,
        subclasses: { ...COTTON_SUBCLASSES, taxonomyId: 'sub99-00000000' },
      }),
    },
    {
      name: 'mismatched subclass parent',
      result: scan({
        capture: LIVE_CAPTURE,
        subclasses: subclasses('Wool', [{ id: 'Wool/Wool Tweed', score: 100 }]),
      }),
    },
    {
      name: 'different/unapproved sub37 model version',
      result: scan({
        capture: LIVE_CAPTURE,
        subclasses: subclasses('Cotton', [{ id: 'Cotton/Cotton Denim', score: 100 }], 'sub37-other'),
      }),
    },
  ])('withholds fiber advice and matches sub-screen gate for $name', async ({ result }) => {
    enableInternalBrandExamples();
    const gate = resolveResultAdviceGate(result, mockSubclassUi);
    expect(gate).toEqual(expect.objectContaining({ allowed: false, reason: 'unclear' }));

    const tree = await render(result);

    expect(find(tree, 'SubclassCard')).toBeUndefined();
    expect(find(tree, 'BrandExamplesCard')).toBeUndefined();
    expect(find(tree, 'CompositionCard')?.props.materialSafety).toBe('unclear');

    const preview = find(tree, 'FabricPhotoPreview');
    expect(preview?.props.detectedFabric).toBe('Material unclear');
    expect(preview?.props.detectedSubtitle).toBe('Fiber not confirmed');
    expect(preview?.props.primaryClassification).toBeUndefined();
    expect(preview?.props.predictedFiber).toBeUndefined();
    expect(preview?.props.predictionConfidence).toBeUndefined();
    expect(preview?.props.referenceImage).toBeUndefined();

    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(true);
    expect(find(tree, 'HealthAdvisorySection')?.props.healthRisk).toBeNull();
    expect(find(tree, 'SustainabilityCard')).toBeUndefined();
    expect(find(tree, 'SellerComparisonCard')).toBeUndefined();
    expect(find(tree, 'ResultsExploreActions')?.props.showFiberDetails).toBe(false);
    expect(findNotice(tree)).toBeDefined();
  });

  it('withholds fiber advice for an unsupported dominant fabric in both modes', async () => {
    const unsupported = scan({
      dominantFabric: 'Cashmere',
      compositions: [{ material: 'Cashmere', percentage: 90 }],
      confidence: 90,
    });

    for (const on of [false, true]) {
      if (on) turnOn();
      else mockSubclassUi = { enabled: false, approvedModelVersion: null };

      expect(resolveResultAdviceGate(unsupported, mockSubclassUi)).toEqual(
        expect.objectContaining({ allowed: false, reason: 'unsupported' }),
      );
      const tree = await render(unsupported);
      expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(true);
      expect(find(tree, 'SustainabilityCard')).toBeUndefined();
      expect(find(tree, 'SellerComparisonCard')).toBeUndefined();
      expect(find(tree, 'ResultsExploreActions')?.props.showFiberDetails).toBe(false);
      expect(findNotice(tree)).toBeDefined();
      await act(async () => {
        renderer?.unmount();
      });
      renderer = undefined;
    }
  });

  it('preserves valid legacy12 scans with no subclass data in both sub37 and legacy12 modes', async () => {
    const legacyScan = scan({
      subclasses: undefined,
      capture: {
        ...LIVE_CAPTURE,
        modelVersion: 'efficientnet-lite0-grayscale-6a47bf37',
      },
    });

    for (const on of [false, true]) {
      if (on) turnOn();
      else mockSubclassUi = { enabled: false, approvedModelVersion: null };

      expect(resolveResultAdviceGate(legacyScan, mockSubclassUi)).toEqual({ allowed: true });
      const tree = await render(legacyScan);
      expect(find(tree, 'SubclassCard')).toBeUndefined();
      expect(findNotice(tree)).toBeUndefined();
      expect(find(tree, 'CompositionCard')?.props.materialSafety).toBeUndefined();
      expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(false);
      expect(find(tree, 'SustainabilityCard')).toBeDefined();
      expect(find(tree, 'SellerComparisonCard')).toBeDefined();
      expect(find(tree, 'ResultsExploreActions')?.props.showFiberDetails).toBe(true);
      await act(async () => {
        renderer?.unmount();
      });
      renderer = undefined;
    }
  });

  it('agrees with resolveResultAdviceGate on showFiberDetails across safe, synthetic-override and flagged sub37 scans', async () => {
    turnOn();
    const cases: { result: ScanResult; expectedAllowed: boolean; expectedShowFiberDetails: boolean }[] = [
      { result: scan({ capture: LIVE_CAPTURE, subclasses: COTTON_SUBCLASSES }), expectedAllowed: true, expectedShowFiberDetails: true },
      { result: flagged('Silk', [['Silk/Jacquard Silk', 70], ['Silk/Mikado Silk', 30]]), expectedAllowed: true, expectedShowFiberDetails: true },
      { result: LEATHERETTE, expectedAllowed: true, expectedShowFiberDetails: false },
      { result: flagged('Silk', [['Silk/Synthetic Silk Velvet', 100]]), expectedAllowed: true, expectedShowFiberDetails: false },
      { result: flagged('Suede', [['Suede/Suede Gamusa', 100]]), expectedAllowed: true, expectedShowFiberDetails: false },
      { result: flagged('Silk', [['Silk/Charmeuse Silk', 100]]), expectedAllowed: true, expectedShowFiberDetails: true },
      { result: flagged('Wool', [['Wool/Wool Felt', 100]]), expectedAllowed: true, expectedShowFiberDetails: true },
      { result: flagged('Silk', [['Silk/Jacquard Silk', 60], ['Silk/Synthetic Silk Velvet', 40]]), expectedAllowed: false, expectedShowFiberDetails: false },
      { result: scan({ ...UNSURE, subclasses: COTTON_SUBCLASSES }), expectedAllowed: false, expectedShowFiberDetails: false },
      { result: scan({ capture: LIVE_CAPTURE, subclasses: undefined }), expectedAllowed: false, expectedShowFiberDetails: false },
    ];

    for (const { result, expectedAllowed, expectedShowFiberDetails } of cases) {
      const gate = resolveResultAdviceGate(result, mockSubclassUi);
      expect(gate.allowed).toBe(expectedAllowed);
      const tree = await render(result);
      expect(find(tree, 'ResultsExploreActions')?.props.showFiberDetails).toBe(expectedShowFiberDetails);
      await act(async () => {
        renderer?.unmount();
      });
      renderer = undefined;
    }
  });

  it('opens hidden TestDetailsCard modal only via header long-press on the internal build package', async () => {
    const prodTree = await render(scan({ capture: LIVE_CAPTURE }));
    expect(find(prodTree, 'TestDetailsCard')).toBeUndefined();
    expect(find(prodTree, 'ResultsScreenHeader')?.props.onTitleLongPress).toBeUndefined();
    await act(async () => {
      renderer?.unmount();
    });
    renderer = undefined;

    mockAppPackage = 'com.telatell.app.internal';
    const internalTree = await render(scan({ capture: LIVE_CAPTURE }));
    expect(find(internalTree, 'TestDetailsCard')?.props.visible).toBe(false);
    const onTitleLongPress = find(internalTree, 'ResultsScreenHeader')?.props.onTitleLongPress as
      | (() => void)
      | undefined;
    expect(typeof onTitleLongPress).toBe('function');

    await act(async () => {
      onTitleLongPress?.();
    });
    expect(find(internalTree, 'TestDetailsCard')?.props.visible).toBe(true);
  });
});
