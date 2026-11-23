import {
  ACTIVE_MODEL_PLAN,
  ACTIVE_MODEL_PLAN_FALLBACK_REASON,
  describeModelProblem,
  LEGACY_PLAN,
  MODEL_MODE,
  MODEL_REQUEST,
  resolveModelMode,
  resolveModelPlan,
  resolveSubclassUi,
  SUB37_MODEL,
  SUBCLASS_RESULTS_REQUEST,
  SUBCLASS_UI,
  type Sub37ModelDescriptor,
} from '@/features/scan/lib/ml/model-config';
import { SUB37_LABELS_SHA256 } from '@/features/scan/lib/ml/taxonomy';
import { SUB37_TAXONOMY_ID } from '@/features/scan/lib/scan-subclasses';

function descriptor(overrides: Partial<Sub37ModelDescriptor> = {}): Sub37ModelDescriptor {
  return {
    version: 'sub37-candidate-1',
    modelSha256: 'a'.repeat(64),
    labelsSha256: SUB37_LABELS_SHA256,
    taxonomyId: SUB37_TAXONOMY_ID,
    approved: true,
    loadAsset: () => 42,
    ...overrides,
  };
}

describe('the one model switch (EXPO_PUBLIC_MODEL2_MODE)', () => {
  it('turns the new model on only for exactly "sub37"', () => {
    expect(resolveModelMode('sub37')).toBe('sub37');
  });

  it.each([undefined, null, '', 'legacy12', 'SUB37', 'Sub37', ' sub37', 'sub37 ', 'sub-37', 'true', '1', 37, true, {}])(
    'treats %p as the original model, so a mistake can only mean "use the current model"',
    (value) => {
      expect(resolveModelMode(value)).toBe('legacy12');
    },
  );

  it('is the original model when nothing is set (the code default, production and rollback)', () => {
    expect(resolveModelMode(undefined)).toBe('legacy12');
  });

  it('follows the environment in this run', () => {
    expect(MODEL_MODE).toBe(resolveModelMode(process.env.EXPO_PUBLIC_MODEL2_MODE));
  });

  it('ties the model request and the subclass card to that one mode', () => {
    expect(MODEL_REQUEST).toBe(MODEL_MODE);
    expect(SUBCLASS_RESULTS_REQUEST).toBe(MODEL_MODE === 'sub37');
  });

  it('gives the active plan and card that match the mode', () => {
    const expectedPlan = resolveModelPlan(MODEL_MODE, SUB37_MODEL);
    expect(ACTIVE_MODEL_PLAN).toEqual(expectedPlan.plan);
    expect(ACTIVE_MODEL_PLAN_FALLBACK_REASON).toBe(expectedPlan.reason);
    expect(SUBCLASS_UI).toEqual(resolveSubclassUi(MODEL_MODE === 'sub37', SUB37_MODEL));
    if (MODEL_MODE === 'legacy12') {
      expect(ACTIVE_MODEL_PLAN).toEqual({ mode: 'legacy12' });
      expect(SUBCLASS_UI).toEqual({ enabled: false, approvedModelVersion: null });
    }
  });
});

describe('reading the switch from the environment when the module loads', () => {
  const original = process.env.EXPO_PUBLIC_MODEL2_MODE;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_MODEL2_MODE;
    } else {
      process.env.EXPO_PUBLIC_MODEL2_MODE = original;
    }
  });

  function loadWith(value: string | undefined): typeof import('@/features/scan/lib/ml/model-config') {
    let loaded: typeof import('@/features/scan/lib/ml/model-config') | undefined;
    jest.isolateModules(() => {
      if (value === undefined) {
        delete process.env.EXPO_PUBLIC_MODEL2_MODE;
      } else {
        process.env.EXPO_PUBLIC_MODEL2_MODE = value;
      }
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      loaded = require('@/features/scan/lib/ml/model-config');
    });
    return loaded as typeof import('@/features/scan/lib/ml/model-config');
  }

  it('turns on the 37-output model and the subclass card when set to sub37', () => {
    const config = loadWith('sub37');
    expect(config.MODEL_MODE).toBe('sub37');
    expect(config.MODEL_REQUEST).toBe('sub37');
    expect(config.SUBCLASS_RESULTS_REQUEST).toBe(true);
    expect(config.ACTIVE_MODEL_PLAN.mode).toBe('sub37');
    expect(config.ACTIVE_MODEL_PLAN_FALLBACK_REASON).toBeNull();
    expect(config.SUBCLASS_UI).toEqual({
      enabled: true,
      approvedModelVersion: 'efficientnet-lite0-sub37-dev-2af94c56',
    });
  });

  it.each([undefined, '', 'legacy12', 'SUB37', 'sub37 ', 'true'])(
    'keeps the original 12-output model and hides the subclass card when set to %p (the rollback)',
    (value) => {
      const config = loadWith(value);
      expect(config.MODEL_MODE).toBe('legacy12');
      expect(config.ACTIVE_MODEL_PLAN).toEqual({ mode: 'legacy12' });
      expect(config.SUBCLASS_UI).toEqual({ enabled: false, approvedModelVersion: null });
    },
  );

  it('is hermetic: the Jest setup clears the switch, so the tests never depend on the shell they run in', () => {
    expect(process.env.APP_VARIANT).toBeUndefined();
    expect(original).toBeUndefined();
  });
});

