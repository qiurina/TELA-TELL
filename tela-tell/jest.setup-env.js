// Tests must not depend on the terminal they are run from. If someone exported the model switch,
// Brand Examples flag, or app variant in their shell (for example to run an internal build locally),
// the tests would otherwise silently test that configuration instead of the default one.
delete process.env.EXPO_PUBLIC_MODEL2_MODE;
delete process.env.EXPO_PUBLIC_BRAND_EXAMPLES;
delete process.env.APP_VARIANT;
