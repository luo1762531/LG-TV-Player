# LG-TV-Player Parallel Research — Continuation 38

Date: 2026-12-18
Branch: `repair/rtmp-classpath-fix`
New upstream reference: `Silent1566/webhtv@f3c9c39e39a9877a4290e3e5b2469b708fb2acc6`

## Executive result

A newer WebHomeTV fork contains a targeted MPV external-subtitle fix for HLS/DASH playback and a regression test suite. Its root cause is concrete: per-file `demuxer=lavf` / `demuxer-lavf-format=hls|dash` options can remain active when `sub-add` opens a sidecar subtitle, causing libavformat to parse the subtitle using the stream's demuxer format. The fix temporarily clears those options, adds subtitle metadata/selection flags, restores the prior options in `finally`, and refreshes tracks. It also prevents persisted disabled-text-track state from overriding a newly reloaded subtitle.

LG has a different, newer subtitle architecture: `PlayerManager.setSub()` uses `PlayerEngine.addSubtitle()`, playback-attempt and subtitle-selection-revision guards, and the shared `TrackSelectionRestorer`. Therefore the upstream patch is a strong test-case reference, not evidence that LG has the same bug. No production change was made.

## Ten workstreams

1. **New upstream MPV/HLS subtitle defect — audited.** Commit `f3c9c39e39a9877a4290e3e5b2469b708fb2acc6` changes `MpvPlayer.addSubtitleConfigurations()`: save current `demuxer` and `demuxer-lavf-format`; temporarily clear them for HLS/DASH/explicit demuxer cases; issue `sub-add` with language/label and forced-selection metadata; restore options in `finally`; make subtitle visible and refresh tracks after successful additions.
2. **Historical subtitle-selection override — audited.** The same upstream change skips persisted text-track restoration during a subtitle reload while retaining audio restoration. This is specifically tied to a reload-generation flag and should not be copied as a global “never restore subtitles” behavior.
3. **LG subtitle control flow — inspected.** LG `PlayerManager.setSub()` calls `engine.addSubtitle()`, guards callbacks against stale playback attempts and selection revisions, and restarts the current item only when the engine reports `MEDIA_ITEM_CONFIGURATION`. It already has a shared `TrackSelectionRestorer` and handles restore on track changes. This is architecturally different from the upstream patch's persistence path.
4. **LG track restoration boundary — inspected.** LG restores saved tracks via `Track.find(getKey())` mapped through `TrackUtil.toTrackRestoration`, with secondary subtitle restoration delegated to the engine. The upstream patch's filtering of saved text tracks during one reload cannot be transplanted without checking these role-aware restoration semantics.
5. **LG MPV builder contract — inspected.** `MpvUtil.buildPlayer()` requires `new MpvPlayer.Builder(App.get()).setVideoDecoderMode(...).setConfig(...).build()`, then installs `SubtitleFileContent` as a subtitle content loader and applies track-selection parameters. LG `buildConfig()` also expects data-source factory, proxy, disk cache, default fonts, Android options, subtitle options and motion interpolation settings. WebHomeTV's simpler `MpvPlayerConfig.builder(Context)` remains incompatible.
6. **LG runtime packaging blocker — confirmed.** `runtime/build.gradle` explicitly packages `app/libs/lib-mpvplayer-release.aar` and `app/libs/lib-decoder-ffmpeg-release.aar` for the MPV runtime module. The previous CI diagnostics found these AARs absent. A Java shim alone cannot fix this packaging contract or provide the FFmpeg native payload.
7. **Regression test design — extracted.** Upstream added focused tests for forced subtitle selection order, metadata propagation (label/language), and non-forced subtitle auto-add behavior. Its report also identifies four subtitle/MPV test classes and Leanback/Mobile 15/15 pass claims. These are useful test scenarios, not independently reproduced by LG.
8. **HLS/DASH correctness boundary — defined.** Before implementing an LG fix, inspect LG's actual `MpvPlayer.addSubtitleConfigurations()` implementation from the exact AAR/source revision and capture demuxer properties plus `sub-add` return/error and resulting track list. Test HLS, DASH, local SRT/ASS, forced subtitles, multiple sidecars and retry/reload; assert options are restored even on failure.
9. **No blind patch/import — decision.** The upstream code changes a large MPV implementation and PlayerManager; LG's source already uses different reload guards and shared restoration. Do not copy the patch, add a guessed setter, or weaken track persistence until the exact runtime AAR source is available and root cause is reproduced. No production source, dependencies, AARs or native binaries changed.
10. **Repo/CI — rechecked.** Active branch remains `repair/rtmp-classpath-fix`; latest head before this document was `03677b0f423e75c892f10b65060a82b0fd05d2a4`. PR #1 remains open/draft/unmerged. Latest known workflow #117 still fails on older source SHA `923059d09ac78521a955a9cb8b0777407d61a9e4`; docs-only commits are ignored by workflow path filters. No APK is confirmed and protected `fongmi` remains untouched.

## Next implementation gate

1. Recover the exact source/provenance for LG's expected `lib-mpvplayer-release.aar` and `lib-decoder-ffmpeg-release.aar`, or formally choose an LG-owned runtime implementation.
2. Establish a testable MPV subtitle-add contract at the runtime boundary; test HLS/DASH demuxer option restoration and stale text-track restore behavior.
3. Keep PCM capture, transcript/live subtitle extraction, disc/ISO/BD-J, decoder policies and HLS/timeshift timeline as separate contracts; do not conflate normal subtitle rendering with transcript extraction.
4. Only after the required AAR/source/native payload and contracts are complete, trigger both Leanback and Mobile builds.

## Sources

- Upstream subtitle-fix commit: https://github.com/Silent1566/webhtv/commit/f3c9c39e39a9877a4290e3e5b2469b708fb2acc6
- Full patch: https://upd.dev/dong/webhtv-mys/commit/f3c9c39e39a9877a4290e3e5b2469b708fb2acc6.patch
- Upstream MPV player source: https://github.com/Silent1566/webhtv/blob/f3c9c39e39a9877a4290e3e5b2469b708fb2acc6/app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java
- Upstream regression tests: https://github.com/Silent1566/webhtv/blob/f3c9c39e39a9877a4290e3e5b2469b708fb2acc6/app/src/test/java/androidx/media3/mpvplayer/MpvExternalSubtitleLoadTest.java
- LG PlayerManager: https://github.com/luo1762531/LG-TV-Player/blob/repair/rtmp-classpath-fix/app/src/main/java/com/fongmi/android/tv/player/PlayerManager.java
- LG MPV util: https://github.com/luo1762531/LG-TV-Player/blob/repair/rtmp-classpath-fix/app/src/main/java/com/fongmi/android/tv/player/mpv/MpvUtil.java
- LG runtime build: https://github.com/luo1762531/LG-TV-Player/blob/repair/rtmp-classpath-fix/runtime/build.gradle
- LG PR #1: https://github.com/luo1762531/LG-TV-Player/pull/1
- Latest known failed CI #117: https://github.com/luo1762531/LG-TV-Player/actions/runs/50273536777
