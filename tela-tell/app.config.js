// Expo reads app.json first and passes it in here as `config`.
//
// With no APP_VARIANT this returns app.json unchanged, so every normal and production build is
// exactly what it was. The internal test build (EAS profile "sub37-internal") sets
// APP_VARIANT=sub37-internal, which gives it its own Android package id. It then installs next to
// the real TELA-TELL app instead of replacing it, and it keeps its own scans, photos and settings.
const INTERNAL_VARIANT = 'sub37-internal';

module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== INTERNAL_VARIANT) {
    return config;
  }

  return {
    ...config,
    name: 'TELA-TELL Internal',
    scheme: 'telatell-internal',
    android: {
      ...config.android,
      package: 'com.telatell.app.internal',
    },
  };
};
