# TELA-TELL

TELA-TELL is an Android fabric-identification prototype built with Expo SDK 54
and React Native. Both models run on the phone. Saved scans and preferences
are stored locally, so a standalone build can scan without Metro, an account,
or a backend.

## How scanning works

1. Confirm the 200× clip-on lens for a live scan. The app checks the capture
   and uses three images for the verified live workflow.
2. **Model 1** checks material eligibility. All three images must agree for
   a Fabric or Non-fabric decision. Fabric opens the **Identify Fabric**
   confirmation sheet. Non-fabric stops identification. Uncertain offers
   a rescan or an explicit unverified continuation.
3. **Model 2** predicts which of 12 supported labels best matches the fabric.
   Results show up to three predicted labels and their confidence scores.
   The scores describe model predictions, not measured fiber composition.

Gallery uses a separate single-image material check. Gallery results and
explicitly confirmed fallback paths are recorded separately from verified live
scans. Seller's Stated Label and Preferences are optional before identification.

## Evaluation status

- **Model 1:** The currently bundled EfficientNet-Lite0 candidate achieved
  **69/70 (98.57%) raw accuracy** on development calibration images. At the
  frozen routing thresholds, **0/42** calibration negatives received a Fabric
  decision. These were development results. The bundled candidate has not
  completed independent actual-200× validation, and the app requires user
  confirmation before Model 2 runs. See the [model artifact notes](tela-tell/assets/models/README.md).
- **Model 2:** The 12-class EfficientNet-Lite0 model achieved **90.0% Top-1**
  accuracy on its **1,426-image internal held-out test set**. That evaluation
  did not establish 90% accuracy for the full workflow on new physical fabrics.

## Android development and preview builds

Use Node.js **20.19.4 or newer**, both bundled model assets, and an Android
device running **API 26 or newer**. A local native Android build also needs
JDK 17 and the Android SDK. Expo Go does not include the native camera and
TensorFlow Lite modules used by the app.

From the repository root, install the locked dependencies and start Metro
for an **already installed development build**:

```bash
cd tela-tell
npm ci
npx expo start --dev-client
```

For EAS, use the profiles in [`tela-tell/eas.json`](tela-tell/eas.json). The
`development` profile produces a development client. The `preview` profile
produces an internal APK intended to open the app directly and work without
Metro. Run EAS from `tela-tell/` and verify the upload contents, package ID and
signing before distributing an APK. Verify the exact APK and the offline
camera, Gallery, and inference workflow on the target phone.

## Project layout

- [`tela-tell/app/`](tela-tell/app/) contains Expo Router screens.
- [`tela-tell/features/scan/`](tela-tell/features/scan/) contains capture,
  material eligibility and fabric identification.
- [`tela-tell/db/`](tela-tell/db/) contains local storage code for scans and
  preferences. [`tela-tell/data/`](tela-tell/data/) contains static reference content.
- `ml-training/` and `unsupported-detection/` are private, Git-ignored
  research workspaces. They are not required to run the Android app with the
  bundled TFLite assets.
