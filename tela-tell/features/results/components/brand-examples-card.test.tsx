import type { ReactElement } from 'react';
import { Text } from 'react-native';

import catalog from '@/data/fabrics/brand-examples-catalog.json';
import {
  BRAND_EXAMPLES_DISCLAIMER,
  BrandExamplesCard,
} from '@/features/results/components/brand-examples-card';

type TestNode = {
  props: {
    accessibilityLabel?: string;
    accessibilityRole?: string;
    accessibilityState?: { expanded?: boolean };
    children?: unknown;
    onPress?: () => void;
  };
  findAll: (predicate: (node: TestNode) => boolean) => TestNode[];
  findAllByType: (type: unknown) => TestNode[];
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (callback: () => void) => Promise<void>;
  create: (element: ReactElement) => { root: TestNode; unmount: () => void };
};

jest.mock('@/components/ui/lucide-icons', () => ({ ChevronRight: () => null, Info: () => null }));

it('keeps the catalog display copy identical to the on-screen disclaimer', () => {
  expect(catalog.displayCopy).toBe(BRAND_EXAMPLES_DISCLAIMER);
});

it('opens and closes an accessible disclosure containing only brand text and the note', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
  let renderer: ReturnType<typeof create> | undefined;
  try {
    await act(() => { renderer = create(<BrandExamplesCard brands={['UNIQLO', 'H&M']} />); });
    const button = () => renderer!.root.findAll((node) =>
      node.props.accessibilityRole === 'button' &&
      node.props.accessibilityLabel?.startsWith('Brand Examples,') === true &&
      typeof node.props.onPress === 'function'
    )[0];
    const text = () => renderer!.root.findAllByType(Text).flatMap((node) => node.props.children);

    expect(button().props.accessibilityState?.expanded).toBe(false);
    expect(text()).toContain('Brands with documented products containing this material.');
    expect(text()).not.toContain('UNIQLO');

    await act(() => button().props.onPress?.());
    expect(button().props.accessibilityState?.expanded).toBe(true);
    expect(text()).toEqual(expect.arrayContaining([
      'UNIQLO',
      'H&M',
      "These brands have documented products containing this material. This does not identify your item's brand or certify a brand's sustainability. Check the garment label before buying.",
    ]));
    expect(renderer!.root.findAll((node) => node.props.accessibilityRole === 'link')).toHaveLength(0);

    await act(() => button().props.onPress?.());
    expect(button().props.accessibilityState?.expanded).toBe(false);
    expect(text()).not.toContain('UNIQLO');
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    await act(() => renderer?.unmount());
    fetch.mockRestore();
  }
});
