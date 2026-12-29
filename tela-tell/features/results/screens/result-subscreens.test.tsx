import type { ReactElement } from 'react';
import React from 'react';

import type { ScanResult, ScanSubclasses } from '@/data/scans/mock-data';
import { SUB37_TAXONOMY_ID } from '@/features/scan/lib/scan-subclasses';

type TestInstance = {
  props: Record<string, unknown>;
  findAllByType: (type: unknown) => TestInstance[];
  findAll: (predicate: (node: TestInstance) => boolean) => TestInstance[];
};
type TestRenderer = {
  root: TestInstance;
  toJSON: () => unknown;
  unmount: () => void;
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { create, act } = require('react-test-renderer') as {
  create: (element: ReactElement) => TestRenderer;
  act: (fn: () => void | Promise<void>) => Promise<void>;
};

jest.setTimeout(30000);

const VERSION = 'sub37-test-1';

let mockScanId = 'scan-1';
let mockResult: ScanResult | undefined;
let mockCanGoBack = false;
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockSubclassUi: { enabled: boolean; approvedModelVersion: string | null } = {
  enabled: false,
  approvedModelVersion: null,
};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ scanId: mockScanId }),
  useRouter: () => ({
    back: mockBack,
    replace: mockReplace,
    canGoBack: () => mockCanGoBack,
  }),
}));

jest.mock('@/features/results/hooks/use-scan-result', () => ({
  useScanResult: () => ({
    scanId: mockScanId,
    result: mockResult,
    isLoading: false,
    reload: jest.fn(),
  }),
}));

jest.mock('@/features/scan/lib/ml/model-config', () => ({
  get SUBCLASS_UI() {
    return mockSubclassUi;
  },
}));

const mockCreateElement = React.createElement;

const stub = (name: string) => {
  const Component = (props: Record<string, unknown>) => mockCreateElement(name, props);
  Component.displayName = name;
  return Component;
};

jest.mock('@/components/ui/lucide-icons', () => ({
  Shield: stub('ShieldIcon'),
}));
jest.mock('@/components/ui/not-found-fallback', () => ({
  NotFoundFallback: stub('NotFoundFallback'),
}));
jest.mock('@/features/results/components/results-screen-header', () => ({
  ResultsScreenHeader: stub('ResultsScreenHeader'),
}));
jest.mock('@/features/results/components/fabric-reference-comparison', () => ({
  FabricReferenceComparison: stub('FabricReferenceComparison'),
}));
jest.mock('@/features/fabrics/components/fiber-profile-content', () => ({
  FiberProfileContent: (props: Record<string, unknown>) => {
    const headerContent = props.headerContent as (() => ReactElement | null) | undefined;
    return mockCreateElement('FiberProfileContent', props, headerContent ? headerContent() : null);
  },
}));
jest.mock('@/features/recommendations/components/recommendations-content', () => ({
  RecommendationsContent: stub('RecommendationsContent'),
}));
jest.mock('@/features/recommendations/components/personalized-insights-content', () => ({
  PersonalizedInsightsContent: stub('PersonalizedInsightsContent'),
}));

// Imported after mocks so screens pick up mocked dependencies.
/* eslint-disable import/first */
import FabricProfileScreen from '@/app/results/profile/[scanId]';
import RecommendationsScreen from '@/app/results/recommendations/[scanId]';
import PersonalizedInsightsScreen from '@/app/results/insights/[scanId]';
/* eslint-enable import/first */

function subclasses(
  parent: string,
  items: [string, number][],
  modelVersion = VERSION,
  taxonomyId = SUB37_TAXONOMY_ID,
): ScanSubclasses {
  return {
    taxonomyId,
    modelVersion,
    parent,
    items: items.map(([id, score]) => ({ id, name: id.split('/')[1] ?? id, score })),
  } as ScanSubclasses;
}

