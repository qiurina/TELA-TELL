import { createHash } from 'crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

import { SUPPORTED_FABRICS } from '@/data/fabrics/fabrics';
import { MODEL_LABELS, MODEL_VERSION } from '@/features/scan/lib/ml/constants';
import {
  ACTIVE_MODEL_PLAN,
  ACTIVE_MODEL_PLAN_FALLBACK_REASON,
  MODEL_MODE,
  MODEL_REQUEST,
  resolveModelMode,
  SUB37_MODEL,
  SUBCLASS_RESULTS_REQUEST,
  SUBCLASS_UI,
} from '@/features/scan/lib/ml/model-config';

// Guards for the 37-subclass work. They fail if the new code gets connected to the live app by
// accident, if a switch is turned on, or if either bundled model changes. Change the switch and
// model checks only on purpose, in the phase that activates them.

const ROOT = join(__dirname, '../../../../');
const SOURCE_DIRS = ['app', 'features', 'db', 'data', 'components', 'constants', 'lib', 'hooks'];

// Phase 1: taxonomy, scoring functions and the disputed-material registry.
const PHASE1_MODULES = [
  'features/scan/lib/ml/taxonomy.ts',
  'features/scan/lib/ml/subclass-scores.ts',
  'features/scan/lib/ml/material-caveats.ts',
];

// Phase 3: how optional subclass data is checked and saved.
const SAVE_MODULE = 'features/scan/lib/scan-subclasses.ts';

// Phase 4: loader support, switches and the Results card. All inert while the switches are off.
const MODEL_CONFIG = 'features/scan/lib/ml/model-config.ts';
const INTERPRET_OUTPUT = 'features/scan/lib/ml/interpret-output.ts';
const CARD_MODEL = 'features/results/lib/subclass-card-model.ts';
const CARD = 'features/results/components/subclass-card.tsx';
const ADVICE_GATE = 'features/results/lib/result-advice-gate.ts';

// Safety work: one shared decision, plus the sensitivity caution shown for flagged results.
const MATERIAL_SAFETY = 'features/scan/lib/material-safety.ts';
const SENSITIVITY_LOGIC = 'features/results/lib/sensitivity-caution.ts';
const SENSITIVITY_SECTION = 'features/results/components/sensitivity-caution-section.tsx';
const FABRIC_SUBTYPES = 'features/fabrics/lib/fabric-subtypes.ts';

// Settings → About: says which model the app is set up for.
const MODEL_INFO = 'features/profile/lib/model-info.ts';
const MODEL_INFO_CARD = 'features/profile/components/model-info-card.tsx';
const ABOUT_SCREEN = 'app/about.tsx';

// Existing files that were given a small, switch-guarded hook.
const MODEL_FILE = 'features/scan/lib/ml/model.ts';
const CREATE_SCAN_RECORD = 'features/scan/lib/create-scan-record.ts';
const RESULTS_SCREEN = 'app/results/[scanId].tsx';
const BACKUP_VALIDATION = 'features/profile/lib/backup-validation.ts';
const DB_SCANS = 'db/scans.ts';
const MOCK_DATA = 'data/scans/mock-data.ts';

// The only source files that may mention subclasses at all. History, advice, preferences, the
// scan screens and the rest of the app must stay free of them.
const MAY_MENTION_SUBCLASSES = [
  ...PHASE1_MODULES,
  SAVE_MODULE,
  MODEL_CONFIG,
  INTERPRET_OUTPUT,
  CARD_MODEL,
  CARD,
  ADVICE_GATE,
  MATERIAL_SAFETY,
  FABRIC_SUBTYPES,
  MODEL_INFO,
  MODEL_FILE,
  CREATE_SCAN_RECORD,
  RESULTS_SCREEN,
  BACKUP_VALIDATION,
  DB_SCANS,
  MOCK_DATA,
];

const MODEL_2_SHA256 = 'f9e951d75fe81a1340746751942444e31f0aa9fb833896ccb42a1fb64481fba4';
const MODEL_1_SHA256 = 'ed9474d3afcfae946d8ed9ca5d4cbef32d5f796b70b77a14c0275a9cad1be521';
const MODEL_2_LABELS_SHA256 = '94687687cb6c95b5e76236dbb81b1780eac6dad7d14d1c078cc66c3a8e72f34f';

