# LG-TV-Player parallel research checkpoint — 2026-12-13

This is a documentation checkpoint on `repair/rtmp-classpath-fix`. It does not replace or merge the production branch.

## Repository and CI snapshot

- Main branch: `fongmi` at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`.
- Working branch: `repair/rtmp-classpath-fix` at `c7633d57c1fa5c12328feea6a0343edee11b34f6`.
- PR #1 remains open and Draft: https://github.com/luo1762531/LG-TV-Player/pull/1
- Latest inspected workflow: run `49055039711`, failed at `:app:compileLeanbackDebugJavaWithJavac`; APK upload was skipped.
- BuildSrc native-verification tests: 16 passed.
- `:app:checkLeanbackDebugDuplicateClasses`: BUILD SUCCESSFUL. The RTMP duplicate-class check is no longer the current blocker.

## Five parallel workstreams

### 1. Media3 API recovery

The pinned coordinate `androidx.media3:1.11.0-alpha01-fongmi` resolves, but the AAR class scan in CI does not contain the app's required custom APIs. Current missing groups include:

- Common/player contracts: `DecoderMode`, `DiscMenuController`, `DiscMenuState`, `DolbyVisionOutputPolicy`, `PlayerTransferState.PlaybackSettings`.
- Subtitle/audio contracts: `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, `AudioPcmSource`, `TimedPcmBuffer`.
- Playback extensions: `HlsPlaybackTimeline`, `IsoDiscPreparation`, `FfmpegMotionInterpolationController`, `AudioClipReader`, plus Transformer/Muxer APIs.

The WebHomeTV Maven repository is useful for the standard patched Media3 and NextLib baseline, but its public source tree does not define these LG/FongMi-specific types. Do not assume that matching the version string means the binary API matches.

Reference: https://github.com/webhtv/webhtv/tree/0eedf2f806dd569c95c82269945bb8ce30a5d495

#### API provenance check — important

The WebHomeTV `third_party/media-lock.json` pins a separate Media3 source fork: `fish2018/webhtv`, branch `media/release-1.11.0-alpha01-fongmi`, commit `e3e922d5c01bc0b564849940fe589daf37360d15` (2026-07-06). This branch is a patched AndroidX Media3 source tree, not the private app API layer used by the current LG player code.

Inspection of that fork's module/source tree confirms it contains standard modules such as `decoder_ffmpeg`, `exoplayer_hls`, `muxer`, and `transformer`, but it does not define the missing LG contracts listed above. Its `PlayerTransferState` source has no nested `PlaybackSettings`; the public fields cover the standard playback state and `TrackSelectionParameters`. The current public `FongMi/media` main tree (updated 2026-12-10) also contains the standard Media3 modules but none of the missing private class files. The separate `androidx.media3.mpvplayer` package is app-owned in WebHomeTV, not a Media3 library module.

This changes the recovery plan: simply pointing LG at WebHomeTV's Maven repository or rebuilding that July Media3 fork cannot satisfy the full December LG source API. Standard Media3 modules can be restored from the matching fork, but private playback, subtitle/PCM, ISO, HLS timeline, and motion-interpolation contracts need their own exact source provenance or a deliberate LG-owned implementation/refactor. Keep all behavior-bearing contracts intact; no same-package empty stubs.

#### Alternative compatibility-layer reference

`ctowl2018/NewTV2` demonstrates a narrower app-owned compatibility approach: its `DecoderMode`, `SubtitleOffsets`, and `SubtitleSelectionState` are documented as pure value types that are not consumed by the AAR boundary. That pattern may be assessed type-by-type after tracing every LG caller and binary signature. Its `SubtitleContent`, however, explicitly returns `UNSUPPORTED` because transcript extraction was removed. Do not copy that downgrade into LG; preserve the existing subtitle transcript and bitmap/text content features.

Reference: https://github.com/ctowl2018/NewTV2/tree/350d6301e18c5a695d6bcc134859635b60882e2c/app/src/main/java/com/fongmi/android/tv/player/compat

Next action: recover a source revision/artifact set that actually contains each required class, or design a type-by-type LG-owned compatibility refactor. Keep behavior-bearing subtitle transcript and PCM capture APIs intact; do not add empty stubs or silently downgrade features.

### 2. MPV engine and Runtime integration

CI confirms the following are absent:

- `app/libs/lib-mpvplayer-release.aar`
- `app/libs/lib-decoder-ffmpeg-release.aar`
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java`
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayerConfig.java`
- `app/src/main/java/is/xyz/mpv/MPVLib.java`

The WebHomeTV project has an app-owned MPV player/JNI implementation, but its packaging model embeds native assets in the app. LG currently expects an independently installed MPV Runtime and loads it through `RuntimeModule.MPV` / `MpvUtil.loadRuntime()`.

Next action: use WebHomeTV's MPV source/JNI and native build manifests as technical reference only; adapt the bridge to LG's Runtime loader and compatibility-ID / host-`libc++_shared.so` checks. Do not replace the Runtime architecture with app-embedded libraries without an explicit migration.

Reference: https://github.com/webhtv/webhtv/tree/main/app/src/main/java/androidx/media3/mpvplayer

### 3. FFmpeg / NextLib / renderer

LG pins NextLib `1.10.0-0.12.1-fongmi-softload-av3a-avs3-ffmpeg901-r5`. WebHomeTV documents a matching FFmpeg 9.0.1 NextLib build, but MPV must use its own consistently rebuilt native FFmpeg set with renamed `libmv*` / `libmw*` SONAMEs and DT_NEEDED entries to avoid linker collisions.

Next action: keep Exo's NextLib FFmpeg renderer and MPV's FFmpeg runtime isolated; verify exact source revisions, ABI pairing, SONAME and DT_NEEDED before packaging. Do not mix FFmpeg 8/9 bridges or rename filenames alone.

Reference: https://github.com/webhtv/webhtv/blob/main/README.md

### 4. Multi-source, HLS/ISO, subtitle and playback features

LG already contains Push, Video, WebView, Strm, Thunder, TVBus and YouTube extractors, plus subtitle translation/capture features. WebHomeTV/AVBox are useful for HLS proxying, source retries, MPD sanitation, parser cancellation and playback recovery patterns.

Next action: port concepts behind LG's existing extractor/player contracts rather than copying a second app's whole source tree. Preserve dual-engine behavior, subtitle transcript support, PCM capture, source switching and current UI behavior.

### 5. Native safety and APK pipeline

The current BuildSrc tests cover ABI selection, split FFmpeg rejection, SONAME/DT_NEEDED validation and 16-KiB ELF load alignment; all 16 tests passed in the inspected CI run. This is static test evidence only: the actual MPV/FFmpeg payload archives are still absent, so real ELF validation and runtime playback tests have not yet occurred.

Next action: restore reproducible, license-compatible runtime inputs; then run full ELF checks for arm64-v8a and armeabi-v7a, build Leanback and Mobile APK variants, inspect APK contents, and test installation/playback. No APK was produced by run `49055039711`.

## Guardrails

- Keep `fongmi` untouched; work on `repair/rtmp-classpath-fix` and review PR #1.
- Preserve LG's Runtime architecture, native safety checks and existing playback/subtitle functionality.
- Do not merge Draft PR #1 until the Media3 compile classpath and MPV bridge are real, compatible and verified.
- GPL-3.0 project sources may be studied/ported only with file-level license and notice review; Apache-2.0 Media3 source and MIT JNI components retain their notices.
