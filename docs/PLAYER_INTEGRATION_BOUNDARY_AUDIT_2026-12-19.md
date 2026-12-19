# Player integration boundary audit — 2026-12-19

## Scope and verified revision

Audited branch: `repair/app-owned-decoder-mode-20261219` at `d29d9afae560061d38174e8b4225cda6b6424a8d`.
Base: `fongmi` at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`.
This is a source inspection record, not a successful build claim. No changes are made to `fongmi`.

## Ten source-level findings

1. **Engine factory still has compile-time MPV coupling.** `PlayerEngineFactory` imports `androidx.media3.mpvplayer.MpvPlayer` and `MpvPlayerEngine`; `requiresExo` calls `MpvPlayer.supportsDrm(...)`. An availability check in `resolve()` does not remove these compile-time references.
2. **Engine factory also has a custom HLS dependency.** It imports `androidx.media3.exoplayer.hls.CmgConfiguration`; the stock Media3 HLS artifact is not evidence that this class exists.
3. **MPV engine requires a broad custom API surface.** `MpvPlayerEngine` directly constructs `MpvPlayer`, `MpvPlayerConfig`, and `MpvDecoderMode`; it calls custom PCM capture, motion interpolation, Dolby Vision output, secondary subtitles, subtitle offsets/content, and subtitle observation methods.
4. **MPV scripts are tied to nonstandard callbacks.** `MpvScriptSession` calls `setLogListener`, `setStartupScripts`, and `loadScript`, and uses `getApplicationLooper`. These APIs must be supplied by the exact MPV bridge, not guessed from stock Media3.
5. **PlayerManager imports both stock and private symbols.** It imports stock concepts such as `MediaItem`, `Player`, `Tracks`, and `DataSource`, alongside custom `DiscMenuController`, subtitle state/content/offset types, `FfmpegMotionInterpolationController`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `SubtitleTrackInfo`, `MpvPlayer`, `AudioClipReader`, and `DanmakuConfig`.
6. **MPV is not currently an optional compile-time feature.** The shared manager directly exposes MPV script methods and checks concrete `MpvPlayerEngine` types. Runtime preference/availability checks alone cannot make absent classes optional to javac.
7. **Exo is not a stock-only fallback either.** `ExoPlayerSession` uses custom decoder, preload, libass and subtitle-transcript helpers; `PlayerManager` uses ISO, custom HLS timeline, FFmpeg interpolation and audio clip reader APIs.
8. **Official Media3 1.11.1 aliases are only partial coverage.** The current catalog declares common, datasource, exoplayer, exoplayer-hls, extractor, muxer, transformer and ui. This may resolve standard package imports but does not provide the app-specific symbols enumerated above.
9. **The decoder enum migration has a narrow test.** `DecoderModeTest` verifies persisted enum names and valueOf round trips only. It does not exercise null handling, Exo/MPV adapter compatibility, supported decoder modes, or settings-to-engine behavior. The adapter conversions using `valueOf(mode.name())` must be checked against the exact extension enum constants and nullable contract.
10. **CI evidence remains negative and current artifact evidence is empty.** Run `50481547048` completed with failure at the contract-test Gradle step; APK assembly and artifact upload were skipped; the run artifact list is empty. A successful dependency-resolution stage or a documentation-only commit must not be reported as an APK build.

## Recovery sequence

A. Keep `fongmi` unchanged and continue only on isolated repair branches.
B. Create a dependency/source inventory for every non-stock import and method call before changing coordinates.
C. Move shared engine capabilities to LG-owned interfaces with explicit unsupported results; keep MPV-only operations behind an optional adapter loaded without hard compile-time references where practical.
D. Split the Exo baseline from optional ISO, PCM, subtitles, HLS custom timeline, FFmpeg interpolation, and danmaku modules. Do not add placeholder classes under `androidx.media3.*`.
E. Decide the Media3 source/version strategy only after the license and provenance review of the candidate fork, patch set, AARs, and native binaries.
F. Expand tests to cover enum conversion/nullability and capability negotiation; run main-source compilation before interpreting unit-test outcomes.
G. Only after compilation succeeds, run TV and mobile APK assembly, inspect APK contents/ABIs, and confirm a workflow artifact exists.

## Current status

- This audit adds no runtime implementation and does not claim that the app compiles.
- PR #5 remains draft and unmerged.
- Main branch `fongmi` remains at the verified base SHA above.
- Run `50481547048` has no uploaded APK artifact.
