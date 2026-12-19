# LG-TV-Player 十项推进记录：播放器源码依赖边界复核（2026-12-14）

- Repository: `luo1762531/LG-TV-Player`
- Branch: `repair/rtmp-classpath-fix`
- Reviewed head: `773143bfd7421430af368767b365114ff0ede6da`
- PR: [#1](https://github.com/luo1762531/LG-TV-Player/pull/1), Open / Draft / unmerged; base `repair/media3-baseline`
- Protected branch: `fongmi` unchanged.
- Current-head workflow lookup: no push or pull_request runs returned for this SHA. The previous failure evidence remains historical, not a current-head build.
- No production code, Gradle files, native binaries, or runtime packaging were changed in this audit.

## Ten workstreams

### 1. Current PR and branch state
Re-read PR metadata and compared `repair/rtmp-classpath-fix` with `fongmi`. PR #1 is still Draft and unmerged. The repair branch is 230 commits ahead and 0 behind the current `fongmi` base. This count is not a readiness signal; the PR base is another repair branch and must be reviewed separately.

### 2. Corrected source-file map
Resolved the actual package layout from the repository Git tree:
- `player/engine/PlayerEngine.java`
- `player/engine/PlayerEngineFactory.java`
- `player/exo/ExoPlayerEngine.java`
- `player/exo/ExoPlayerSession.java`
- `player/exo/ExoSubtitleController.java`
- `player/mpv/MpvPlayerEngine.java`
- `player/PlayerManager.java`

This avoids earlier guessed paths that returned 404; no file was edited during path discovery.

### 3. Shared PlayerEngine API leakage
The interface itself imports fork-owned types from `androidx.media3.*`: `DecoderMode`, `DiscMenuController`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, and `SubtitleTrackInfo`. It also exposes Media3 track overrides, cue groups, and PlayerView. Therefore, even an Exo-only runtime selection still requires these types at Java compile time.

Migration consequence: create LG-owned value types/interfaces for decoder capability, disc navigation, subtitle selection/content/offsets/track metadata and subtitle observations. Do not create classes under `androidx.*`; do not change semantics to null/empty/unsupported merely to compile.

### 4. PlayerEngineFactory has a compile-time MPV dependency
The factory imports `androidx.media3.mpvplayer.MpvPlayer` and calls `MpvPlayer.supportsDrm(...)`; it also directly constructs `MpvPlayerEngine`. The “MPV is optional at runtime” setting does not make the source compile without MPV classes.

A safe separation needs an actual Gradle module/source-set boundary and an LG-owned engine-provider/capability SPI. Replacing only the DRM call with reflection is insufficient while `MpvPlayerEngine.java` remains in the same compile source set.

### 5. ExoPlayerSession dependency inventory
The Exo session is not standard ExoPlayer-only. It directly depends on:
- `DecoderManager`, `DecoderMode`, `DecodeTrackSelector`;
- `LibassConfiguration`, `LibassPlaybackSession`, `LibassSubtitleController`;
- `SubtitleTranscriptSession`, `SecondaryTextOutput`, `SecondaryTextTrackSelector`;
- `FfmpegMotionInterpolationController`;
- customized preload manager behavior and decoder-prewarming hooks.

These are active construction/lifecycle paths, not unused imports. A stock Media3 version bump cannot be assumed to provide them.

### 6. ExoPlayerEngine behavior inventory
The engine composes PCM capture (`CapturingAudioProcessor` + `BufferedPlaybackPcmCapture`), audio-to-subtitle translation, ISO navigation, disc menu, subtitle transcript and live/bitmap output, Dolby Vision policy, decoder mode, motion interpolation, preload, end-trim and playback logging. Removing the imports or returning default values would remove user-visible playback behavior and translation capability.

### 7. Subtitle controller is a real subsystem
`ExoSubtitleController` binds Libass playback/session/controller to PlayerView; it applies primary/secondary subtitle positioning, font scale, custom font/style overrides, visibility, and secondary-track auto-selection/restoration. The transcript loader is separately wired in `ExoPlayerSession`. This confirms subtitles cannot be replaced by a simple TextView or a no-op adapter.

### 8. PlayerManager is the migration blast radius
`PlayerManager` directly coordinates engine-specific behavior and user-facing actions: motion interpolation, disc menu, MPV scripts, decoder switching, audio passthrough, Dolby Vision policy, tunneling, timeshift, primary/secondary subtitle selection, translated subtitle insertion, transcript selection and preload. It is the central call-site migration target; changing only the engine interface will not be sufficient.

### 9. Current build evidence and test gate
The current SHA has no associated push or pull_request workflow run. Historical Run #113 failed at Java compilation and did not upload an APK; its MPV AAR audit passing is only a static asset audit. The previous compiler report spans multiple independent contracts (Media3 fork APIs, MPV bridge, subtitle/PCM, HLS/Matroska, ISO/timeshift). Do not report a current successful build or APK.

Before changing app player contracts, add app-level JVM tests for value types and capability negotiation. Then add contract tests for subtitle selection/restoration, timestamped PCM lifecycle, preload cancellation and capability-absent behavior. Device tests remain necessary for Surface, codec, bitmap subtitle and native MPV paths.

### 10. Next implementation gate
Do not attempt a one-commit rewrite of Exo/MPV or add empty shims. The next safe code unit is a reviewed LG-owned contract package plus characterization tests, followed by one call-site family at a time:
1. capability and immutable value types;
2. subtitle selection/content/offset/track metadata boundary;
3. decoder and Dolby Vision capability boundary;
4. PCM capture contract and fake implementation;
5. Exo implementation behind those contracts;
6. independent MPV provider/module and runtime compatibility checks;
7. HLS/Matroska clip/timeline and ISO/disc capabilities;
8. PlayerManager/UI migration;
9. Leanback + Mobile build and APK inspection;
10. device playback and subtitle/PCM regression.

No production patch was made because the inspected APIs are deeply used by active playback paths. A compile-only stub would create a misleading success while disabling core features.

## Reference
Media3 documents `SimpleBasePlayer` as a supported base for custom Player implementations: it requires an explicit state and available-command contract, and only supported command handlers need implementation. This is useful for a future LG-owned MPV adapter, but it does not supply the current FongMi-specific subtitle, PCM, decoder, disc or HLS APIs:
https://developer.android.com/media/media3/session/player

