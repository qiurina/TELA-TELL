import type { ReactElement } from 'react';
import { Modal, Text } from 'react-native';

import { MaterialEligibilityDialog } from '@/features/scan/components/material-eligibility-dialog';
import type { MaterialEligibilityResult } from '@/features/scan/lib/ml/model1/types';

type TestInstance = {
  props: {
    accessibilityLabel?: string;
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

async function mount(route: MaterialEligibilityResult['route'], onContinue = jest.fn()) {
  await act(async () => {
    renderer = create(
      <MaterialEligibilityDialog
        result={result(route)}
        onContinue={onContinue}
        onRescan={jest.fn()}
        onDismiss={jest.fn()}
      />,
    );
  });
  return onContinue;
}

async function mountGallery(route: MaterialEligibilityResult['route']) {
  await act(async () => {
    renderer = create(
      <MaterialEligibilityDialog
        result={{ ...result(route), captureCount: 1 }}
        onContinue={jest.fn()}
        onRescan={jest.fn()}
        onDismiss={jest.fn()}
        experimentalGallery
      />,
    );
  });
}

const controls = (label: string) =>
  renderer!.root.findAll(
    (node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
  );

it('keeps Fabric confirmation in the research prototype', async () => {
  await mount('fabric');
  expect(controls('Confirm fabric and continue to identification').length).toBeGreaterThan(0);
  expect(controls('Continue anyway to fabric identification')).toHaveLength(0);
});

it('shows a short review message and explicit Continue Anyway action', async () => {
  const onContinue = await mount('uncertain');
  const button = controls('Continue anyway to fabric identification');
  expect(button.length).toBeGreaterThan(0);
  const copy = renderer!.root.findAllByType(Text).flatMap((node) => node.props.children).join(' ');
  expect(copy).toContain('The material check could not finish');
  await act(async () => button[0].props.onPress?.());
  expect(onContinue).toHaveBeenCalledTimes(1);
});

it('keeps Non-fabric blocked with Rescan as the only action', async () => {
  await mount('non_fabric');
  expect(controls('Rescan').length).toBeGreaterThan(0);
  expect(controls('Confirm fabric and continue to identification')).toHaveLength(0);
  expect(controls('Continue anyway to fabric identification')).toHaveLength(0);
});

it.each([
  ['fabric', 'This photo looks like fabric', 'Confirm fabric and continue to identification'],
  ['non_fabric', "This doesn't look like fabric. Try another photo.", 'Choose another photo'],
  ['uncertain', "We couldn't confirm whether this is fabric", 'Continue unverified to fabric identification'],
] as const)('shows clear Gallery guidance and controls for %s', async (route, copy, control) => {
  await mountGallery(route);
  const text = renderer!.root.findAllByType(Text).flatMap((node) => node.props.children).join(' ');
  expect(text).toContain(copy);
  expect(text).toContain(route === 'non_fabric' ? 'Non-fabric' : route === 'fabric' ? 'Fabric' : 'Uncertain');
  expect(controls(control).length).toBeGreaterThan(0);
});

it('uses the requested single action for a Gallery Non-fabric result', async () => {
  await mountGallery('non_fabric');
  const text = renderer!.root.findAllByType(Text).flatMap((node) => node.props.children).join(' ');
  expect(text).toContain("This doesn't look like fabric. Try another photo.");
  expect(text).toContain('Choose Another Photo');
  expect(text).not.toContain('Experimental');
  expect(controls('Continue unverified to fabric identification')).toHaveLength(0);
});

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
