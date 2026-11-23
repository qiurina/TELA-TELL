// Kept outside app/ so Expo Router never treats this Jest file as a route.
import type { ReactElement } from 'react';

import ResultsScreen from '@/app/results/[scanId]';
import type { ScanResult, ScanSubclasses } from '@/data/scans/mock-data';
import { SUBCLASS_CARD_COPY } from '@/features/results/lib/subclass-card-model';
import { SUB37_TAXONOMY_ID } from '@/features/scan/lib/scan-subclasses';

type TestInstance = {
  props: Record<string, unknown>;
  findAllByType: (type: string) => TestInstance[];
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
jest.mock('@/components/ui/not-found-fallback', () => ({ NotFoundFallback: 'NotFoundFallback' }));
jest.mock('@/components/ui/alert-dialog', () => ({ showAlert: jest.fn() }));
jest.mock('@/components/ui/confirm-dialog', () => ({ ConfirmDialog: 'ConfirmDialog' }));
jest.mock('@/components/ui/section-label', () => ({ SectionLabel: 'SectionLabel' }));
jest.mock('@/features/results/components/composition-card', () => ({ CompositionCard: 'CompositionCard' }));
jest.mock('@/features/results/components/fabric-photo-preview', () => ({ FabricPhotoPreview: 'FabricPhotoPreview' }));
jest.mock('@/features/results/components/results-explore-actions', () => ({ ResultsExploreActions: 'ResultsExploreActions' }));
jest.mock('@/features/results/components/results-screen-header', () => ({ ResultsScreenHeader: 'ResultsScreenHeader' }));
jest.mock('@/features/results/components/scan-confidence-banner', () => ({ ScanConfidenceBanner: 'ScanConfidenceBanner' }));
jest.mock('@/features/results/components/seller-comparison-card', () => ({ SellerComparisonCard: 'SellerComparisonCard' }));
jest.mock('@/features/results/components/health-advisory-section', () => ({ HealthAdvisorySection: 'HealthAdvisorySection' }));
jest.mock('@/features/results/components/sustainability-card', () => ({ SustainabilityCard: 'SustainabilityCard' }));
jest.mock('@/features/results/components/subclass-card', () => ({ SubclassCard: 'SubclassCard' }));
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
  it('gives the main fabric list its own heading, shows no caption, and puts the explanation in the (i) sheet', async () => {
    turnOn();
    const tree = await render(scan({ subclasses: COTTON_SUBCLASSES }));
    expect(find(tree, 'CompositionCard')?.props.heading).toBe(SUBCLASS_CARD_COPY.mainHeading);
    expect(find(tree, 'CompositionCard')?.props.extraInfoSections).toEqual([
      SUBCLASS_CARD_COPY.mainScoreInfoSection,
    ]);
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

  it('keeps every safety warning for a single-type fabric that is disputed (Leatherette)', async () => {
    turnOn();
    const tree = await render(LEATHERETTE);
    const model = find(tree, 'SubclassCard')?.props.model as {
      singleType: boolean;
      safety: string;
      rows: { percent: number | null; flag: string | null }[];
    };
    expect(model.singleType).toBe(true);
    expect(model.rows).toEqual([expect.objectContaining({ percent: null, flag: 'unclear' })]);
    expect(model.safety).toBe('unclear');
    expect(find(tree, 'CompositionCard')?.props.materialSafety).toBe('unclear');
    expect(find(tree, 'FabricPhotoPreview')?.props.detectedFabric).toBe('Material unclear');
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(true);
    expect(find(tree, 'SensitivityCautionSection')).toBeDefined();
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

describe('Results screen with the subclass card on: "Material unclear" (test only)', () => {
  it.each([
    ['Leather', 'Leather/Leatherette', 'reported'],
    ['Silk', 'Silk/Synthetic Silk Velvet', 'reported'],
    ['Suede', 'Suede/Suede Gamusa', 'possible'],
  ])('does not name %s as the material, and hides fiber, health and label claims (%s)', async (parent, id, synthetic) => {
    turnOn();
    const result = flagged(parent, [[id, 100]]);
    const tree = await render(result);

    const model = find(tree, 'SubclassCard')?.props.model as { safety: string; adviceWithheld: boolean };
    expect(model.safety).toBe('unclear');
    expect(model.adviceWithheld).toBe(true);

    // the Top 3 main fabrics are still shown, but as possible AI matches without a type pill
    expect(find(tree, 'CompositionCard')?.props.compositions).toEqual(result.compositions);
    expect(find(tree, 'CompositionCard')?.props.materialSafety).toBe('unclear');

    const preview = find(tree, 'FabricPhotoPreview');
    expect(preview?.props.detectedFabric).toBe('Material unclear');
    expect(preview?.props.detectedSubtitle).toBe('Possible matches only');
    expect(preview?.props.primaryClassification).toBeUndefined();
    expect(preview?.props.predictedFiber).toBeUndefined();
    expect(preview?.props.predictionConfidence).toBeUndefined();
    expect(preview?.props.referenceImage).toBeUndefined();

    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(true);
    expect(find(tree, 'SustainabilityCard')).toBeUndefined();
    expect(find(tree, 'SellerComparisonCard')).toBeUndefined();
    expect(find(tree, 'ResultsExploreActions')?.props.showFiberDetails).toBe(false);

    const caution = find(tree, 'SensitivityCautionSection');
    expect(caution?.props.safety).toBe('unclear');
    expect(caution?.props.syntheticCaution).toBe(synthetic);
    expect(caution?.props.dominantFabric).toBe(parent);
  });

  it('applies when a disputed subclass is only second among the shown matches', async () => {
    turnOn();
    const tree = await render(flagged('Silk', [['Silk/Jacquard Silk', 60], ['Silk/Synthetic Silk Velvet', 40]]));
    expect(find(tree, 'CompositionCard')?.props.materialSafety).toBe('unclear');
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(true);
    expect(find(tree, 'FabricPhotoPreview')?.props.detectedFabric).toBe('Material unclear');
    expect(find(tree, 'SensitivityCautionSection')).toBeDefined();
  });

  it('applies when a disputed subclass is only third among the shown matches', async () => {
    turnOn();
    const tree = await render(
      flagged('Silk', [['Silk/Jacquard Silk', 50], ['Silk/Mikado Silk', 30], ['Silk/Synthetic Silk Velvet', 20]]),
    );
    expect(find(tree, 'CompositionCard')?.props.materialSafety).toBe('unclear');
    expect(find(tree, 'SustainabilityCard')).toBeUndefined();
  });
});

describe('Results screen with the subclass card on: "Not confirmed" (test only)', () => {
  it.each([
    ['Silk', 'Silk/Charmeuse Silk'],
    ['Silk', 'Silk/Satin Silk'],
    ['Wool', 'Wool/Wool Felt'],
  ])('shows %s as a possible AI match only, with no natural-fiber pill, label check or green advice (%s)', async (parent, id) => {
    turnOn();
    const result = flagged(parent, [[id, 100]]);
    const tree = await render(result);

    expect((find(tree, 'SubclassCard')?.props.model as { safety: string }).safety).toBe('caution');
    expect(find(tree, 'CompositionCard')?.props.compositions).toEqual(result.compositions);
    expect(find(tree, 'CompositionCard')?.props.materialSafety).toBe('caution');

    const preview = find(tree, 'FabricPhotoPreview');
    expect(preview?.props.detectedFabric).toBe('Material not confirmed');
    expect(preview?.props.primaryClassification).toBeUndefined();
    expect(preview?.props.predictedFiber).toBeUndefined();

    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(true);
    expect(find(tree, 'SustainabilityCard')).toBeUndefined();
    expect(find(tree, 'SellerComparisonCard')).toBeUndefined();
    expect(find(tree, 'ResultsExploreActions')?.props.showFiberDetails).toBe(false);

    const caution = find(tree, 'SensitivityCautionSection');
    expect(caution?.props.safety).toBe('caution');
    expect(caution?.props.syntheticCaution).toBe('possible');
  });

  it('applies when the look-alike is only third among the shown matches', async () => {
    turnOn();
    const tree = await render(
      flagged('Silk', [['Silk/Jacquard Silk', 50], ['Silk/Mikado Silk', 30], ['Silk/Satin Silk', 20]]),
    );
    expect(find(tree, 'CompositionCard')?.props.materialSafety).toBe('caution');
    expect(find(tree, 'HealthAdvisorySection')?.props.isUnsure).toBe(true);
  });
});
