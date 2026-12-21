# Media dependency lock comparison — 2026-12-21

## Current LG dependency wiring

Inspected branch: `repair/app-owned-decoder-mode-20261219`.

- `settings.gradle` repositories are Maven Central, Google, `app/libs` flatDir, and JitPack.
- It does not include a project-local `third_party/maven` repository.
- `app/build.gradle` includes `fileTree(dir: "libs", include: ["*.aar"])` and explicit official Media3 aliases.
- `gradle/libs.versions.toml` pins official Media3 to `1.11.1`, with common, datasource, exoplayer, HLS, extractor, muxer, transformer, and UI modules.
- This configuration does not by itself provide the FongMi-only Java APIs imported by LG source files.

## What the WebHTV lock actually provides

The checked-in WebHTV lock file records two separate dependency families:

### FongMi Media3 fork
- Source repository: `https://github.com/fish2018/webhtv`
- Branch: `media/release-1.11.0-alpha01-fongmi`
- Exact commit: `e3e922d5c01bc0b564849940fe589daf37360d15`
- Version: `1.11.0-alpha01-fongmi`
- Its build script publishes 17 Media3 modules into a staging Maven repository, including `lib-common`, `lib-exoplayer`, `lib-extractor`, `lib-ui`, and `lib-ui-danmaku`.
- The lock pins six artifact overrides with AAR and sources JAR SHA-256 values.
- It also records 19 ordered Media3 patches and three narrowly scoped upstream partial dependencies.

### NextLib / FFmpeg extension
- Source: `https://github.com/anilbeesetti/nextlib.git`
- Exact commit: `6ff6cf9d0820382b3c233d018c52e4163b09d345`
- Version: `1.10.0-0.12.1-fongmi-softload-av3a-avs3-ffmpeg901-r5`
- FFmpeg source: `https://github.com/FongMi/FFmpeg.git`
- FFmpeg commit: `177f090e0503b7e013922ca903bde14b1c375f18`
- NDK: `28.2.13676358`; CMake: `3.22.1`
- ABIs: `arm64-v8a`, `armeabi-v7a`
- The build script verifies the generated AAR contains ABI-specific native libraries and decoder markers before publishing.

## Critical limitation

The WebHTV build script's Media3 module list and NextLib extension do not demonstrate that the LG-required `androidx.media3.mpvplayer.*` Java bridge, all FongMi ISO/subtitle/PCM classes, or the complete MPV Runtime APK are supplied by those artifacts. Those must be traced separately to their exact source repositories, commits, build tasks, and release/catalog metadata.

Therefore the WebHTV lock is a strong reproducibility reference, but not a drop-in dependency declaration for LG. Blindly adding its Maven repository or changing LG's Media3 version would risk mixing incompatible public and forked artifacts.

## Recommended repair sequence

1. Inventory every unresolved import in LG and classify it as Media3 fork, NextLib/FFmpeg, MPV bridge/runtime, or LG-owned code.
2. Map each class to a source file and exact source commit; do not infer availability from artifact names.
3. Rebuild only the matching source revision and verify AAR/JAR hashes and native ABI contents.
4. Add the local Maven repository only after the exact dependency graph and publication coordinates are known.
5. Run dependency insight and compile checks before the full Leanback APK task.
6. Keep `fongmi` untouched until the repair branch passes.

No dependency was added or changed by this audit. No APK is claimed.