function makeScan(overrides: Partial<ScanResult> = {}): ScanResult {
  return {
    id: 'scan-1',
    dominantFabric: 'Cotton',
    compositions: [
      { material: 'Cotton', percentage: 85 },
      { material: 'Linen', percentage: 15 },
    ],
    confidence: 85,
    scannedAt: 'Today, 2:30 PM',
    scannedAtDate: '2026-12-28',
    mislabeling: { detected: false, title: '', message: '' },
    profile: {
      texture: '',
      weave: '',
      breathability: '',
      durability: '',
      stretch: '',
      careInstructions: [],
      useCases: [],
    },
    recommendations: { garmentPurposes: [] },
    ...overrides,
  };
}

let renderer: TestRenderer | undefined;

async function renderScreen(element: ReactElement, result: ScanResult | undefined): Promise<TestRenderer> {
  mockResult = result;
  await act(async () => {
    renderer = create(element);
  });
  return renderer as TestRenderer;
}

function find(tree: TestRenderer, type: string): TestInstance | undefined {
  return tree.root.findAllByType(type)[0];
}

function findBlocked(tree: TestRenderer): TestInstance | undefined {
  return tree.root.findAll((node: TestInstance) => node.props?.testID === 'result-advice-blocked')[0];
}

afterEach(async () => {
  await act(async () => {
    renderer?.unmount();
  });
  renderer = undefined;
  mockScanId = 'scan-1';
  mockResult = undefined;
  mockCanGoBack = false;
  mockBack.mockReset();
  mockReplace.mockReset();
  mockSubclassUi = { enabled: false, approvedModelVersion: null };
});

const SUBSCREENS = [
  {
    name: 'FabricProfileScreen',
    headerTitle: 'Fabric Profile',
    renderEl: () => <FabricProfileScreen />,
    adviceTypes: ['FiberProfileContent', 'FabricReferenceComparison'],
  },
  {
    name: 'RecommendationsScreen',
    headerTitle: 'Eco Tips',
    renderEl: () => <RecommendationsScreen />,
    adviceTypes: ['RecommendationsContent'],
  },
  {
    name: 'PersonalizedInsightsScreen',
    headerTitle: 'Personalized Insights',
    renderEl: () => <PersonalizedInsightsScreen />,
    adviceTypes: ['PersonalizedInsightsContent'],
  },
] as const;

