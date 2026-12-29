import type { ReactElement } from 'react';
import { Text } from 'react-native';

import type { RecentScanPreview } from '@/data/scans/mock-data';
import { ScanHistoryCard } from '@/features/history/components/scan-history-card';

type TestInstance = {
  props: { children?: unknown; accessibilityLabel?: string };
  findAll: (predicate: (node: TestInstance) => boolean) => TestInstance[];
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

const base: RecentScanPreview = {
  id: 'scan-1',
  primaryFabric: 'Leather',
  composition: 'Leather 90% · Suede 10%',
  scannedAt: 'Today, 8:21 PM',
  scannedAtDate: '2026-11-13',
  mislabeling: false,
  // what a scan would show with no subclass information at all
  fiberBadgeKind: 'not_synthetic',
  labelStatus: 'match',
  image: { uri: 'file:///scan.jpg' },
};

let renderer: TestRenderer | undefined;

afterEach(async () => {
  await act(async () => {
    renderer?.unmount();
  });
  renderer = undefined;
});

async function texts(scan: RecentScanPreview): Promise<string[]> {
  await act(async () => {
    renderer = create(<ScanHistoryCard scan={scan} onPress={jest.fn()} />);
  });
  return (renderer as TestRenderer).root
    .findAllByType(Text)
    .map((node) => (Array.isArray(node.props.children) ? node.props.children.join('') : String(node.props.children)));
}

describe('ScanHistoryCard for an ordinary scan', () => {
  it('still shows the fabric, the composition, and the Not synthetic and Label matches pills', async () => {
    const shown = await texts(base);
    expect(shown).toEqual(expect.arrayContaining(['Leather', 'Leather 90% · Suede 10%', 'Not synthetic', 'Label matches']));
  });
});

describe('ScanHistoryCard for an unclear material', () => {
  const unclear: RecentScanPreview = { ...base, materialSafety: 'unclear' };

  it('says "Material unclear" and calls the composition a possible match', async () => {
    const shown = await texts(unclear);
    expect(shown).toContain('Material unclear');
    expect(shown).toContain('Possible match: Leather 90% · Suede 10%');
    expect(shown.join('\n')).not.toMatch(/\bAI\b/);
    expect(shown).not.toContain('Leather');
  });

  it('removes the Not synthetic and Label matches claims, even if they are passed in', async () => {
    const shown = await texts(unclear);
    expect(shown).not.toContain('Not synthetic');
    expect(shown).not.toContain('Label matches');
    expect(shown).not.toContain('Synthetic');
    expect(shown).toContain('Material unclear');
    expect(shown).toContain('Check care tag');
  });

  it('removes a mismatch claim too, since it rests on an unconfirmed fabric', async () => {
    const shown = await texts({ ...unclear, labelStatus: 'mismatch', mislabeling: true });
    expect(shown).not.toContain('Differs from label');
    expect(shown).not.toContain('Label Mismatch');
  });

  it('also removes the possible-synthetic claim', async () => {
    const shown = await texts({ ...unclear, fiberBadgeKind: 'possible' });
    expect(shown).not.toContain('Possible synthetic');
    expect(shown).not.toContain('Synthetic');
  });

  it('describes the card for screen readers without naming the fabric as the answer', async () => {
    await texts(unclear);
    const cardLabels = (renderer as TestRenderer).root
      .findAll((node) => typeof node.props.accessibilityLabel === 'string' && node.props.accessibilityLabel.includes('Today'))
      .map((node) => node.props.accessibilityLabel);
    expect(cardLabels.length).toBeGreaterThan(0);
    for (const label of cardLabels) {
      expect(label).toMatch(/^Material unclear\./);
    }
  });
});

describe('ScanHistoryCard for a material that is not confirmed', () => {
  it('shows the fabric as a possible match and a "Check care tag" pill instead of unconfirmed claims', async () => {
    const shown = await texts({
      ...base,
      primaryFabric: 'Silk',
      composition: 'Silk 90% · Cotton 10%',
      materialSafety: 'caution',
    });
    expect(shown).toContain('Possible Silk');
    expect(shown).toContain('Silk 90% · Cotton 10%');
    expect(shown).toContain('Check care tag');
    expect(shown).not.toContain('Not synthetic');
    expect(shown).not.toContain('Label matches');
  });
});

describe('ScanHistoryCard for an unsure scan', () => {
  it('keeps the existing unsure card, and ignores the material flag', async () => {
    const shown = await texts({
      ...base,
      unsure: true,
      closestCandidates: [{ material: 'Leather', percentage: 40 }],
      materialSafety: 'unclear',
    });
    expect(shown).toContain('Fiber Prediction: Leather');
    expect(shown).toContain('Needs Rescan');
    expect(shown).not.toContain('Material unclear');
  });
});
