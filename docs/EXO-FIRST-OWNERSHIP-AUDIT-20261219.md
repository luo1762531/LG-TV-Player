# Exo-first ownership audit — 2026-12-19

## Scope and safety

This is a source/CI audit only. No production Java, Gradle dependency, workflow, or main-branch file was changed. Audited branch: `repair/rtmp-classpath-fix`, parent HEAD at audit time: `e8ba645aea00e016870d748066a7d8579c63ba78`. The `fongmi` branch is intentionally untouched.

## Ten findings

1. **The public engine interface is not Media3-independent.** `PlayerEngine` imports custom types from `androidx.media3.common`, `androidx.media3.common.text`, and `androidx.media3.exoplayer.text`: `DecoderMode`, `DiscMenuController`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, and `CueGroup`. These types leak the fork contract through the engine boundary.

2. **The factory has a hard MPV compile-time dependency.** `PlayerEngineFactory` imports `androidx.media3.mpvplayer.MpvPlayer` solely to test DRM support, in addition to constructing `MpvPlayerEngine`. A runtime availability check cannot help while the import is unresolved at compile time.

3. **PlayerManager is a second engine boundary.** It directly imports MPV player/script APIs and custom Media3 APIs for ISO, HLS timeline, FFmpeg motion interpolation, subtitle tracks, danmaku, and audio clip extraction. Decoupling only `PlayerEngineFactory` is insufficient.

4. **ExoPlayerEngine is not standard-Media3-only.** Its imports include `BufferedPlaybackPcmCapture`, `CapturingAudioProcessor`, `IsoDiscPreparation`, `IsoNavigationPlayerController`, `EndTrimMediaSource`, `PreloadedMediaItemQueue`, `FfmpegMotionInterpolationController`, `DiscMenuController`, and custom subtitle models.

5. **ExoPlayerSession also depends on fork extensions.** It constructs `DecoderManager`, `LibassPlaybackSession`, `LibassSubtitleController`, `SubtitleTranscriptSession`, custom secondary-text selectors, and motion interpolation. Thus an Exo-only source set needs an explicit basic-feature subset, not merely MPV source exclusion.

6. **MPV-specific capabilities can be isolated behind optional interfaces.** `MpvPlayerEngine` adds script execution/status/reload, video output options, MPV decoder modes/configuration, and MPV-specific availability. These should be represented as optional LG capability interfaces, not required methods on the common engine API.

7. **Current dependency declarations do not prove the fork classes exist.** `app/build.gradle` adds standard Media3 1.11.1 artifacts, while `gradle/libs.versions.toml` still records the FongMi fork line as `1.11.0-alpha01-fongmi` for its Media3 bundle. Standard Media3 artifacts cannot be assumed to provide the custom classes above. Keep one coherent, auditable dependency graph per build variant.

8. **The latest visible failed run is stale relative to the branch HEAD.** Run `50273536777` built commit `923059d09ac78521a955a9cb8b0777407d61a9e4`, not `e8ba645`. It failed with missing FFmpeg, ISO, MPV, custom subtitle and PCM symbols. It is not evidence that the current documentation-only HEAD was compiled.

9. **Do not fabricate classes inside `androidx.media3.*`.** Move LG-owned contracts to an LG package (for example `com.fongmi.android.tv.player.contract`) and implement adapters around public Media3 types. This avoids package ownership conflicts and false compatibility claims.

10. **Build order should be compile-first and capability-gated.** First prove a standard Exo baseline for local files, HLS/DASH, seek, audio/video tracks and ordinary subtitles. Then add optional PCM capture, transcript/translation, ISO/BD-J, motion interpolation and MPV in separate gates. TV and Mobile compile tasks should precede APK assembly.

## Recommended implementation slices

### Slice A — contract extraction
- Replace fork-specific types in `PlayerEngine` with LG-owned immutable models and interfaces.
- Keep standard Media3 types only where they are genuinely public and stable (for example `Player`, `MediaItem`, `Format`, `TrackSelectionOverride` only if needed by both engines).
- Introduce optional capability interfaces for disc navigation, subtitle transcript/content, PCM capture, decoder controls, motion interpolation, MPV scripts and MPV video output.

### Slice B — factory and manager isolation
- Replace the direct `MpvPlayer.supportsDrm(...)` call with an engine capability query or a small MPV adapter loaded only in the MPV-enabled variant.
- Move MPV script calls behind an optional script capability.
- Move ISO/BD-J calls behind a disc-navigation capability.
- Remove direct references to MPV-only classes from shared manager code.

### Slice C — Exo basic baseline
- Use public Media3 ExoPlayer, HLS/DASH, track selection, subtitle configuration and Player APIs.
- Temporarily report unsupported advanced capabilities as unavailable; do not return fake success.
- Keep PCM capture separate until an AudioProcessor/AudioSink implementation has contract tests for format changes, timestamps, backpressure, seek discontinuities, end-of-stream and cancellation.

### Slice D — CI gates
1. Compile Exo-only TV and Mobile source sets.
2. Run unit/contract tests.
3. Assemble TV Debug APK.
4. Assemble Mobile Debug APK.
5. Separately audit and package MPV Java/JNI/native runtime inputs.

## Verification still required

- Identify the exact artifact/source owner and license for every custom Media3 class.
- Verify all engine call sites before changing the public contract.
- Add contract tests before changing PCM, subtitle or disc behavior.
- Trigger a new CI run against the exact post-change commit; do not reuse old run results.
