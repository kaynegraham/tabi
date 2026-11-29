# Third-party notices

Tabi is MIT licensed. It ships with these open source components under other licences:

| Component | Licence | How it is used |
| --- | --- | --- |
| [heic-to](https://github.com/hoppergee/heic-to) (libheif and libde265) | LGPL-3.0 | Converts iPhone HEIC photos in the browser. Shipped unmodified as its own file (`assets/heic-to-*.js`), loaded only when needed, so it can be replaced with any compatible build. Source: https://github.com/hoppergee/heic-to |
| [Inter](https://rsms.me/inter/) and [Fraunces](https://github.com/undercasetype/Fraunces) via Fontsource | SIL Open Font License 1.1 | Typefaces |
| [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) and its [EfficientNet-Lite0](https://storage.googleapis.com/mediapipe-models/image_classifier/efficientnet_lite0/int8/1/efficientnet_lite0.tflite) and [EfficientDet-Lite0](https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite) models | Apache-2.0 | Sorts photos into categories on the device. The runtime is served from `/mediapipe` and the models from `public/models`, and both load only when photos are sorted |
| [Noto Serif JP](https://fonts.google.com/noto/specimen/Noto+Serif+JP) | SIL Open Font License 1.1 | The 旅 outline in the logo and app icons |

Map data © OpenStreetMap contributors (ODbL), tiles from OpenFreeMap, satellite imagery from Esri, rail overlay from OpenRailwayMap, place photos and text from Wikipedia and Wikimedia Commons under their own licences.

Everything else in `node_modules` is under MIT, Apache-2.0, ISC, BSD or similar permissive licences. Run `npx license-checker-rseidelsohn --production --summary` for the current list.