function sourceFiles(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules') {
      continue;
    }
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      found.push(...sourceFiles(path));
    } else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) {
      found.push(path);
    }
  }
  return found;
}

function appSources(): { path: string; text: string }[] {
  return SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir))).map((path) => ({
    path: relative(ROOT, path).replace(/\\/g, '/'),
    text: readFileSync(path, 'utf8'),
  }));
}

function importersOf(pattern: RegExp, except: string[]): string[] {
  return appSources()
    .filter((file) => !except.includes(file.path))
    .filter((file) => pattern.test(file.text))
    .map((file) => file.path)
    .sort();
}

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

describe('who may use the 37-subclass code', () => {
  it('finds the app source files to check', () => {
    const paths = appSources().map((file) => file.path);
    expect(paths.length).toBeGreaterThan(100);
    for (const module of [
      ...PHASE1_MODULES,
      SAVE_MODULE,
      MODEL_CONFIG,
      INTERPRET_OUTPUT,
      CARD_MODEL,
      CARD,
      MATERIAL_SAFETY,
      SENSITIVITY_LOGIC,
      SENSITIVITY_SECTION,
    ]) {
      expect(paths).toContain(module);
    }
  });

  it('lets only the subclass modules import the taxonomy, scoring and caveat modules', () => {
    expect(importersOf(/lib\/ml\/(taxonomy|subclass-scores|material-caveats)['"]/, PHASE1_MODULES)).toEqual(
      [
        CARD_MODEL,
        FABRIC_SUBTYPES,
        INTERPRET_OUTPUT,
        MATERIAL_SAFETY,
        MODEL_CONFIG,
        SAVE_MODULE,
        SENSITIVITY_LOGIC,
        SENSITIVITY_SECTION,
      ].sort(),
    );
  });

  it('keeps the subclass labels file private to the taxonomy module', () => {
    expect(importersOf(/labels_sub37/, ['features/scan/lib/ml/taxonomy.ts'])).toEqual([]);
  });

  it('keeps the 37-output model file private to the model description', () => {
    expect(importersOf(/sub37_v1_f32/, [MODEL_CONFIG])).toEqual([]);
  });

  it('lets only the model description read the environment switch', () => {
    expect(importersOf(/EXPO_PUBLIC_MODEL2_MODE/, [MODEL_CONFIG])).toEqual([]);
  });

  it('lets only saving, backup validation and the subclass modules use the save module', () => {
    expect(importersOf(/lib\/scan-subclasses['"]/, [SAVE_MODULE])).toEqual(
      [BACKUP_VALIDATION, DB_SCANS, INTERPRET_OUTPUT, MATERIAL_SAFETY, MODEL_CONFIG].sort(),
    );
  });

  it('lets only the card model and the sensitivity caution use the shared safety decision directly', () => {
    expect(importersOf(/lib\/material-safety['"]/, [MATERIAL_SAFETY])).toEqual(
      [CARD_MODEL, SENSITIVITY_LOGIC, SENSITIVITY_SECTION].sort(),
    );
  });

  it('keeps the sensitivity caution section unused on Results while keeping its logic private', () => {
    expect(importersOf(/components\/sensitivity-caution-section['"]/, [SENSITIVITY_SECTION])).toEqual([]);
    expect(importersOf(/lib\/sensitivity-caution['"]/, [SENSITIVITY_LOGIC])).toEqual([SENSITIVITY_SECTION]);
  });

  it('lets only the model loader use the output interpreter', () => {
    expect(importersOf(/ml\/interpret-output['"]/, [INTERPRET_OUTPUT])).toEqual([MODEL_FILE]);
  });

  it('lets only the loader, the interpreter, the Results screen, the Results advice gate and the About card read the switches', () => {
    expect(importersOf(/ml\/model-config['"]/, [MODEL_CONFIG])).toEqual(
      [RESULTS_SCREEN, ADVICE_GATE, INTERPRET_OUTPUT, MODEL_FILE, MODEL_INFO, MODEL_INFO_CARD].sort(),
    );
  });

  it('shows the model information only in Settings → About', () => {
    expect(importersOf(/components\/model-info-card['"]/, [MODEL_INFO_CARD])).toEqual([ABOUT_SCREEN]);
    expect(importersOf(/lib\/model-info['"]/, [MODEL_INFO])).toEqual([MODEL_INFO_CARD]);
  });

  it('lets only the Results screen and Results advice gate use the subclass card and its model', () => {
    expect(importersOf(/components\/subclass-card['"]/, [CARD])).toEqual([RESULTS_SCREEN]);
    expect(importersOf(/lib\/subclass-card-model['"]/, [CARD_MODEL])).toEqual([CARD, RESULTS_SCREEN, ADVICE_GATE].sort());
  });

  it('does not mention subclasses in History, advice, preferences or the scan screens', () => {
    const mentions = appSources()
      .filter((file) => !MAY_MENTION_SUBCLASSES.includes(file.path))
      .filter((file) => /subclass/i.test(file.text))
      .map((file) => file.path);
    expect(mentions).toEqual([]);
  });
});

describe('the original 12-output model is the default, and one switch turns the new model on', () => {
  const eas = JSON.parse(readFileSync(join(ROOT, 'eas.json'), 'utf8')) as {
    build: Record<string, { env?: Record<string, string>; extends?: string }>;
  };

  it('uses the original model when nothing is set (the code default, and the rollback)', () => {
    expect(resolveModelMode(undefined)).toBe('legacy12');
  });

  it('only the internal test profile in eas.json turns the new model on; production and the rest do not', () => {
    const turnsOn = Object.entries(eas.build)
      .filter(([, profile]) => profile.env?.EXPO_PUBLIC_MODEL2_MODE !== undefined)
      .map(([name]) => name);
    expect(turnsOn).toEqual(['sub37-internal']);
    expect(eas.build['sub37-internal'].env?.EXPO_PUBLIC_MODEL2_MODE).toBe('sub37');
    expect(eas.build.production.env).toBeUndefined();
    expect(eas.build.preview.env).toBeUndefined();
  });

  it('follows the environment of this test run, and is the original model when it is unset', () => {
    expect(MODEL_MODE).toBe(resolveModelMode(process.env.EXPO_PUBLIC_MODEL2_MODE));
    expect(MODEL_REQUEST).toBe(MODEL_MODE);
    expect(SUBCLASS_RESULTS_REQUEST).toBe(MODEL_MODE === 'sub37');
    if (process.env.EXPO_PUBLIC_MODEL2_MODE === undefined) {
      expect(ACTIVE_MODEL_PLAN).toEqual({ mode: 'legacy12' });
      expect(ACTIVE_MODEL_PLAN_FALLBACK_REASON).toBeNull();
      expect(SUBCLASS_UI).toEqual({ enabled: false, approvedModelVersion: null });
    }
  });

  it('describes the 37-output model as a development build, not a production approval', () => {
    expect(SUB37_MODEL?.version).toMatch(/-dev-/);
  });
});

describe('the active scan model is unchanged', () => {
  it('still uses the 12 main fabrics, in the app order, with the same model version', () => {
    expect(MODEL_LABELS).toEqual(SUPPORTED_FABRICS);
    expect(MODEL_LABELS).toHaveLength(12);
    expect(MODEL_VERSION).toBe('efficientnet-lite0-grayscale-6a47bf37');
  });

  it('still bundles the same Model 2 file and its 12-label list', () => {
    expect(sha256(join(ROOT, 'assets/models/fabric_classifier.tflite'))).toBe(MODEL_2_SHA256);
    expect(sha256(join(ROOT, 'assets/models/fabric_classifier.labels.txt'))).toBe(MODEL_2_LABELS_SHA256);
  });

  it('still bundles the same Model 1 file', () => {
    expect(sha256(join(ROOT, 'assets/models/model1_fabric_gate.tflite'))).toBe(MODEL_1_SHA256);
  });

  it('keeps the new model out of the original models folder (it lives in sub37/)', () => {
    const tflite = readdirSync(join(ROOT, 'assets/models')).filter((name) => name.endsWith('.tflite'));
    expect(tflite.sort()).toEqual(['fabric_classifier.tflite', 'model1_fabric_gate.tflite']);
  });
});
