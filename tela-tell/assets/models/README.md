# Bundled Android models

The app uses two separate EfficientNet-Lite0 exports with
`react-native-fast-tflite`. Both assets are required at their listed paths to
build the app and run inference offline.

| Asset | Role | Float32 input → output |
| --- | --- | --- |
| `model1_fabric_gate.tflite` | Material eligibility prototype | `[1,320,320,3]` → `[1,1]` |
| `fabric_classifier.tflite` | Identification among 12 fabric labels | `[1,224,224,3]` → `[1,12]` |

**Model 1** is `model1_v3_final_candidate_20261113`. It takes RGB values in
`[0,255]` and scales them inside the graph. The frozen boundaries are
Non-fabric ≤0.10 and Fabric ≥0.70. The live workflow checks all three capture
decisions and requires the user's **Identify Fabric** confirmation. Gallery
uses one image and a separate unverified workflow. The [metadata file](model1_fabric_gate.metadata.json)
records the artifact hash and preprocessing contract.

The final candidate produced zero unsafe negative decisions among 42 negatives
in its 70-image development calibration set. Desktop TensorFlow/TFLite parity
was checked on that set. Independent actual-200× validation and Android
preprocessing parity are still pending. The app asset is the separate final
candidate, not a fold-specific research export.

**Model 2** is the grayscale-trained fabric classifier. Its version is recorded
in [`constants.ts`](../../features/scan/lib/ml/constants.ts) and saved with scans.
Its class order must agree with [`fabric_classifier.labels.txt`](fabric_classifier.labels.txt)
and [`SUPPORTED_FABRICS`](../../data/fabrics/fabrics.ts). The private training
export `ml-training/models/test_grayscale.tflite` matches this bundled file.
The internal 1,426-image held-out evaluation reported 90.0% Top-1 accuracy.

The Model 1 artifact contract and Model 2 version/label tests verify these
contracts. Keep the two TFLite files and their associated records together
when preparing an app build.
