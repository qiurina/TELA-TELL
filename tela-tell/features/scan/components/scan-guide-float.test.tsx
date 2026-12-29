import type { ReactElement } from 'react';
import { Text } from 'react-native';

import { ScanGuideFloat } from './scan-guide-float';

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

jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('@/components/ui/lucide-icons', () => ({
  Check: () => null,
  CircleCheck: () => null,
  Info: () => null,
  X: () => null,
}));

let renderer: TestRenderer | undefined;

jest.setTimeout(15000);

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

describe('ScanGuideFloat', () => {
  it('renders the 3 visual examples, 4 checklist steps, and Got it button when visible', async () => {
    const onDismiss = jest.fn();
    await act(async () => {
      renderer = create(<ScanGuideFloat visible onDismiss={onDismiss} onShow={jest.fn()} />);
    });

    const text = allText(renderer!.root);
    expect(text).toContain('200× Lens Scan Guide');
    expect(text).toContain('Good');
    expect(text).toContain('Blurry');
    expect(text).toContain('Too dark');
    expect(text).toContain('Sharp & flat');
    expect(text).toContain('Rest lens flat');
    expect(text).toContain('Turn on LED');
    expect(text).toContain('Rest the lens collar flat on the fabric at 1× zoom');
    expect(text).toContain('Got it');

    await act(async () => {
      (renderer!.root.findByProps({ testID: 'scan-guide-got-it' }).props.onPress as () => void)();
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('shows the info button when dismissed and calls onShow when pressed', async () => {
    const onShow = jest.fn();
    await act(async () => {
      renderer = create(<ScanGuideFloat visible={false} onDismiss={jest.fn()} onShow={onShow} />);
    });

    expect(renderer!.root.findAllByProps({ testID: 'scan-guide-card' })).toHaveLength(0);
    await act(async () => {
      (
        renderer!.root.findByProps({ testID: 'scan-guide-show-button' }).props.onPress as () => void
      )();
    });
    expect(onShow).toHaveBeenCalledTimes(1);
  });
});
