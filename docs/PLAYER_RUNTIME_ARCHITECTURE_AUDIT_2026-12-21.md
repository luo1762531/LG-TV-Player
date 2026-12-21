# LG-TV-Player Runtime Architecture Audit — 2026-12-21

## Scope and safety

This is a read-only architecture audit of the current `fongmi`, `recovery/exoplayer-first`, and repair branches. No player source, build file, workflow, PR, or protected/default branch was changed for this audit. The findings below are based on the GitHub repository snapshots read on 2026-12-21.

## Findings

### 1. The `recovery/exoplayer-first` branch is not Exo-only

Its `app/build.gradle` adds official AndroidX Media3 `1.11.1` artifacts (ExoPlayer, HLS, DASH, UI, Session, Transformer, Effect and Muxer). However, the player source remains the dual-engine FongMi implementation:

- `PlayerManager.java` still imports `androidx.media3.mpvplayer.MpvPlayer`, `MpvPlayerEngine`, and `MpvScriptSession`.
- It also imports FongMi-specific Media3 APIs for decoder mode, Dolby Vision, disc menu, subtitle content/selection, FFmpeg motion interpolation, HLS timeline, ISO disc preparation, subtitle track information, audio clip reading and danmaku.
- `PlayerEngineFactory.java` still selects both EXO and MPV and calls `MpvPlayer.supportsDrm` and `MpvPlayerEngine.isAvailable()`.

Therefore the official `1.11.1` dependency additions do not supply the custom APIs used by the current player sources. This branch is a dependency experiment, not a verified Exo-only implementation.

### 2. The checked-in app AAR inventory is incomplete for the MPV runtime build

The `app/libs` directory on both `fongmi` and `recovery/exoplayer-first` contains only:

- `hook-release.aar`
- `tvbus-release.aar`

The FongMi runtime build script explicitly expects:

- `app/libs/lib-mpvplayer-release.aar`
- `app/libs/lib-decoder-ffmpeg-release.aar`

Those two archives are absent from the checked-in inventory. The runtime build also validates native libraries and ABI compatibility; the required files cannot safely be replaced with empty placeholder classes or arbitrary AARs.

### 3. MPV is delivered as a separately installed runtime APK upstream

The upstream FongMi app does not simply bundle MPV as an ordinary app dependency. Its manifest declares a runtime catalog URL. `RuntimeInstaller` downloads and validates a catalog entry by module ID, package name, compatibility ID, ABI, minimum SDK, size and SHA-256 digest. `RuntimeModule.MPV` uses compatibility ID:

`mpv-jni-ffmpeg-shared-v1`

The separate runtime build packages `lib-mpvplayer-release.aar` and `lib-decoder-ffmpeg-release.aar` into ABI-specific MPV runtime APKs. This establishes a clear boundary:

- Host app: Java player integration and runtime installer/compatibility checks.
- MPV runtime APK: MPV JNI and native player payload.
- FFmpeg payload: version- and ABI-coupled native libraries validated alongside MPV.

LG should either deliberately adopt an equivalent independently versioned runtime boundary or deliberately bundle the full native dependency chain. Mixing the two approaches is unsafe.

### 4. The Media3 dependency source must be selected as one coherent family

The current FongMi TV app build uses local AARs from `app/libs` and does not declare official Media3 1.11.1 dependencies in its version catalog. The current player source imports APIs outside the standard AndroidX Media3 public surface.

WebHTV documents a separate approach: checked-in local Maven artifacts for a pinned FongMi Media3 fork, a lock file for Media3/NextLib/FFmpeg/NDK/CMake inputs, and patches applied before publishing those local artifacts. This is useful architectural evidence, not permission to copy binaries or patches without provenance and license review.

Reference: https://github.com/webhtv/webhtv

### 5. Current workflow trigger coverage is insufficient for repair-branch validation

The workflow on `fongmi` currently triggers on manual dispatch and pushes to `fongmi`; it does not declare a `pull_request` trigger. Thus pushing a repair branch does not, by itself, prove that the current workflow ran against that PR head. A green run must be tied to the exact tested commit SHA.

### 6. PR stack must be reviewed using each PR's actual base

As of this audit, PRs #1–#5 are open Draft PRs. PR #5 targets `fongmi`; PR #1 targets `repair/media3-baseline`. Comparing PR #1 directly to `fongmi` includes its stacked base history and exaggerates the changes belonging to PR #1 itself. Future review must compare each head against its declared base.

## Recommended recovery order

1. Keep `fongmi` unchanged while the repair branch is unstable.
2. Decide the player architecture explicitly: dual engine with separately packaged MPV runtime, or a genuinely Exo-only app.
3. If dual engine is retained, pin the FongMi Media3 fork and native/runtime inputs as a single compatibility set; obtain and verify the exact MPV/FFmpeg AARs and ABI payloads.
4. If Exo-only is selected, first remove MPV references from player contracts, factories, settings, DRM routing and tests; then remove unsupported FongMi-only Media3 APIs or replace them with LG-owned implementations. Only after that should official Media3 artifacts be considered sufficient.
5. Add PR-triggered CI and ensure every result records the exact PR head SHA. Run compile, unit tests, duplicate-class checks, ABI/native validation, and both TV and mobile APK builds.
6. Keep CatTV as a visual reference only unless a deliberate AGPL-3.0 compliance decision is made. Prefer an LG-authored UI implementation inspired by its glass surfaces, hero backdrop, poster cards and focus navigation.

## Sources inspected

- LG repository: https://github.com/luo1762531/LG-TV-Player
- FongMi TV build configuration: https://github.com/FongMi/TV/blob/fongmi/app/build.gradle
- FongMi TV runtime build: https://github.com/FongMi/TV/blob/fongmi/runtime/build.gradle
- FongMi TV runtime installer: https://github.com/FongMi/TV/blob/fongmi/app/src/main/java/com/fongmi/android/tv/utils/RuntimeInstaller.java
- FongMi TV runtime compatibility model: https://github.com/FongMi/TV/blob/fongmi/catvod/src/main/java/com/github/catvod/utils/RuntimeModule.java
- WebHTV build and dependency documentation: https://github.com/webhtv/webhtv
- CatTV license and project description: https://github.com/cx342662/CatTV

## Verification status

This document records source and configuration inspection only. No source compilation was run during this audit, no PR was merged, no native binary was downloaded or substituted, and no APK was produced.
