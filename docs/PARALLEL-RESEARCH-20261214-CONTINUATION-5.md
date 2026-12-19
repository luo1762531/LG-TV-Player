# LG-TV-Player parallel research checkpoint — 2026-12-14 (continuation 5)

Branch: `repair/rtmp-classpath-fix`  
PR: #1 (open, Draft; base `repair/media3-baseline`)  
Protected working branch: `fongmi` (unchanged)

## Verified baseline

- PR #1 head at inspection: `12411740c15dcde217efbd2e72710f6d29fe03c8`; the repair branch is 184 commits ahead of `repair/media3-baseline`.
- Latest verified Android build remains Actions run #99, ID `49197995561`, source SHA `b7517b57f96592fb768e41ce7685b0d3e4166c0e`.
- Run #99 passed BuildSrc tests, CatVod cancellation tests, Maven endpoint checks, MPV input diagnostics, Media3 compile-classpath diagnostics and duplicate-class checks. The Leanback Java compile failed; APK upload was skipped. JUnit reports are the only artifacts.
- PR #1 remains Draft and unmerged. No new Android build was triggered by documentation-only updates.

## Ten-track continuation

### 1. CI and repository state
Re-checked the current PR metadata, branch comparison, latest workflow run, job steps and build logs. The failure remains in Java compilation, not dependency download, RTMP duplicate classes or the test gate. Do not rerun an unchanged source build merely to obtain another identical failure.

### 2. Exact compile-error ownership
The run #99 log confirms the missing API set spans distinct owners:
- Shared Media3/player contracts: `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `PlayerTransferState.PlaybackSettings`, `VideoTransform`, `TrackSelectionRestorer`.
- Subtitle and track contracts: `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, `DefaultSubtitleContentLoader`, `MpvSubtitleContentLoader`.
- PCM/audio: `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`, `AudioClipReader`.
- Exo extensions: `HlsPlaybackTimeline`, `IsoDiscPreparation`, `IsoNavigationPlayerController`, `CueIndex`, `EndTrimMediaSource`, FFmpeg decoder packages.
- MPV bridge: `MpvPlayer`, `MpvPlayerConfig`, `MpvDecoderMode`, `MpvEdl`, and `is.xyz.mpv.MPVLib`.
The standard Media3 compile modules are present; adding repositories or changing the version string is not a sufficient fix.

### 3. JetStream PlayerEngine comparison
Inspected the public `wobuhui666/TV` branch `ui/apple-tv-redesign` at source level. Its app-owned `PlayerEngine` is a small interface based on standard Media3 `Player` / `PlaybackException`, plus app-owned `PlaySpec`, playback specs and audio spectrum abstractions. This demonstrates a viable design for a smaller engine boundary, but LG already has its own PlayerEngine and must not add a second one. The useful future option is a carefully scoped migration of selected Media3-private types behind LG-owned interfaces, with behavior tests for every affected call site.

### 4. JetStream MPV integration
JetStream's `MpvPlayerEngine` wraps an app-owned `com.fongmi.android.tv.player.mpv.MpvPlayer`; it is not the missing `androidx.media3.mpvplayer.MpvPlayer` artifact LG currently imports. Its Gradle module assembles classes from `app/libs/mpv-android-lib-v0.0.3.aar`, a separate FFmpeg 9 native archive and a separately rebuilt JNI bridge. This is a useful reproducibility pattern, not a drop-in replacement for LG's 44-method MPV call surface or its external Runtime APK contract.

### 5. JetStream JNI and native provenance
JetStream's MPV documentation pins MPV, FFmpeg 9, JNI bridge source and toolchain inputs, and explains why the original MPV AAR bridge cannot be paired unchanged with its FFmpeg 9 libraries: the bridge imports FFmpeg 8 symbol versions while the runtime exports FFmpeg 9 versions. It rebuilds the JNI bridge and checks both ARM ABIs. This reinforces the requirement to rebuild and validate bridge/runtime as a compatible set; copying only `libplayer.so` or changing filenames is unsafe. Source reference: https://github.com/wobuhui666/TV/blob/ui/apple-tv-redesign/third_party/mpv/README.md

