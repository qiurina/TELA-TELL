const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Bundle the .tflite model as an asset.
config.resolver.assetExts.push('tflite');

// Stub native-only Nitro/camera/TFLite modules strictly for web previews;
// Android and iOS always use Metro's default resolution untouched.
const WEB_NATIVE_SHIMS = {
  'react-native-nitro-image': path.resolve(__dirname, 'shims/web/react-native-nitro-image.js'),
  'react-native-fast-tflite': path.resolve(__dirname, 'shims/web/react-native-fast-tflite.js'),
  'react-native-vision-camera': path.resolve(__dirname, 'shims/web/react-native-vision-camera.js'),
};

const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && Object.prototype.hasOwnProperty.call(WEB_NATIVE_SHIMS, moduleName)) {
    return {
      type: 'sourceFile',
      filePath: WEB_NATIVE_SHIMS[moduleName],
    };
  }
  if (defaultResolveRequest) {
    return defaultResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