const BLOCKED_CASES: {
  label: string;
  sub37On: boolean;
  expectedTitle: string;
  scan: ScanResult;
}[] = [
  {
    label: 'Unsure (low confidence)',
    sub37On: false,
    expectedTitle: 'Unsure about this fabric',
    scan: makeScan({
      compositions: [
        { material: 'Cotton', percentage: 42 },
        { material: 'Wool', percentage: 30 },
      ],
      confidence: 42,
    }),
  },
  {
    label: 'Unsure (close call)',
    sub37On: true,
    expectedTitle: 'Unsure about this fabric',
    scan: makeScan({
      compositions: [
        { material: 'Cotton', percentage: 60 },
        { material: 'Linen', percentage: 45 },
      ],
      confidence: 60,
      subclasses: subclasses('Cotton', [['Cotton/Cotton Denim', 100]]),
    }),
  },
  {
    label: 'Synthetic override — Leatherette',
    sub37On: true,
    expectedTitle: 'Leatherette',
    scan: makeScan({
      dominantFabric: 'Leather',
      compositions: [{ material: 'Leather', percentage: 92 }],
      confidence: 92,
      subclasses: subclasses('Leather', [['Leather/Leatherette', 100]]),
    }),
  },
  {
    label: 'Synthetic override — Synthetic Silk Velvet (top 1)',
    sub37On: true,
    expectedTitle: 'Synthetic Silk Velvet',
    scan: makeScan({
      dominantFabric: 'Silk',
      compositions: [{ material: 'Silk', percentage: 90 }],
      confidence: 90,
      subclasses: subclasses('Silk', [['Silk/Synthetic Silk Velvet', 100]]),
    }),
  },
  {
    label: 'Caution — Synthetic Silk Velvet (lower-ranked)',
    sub37On: true,
    expectedTitle: 'Check care tag',
    scan: makeScan({
      dominantFabric: 'Silk',
      compositions: [{ material: 'Silk', percentage: 90 }],
      confidence: 90,
      subclasses: subclasses('Silk', [
        ['Silk/Jacquard Silk', 60],
        ['Silk/Synthetic Silk Velvet', 40],
      ]),
    }),
  },
  {
    label: 'Synthetic override — Suede Gamusa',
    sub37On: true,
    expectedTitle: 'Suede Gamusa',
    scan: makeScan({
      dominantFabric: 'Suede',
      compositions: [{ material: 'Suede', percentage: 88 }],
      confidence: 88,
      subclasses: subclasses('Suede', [['Suede/Suede Gamusa', 100]]),
    }),
  },
  {
    label: 'Mixed Silk + secondary Synthetic Silk Velvet',
    sub37On: true,
    expectedTitle: 'Check care tag',
    scan: makeScan({
      dominantFabric: 'Silk',
      compositions: [{ material: 'Silk', percentage: 90 }],
      confidence: 90,
      subclasses: subclasses('Silk', [
        ['Silk/Jacquard Silk', 60],
        ['Silk/Synthetic Silk Velvet', 40],
      ]),
    }),
  },
  {
    label: 'Unknown subclass under supported parent',
    sub37On: true,
    expectedTitle: 'Material unclear',
    scan: makeScan({
      subclasses: subclasses('Cotton', [['Cotton/Unknown Weave', 100]]),
    }),
  },
  {
    label: 'Unsupported subclass id',
    sub37On: true,
    expectedTitle: 'Material unclear',
    scan: makeScan({
      subclasses: subclasses('Cotton', [['Hemp/Hemp Canvas', 100]]),
    }),
  },
  {
    label: 'Sub37 scan with stripped/missing subclasses',
    sub37On: true,
    expectedTitle: 'Material unclear',
    scan: makeScan({
      subclasses: undefined,
      capture: {
        captureType: 'live_camera',
        modelVersion: VERSION,
        burstCount: 3,
        inferenceMs: 18,
        totalMs: 32,
        sharpness: 380,
        sharpnessCheck: 'passed',
      },
    }),
  },
  {
    label: 'Unsupported dominant fabric',
    sub37On: false,
    expectedTitle: 'Details unavailable',
    scan: makeScan({
      dominantFabric: 'Cashmere',
      compositions: [{ material: 'Cashmere', percentage: 90 }],
      confidence: 90,
    }),
  },
];

