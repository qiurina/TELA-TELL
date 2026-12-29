import type { ReactElement } from 'react';
import { Text } from 'react-native';

import type { RecentScanPreview } from '@/data/scans/mock-data';
import { ScanHistoryCard } from '@/features/history/components/scan-history-card';

type TestInstance = {
  props: { children?: unknown };
  findAllByType: (type: unknown) => TestInstance[];
};
type TestRenderer = { root: TestInstance; unmount: () => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  create: (element: ReactElement) => TestRenderer;
};

jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@/components/ui/lucide-icons', () => ({
  Bookmark: () => null,
  Check: () => null,
  Eye: () => null,
  TriangleAlert: () => null,
}));
jest.mock('@/constants/shadows', () => ({ faintCardShadow: () => ({}) }));

const baseScan: RecentScanPreview = {
  id: 'scan-1',
  primaryFabric: 'Cotton',
  composition: 'Cotton 100%',
  scannedAt: 'Today, 8:21 PM',
  scannedAtDate: '2026-11-13',
  mislabeling: false,
  image: { uri: 'file:///scan.jpg' },
};

let renderer: TestRenderer | undefined;

afterEach(async () => {
  if (renderer) await act(async () => renderer!.unmount());
  renderer = undefined;
});

async function copyFor(materialCheckStatus: RecentScanPreview['materialCheckStatus']) {
  await act(async () => {
    renderer = create(
      <ScanHistoryCard
        scan={{ ...baseScan, materialCheckStatus }}
        onPress={jest.fn()}
      />,
    );
  });
  return renderer!.root.findAllByType(Text).flatMap((node) => node.props.children).join(' ');
}

it('hides unavailable material-check status on older history entries', async () => {
  expect(await copyFor('unavailable')).not.toContain('Check unknown');
});

it('hides material-check status labels', async () => {
  expect(await copyFor('prototype_fabric')).not.toContain('Prototype Fabric');
  expect(await copyFor('unverified')).not.toContain('Verification');
});

it('uses neutral prediction wording for a low-confidence history result', async () => {
  await act(async () => {
    renderer = create(
      <ScanHistoryCard
        scan={{
          ...baseScan,
          unsure: true,
          unsureReason: 'low_confidence',
          closestCandidates: [{ material: 'Wool', percentage: 42 }],
        }}
        onPress={jest.fn()}
      />,
    );
  });

  const copy = renderer!.root
    .findAllByType(Text)
    .flatMap((node) => node.props.children)
    .join(' ');

  expect(copy).toContain('Fiber Prediction: Wool');
  expect(copy).toContain('Low confidence score • Rescan recommended');
  expect(copy).toContain('Needs Rescan');
  expect(copy).not.toContain('Possibly');
  expect(copy).not.toContain('Unsure');
});

it('shows "Differs from label" instead of "Label Mismatch" for a reliable label difference', async () => {
  await act(async () => {
    renderer = create(
      <ScanHistoryCard
        scan={{ ...baseScan, labelStatus: 'mismatch', mislabeling: true }}
        onPress={jest.fn()}
      />,
    );
  });

  const copy = renderer!.root
    .findAllByType(Text)
    .flatMap((node) => node.props.children)
    .join(' ');

  expect(copy).toContain('Differs from label');
  expect(copy).not.toContain('Label Mismatch');
});
