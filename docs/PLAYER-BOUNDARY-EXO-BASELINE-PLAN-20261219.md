# Player boundary and Exo baseline plan — 2026-12-19

## Scope

This is a read-only source and CI audit recorded on `research/player-boundary-plan`, branched from `repair/rtmp-classpath-fix` at `034a080e0e59a60f9725d3937ea788f6cefc3e38`. It does not change production code, dependency declarations, workflow configuration, or the `fongmi` branch. The goal is to define a safe first implementation slice rather than hide missing APIs with exclusions.

## Ten verified work items

1. **Common engine contract is too wide.** `PlayerEngine.java` (218 lines) exposes decoder modes, disc-menu controller, subtitle content/offset/selection models, subtitle track info, translated subtitle insertion, and subtitle observation. Several are fork-only types. A standard-Media3 baseline cannot implement this interface without compatibility shims.
2. **Manager is a second and larger dependency boundary.** `PlayerManager.java` (2,230 lines) imports MPV player and script types, decoder modes, Dolby Vision policy, disc-menu and edition/chapter types, HLS timeline, ISO preparation, FFmpeg motion interpolation, audio clip reader, subtitle state, and danmaku. Moving only the factory or engine class is insufficient.
3. **Factory has a hard MPV link.** `PlayerEngineFactory.java` directly imports `MpvPlayer`; its DRM test creates a compile-time dependency even if MPV is unavailable at runtime.
4. **Settings leak MPV/runtime types.** `PlayerSetting.java` exposes `DecoderMode` and reads `RuntimeModule`. Engine selection and decoder settings need an app-owned capability model before MPV can be optional.
5. **Exo engine mixes baseline and optional features.** `ExoPlayerEngine.java` imports standard ExoPlayer APIs alongside PCM capture, ISO navigation, FFmpeg interpolation, custom subtitle APIs, and preloaded queues.
6. **Exo session mixes multiple extension families.** `ExoPlayerSession.java` depends on Libass, transcript sessions, secondary text selectors, decoder manager/modes, FFmpeg interpolation, and preload manager APIs. It is not a viable minimal Exo baseline as-is.
7. **Media source factory also needs a split.** `ExoMediaSourceFactory.java` mixes ordinary datasource/cache/DRM/media-source setup with Progressive ISO cache, Libass, custom content-type resolution, transcript parser, and preload supplier APIs.
8. **MPV bridge is independently incomplete.** `MpvPlayerEngine.java` and `MpvUtil.java` reference `androidx.media3.mpvplayer.*`; the source tree and current app AAR inventory do not establish a matching Java bridge. The MPV AAR native audit alone does not prove Java/JNI compatibility.
9. **Current dependency graph is coherent in version pinning but incomplete in API coverage.** `app/build.gradle` pins most Media3 artifacts to `1.11.0-alpha01-fongmi`, while Transformer and Muxer use the published `1.11.0-alpha01`. The pinned artifact family still does not expose all imported app contracts, so adding more standard artifacts cannot supply those private APIs.
10. **CI evidence is stale for the latest branch tip.** Run #117 built `923059d09ac78521a955a9cb8b0777407d61a9e4`, not the PR head `034a080e0e59a60f9725d3937ea788f6cefc3e38`. Its diagnostics and unit tests are useful evidence, but it is not validation of the latest documentation commit and it produced no APK.

## Proposed implementation order

### Slice A — create an app-owned baseline contract

Introduce an LG-owned interface for only the portable operations needed by the UI and playback flow: player access, engine type, media start/stop/release, basic playback state, audio channel count, and error handling. Keep the existing `PlayerEngine` intact temporarily as the compatibility contract so this step does not force a broad migration in one commit.

### Slice B — move optional capabilities behind interfaces

Use separate app-owned capabilities for:
- decoder-mode selection;
- disc/ISO navigation;
- advanced subtitle content, offsets, transcript and secondary subtitles;
- PCM capture / audio subtitle translation;
- motion interpolation;
- preload;
- MPV scripts and video-output controls.

The common interface must not import types from these optional implementations. Each capability should have a default unavailable implementation.

### Slice C — build a genuinely small Exo implementation

Create a new baseline Exo engine using standard Media3 only. Start with progressive HTTP/local playback, HLS/DASH where supported by the selected standard modules, play/pause/seek, audio/video track selection, and ordinary text subtitles. Do not reuse the current `ExoPlayerSession` or `ExoMediaSourceFactory` wholesale until their custom imports are split.

### Slice D — adapt the manager incrementally

Keep `PlayerManager` as the orchestration facade initially, but move MPV-only methods and custom feature access into capability adapters. Replace direct references in UI/settings one group at a time. Do not remove MPV source files or change default engine selection until the adapter compile path exists.

### Slice E — restore advanced features and validate

Add Libass/transcript, PCM, ISO, motion interpolation, and MPV only after each implementation has a reproducible artifact/source provenance and compile test. Run unit tests, then TV and mobile debug assembly on the exact new commit; verify APK artifacts before claiming completion.

## First production-code change gate

No production edit is approved by this audit. Before the first code patch, inspect all call sites of the current `PlayerEngine` methods and all direct `PlayerManager` MPV/advanced-feature methods. The first patch should be a small app-owned capability interface plus adapters with no behavior change, followed by a compile/test run. Do not replace Media3 coordinates, exclude source files, or change the default engine as a shortcut.

## Current safety state

- `fongmi` remains untouched at the last checked SHA `629ab68c2343457d1e323a2e786a9f0767a3b0ca`.
- PR #1 remains open and draft; no merge is performed.
- No APK is confirmed from the latest visible run.