### 6. bkhq/tvbox Media3 and MPV source candidate
Inspected `bkhq/tvbox` default branch `main`. Its `backup/media/libraries` contains a Media3 1.11 source tree, an `mpvplayer` module, `MpvPlayer`, `MpvPlayerConfig`, and `MPVLib`. It contains some potentially useful pieces such as `DolbyVisionOutputPolicy`, `PlayerTransferState`, `MpvPlayer` and Matroska `CueIndex`, but not LG's full subtitle/PCM/HLS/ISO/disc-menu contract set. Its MPV Java API also differs from LG's call sites. Root license is GPL-3.0; `backup/media/LICENSE` and file-level notices must be checked independently. Native binaries and build provenance require separate verification. Treat it as a source-audit candidate, not an AAR to copy.

### 7. MPV config compatibility
Compared LG's `MpvUtil` builder calls with bkhq's `MpvPlayerConfig.Builder`. bkhq exposes some overlapping capabilities (Android subtitle options, config directories, TLS CA asset, disk cache, Android defaults, passthrough/Dolby Vision configuration), but LG also requires custom data-source factory, default font directories, secondary subtitle auto-selection exclusion, subtitle layout defaults, proxy URL, motion interpolation settings, and other project-specific defaults. The builder is therefore not API-compatible without an LG-owned adapter and a complete settings behavior audit.

### 8. Subtitle and PCM preservation
JetStream uses an app-owned advanced subtitle controller and native ASS rendering path, but that does not prove parity with LG's subtitle transcript/content loader, secondary subtitle selection restoration, bitmap cue observation, live output metadata, or PCM capture and translation. bkhq's exposed MPV player methods likewise do not establish LG's PCM capture contract. Do not replace these paths with no-op methods or report feature parity without tests.

### 9. Live parser and source tests
Located LG's actual parser at `app/src/main/java/com/fongmi/android/tv/api/parser/LiveParser.java`. It already has M3U, TXT and JSON paths, CRLF normalization, group/channel metadata, per-channel headers, catch-up inheritance and interrupt checks. The app module currently has no direct parser fixture test file in the inspected tree. Before adding tests, establish the app JVM test dependencies and Android-free test seam; the parser currently touches Android/Media3 and app model classes, so a speculative plain-JVM test may fail on Android stub methods. No parser behavior was changed.

### 10. Packaging, UI and release gate
Keep the existing Leanback/Mobile flavors, ABI splits, separate Runtime APK model and current TV shell. Do not copy external MPV assets into the host APK as a shortcut. The next acceptance sequence remains: compile-time API restoration, MPV Java/JNI adapter, real two-ABI Runtime payload, SONAME/DT_NEEDED/symbol-version/16-KiB ELF validation, Leanback and Mobile builds, APK artifact inspection, then device playback and lifecycle tests.

## Updated engineering decisions

1. Keep `fongmi` untouched and PR #1 Draft.
2. Do not add another PlayerEngine abstraction; LG already has one.
3. Treat JetStream as the leading architecture/native reproducibility reference, not a drop-in codebase.
4. Treat bkhq/tvbox as a partial source candidate; no blind AAR or native binary reuse.
5. Separate the missing API recovery into shared player/subtitle/PCM contracts, Exo HLS/ISO extensions, and MPV Java/JNI bridge.
6. Add parser tests only after an Android-free seam and app test setup are confirmed.
7. Trigger the next Android build only after a coherent source/API change; current CI failures are deterministic and already well classified.

This checkpoint is research-only. No production source, Gradle dependency, native binary, UI, signing policy, workflow, or runtime compatibility rule was changed. No APK was produced.
