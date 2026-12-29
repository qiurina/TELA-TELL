module.exports = {
  loadTensorflowModel: async () => {
    throw new Error('On-device TFLite inference is only available on Android/iOS.');
  },
};
