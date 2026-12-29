module.exports = {
  Camera: () => null,
  useCameraDevice: () => undefined,
  useCameraPermission: () => ({
    hasPermission: false,
    canRequestPermission: false,
    requestPermission: async () => false,
  }),
  useFrameOutput: () => ({}),
  usePhotoOutput: () => ({
    capturePhotoToFile: async () => {
      throw new Error('Live camera capture is only available on Android/iOS.');
    },
  }),
};
