# Parallel Research — Player Contract Call-Site Audit (2026-12-14)

## Verified source files on repair/rtmp-classpath-fix
- `app/src/main/java/com/fongmi/android/tv/player/engine/PlayerEngine.java`
- `app/src/main/java/com/fongmi/android/tv/player/engine/PlayerEngineFactory.java`
- `app/src/main/java/com/fongmi/android/tv/player/exo/ExoPlayerEngine.java`
- `app/src/main/java/com/fongmi/android/tv/player/exo/ExoPlayerSession.java`
- `app/src/main/java/com/fongmi/android/tv/player/exo/ExoSubtitleController.java`

The earlier attempted path `com/fongmi/android/tv/player/PlayerEngine.java` is wrong. The interface lives under `player/engine/`. Future searches and edits must use the verified path.

## Ten concrete findings

### 1. The engine abstraction is already present
`PlayerEngine` is an LG app-level interface implemented by both Exo and MPV engines. It exposes player selection, media setup, preload, subtitle state/content, secondary subtitle selection, track observation, audio translation and disc menu access. This is a useful boundary to preserve; do not replace it wholesale with Media3's Player interface.

### 2. The interface is coupled to private Media3 types
The interface imports `DecoderMode`, `DiscMenuController`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo` and Media3 `CueGroup`. These are compile-time dependencies of the app's shared abstraction, not merely Exo implementation details. An LG-owned contract migration must move these semantics behind LG-owned types or supply the exact compatible artifacts.

### 3. Factory has an MPV compile-time dependency even on Exo fallback
`PlayerEngineFactory` imports `androidx.media3.mpvplayer.MpvPlayer` and calls `MpvPlayer.supportsDrm(...)` while resolving whether a media item must use Exo. Thus an Exo-only runtime choice does not remove the MPV Java API from javac. To decouple, move DRM capability probing behind an LG-owned MPV adapter/capability interface and define safe behavior when MPV is unavailable.

### 4. ExoPlayerSession uses decoder manager as lifecycle owner
The constructor creates a `DecoderManager` from persisted audio/video preferences, registers it with track selectors, attaches it to the ExoPlayer and exposes requested decoder modes. Any replacement must preserve per-track audio/video selection, registration for preload selectors, lifecycle detach/release and persistence semantics. A simple enum alone is not enough.

### 5. Motion interpolation is a distinct capability
`ExoPlayerSession` constructs `FfmpegMotionInterpolationController(player)`, checks support/target FPS and uses it in settings-rebuild decisions. NextLib decoder selection is not a substitute for motion interpolation. Treat it as a separate optional Exo capability with an explicit unsupported state and settings behavior.

### 6. Subtitle behavior is stateful and multi-output
`ExoSubtitleController` configures primary and secondary subtitle positions, font scale, forced style override, font family/file, secondary auto-selection, selection restore and PlayerView binding. The Exo engine delegates subtitle state/content and text/bitmap observation. A stub returning EMPTY/UNSUPPORTED would silently remove real behavior and is not an acceptable compile fix.

### 7. PCM capture is on the playback audio-processing path
`ExoPlayerEngine` wraps the configured audio processor with `CapturingAudioProcessor`, binds it to the player and creates `BufferedPlaybackPcmCapture` for audio-to-subtitle translation. The replacement contract must retain lifecycle binding, PCM format/channel metadata, timestamps/buffering, output-change notification and shutdown. DecoderManager does not cover this.

### 8. ISO disc navigation is a separate adapter
The Exo engine builds `IsoNavigationPlayerController` and exposes it through the common `DiscMenuController` contract. Disc preparation/navigation must not be conflated with HLS timeline or decoder selection. Test chapter/edition/menu state and navigation commands independently.

### 9. Current NextLib pin is a deliberate custom build, not upstream latest
LG pins `1.10.0-0.12.1-fongmi-softload-av3a-avs3-ffmpeg901-r5` while upstream releases now include `1.11.1-0.16.0`. Upstream's current decoder manager documents per-track audio/video modes, player-thread requirements, attach/detach lifecycle, and application-owned recovery. LG's customized fork pin also carries AV3A/AVS3 and FFmpeg 9.0.1 changes; upgrading to upstream latest would change Media3 baseline and may lose custom patches. Keep the pin until a complete source/patch/AAR and ABI comparison passes.

### 10. The compile recovery can be staged without deleting functionality
Recommended order:
1. Freeze an exact class and method inventory from current javac logs.
2. Keep Exo and MPV implementation classes separate behind the existing `PlayerEngine` interface.
3. Introduce LG-owned decoder capability values and an adapter lifecycle contract, with tests, before migrating call sites.
4. Keep subtitle content, selection, offsets, fonts, transcript, text output and bitmap output as separate testable contracts.
5. Keep PCM capture, motion interpolation, ISO navigation, HLS/timeshift and MPV bridge as distinct capability adapters.
6. Remove Media3-private types from the shared interface only after both Exo and MPV adapters are migrated.
7. Add tests for capability absence, attach/detach, player recreation, state restoration and fallback.
8. Compile Leanback and Mobile variants.
9. Verify ARM64/ARMv7 native dependencies and ELF alignment.
10. Test on real TV/phone before merging PR #1.

## Key source links
- PlayerEngine: https://github.com/luo1762531/LG-TV-Player/blob/repair/rtmp-classpath-fix/app/src/main/java/com/fongmi/android/tv/player/engine/PlayerEngine.java
- PlayerEngineFactory: https://github.com/luo1762531/LG-TV-Player/blob/repair/rtmp-classpath-fix/app/src/main/java/com/fongmi/android/tv/player/engine/PlayerEngineFactory.java
- ExoPlayerEngine: https://github.com/luo1762531/LG-TV-Player/blob/repair/rtmp-classpath-fix/app/src/main/java/com/fongmi/android/tv/player/exo/ExoPlayerEngine.java
- ExoPlayerSession: https://github.com/luo1762531/LG-TV-Player/blob/repair/rtmp-classpath-fix/app/src/main/java/com/fongmi/android/tv/player/exo/ExoPlayerSession.java
- ExoSubtitleController: https://github.com/luo1762531/LG-TV-Player/blob/repair/rtmp-classpath-fix/app/src/main/java/com/fongmi/android/tv/player/exo/ExoSubtitleController.java
- NextLib decoder switching: https://github.com/anilbeesetti/nextlib/blob/main/media3ext/DECODER_SWITCHING.md
- NextLib releases: https://github.com/anilbeesetti/nextlib/releases

## Change and validation status
- Documentation only. No production Java/Kotlin, Gradle, workflow, AAR or native payload changes.
- No new APK build was triggered by this Markdown-only commit.
- Keep `fongmi` untouched and PR #1 Draft until the API set compiles and device tests pass.
