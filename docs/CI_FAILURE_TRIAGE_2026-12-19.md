# CI failure triage — 2026-12-19

## Run 50481227196

The latest attempt completed with failure in the step `Test player contracts`. The APK build and artifact upload steps were skipped. The run has no uploaded artifacts.

## Confirmed compiler failure families

The Gradle test task did not reach the unit-test execution stage. It failed while compiling app main sources, because the app's compile classpath does not include the Media3 modules required by its source imports.

The dependency catalog currently declares Media3 version `1.11.1` and the `media3-ui` alias. The app dependencies include `libs.media3.ui`, but do not declare the coordinated Media3 runtime modules. The log reports missing packages including:

- `androidx.media3.datasource`
- `androidx.media3.exoplayer.hls`
- `androidx.media3.exoplayer.iso`
- `androidx.media3.exoplayer.text`
- `androidx.media3.transformer`
- `androidx.media3.muxer`

It also reports FongMi/LG extension packages or symbols that are not part of stock Media3, including:

- `androidx.media3.mpvplayer`
- `androidx.media3.exoplayer.iso` custom navigation/preparation APIs
- `androidx.media3.common.audio` PCM capture APIs
- custom subtitle state/content/track APIs
- FFmpeg motion interpolation and danmaku extensions

## Correct interpretation

1. Adding `media3-ui` alone is insufficient for this source tree. A coordinated set of official Media3 artifacts is needed for stock modules actually imported by the app.
2. Official Media3 artifacts will not provide the FongMi/LG-specific MPV, PCM capture, ISO navigation, subtitle extensions, or FFmpeg interpolation APIs.
3. Do not create placeholder classes under `androidx.media3.*` and do not disable the player feature code merely to get a green build.
4. The test task currently compiles app main sources first; this failure means the unit tests themselves did not run.

## Next recovery order

- Build an import-to-artifact inventory for standard Media3 imports and add only verified official modules from the same pinned version.
- Independently trace each custom extension API to a license-compatible, reproducible source/AAR or implement an LG-owned adapter backed by a real implementation.
- Keep MPV optional behind a capability boundary; do not make its absent artifact a compile-time dependency of the shared engine contract.
- Re-run unit tests only after main-source compilation succeeds, then run TV APK assembly and verify the uploaded artifact.
- Keep all experiments on this repair branch. The `fongmi` base branch remains unchanged.

This document records diagnosis only; it does not claim a successful build or APK.
