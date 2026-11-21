import type { ReactElement } from 'react';
import { Text } from 'react-native';

import { FabricConfirmationSheet } from '@/features/scan/components/fabric-confirmation-sheet';

type TestInstance = {
  props: Record<string, unknown> & { children?: unknown; onPress?: () => void };
  find: (predicate: (node: TestInstance) => boolean) => TestInstance;
  findAllByType: (type: unknown) => TestInstance[];
  findByType: (type: unknown) => TestInstance;
};
type TestRenderer = { root: TestInstance; unmount: () => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  create: (element: ReactElement) => TestRenderer;
};

jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@/components/ui/lucide-icons', () => ({ CircleCheck: () => null }));
jest.mock('@/constants/shadows', () => ({
  faintCardShadow: () => ({}),
  primaryButtonShadow: () => ({}),
}));
jest.mock('@/features/scan/components/scan-actions', () => ({
  ScanDetailsPanel: 'ScanDetailsPanel',
}));

let renderer: TestRenderer | undefined;

afterEach(async () => {
  if (renderer) await act(async () => renderer!.unmount());
  renderer = undefined;
});

it('shows optional details in the Fabric bottom sheet before identification', async () => {
  const onContinue = jest.fn();
  const onAddLabel = jest.fn();
  const onOpenPreferences = jest.fn();

  await act(async () => {
    renderer = create(
      <FabricConfirmationSheet
        visible
        savedSellerLabel="Cotton"
        onAddLabel={onAddLabel}
        onOpenPreferences={onOpenPreferences}
        onContinue={onContinue}
        onRescan={jest.fn()}
        onDismiss={jest.fn()}
      />,
    );
  });

  const copy = renderer!.root
    .findAllByType(Text)
    .flatMap((node) => node.props.children)
    .join(' ');
  expect(copy).toContain('Fabric Detected');
  expect(copy).toContain('Ready for fabric identification.');
  expect(copy).toContain('Identify Fabric');

  const details = renderer!.root.findByType('ScanDetailsPanel');
  expect(details.props).toEqual(
    expect.objectContaining({
      savedSellerLabel: 'Cotton',
      onAddLabel,
      onOpenPreferences,
      expanded: true,
      variant: 'sheet',
    }),
  );

  const continueButton = renderer!.root.find(
    (node) => node.props.accessibilityLabel === 'Identify fabric',
  );
  await act(async () => continueButton.props.onPress?.());
  expect(onContinue).toHaveBeenCalledTimes(1);
});

it('keeps the single-photo Gallery limitation visible', async () => {
  await act(async () => {
    renderer = create(
      <FabricConfirmationSheet
        visible
        onAddLabel={jest.fn()}
        onOpenPreferences={jest.fn()}
        onContinue={jest.fn()}
        onRescan={jest.fn()}
        onDismiss={jest.fn()}
        experimentalGallery
      />,
    );
  });

  const copy = renderer!.root
    .findAllByType(Text)
    .flatMap((node) => node.props.children)
    .join(' ');
  expect(copy).toContain('Gallery photos use a single-photo material check');
  expect(copy).not.toContain('Experimental');
  expect(copy).toContain('Review the photo before continuing');
});
