# LG-TV-Player parallel research checkpoint — 2026-12-14

This is a research-only checkpoint on `repair/rtmp-classpath-fix`. It does not alter or merge the production branch.

## Current LG repository state

- Repository: `luo1762531/LG-TV-Player`.
- Default / protected-by-convention working branch: `fongmi`, currently at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`.
- Repair work remains isolated on `repair/rtmp-classpath-fix`; PR #1 is open and Draft, targeting `repair/media3-baseline`: https://github.com/luo1762531/LG-TV-Player/pull/1
- Latest inspected Android workflow is run #99, source SHA `b7517b57f96592fb768e41ce7685b0d3e4166c0e`: https://github.com/luo1762531/LG-TV-Player/actions/runs/49197995561
- Run #99 passed setup, BuildSrc tests, cancellation tests, dependency diagnostics and duplicate-class validation, then failed in `:app:compileLeanbackDebugJavaWithJavac`. APK upload was skipped. No successful APK is confirmed.
- Later repository updates after that run are documentation-only; they do not constitute a new compile result.
- Do not merge the Draft PR or modify `fongmi` until the compile-time API set and native/runtime artifacts are verified.

## Ten parallel workstreams

### 1. Repository and CI baseline

The RTMP duplicate-class issue is no longer the primary blocker: the explicit duplicate-class check passed in the latest inspected run. The current failure is a broad compile-time API gap. Keep the working branch separate and require a new build after meaningful source/dependency changes.

### 2. Media3 API provenance

The latest javac output reports missing APIs across several independent groups:

- Common/player: `DecoderMode`, `DiscMenuController`, `DiscMenuState`, `DolbyVisionOutputPolicy`, `PlayerTransferState.PlaybackSettings`, `MediaChapter`, `MediaEdition`, `TrackSelectionRestorer`.
- Subtitle: `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, `DefaultSubtitleContentLoader`, `MpvSubtitleContentLoader`.
- Audio/PCM: `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`, `AudioClipReader`.
- Playback extensions: `HlsPlaybackTimeline`, `IsoDiscPreparation`, `IsoNavigationPlayerController`, `CueIndex`, `EndTrimMediaSource`.
- MPV/FFmpeg: `MpvPlayer`, `MpvPlayerConfig`, `MpvDecoderMode`, `FfmpegMotionInterpolationController`, and decoder packages.

The inspected public Media3 forks do not provide the entire set. A version-string change alone cannot restore these contracts. Build a type-to-owner/call-site matrix before changing dependencies. Keep behavior-bearing subtitle transcript, bitmap/text subtitle and PCM capture paths intact; do not add empty same-package stubs or silently downgrade features.

### 3. JetStream architecture audit — new finding

Repository: https://github.com/wobuhui666/TV (GPL-3.0). The audited branch is `ui/apple-tv-redesign`.

The repository is a substantial Android TV/mobile FongMi/CatVod-based project. Its tree includes `:catvod`, `:chaquo`, `:quickjs`, `:mpv`, and `:media3-av3a`, plus a large Leanback UI and a broad JVM/instrumentation test set.

Important source-level comparison:

- JetStream's `PlayerEngine` interface is app-owned and uses standard Media3 `Player`, `PlaybackException`, and `PlayerView` contracts. Its Exo/MPV engines implement the interface separately.
- Its `PlayerManager` uses a much smaller Media3 import surface (notably `MediaChapter`, `MediaEdition`, and danmaku configuration) instead of the large collection of private Media3 subtitle, PCM, ISO, HLS and MPV types currently imported by LG's `PlayerManager`.
- JetStream implements subtitle handling through app-owned components such as `AdvancedSubtitleController`; its MPV engine wraps an app-owned `MpvPlayer`.
- This is a promising architectural reference for reducing LG's dependency on unavailable private APIs. It is not a drop-in replacement: adopting it would require a deliberate port and regression tests, especially for LG's transcript, bitmap/text subtitle, audio PCM translation, ISO and Runtime behavior.

### 4. JetStream Media3 and MPV dependency boundary

JetStream's `settings.gradle` optionally includes an external Media3 composite build through `MEDIA3_SOURCE_DIR`. Its Media3 source fork is pinned in `third_party/media3/README.md` to commit `342f6590e02ac390e0bd6b4488b8a1bff55747c1` in `wobuhui666/media`. The inspected source tree contains `DolbyVisionOutputPolicy`, `MediaChapter`, and `MediaEdition`, but not the full missing subtitle/PCM/DiscMenu/HLS/ISO/AudioClipReader API set. Thus this fork is not itself a complete binary fix for LG.

