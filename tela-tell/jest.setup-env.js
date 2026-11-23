// Tests must not depend on the terminal they are run from. If someone exported the model switch or the
// app variant in their shell (for example to run the new model in development), the tests would
// otherwise silently test that model instead of the default one.
delete process.env.EXPO_PUBLIC_MODEL2_MODE;
delete process.env.APP_VARIANT;
