import type { ReactElement } from 'react';
import { Text } from 'react-native';

import { showAlert } from '@/components/ui/alert-dialog';
import type { ScanCaptureMeta } from '@/data/scans/mock-data';
import { updateScanTesterFields } from '@/db/scans';
import { TestDetailsCard } from './test-details-card';

type TestInstance = {
  props: Record<string, unknown>;
  findByProps: (props: Record<string, unknown>) => TestInstance;
  findAllByProps: (props: Record<string, unknown>) => TestInstance[];
  findAllByType: (type: unknown) => TestInstance[];
};
type TestRenderer = { root: TestInstance; unmount: () => void };

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  create: (element: ReactElement) => TestRenderer;
};

jest.mock('@/components/ui/alert-dialog', () => ({ showAlert: jest.fn() }));
jest.mock('@/components/ui/lucide-icons', () => ({
  Check: () => null,
  Microscope: () => null,
  X: () => null,
}));
jest.mock('@/db/scans', () => ({
  updateScanTesterFields: jest.fn(),
}));

const CAPTURE: ScanCaptureMeta = {
  captureType: 'live_camera',
  zoomFactor: 1.5,
  modelVersion: 'efficientnet-lite0-grayscale-6a47bf37',
  burstCount: 3,
  inferenceMs: 115,
  totalMs: 820,
  sharpness: 740.2,
  sharpnessPerPhoto: [610.1, 740.2, 690.5],
  sharpnessCheck: 'passed',
};

let renderer: TestRenderer | undefined;

jest.setTimeout(15000);

beforeEach(() => {
  jest.clearAllMocks();
  (updateScanTesterFields as jest.Mock).mockResolvedValue(true);
});

afterEach(async () => {
  if (renderer) {
    await act(async () => {
      renderer!.unmount();
    });
  }
  renderer = undefined;
});

function allText(root: TestInstance): string {
  return root
    .findAllByType(Text)
    .map((node) => {
      const children = node.props.children;
      return Array.isArray(children) ? children.join('') : String(children ?? '');
    })
    .join(' ');
}

describe('TestDetailsCard modal', () => {
  it('renders nothing when hidden and displays capture metrics and close control when visible', async () => {
    const onClose = jest.fn();
    await act(async () => {
      renderer = create(
        <TestDetailsCard visible={false} onClose={onClose} scanId="scan_1" capture={CAPTURE} />,
      );
    });
    expect(renderer!.root.findAllByProps({ testID: 'test-details-body' })).toHaveLength(0);

    await act(async () => {
      renderer!.unmount();
      renderer = create(
        <TestDetailsCard visible onClose={onClose} scanId="scan_1" capture={CAPTURE} />,
      );
    });

    expect(
      renderer!.root.findAllByProps({ testID: 'test-details-body' }).length,
    ).toBeGreaterThan(0);
    const text = allText(renderer!.root);
    expect(text).toContain('740.2');
    expect(text).toContain('115 ms');
    expect(text).toContain('820 ms');
    expect(text).toContain('1.5×');

    await act(async () => {
      (renderer!.root.findByProps({ testID: 'test-details-close' }).props.onPress as () => void)();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('saves normalized tester fields through updateScanTesterFields and triggers onSaved', async () => {
    const onSaved = jest.fn();
    await act(async () => {
      renderer = create(
        <TestDetailsCard visible onClose={jest.fn()} scanId="scan_42" capture={CAPTURE} onSaved={onSaved} />,
      );
    });

    await act(async () => {
      (
        renderer!.root.findByProps({ testID: 'tester-garment-id-input' }).props.onChangeText as (
          text: string,
        ) => void
      )('  UKAY-019  ');
      (
        renderer!.root.findByProps({ testID: 'tester-care-label-input' }).props.onChangeText as (
          text: string,
        ) => void
      )('100% Polyester');
      (
        renderer!.root.findByProps({ testID: 'tester-colour-input' }).props.onChangeText as (
          text: string,
        ) => void
      )('Black');
      (
        renderer!.root.findByProps({ testID: 'tester-construction-knit' }).props.onPress as () => void
      )();
    });

    await act(async () => {
      (renderer!.root.findByProps({ testID: 'tester-save-button' }).props.onPress as () => void)();
    });

    expect(updateScanTesterFields).toHaveBeenCalledWith('scan_42', {
      garmentId: 'UKAY-019',
      careLabelComposition: '100% Polyester',
      colour: 'Black',
      construction: 'knit',
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(allText(renderer!.root)).toContain('Test Notes Saved');
  });

  it('shows an alert if saving tester fields fails', async () => {
    (updateScanTesterFields as jest.Mock).mockResolvedValueOnce(false);
    await act(async () => {
      renderer = create(
        <TestDetailsCard visible onClose={jest.fn()} scanId="scan_99" capture={CAPTURE} />,
      );
    });

    await act(async () => {
      (renderer!.root.findByProps({ testID: 'tester-save-button' }).props.onPress as () => void)();
    });

    expect(showAlert).toHaveBeenCalledWith(
      'Could not save test notes',
      'This scan could not be updated.',
    );
  });
});