JetStream's MPV Gradle module consumes `app/libs/mpv-android-lib-v0.0.3.aar` (about 68 MB) and separately rebuilds an FFmpeg 9 JNI bridge. Its documented FFmpeg and MPV revisions, ABI hashes and JNI checks are useful technical evidence. However, JetStream embeds this library in its app build, while LG expects a separately installed MPV Runtime with signer, compatibility-ID, payload-hash and host `libc++_shared.so` checks. Do not copy the AAR or replace LG's Runtime model without a complete ABI, JNI, signer and runtime compatibility review.

### 5. FFmpeg / native packaging

Keep Exo's NextLib renderer and MPV's FFmpeg runtime isolated. Verify exact FFmpeg source revision, ABI pairing, SONAME, DT_NEEDED, exported/imported symbol versions and 16-KiB ELF alignment. BuildSrc's 16 native-verification tests passing is static test evidence only; it does not validate absent MPV/FFmpeg payloads or real device playback.

### 6. CatVod and source-runtime compatibility

JetStream remains the most useful Android-native reference among the audited candidates because it has dedicated CatVod, QuickJS and Chaquopy modules. MisaTV demonstrates a broad TVBox/JAR/DEX/QuickJS/Python feature set, but its Android TV variant explicitly excludes Node CatVod; its Android target is 10+ and arm64. It is therefore a reference for selected runtime patterns, not a complete match for LG's Android 7/API 24 target and desired TV CatVod compatibility.

BieCuiLe remains a product-feature reference only: its described compatibility breadth is useful for the LG roadmap, but no auditable Android app source has been established. Do not copy closed-source implementation.

### 7. Live M3U / JSON parser validation

LG's existing `LiveParser` already handles M3U `#EXTM3U` / `#EXTINF`, groups and extended header/options such as `#EXTHTTP` and `#EXTVLCOPT`. The current tree lacks a dedicated fixture suite for M3U and JSON live-source edge cases. The safe next step is to add fixture tests for quoted attributes, group titles, URL headers, blank/malformed entries and JSON shape variations, then add a stale-result cancellation test. Do not rewrite the parser without a failing fixture.

### 8. Playback recovery and retry boundaries

LG already has extractor dispatch, parse cancellation, generation guards, MPV-to-Exo fallback for selected DRM-license failures, Exo behind-live-window recovery and URL refresh for selected HTTP errors. AVBox's `PlaybackAttemptState`, `PlaybackRetryDelegate`, `PlayUrlResolver` and `KernelReusePolicy` are useful design references for finite retry state and source/engine fallback. Extend LG's existing boundaries; do not introduce a second resolver or an unbounded retry loop.

### 9. TV shell and UI

The current LG Leanback presenter/RecyclerView/HorizontalGridView shell is a viable stable base. JetStream's dedicated Leanback home presenters and focus behavior provide the strongest current reference for a future LG visual refresh. Defer broad UI migration until host compilation is restored; make small, testable visual changes after the build blocker is resolved.

### 10. Alternative candidates, licensing and 流浪壳

- AVBox (https://github.com/XiaochangXu/AVBox) is AGPL-3.0. Its tested retry state, URL resolution, kernel reuse and ISO test patterns are useful for independent design, but implementation copying requires a deliberate AGPL compatibility decision.
- WebHomeTV (https://github.com/motao123/webtv) is GPL-3.0 and is the strongest auditable reference for FongMi/CatVod-based shell enhancements, config import, WebHome and phone/TV synchronization.
- Public third-party listings describe 流浪壳 builds as based on WebHomeTV. No separate, auditable source repository for the exact 流浪壳 build was established in this pass. Treat the APK as a UI/product reference only; inspect WebHomeTV as its traceable source lineage.
- MisaTV is a Flutter rewrite and not a suitable wholesale migration target for the current Android Java/Media3 project.
- The LG project is GPL-3.0; preserve notices and file-level provenance for any compatible GPL source reuse. Do not incorporate AGPL code without a separate review.

## Decisions and next execution order

1. Keep `fongmi` untouched and keep PR #1 Draft.
2. Use JetStream as the leading source-level reference for an app-owned PlayerEngine/subtitle abstraction, not as a drop-in codebase.
3. Produce an exact missing-type-to-call-site matrix from LG and compare each contract with JetStream's app-owned replacement before porting.
4. Preserve LG's separate Runtime loader and signer/payload checks; treat JetStream's MPV AAR only as technical reference.
5. Add parser fixture tests only after verifying the current test source-set setup; avoid speculative parser changes.
6. Trigger a new Android build only after a coherent source/API change is ready. Require Leanback and Mobile compile, APK artifact, native ABI and device smoke checks before considering merge.

This checkpoint records research only. No production source, dependency, AAR, native payload, signer policy or application UI was changed in this pass.