describe.each(SUBSCREENS)('$name — direct-route Material Safety enforcement', (screen) => {
  it.each(BLOCKED_CASES)(
    'blocks advice and shows fallback for $label on direct route',
    async ({ sub37On, expectedTitle, scan }) => {
      mockCanGoBack = false;
      mockSubclassUi = sub37On
        ? { enabled: true, approvedModelVersion: VERSION }
        : { enabled: false, approvedModelVersion: null };

      const tree = await renderScreen(screen.renderEl(), scan);

      expect(findBlocked(tree)).toBeDefined();
      expect(find(tree, 'ResultsScreenHeader')?.props.title).toBe(screen.headerTitle);
      expect(JSON.stringify(tree.toJSON())).toContain(expectedTitle);
      for (const forbiddenType of screen.adviceTypes) {
        expect(find(tree, forbiddenType)).toBeUndefined();
      }
    },
  );

  it('navigates safely back to Scan Results when opened via direct/restored route (cannot go back)', async () => {
    mockCanGoBack = false;
    mockSubclassUi = { enabled: true, approvedModelVersion: VERSION };
    const leatherette = makeScan({
      dominantFabric: 'Leather',
      compositions: [{ material: 'Leather', percentage: 92 }],
      confidence: 92,
      subclasses: subclasses('Leather', [['Leather/Leatherette', 100]]),
    });

    const tree = await renderScreen(screen.renderEl(), leatherette);
    const backButton = tree.root.findAll(
      (node: TestInstance) =>
        node.props?.accessibilityLabel === 'Back to scan results' && typeof node.props?.onPress === 'function',
    )[0];

    await act(async () => {
      (backButton.props.onPress as () => void)();
    });
    expect(mockReplace).toHaveBeenCalledWith('/results/scan-1');
    expect(mockBack).not.toHaveBeenCalled();

    const header = find(tree, 'ResultsScreenHeader');
    await act(async () => {
      (header?.props.onBack as () => void)();
    });
    expect(mockReplace).toHaveBeenCalledTimes(2);
  });

  it('uses router.back() during normal navigation when stack history exists', async () => {
    mockCanGoBack = true;
    mockSubclassUi = { enabled: true, approvedModelVersion: VERSION };
    const leatherette = makeScan({
      dominantFabric: 'Leather',
      compositions: [{ material: 'Leather', percentage: 92 }],
      confidence: 92,
      subclasses: subclasses('Leather', [['Leather/Leatherette', 100]]),
    });

    const tree = await renderScreen(screen.renderEl(), leatherette);
    const backButton = tree.root.findAll(
      (node: TestInstance) =>
        node.props?.accessibilityLabel === 'Back to scan results' && typeof node.props?.onPress === 'function',
    )[0];

    await act(async () => {
      (backButton.props.onPress as () => void)();
    });
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('preserves full content for safe, confirmed sub37 results (Cotton, Rayon, unflagged Silk)', async () => {
    mockCanGoBack = true;
    mockSubclassUi = { enabled: true, approvedModelVersion: VERSION };

    const safeScans = [
      makeScan({
        dominantFabric: 'Cotton',
        compositions: [
          { material: 'Cotton', percentage: 85 },
          { material: 'Linen', percentage: 15 },
        ],
        subclasses: subclasses('Cotton', [
          ['Cotton/Cotton Denim', 65],
          ['Cotton/Cotton Twill', 35],
        ]),
      }),
      makeScan({
        dominantFabric: 'Rayon',
        compositions: [
          { material: 'Rayon', percentage: 85 },
          { material: 'Cotton', percentage: 15 },
        ],
        subclasses: subclasses('Rayon', [['Rayon/Viscose Rayon', 100]]),
      }),
      makeScan({
        dominantFabric: 'Silk',
        compositions: [
          { material: 'Silk', percentage: 85 },
          { material: 'Rayon', percentage: 15 },
        ],
        subclasses: subclasses('Silk', [
          ['Silk/Jacquard Silk', 60],
          ['Silk/Mikado Silk', 40],
        ]),
      }),
    ];

    for (const safeScan of safeScans) {
      const tree = await renderScreen(screen.renderEl(), safeScan);
      expect(findBlocked(tree)).toBeUndefined();
      for (const expectedType of screen.adviceTypes) {
        expect(find(tree, expectedType)).toBeDefined();
      }
      await act(async () => {
        renderer?.unmount();
      });
      renderer = undefined;
    }
  });

  it('preserves full content for valid legacy12 scans with switches off and on', async () => {
    const legacyScan = makeScan({
      subclasses: undefined,
      capture: {
        captureType: 'live_camera',
        modelVersion: 'efficientnet-lite0-grayscale-6a47bf37',
        burstCount: 3,
        inferenceMs: 15,
        totalMs: 30,
        sharpness: 300,
        sharpnessCheck: 'passed',
      },
    });

    for (const ui of [
      { enabled: false, approvedModelVersion: null },
      { enabled: true, approvedModelVersion: VERSION },
    ]) {
      mockSubclassUi = ui;
      const tree = await renderScreen(screen.renderEl(), legacyScan);
      expect(findBlocked(tree)).toBeUndefined();
      for (const expectedType of screen.adviceTypes) {
        expect(find(tree, expectedType)).toBeDefined();
      }
      await act(async () => {
        renderer?.unmount();
      });
      renderer = undefined;
    }
  });

  it('keeps NotFoundFallback when scan does not exist', async () => {
    const tree = await renderScreen(screen.renderEl(), undefined);
    expect(find(tree, 'NotFoundFallback')).toBeDefined();
    expect(findBlocked(tree)).toBeUndefined();
  });
});