describe('the bundled 37-output development model', () => {
  it('is completely described, so the new model can be turned on', () => {
    expect(describeModelProblem(SUB37_MODEL)).toBeNull();
    expect(typeof SUB37_MODEL?.loadAsset).toBe('function');
  });

  it('calls itself a development build, with the file hash in its version', () => {
    expect(SUB37_MODEL?.version).toMatch(/^efficientnet-lite0-sub37-dev-[0-9a-f]{8}$/);
    expect(SUB37_MODEL?.version.endsWith((SUB37_MODEL?.modelSha256 ?? '').slice(0, 8))).toBe(true);
  });

  it('uses the pinned taxonomy', () => {
    expect(SUB37_MODEL?.labelsSha256).toBe(SUB37_LABELS_SHA256);
    expect(SUB37_MODEL?.taxonomyId).toBe(SUB37_TAXONOMY_ID);
  });

  it('is chosen only when "sub37" is requested; anything else is the original model (the rollback)', () => {
    const on = resolveModelPlan('sub37', SUB37_MODEL);
    expect(on.reason).toBeNull();
    expect(on.plan.mode).toBe('sub37');
    expect(on.plan.mode === 'sub37' && on.plan.version).toBe(SUB37_MODEL?.version);
    for (const request of ['legacy12', undefined, '', 'SUB37']) {
      expect(resolveModelPlan(request, SUB37_MODEL).plan).toEqual({ mode: 'legacy12' });
    }
  });

  it('shows the Top 3 subclass card only when asked, and only for its own version', () => {
    expect(resolveSubclassUi(true, SUB37_MODEL)).toEqual({
      enabled: true,
      approvedModelVersion: SUB37_MODEL?.version,
    });
    expect(resolveSubclassUi(false, SUB37_MODEL)).toEqual({ enabled: false, approvedModelVersion: null });
  });

  it('is turned off again by an incomplete description, whatever the switch says', () => {
    expect(resolveModelPlan('sub37', { ...SUB37_MODEL!, approved: false }).plan).toEqual({ mode: 'legacy12' });
    expect(resolveSubclassUi(true, { ...SUB37_MODEL!, labelsSha256: 'x' }).enabled).toBe(false);
  });
});

