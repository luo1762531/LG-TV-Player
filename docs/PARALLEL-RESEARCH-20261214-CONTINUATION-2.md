# LG-TV-Player parallel progress checkpoint — 2026-12-14 (continuation 2)

Scope: ten concurrent investigation tracks. This checkpoint records repository inspection and source-level findings only. No production Java/Kotlin, Gradle dependency, AAR, native library, signing configuration, or app UI was changed.

## Repository state verified in this pass

- Repository: `luo1762531/LG-TV-Player`; default branch: `fongmi`.
- Working repair branch: `repair/rtmp-classpath-fix`, inspected head `51848638ae22e55d783b5bb5fbf9a6d880ccdbc7`.
- PR #1 remains open, Draft, unmerged; head is `repair/rtmp-classpath-fix`, base is `repair/media3-baseline`.
- Latest Actions run remains #99 (`49197995561`, source SHA `b7517b57f96592fb768e41ce7685b0d3e4166c0e`), failed at `:app:compileLeanbackDebugJavaWithJavac`. No APK artifact was produced. The latest workflow list contains 99 runs; no later successful build was found.
- Android workflow ignores Markdown-only changes, so this checkpoint will not be treated as a build result.
- `app/src/test` and `app/src/androidTest` are still absent. Existing tests are in BuildSrc and CatVod modules.

## Ten workstreams — this pass

### 1. CI / branch / delivery
Confirmed the working branch and PR are separate from the default `fongmi` branch. Keep PR #1 Draft and do not merge until both device variants compile and artifact/native checks pass. The workflow currently builds only `:app:assembleLeanbackDebug`; it does not yet prove Mobile APK delivery.

### 2. Media3 version and private API boundary
The version catalog pins `media3 = 1.11.0-alpha01-fongmi` and separately uses published `1.11.0-alpha01` for Transformer/Muxer. The current official Media3 release page lists 1.11.1 as stable and 1.12.0-rc01 as the newer release candidate. This does not solve LG's issue: the missing imports are FongMi/custom contracts, not ordinary published Media3 artifacts. Do not blindly change the version string; first inventory source/API compatibility against the pinned fork and all call sites.

### 3. Exact LG PlayerManager dependency surface
Re-read `app/src/main/java/com/fongmi/android/tv/player/PlayerManager.java`. It imports custom APIs across common/player, subtitle, decoder, HLS, ISO, MPV, and Transformer namespaces, including `DiscMenuController`, `DiscMenuState`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `TrackSelectionRestorer`, `FfmpegMotionInterpolationController`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `SubtitleTrackInfo`, `MpvPlayer`, and `AudioClipReader`. The call sites are behavior-bearing; these cannot be replaced by empty stubs without losing playback/subtitle/disc features.

### 4. MPV engine bridge
Re-read `MpvPlayerEngine.java`. LG directly uses the MPV wrapper for PCM capture, audio translation, primary/secondary subtitle output and selection, subtitle content retry/observation, disc-menu control, and output-mode state. This confirms the port must be designed from a capability matrix, not by dropping in an unrelated MPV wrapper.

### 5. JetStream architecture reference
Inspected JetStream source at commit `0a77300ad13568b26170f54bb87f334a42871dd9`. It has an app-owned `PlayerEngine` abstraction with separate `ExoPlayerEngine` and `MpvPlayerEngine`; its MPV implementation is a `SimpleBasePlayer` wrapping `MPVLib`. Its Exo engine owns subtitle handling through an app-owned `AdvancedSubtitleController`, while MPV behavior is separately implemented. This is a credible architecture reference for reducing LG's direct dependence on private Media3 classes, but it is not a drop-in replacement. JetStream repository identifies itself as GPL-3.0; any code reuse requires file-level license/provenance review. Prefer a clean LG-owned port of required semantics.

### 6. FFmpeg / MPV runtime packaging
LG's runtime Gradle file defines ABI-specific runtime packaging, while the prior audit established that the expected MPV/FFmpeg AAR inputs are absent. JetStream's embedded MPV build pipeline remains a reference only. Before packaging anything, prove both ABI payloads, JNI symbol parity, SONAME, DT_NEEDED, symbol versions, 16-KiB ELF alignment, runtime compatibility ID, signer and host `libc++_shared.so` digest. No native payload was validated in this pass.

### 7. Subtitle and PCM feature preservation
The current MPV engine call surface proves LG requires more than ordinary text subtitle tracks: it uses subtitle transcript/content retrieval, offsets, secondary track state, live text/bitmap output observation and buffered PCM capture for audio translation. Keep these as explicit acceptance criteria in any LG-owned adapter. A generic subtitle controller or ordinary PCM tap is not sufficient proof of parity.

### 8. Live parser and test harness
Located and read `LiveParser.java`. It supports JSON array, M3U and TXT paths; normalizes CRLF, parses group-title/tvg metadata/catch-up, channel URLs and per-channel headers, and checks thread interruption in line loops. It currently has no app-module unit or instrumentation test source tree. Next safe change is test infrastructure plus deterministic fixtures—not parser refactoring without failing tests. Fixture matrix: quoted/escaped attributes, malformed EXTINF/URL, CRLF, empty groups, mixed TXT/M3U, JSON shape variations, channel headers, catch-up inheritance, cancellation and stale-source completion.

### 9. TV / Mobile APK
The app Gradle configuration contains both `leanback` and `mobile` product flavors and splits ARM64/ARMv7. Current CI only assembles Leanback Debug. Once Java compile is restored, add explicit Leanback and Mobile assemble tasks and artifact checks; do not claim phone APK delivery from a Leanback-only build.

### 10. Recovery / parser / UI integration boundary
Keep existing Source/ParseJob cancellation and generation guards; do not add a second resolver or unbounded retry loop. The current player manager is deeply coupled to the private API surface, so broad UI/player migration should wait until a minimal shared engine contract compiles. After that, use small changes and fixture/device tests to protect focus, playback and source switching.

## Execution decisions

1. Preserve `fongmi`; keep PR #1 Draft.
2. Do not change Media3 version as a speculative fix.
3. Build a type-to-call-site-to-capability matrix for all custom imports before implementing the LG-owned adapter.
4. Keep Exo and MPV responsibilities separate; preserve subtitle transcript, bitmap/text subtitle and PCM translation behavior.
5. Introduce app test wiring only after the shared player compile baseline is restored; then add LiveParser fixtures.
6. Prove MPV/FFmpeg artifacts per ABI and runtime trust checks before enabling packaging.
7. Add Mobile CI build alongside Leanback after the compile gate is coherent.

## Outcome

This pass produced a new research checkpoint only. No production changes, no dependency changes, no PR merge, no APK, and no successful build are claimed.
