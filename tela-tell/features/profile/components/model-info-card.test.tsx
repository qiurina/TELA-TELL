import type { ReactElement } from 'react';
import { Text } from 'react-native';

import { ModelInfoCard } from '@/features/profile/components/model-info-card';
import { MODEL_INFO_COPY } from '@/features/profile/lib/model-info';

type TestInstance = {
  props: { children?: unknown; accessibilityLabel?: string; testID?: string };
  findAll: (predicate: (item: TestInstance) => boolean) => TestInstance[];
  findAllByType: (type: unknown) => TestInstance[];
};
type TestRenderer = { root: TestInstance; unmount: () => void };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  create: (element: ReactElement) => TestRenderer;
};

const DEV_VERSION = 'efficientnet-lite0-sub37-dev-2af94c56';

// Only the model setting is changed; everything else is the real code.
let mockMode: 'legacy12' | 'sub37' = 'legacy12';
let mockPlan: { mode: 'legacy12' } | { mode: 'sub37'; version: string; loadAsset: () => number } = {
  mode: 'legacy12',
};
jest.mock('@/features/scan/lib/ml/model-config', () => {
  const mocked = { ...jest.requireActual('@/features/scan/lib/ml/model-config') };
  Object.defineProperty(mocked, 'MODEL_MODE', { get: () => mockMode, enumerable: true });
  Object.defineProperty(mocked, 'ACTIVE_MODEL_PLAN', { get: () => mockPlan, enumerable: true });
  return mocked;
});

let renderer: TestRenderer | undefined;

afterEach(async () => {
  await act(async () => {
    renderer?.unmount();
  });
  renderer = undefined;
  mockMode = 'legacy12';
  mockPlan = { mode: 'legacy12' };
});

async function texts(): Promise<string[]> {
  await act(async () => {
    renderer = create(<ModelInfoCard />);
  });
  return (renderer as TestRenderer).root.findAllByType(Text).map((node) => String(node.props.children));
}

describe('ModelInfoCard in Settings → About', () => {
  it('shows the standard 12-fabric model and its build by default', async () => {
    const shown = await texts();
    expect(shown).toEqual(
      expect.arrayContaining(['Scanner', 'Standard 12-fabric model', 'Build', 'efficientnet-lite0-grayscale-6a47bf37']),
    );
    expect(shown.join('\n')).not.toMatch(/37-fabric|preview|testing/i);
  });

  it('shows the preview 37-fabric model, its build and a short testing note when configured', async () => {
    mockMode = 'sub37';
    mockPlan = { mode: 'sub37', version: DEV_VERSION, loadAsset: () => 1 };
    const shown = await texts();
    expect(shown).toEqual(expect.arrayContaining(['Preview 37-fabric model', DEV_VERSION]));
    expect(shown).toContain(MODEL_INFO_COPY.developmentNote);
    expect(shown).not.toContain('Standard 12-fabric model');
  });

  it('says the standard model is used when the preview model was asked for but is not available', async () => {
    mockMode = 'sub37';
    const shown = await texts();
    expect(shown).toContain('Standard 12-fabric model');
    expect(shown).toContain(MODEL_INFO_COPY.unavailableNote);
    expect(shown.join('\n')).not.toContain(DEV_VERSION);
  });

  it('never says the model loaded or works, in any setting', async () => {
    for (const setting of ['legacy', 'sub37', 'fallback'] as const) {
      mockMode = setting === 'legacy' ? 'legacy12' : 'sub37';
      mockPlan =
        setting === 'sub37' ? { mode: 'sub37', version: DEV_VERSION, loadAsset: () => 1 } : { mode: 'legacy12' };
      const shown = (await texts()).join('\n');
      expect(shown).not.toMatch(/\bloaded\b|running|working|ready|active|verified|approved|accurate/i);
      await act(async () => {
        renderer?.unmount();
      });
    }
  });

  it('is described for screen readers row by row', async () => {
    mockMode = 'sub37';
    mockPlan = { mode: 'sub37', version: DEV_VERSION, loadAsset: () => 1 };
    await texts();
    const labels = (renderer as TestRenderer).root
      .findAll((node) => typeof node.props.accessibilityLabel === 'string')
      .map((node) => node.props.accessibilityLabel);
    // the test renderer lists a View once as the component and once as the native view
    expect([...new Set(labels)]).toEqual([
      'Scanner: Preview 37-fabric model',
      `Build: ${DEV_VERSION}`,
    ]);
  });
});
