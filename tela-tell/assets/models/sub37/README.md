# 37-subclass development model (EfficientNet-Lite0, float32)

**For development testing only.** It is not research validation and not production approval. The training data has
frame leakage (the test split comes from the same video clips as training), and all 37 subclasses are still
unverified. The original 12-output Model 2 (`../fabric_classifier.tflite`) is untouched and stays the default.

| File | What it is |
|---|---|
| `sub37_v1_f32.tflite` | The model. 13,616,684 bytes, SHA-256 `2af94c56…c28c5d`. Float32, built-in ops only. |
| `sub37_v1_f32.metadata.json` | Hashes and the input/output contract written at export. |
| `sub37_v1_f32.labels_sub37.json` | The 37 subclasses and their 12 main fabrics. Same bytes as `labels_sub37.json`. |
| `labels_sub37.json` | The label file the app reads (`features/scan/lib/ml/taxonomy.ts`), SHA-256 `f8afc42e…b506f`. |

- Input `[1,224,224,3]` float32, **raw RGB 0-255** (rescaling is inside the model; dividing by 255 breaks it).
- Output `[1,37]` float32 softmax, in the order of `subclasses` in the labels file (alphabetical). The app sums each
  main fabric's subclasses to get the usual 12 main-fabric scores.
- Preprocessing before the model is the same as the original Model 2: center crop, Gray World, CLAHE, 224 x 224.
- Saved scans record the version `efficientnet-lite0-sub37-dev-2af94c56`.

## Turn it on or off

One switch, `EXPO_PUBLIC_MODEL2_MODE` (see `features/scan/lib/ml/model-config.ts`):

- Not set, or anything except `sub37`: the original 12-output Model 2 (default, production, rollback).
- `sub37`: this model and the Top 3 subclass card.

Local development: `.env.development.local` (git-ignored, never uploaded to EAS). Internal test APK: EAS profile
`sub37-internal`, which also installs as a separate app (`com.telatell.app.internal`). After changing the switch,
restart Metro with `npx expo start -c`.
