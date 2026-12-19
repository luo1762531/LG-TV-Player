# Parallel Research — WebHTV Reproducible Media Build Provenance (2026-12-14)

Target branch: repair/rtmp-classpath-fix

## Executive finding

The WebHTV mirror angel888k/webhtv-2026-silent1566- is a useful build-provenance reference, not a drop-in repair for LG's missing player APIs.

Its third_party/media-lock.json pins the same Media3 source baseline already identified in LG:
- repository: fish2018/webhtv
- branch: media/release-1.11.0-alpha01-fongmi
- commit: e3e922d5c01bc0b564849940fe589daf37360d15
- version: 1.11.0-alpha01-fongmi

Its NextLib lock is also exactly LG's current version:
- repo: anilbeesetti/nextlib
- branch: release/1.10.0-0.12.1
- commit: 6ff6cf9d0820382b3c233d018c52e4163b09d345
- version: 1.10.0-0.12.1-fongmi-softload-av3a-avs3-ffmpeg901-r5
- patches: soft-load shedding, AV3A, APE, AVS3 and AV3A diagnostics
- FFmpeg: FongMi commit 177f090e0503b7e013922ca903bde14b1c375f18 (9.0.1)
- NDK 28.2.13676358, CMake 3.22.1, ABIs arm64-v8a and armeabi-v7a.

Therefore changing LG's NextLib version to r5 again, or changing its Media3 Maven URL, will not solve the current missing-symbol problem. The pinned baseline is already aligned.

## Ten workstreams completed

### 1. Verify Media3 provenance
Read WebHTV's complete lock file. Its FongMi Media3 branch/commit/version match the baseline used in LG's prior source provenance audit.

### 2. Verify the complete NextLib provenance
The exact current LG r5 version is built from the pinned NextLib commit and five listed patches. It is not an upstream stock release. Keep LG's current pin; do not bump to 1.11.x as a compile workaround.

### 3. Identify what the NextLib patches actually change
The inspected AVS3 patch adds the libuavs3d FFmpeg decoder, AVS3 initialization-data handling and disables lossy low-resolution/skip tuning for AVS3. This is codec support, not the missing player-engine contract. The lock also records the separate AV3A/APE/soft-load/diagnostic patches.

### 4. Inventory Media3 source patches
The lock records 18 Media3 patches, including live danmaku, Dolby Vision Matroska, deferred cues, subtitle byte/cue data safety, bounded cache writing, ISO reader/multi-extent support, HLS pre-cache safety, AV3A/AVS3 support and playback diagnostics. These are playback/parser enhancements, not evidence of the missing LG API types.

### 5. Check whether the missing LG symbols exist in WebHTV app source
Fetched WebHTV's PlayerEngine.java: its Media3 imports are standard public types (C, ColorInfo, Effect, Format, MediaEdition, MediaMetadata, PlaybackException, Player, Tracks). It does not import LG's private/fork-only DecoderMode, DiscMenuController, SubtitleContent, SubtitleOffsets, SubtitleSelectionState or SubtitleTrackInfo contract types.

### 6. Search WebHTV source for exact missing API names
Repository-scoped searches returned no results for:
- DecoderMode
- SubtitleContent
- TrackSelectionRestorer
- DiscMenuController
- HlsPlaybackTimeline
- AudioClipReader
- FfmpegMotionInterpolationController

This confirms that the WebHTV fork/patch collection is not a source provider for these symbols. Some of the names are likely app-level helpers or extensions from a different source lineage, not ordinary Media3 classes.

### 7. Distinguish reusable build process from reusable artifacts
WebHTV's scripts/build_media_deps.sh pins exact Git commits, applies checksum-verified patches, builds Media3 and optionally NextLib, and publishes local Maven artifacts. Its ordinary app builds consume checked-in local Maven artifacts rather than rebuilding the media stack every CI run. This is a strong reproducibility pattern, but importing its AARs into LG without matching source and API checks would add a second dependency baseline.

### 8. Distinguish MPV native packaging from Media3/NextLib
WebHTV separately tracks MPV JNI source, MPV native assets and the MPV build lock. Its README explicitly separates the NextLib FFmpeg extension from MPV's independently built FFmpeg/libmpv libraries. Do not reuse the NextLib FFmpeg .so files as MPV native runtime libraries.

### 9. Refresh LG branch and CI truth
LG branch repair/rtmp-classpath-fix head is 28c06ac2103bd5ebf2800e43f90bc8533e03d2c7. Compared with fongmi: 236 ahead, 0 behind. PR #1 remains Open/Draft, base repair/media3-baseline.
The latest returned workflow run is Run #113 (head 8c4764e7fb0acf31f590625cb3405b409a64c68c), which is not the current branch head. Its APK build failed at app Java compilation. There is no CI evidence for the current documentation-only head and no new APK is claimed.

### 10. Set the next implementation gate
Do not copy WebHTV's Media3/NextLib artifacts or patches into LG as a guessed fix. Next implementation should:
1. classify each missing symbol as app-owned, Media3-fork-owned, NextLib-owned or MPV-bridge-owned;
2. identify the exact source file/package and all callers for each symbol;
3. restore app-owned helpers in LG namespace with behavior-preserving tests;
4. build a compile-only compatibility fixture against the pinned Media3/NextLib graph;
5. keep MPV Java/JNI/runtime and Exo/NextLib native artifacts as separate deliverables;
6. only then change production player code and run both Leanback and Mobile builds.

## Sources inspected

- WebHTV mirror repository: https://github.com/angel888k/webhtv-2026-silent1566-
- Media lock: https://github.com/angel888k/webhtv-2026-silent1566-/blob/main/third_party/media-lock.json
- NextLib AVS3 patch: https://github.com/angel888k/webhtv-2026-silent1566-/blob/main/third_party/patches/nextlib-avs3.patch
- Media dependency build script: https://github.com/angel888k/webhtv-2026-silent1566-/blob/main/scripts/build_media_deps.sh
- WebHTV player contract: https://github.com/angel888k/webhtv-2026-silent1566-/blob/main/app/src/main/java/com/fongmi/android/tv/player/engine/PlayerEngine.java

## Safety and validation
- No production Java/Kotlin, Gradle, workflow, native or binary dependency was changed in this pass.
- No WebHTV source or AAR was copied into LG.
- fongmi remains untouched.
- This report is a research commit only. No build was triggered by the Markdown-only change; no APK is available from this pass.