describe('resolveModelPlan', () => {
  it('uses the legacy model whenever the legacy model is requested, whatever else is set up', () => {
    expect(resolveModelPlan('legacy12', null)).toEqual({ plan: LEGACY_PLAN, reason: null });
    expect(resolveModelPlan('legacy12', descriptor()).plan).toEqual({ mode: 'legacy12' });
  });

  it.each([undefined, null, '', 'SUB37', 'sub37 ', 'sub-37', 'sub40', 37, true, {}, []])(
    'treats %p as a request for the legacy model, even with a valid 37-output model described',
    (request) => {
      expect(resolveModelPlan(request, descriptor()).plan).toEqual({ mode: 'legacy12' });
    },
  );

  it('falls back to the legacy model, with a reason, when no 37-output model is described', () => {
    for (const missing of [null, undefined]) {
      const result = resolveModelPlan('sub37', missing);
      expect(result.plan).toEqual({ mode: 'legacy12' });
      expect(result.reason).toMatch(/no 37-output model/);
    }
  });

  it.each<[string, Partial<Sub37ModelDescriptor>, RegExp]>([
    ['an empty version', { version: '' }, /version/],
    ['a blank version', { version: '   ' }, /version/],
    ['a version that is too long', { version: 'v'.repeat(121) }, /version/],
    ['a version that is not text', { version: 5 as unknown as string }, /version/],
    ['a short file hash', { modelSha256: 'abc123' }, /file hash/],
    ['a capital-letter file hash', { modelSha256: 'A'.repeat(64) }, /file hash/],
    ['a 63-character file hash', { modelSha256: 'a'.repeat(63) }, /file hash/],
    ['a file hash that is not text', { modelSha256: 7 as unknown as string }, /file hash/],
    ['labels that are not the pinned taxonomy', { labelsSha256: 'b'.repeat(64) }, /labels file/],
    ['another taxonomy id', { taxonomyId: 'sub40-12345678' }, /taxonomy id/],
    ['no bundled file', { loadAsset: undefined as unknown as () => number }, /not bundled/],
    ['a model that is not approved', { approved: false }, /not approved/],
    ['an approval that is text', { approved: 'true' as unknown as boolean }, /not approved/],
    ['an approval that is missing', { approved: undefined as unknown as boolean }, /not approved/],
  ])('falls back to the legacy model for %s', (_name, overrides, reason) => {
    const result = resolveModelPlan('sub37', descriptor(overrides));
    expect(result.plan).toEqual({ mode: 'legacy12' });
    expect(result.reason).toMatch(reason);
  });

  it('chooses the 37-output model only when requested and fully described and approved', () => {
    const loadAsset = jest.fn(() => 42);
    const result = resolveModelPlan('sub37', descriptor({ loadAsset, version: '  sub37-candidate-1  ' }));
    expect(result.reason).toBeNull();
    expect(result.plan).toEqual({ mode: 'sub37', version: 'sub37-candidate-1', loadAsset });
  });

  it('never loads the model file while deciding', () => {
    const loadAsset = jest.fn(() => 42);
    resolveModelPlan('sub37', descriptor({ loadAsset }));
    resolveModelPlan('sub37', descriptor({ loadAsset, approved: false }));
    expect(loadAsset).not.toHaveBeenCalled();
  });

  it('gives a plan that cannot be changed afterwards', () => {
    expect(Object.isFrozen(LEGACY_PLAN)).toBe(true);
    expect(Object.isFrozen(resolveModelPlan('sub37', descriptor()).plan)).toBe(true);
  });
});

describe('resolveSubclassUi', () => {
  it('stays off when the switch is off, even with an approved model', () => {
    expect(resolveSubclassUi(false, descriptor())).toEqual({ enabled: false, approvedModelVersion: null });
  });

  it.each(['true', 1, {}, [], 'yes', undefined, null])(
    'stays off when the switch is %p instead of the value true',
    (request) => {
      expect(resolveSubclassUi(request, descriptor()).enabled).toBe(false);
    },
  );

  it('stays off when the switch is on but no model is described, or it is not approved or is invalid', () => {
    expect(resolveSubclassUi(true, null).enabled).toBe(false);
    expect(resolveSubclassUi(true, undefined).enabled).toBe(false);
    expect(resolveSubclassUi(true, descriptor({ approved: false })).enabled).toBe(false);
    expect(resolveSubclassUi(true, descriptor({ labelsSha256: 'x' })).enabled).toBe(false);
    expect(resolveSubclassUi(true, descriptor({ loadAsset: undefined as unknown as () => number })).enabled).toBe(false);
  });

  it('turns on only for an approved model, and names the model version it will accept', () => {
    expect(resolveSubclassUi(true, descriptor({ version: ' sub37-candidate-1 ' }))).toEqual({
      enabled: true,
      approvedModelVersion: 'sub37-candidate-1',
    });
  });
});

describe('describeModelProblem', () => {
  it('finds no problem only for a complete approved descriptor', () => {
    expect(describeModelProblem(descriptor())).toBeNull();
    expect(describeModelProblem(null)).not.toBeNull();
    expect(describeModelProblem(undefined)).not.toBeNull();
    expect(describeModelProblem('model' as unknown as Sub37ModelDescriptor)).not.toBeNull();
  });
});
