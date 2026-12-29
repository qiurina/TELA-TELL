import type { ReactElement } from 'react';
import { Modal, Text } from 'react-native';

import { MaterialEligibilityDialog } from '@/features/scan/components/material-eligibility-dialog';
import type { MaterialEligibilityResult } from '@/features/scan/lib/ml/model1/types';

type TestInstance = {
  props: {
    accessibilityLabel?: string;
    accessibilityRole?: string;
    children?: unknown;
    onPress?: () => void;
    onRequestClose?: () => void;
  };
  findAll: (predicate: (node: TestInstance) => boolean) => TestInstance[];
  findAllByType: (type: unknown) => TestInstance[];
};
type TestRenderer = { root: TestInstance; unmount: () => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  create: (element: ReactElement) => TestRenderer;
};

jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@/components/ui/lucide-icons', () => ({
  CircleCheck: () => null, CircleHelp: () => null, ShieldAlert: () => null,
}));
jest.mock('@/constants/shadows', () => ({ faintCardShadow: () => ({}), primaryButtonShadow: () => ({}) }));

const result = (route: MaterialEligibilityResult['route']): MaterialEligibilityResult => ({
  candidateId: 'candidate', modelVersion: 'version', modelSha256: 'hash',
  nonFabricMax: 0.1, fabricMin: 0.7, captureCount: 3, captures: [], route,
  reason: 'model_scores', inferenceMs: 1, totalMs: 2, researchOnly: true,
});

let renderer: TestRenderer | undefined;

afterEach(async () => {
  if (renderer) await act(async () => renderer!.unmount());
  renderer = undefined;
});

async function mount(route: MaterialEligibilityResult['route'], onRescan = jest.fn()) {
  await act(async () => {
    renderer = create(
      <MaterialEligibilityDialog
        result={result(route)}
        onContinue={jest.fn()}
        onRescan={onRescan}
        onDismiss={jest.fn()}
      />,
    );
  });
}

async function mountGallery(route: MaterialEligibilityResult['route'] | null) {
  const onRescan = jest.fn();
  await act(async () => {
    renderer = create(
      <MaterialEligibilityDialog
        result={route === null ? null : { ...result(route), captureCount: 1 }}
        onContinue={jest.fn()}
        onRescan={onRescan}
        onDismiss={jest.fn()}
        experimentalGallery
        galleryCheckFailed={route === null}
      />,
    );
  });
  return onRescan;
}

const controls = (label: string) =>
  renderer!.root.findAll(
    (node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
  );

const actionButtons = () =>
  renderer!.root.findAll(
    (node) => node.props.accessibilityRole === 'button' && typeof node.props.onPress === 'function',
  );

it('keeps Fabric confirmation in the research prototype', async () => {
  await mount('fabric');
  expect(controls('Confirm fabric and continue to identification').length).toBeGreaterThan(0);
  expect(controls('Continue anyway to fabric identification')).toHaveLength(0);
});

it('shows Rescan as the only action for an inconclusive live scan', async () => {
  const onRescan = jest.fn();
  await mount('uncertain', onRescan);
  const copy = renderer!.root.findAllByType(Text).flatMap((node) => node.props.children).join(' ');
  expect(copy).toContain('Rescan Fabric');
  expect(copy).toContain('Fill the frame with fabric, hold the phone steady, and try again.');
  expect(copy).not.toMatch(/Review Scan|Continue Anyway/);
  const buttons = actionButtons();
  expect(new Set(buttons.map((button) => button.props.accessibilityLabel))).toEqual(
    new Set(['Rescan']),
  );
  await act(async () => buttons[0].props.onPress?.());
  expect(onRescan).toHaveBeenCalledTimes(1);
});

it('keeps Non-fabric blocked with Rescan as the only action', async () => {
  await mount('non_fabric');
  expect(controls('Rescan').length).toBeGreaterThan(0);
  expect(controls('Confirm fabric and continue to identification')).toHaveLength(0);
  expect(controls('Continue anyway to fabric identification')).toHaveLength(0);
});

it('keeps the Identify Fabric confirmation for a Fabric Gallery result', async () => {
  await mountGallery('fabric');
  const text = renderer!.root.findAllByType(Text).flatMap((node) => node.props.children).join(' ');
  expect(text).toContain('Fabric Detected');
  expect(text).toContain('Identify Fabric');
  expect(controls('Confirm fabric and continue to identification').length).toBeGreaterThan(0);
});

it.each([
  ['non_fabric', 'Not a Fabric', "This doesn't look like fabric. Try another photo."],
  ['uncertain', 'Choose Another Photo', 'Use a close-up that fills the frame with fabric.'],
  [null, 'Could Not Check Photo', 'Choose another photo and try again.'],
] as const)(
  'offers only Choose Another Photo for Gallery result %s',
  async (route, title, message) => {
    const onRescan = await mountGallery(route);
    const text = renderer!.root.findAllByType(Text).flatMap((node) => node.props.children).join(' ');
    expect(text).toContain(title);
    expect(text).toContain(message);
    expect(text).not.toMatch(/Uncertain|Continue Unverified/);
    const buttons = actionButtons();
    expect(new Set(buttons.map((button) => button.props.accessibilityLabel))).toEqual(
      new Set(['Choose another photo']),
    );
    await act(async () => buttons[0].props.onPress?.());
    expect(onRescan).toHaveBeenCalledTimes(1);
  },
);

it('dismisses on Android Back without triggering Rescan', async () => {
  const onDismiss = jest.fn();
  const onRescan = jest.fn();
  await act(async () => {
    renderer = create(
      <MaterialEligibilityDialog
        result={result('uncertain')}
        onContinue={jest.fn()}
        onRescan={onRescan}
        onDismiss={onDismiss}
      />,
    );
  });
  renderer!.root.findAllByType(Modal)[0].props.onRequestClose?.();
  expect(onDismiss).toHaveBeenCalledTimes(1);
  expect(onRescan).not.toHaveBeenCalled();
});
