import { join } from 'path';
import { readFileSync } from 'fs';

// app.config.js is plain CommonJS that Expo reads at build time.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const buildConfig = require('../app.config.js') as (input: { config: Record<string, unknown> }) => Record<string, any>;

const appJson = JSON.parse(readFileSync(join(__dirname, '../app.json'), 'utf8')) as { expo: Record<string, any> };
const base = appJson.expo;

const original = process.env.APP_VARIANT;
afterEach(() => {
  if (original === undefined) {
    delete process.env.APP_VARIANT;
  } else {
    process.env.APP_VARIANT = original;
  }
});

describe('app.config.js', () => {
  it('returns app.json exactly as it is when no variant is set (every normal and production build)', () => {
    delete process.env.APP_VARIANT;
    const config = buildConfig({ config: base });
    expect(config).toBe(base);
    expect(config.android.package).toBe('com.telatell.app');
    expect(config.name).toBe('TELA-TELL');
    expect(config.scheme).toBe('telatell');
  });

  it.each(['', 'production', 'preview', 'SUB37-INTERNAL', 'sub37-internal ', 'sub37'])(
    'ignores the unrelated or misspelled variant %p',
    (value) => {
      process.env.APP_VARIANT = value;
      expect(buildConfig({ config: base })).toBe(base);
    },
  );

  it('gives the internal test build its own package id, name and link scheme, so it installs next to the real app', () => {
    process.env.APP_VARIANT = 'sub37-internal';
    const config = buildConfig({ config: base });
    expect(config.android.package).toBe('com.telatell.app.internal');
    expect(config.android.package).not.toBe(base.android.package);
    expect(config.name).toBe('TELA-TELL Internal');
    expect(config.scheme).toBe('telatell-internal');
    expect(config.scheme).not.toBe(base.scheme);
  });

  it('changes nothing else for the internal build, and does not touch app.json itself', () => {
    process.env.APP_VARIANT = 'sub37-internal';
    const before = JSON.stringify(base);
    const config = buildConfig({ config: base });
    expect(JSON.stringify(base)).toBe(before);
    expect(config.slug).toBe(base.slug);
    expect(config.version).toBe(base.version);
    expect(config.extra).toEqual(base.extra);
    expect(config.plugins).toEqual(base.plugins);
    expect(config.android.permissions).toEqual(base.android.permissions);
    expect(config.android.blockedPermissions).toEqual(base.android.blockedPermissions);
    expect(config.android.adaptiveIcon).toEqual(base.android.adaptiveIcon);
  });

  it('enables the variant, sub37 and Brand Examples only in the internal EAS profile', () => {
    const eas = JSON.parse(readFileSync(join(__dirname, '../eas.json'), 'utf8')) as {
      build: Record<string, { extends?: string; env?: Record<string, string>; android?: { buildType?: string } }>;
    };
    const profile = eas.build['sub37-internal'];
    expect(profile.extends).toBe('preview');
    expect(profile.env).toEqual({
      EXPO_PUBLIC_MODEL2_MODE: 'sub37',
      EXPO_PUBLIC_BRAND_EXAMPLES: 'true',
      APP_VARIANT: 'sub37-internal',
    });
    expect(eas.build.preview.android?.buildType).toBe('apk');
    for (const [name, other] of Object.entries(eas.build)) {
      if (name === 'sub37-internal') continue;
      expect(other.extends).not.toBe('sub37-internal');
      expect(other.env?.EXPO_PUBLIC_BRAND_EXAMPLES).toBeUndefined();
    }
  });
});
