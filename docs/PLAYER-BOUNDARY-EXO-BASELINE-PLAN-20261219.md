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


## Follow-up call-site audit — 2026-12-19

This pass inspected both TV and mobile playback activities, the engine chooser, playback action helpers, player settings, and the complete public method surface of `PlayerManager`.

### Ten additional verified findings

1. **Both TV and mobile screens share the same facade, not a clean engine abstraction.** Their `VideoActivity` classes call `PlayerManager` for lifecycle, playback, metadata, seek, repeat, and preload. This is a useful seam: the activities do not need to know the concrete Exo or MPV engine for most ordinary operations.
2. **The TV screen directly consumes fork-specific disc state.** Leanback `VideoActivity` imports `DiscMenuState`, handles disc-menu state callbacks, and exposes disc-menu navigation and touch/key routing. Removing the custom disc API therefore breaks the TV UI even if basic Exo playback compiles.
3. **The mobile screen has the same disc-menu coupling.** Mobile `VideoActivity` also imports `DiscMenuState`, handles state callbacks, and uses disc/ISO navigation in playback control logic. A baseline build must either retain this capability through an adapter or explicitly gate the UI feature.
4. **PlayerManager already centralizes the common playback facade.** Its public methods include player access, playback state, play/pause/stop, seek, repeat, metadata, speed, tracks, and preload. These methods provide a better migration boundary than changing every activity to call an engine directly.
5. **PlayerManager is not yet a portable facade internally.** It imports `MpvPlayer`, `MpvPlayer.AudioPassthroughChange`, and `MpvPlayer.VideoOutputOption`, and exposes MPV script/video-output/pass-through methods. Those should move behind MPV capability interfaces rather than be copied into a new common contract.
6. **Exo-specific controls leak through the manager too.** `getVideoSettingEventSource()` and `getExoMotionController()` expose Exo implementation details; the latter returns an Exo/FFmpeg controller. These need an optional video-processing capability, not a common engine method.
7. **PlaybackAction is a hidden cross-feature dependency.** Its track visibility logic asks for decoder modes and audio-subtitle translation state, so simply removing decoder types from PlayerEngine will still leave UI compilation failures. Replace these checks with app-owned capability queries or neutral booleans.
8. **PlayerEngineDialog is comparatively well isolated.** It selects the engine through `PlaybackAction.getEngine()` and `PlayerManager.setEngine()`, rather than constructing an engine itself. The chooser can likely remain unchanged during the first adapter slice.
9. **Player settings hard-gate MPV at the UI layer.** Leanback `SettingPlayerActivity` imports `MpvUtil`, calls `MpvUtil.checkInstalled()`, and exposes an MPV configuration dialog. MPV optionality requires changing settings visibility/availability as well as the factory.
10. **A behavior-neutral first patch is now narrower but still not ready.** Keep `PlayerManager` and both activities unchanged; add an app-owned basic-playback capability wrapper around the existing engine and test it independently. Do not split subtitle or disc APIs in the same patch. The current call-site evidence still does not prove that every `PlayerEngine` method has been inventoried across all source sets.

### Updated implementation gate

The safest next production slice is a small adapter used only inside `PlayerManager` for the already-portable operations (engine type, player, audio channel count, start/stop/release, and error mapping). Preserve existing public methods and custom types as compatibility shims. Before editing, finish a repository-wide call-site inventory for direct engine access and for `PlayerManager` methods that return Exo/MPV/fork-specific types. This pass did not change production code because the remaining cross-source-set inventory is incomplete.

