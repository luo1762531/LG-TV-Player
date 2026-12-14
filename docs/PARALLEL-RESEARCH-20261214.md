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


## 2026-12-14 continuation: exact Run #99 diagnostics and independent MPV bridge route

### Ten-track continuation results

1. **CI and branch state:** Re-read Actions run #99 and its full job log. It is still the latest workflow run in the repository's 20 most recent runs. Run #99 is a push on `repair/rtmp-classpath-fix`, commit `b7517b57f96592fb768e41ce7685b0d3e4166c0e`, and failed after setup, BuildSrc tests, CatVod cancellation tests, dependency checks and duplicate-class validation. No APK artifact was uploaded. The open PR #1 remains Draft and unmerged; default branch remains `fongmi`.
2. **Compiler error classification:** The failure is not a missing single dependency. The log confirms missing `androidx.media3.exoplayer.iso`, `androidx.media3.mpvplayer`, `SubtitleTrackInfo`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, subtitle content contracts and multiple player engine methods. Keep these separated into Media3-private, MPV bridge, ISO/HLS and PCM/audio groups.
3. **LG PlayerEngine boundary:** LG's current `PlayerEngine` interface directly imports private Media3 types for disc menus, decoder modes, subtitle content/offsets/selection, subtitle track/live output and PCM translation. This makes both Exo and MPV engines compile-coupled to unavailable extensions. A safe future refactor is to define LG-owned interfaces/value types at the app boundary and implement Media3-specific adapters behind Exo/MPV modules. Do not delete capabilities or replace them with unsupported stubs.
4. **JetStream engine comparison:** JetStream's public `PlayerEngine` interface is substantially smaller and mostly uses standard Media3 `Player` / `PlaybackException` plus app-owned `PlaySpec`, `PlaybackSpecs` and `AudioSpectrumSource`. Its MPV engine implements the same app-owned interface. This is evidence that a smaller engine boundary is feasible, not proof that LG's advanced subtitle/PCM/disc features can be dropped.
5. **MPV JNI bridge evidence:** JetStream documents a separate JNI bridge build. It rebuilds `libplayer.so` against the exact pinned FFmpeg 9 runtime because the original MPV AAR bridge imports FFmpeg 8 symbol versions while the bundled runtime exports FFmpeg 9 versions. Its verifier checks JNI exports and versioned media symbols for both ARM ABIs. This is a valuable repeatable build/verification pattern for LG's own Runtime.
6. **Runtime packaging compatibility:** JetStream assembles its MPV module from an MPV AAR plus separately rebuilt native bridge and FFmpeg libraries inside the app. LG instead validates and loads a separately installed Runtime APK, including compatibility ID `mpv-jni-ffmpeg-shared-v1`, ABI metadata, package signer and host `libc++_shared.so` digest. Do not copy JetStream's AAR or swap packaging models without a dedicated adapter and compatibility proof.
7. **M3U/JSON parser:** LG's `LiveParser` has dedicated M3U, TXT and JSON paths and supports group-title, channel metadata, catch-up attributes and per-URL headers. The current CI gate does not yet establish fixture coverage for quoted/escaped attributes, malformed rows, JSON variants or interrupted parses. Add deterministic tests before parser behavior changes; do not make speculative parser edits.
8. **Cancellation and playback recovery:** LG's existing `Source` already tracks playback generations, cancels stale work and bounds extraction calls. Extend deterministic race tests around source changes and stale-result publication. Do not add a second resolver/retry loop; keep retry policy bounded and attached to the existing engine/source boundaries.
9. **TV shell:** Keep the existing Leanback shell. JetStream's focus-aware TV interface is a strong visual/interaction reference, but a broad UI migration before compilation is restored would increase the debugging surface without addressing the blocker.
10. **Licensing and source provenance:** JetStream's repository is GPL-3.0. Treat its Java/Gradle/native build files as architecture references pending file-level license and notice review. No JetStream source, AAR or native binary was copied into LG in this pass.

### Updated execution decision

- The RTMP duplicate-class problem and dependency resolution are no longer the primary blockers in Run #99.
- The highest-value next engineering step is an explicit contract inventory for LG's `PlayerEngine`: list each unavailable type, every LG call site, whether it is Exo-only/MPV-only/shared, and the minimum LG-owned interface required to preserve current behavior.
- In parallel, specify the LG Runtime build contract: pinned MPV and FFmpeg revisions, JNI source baseline, ARM64/ARMv7 build commands, JNI export parity, ELF SONAME/DT_NEEDED, symbol-version checks, 16-KiB alignment, payload hashes and Runtime signer/compatibility metadata.
- Only after these two inventories are reviewed should a narrow adapter implementation be committed and CI rerun. Keep `fongmi` untouched and PR #1 Draft/unmerged.

This addendum is research-only. No production Java/Kotlin source, Gradle dependency, AAR, native library, signer rule or APK was changed. No new build was triggered.


## 2026-12-14 continuation 2: dependency provenance and exact missing-artifact boundary

### New decisive evidence

1. **The custom Media3 Maven repository is already configured.** LG `settings.gradle` pins the WebHTV repository snapshot `webhtv/webhtv@0eedf2f806dd569c95c82269945bb8ce30a5d495` as a Maven repository. The repository tree contains the expected published Media3 1.11.0-alpha01-fongmi artifacts for 17 modules, including `media3-common`, `media3-exoplayer`, `media3-exoplayer-hls`, datasource, extractor, session and UI. The build already passes dependency-resolution and required-module checks. Therefore, simply adding another Maven repository or bumping the Media3 version is not the next fix.
2. **The published repository does not contain the separate MPV player artifact.** Its indexed Media3 module list has no `media3-mpvplayer`, `media3-exoplayer-iso`, or `media3-exoplayer-libass` artifact. The LG CI diagnostic independently reports both expected local files missing: `app/libs/lib-mpvplayer-release.aar` and `app/libs/lib-decoder-ffmpeg-release.aar`; it also reports missing in-app MPV Java entry sources. This explains the `androidx.media3.mpvplayer` compile failures without guessing.
3. **The MPV Java layer is not equivalent to native Runtime APK availability.** LG's `RuntimeModule.MPV` validates/loads an external runtime package and its `libplayer.so`, but the Java classes referenced by `MpvPlayerEngine`, `MpvUtil`, `MpvScriptSession` and subtitle loading are compile-time dependencies. Installing a Runtime APK later cannot satisfy javac. LG needs a compile-time Java API artifact/source module plus a separately versioned native Runtime payload.
4. **The public WebHTV Media fork is not a drop-in replacement for LG's entire private API surface.** Its referenced source commit `wobuhui666/media@342f6590e02ac390e0bd6b4488b8a1bff55747c1` has an MPV player source entry, but the inspected source tree does not contain the majority of LG's imported private contracts (for example `DiscMenuController`, `DecoderMode`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`, `AudioClipReader`, `HlsPlaybackTimeline`, `CueIndex`, `TimeshiftTimeline` and `IsoDiscPreparation`). The exact API set must be sourced from matching upstream commits or implemented as LG-owned contracts/adapters; do not assume this fork contains it.
5. **The missing API families have separate owners and should not be treated as one dependency.** The Exo side imports common/subtitle/audio contracts, Exo ISO navigation and libass controller APIs. The MPV side imports `androidx.media3.mpvplayer.*`, native bridge methods and FFmpeg decoder integration. These need separate build modules and independent tests.
6. **The JNI bridge route is technically reproducible but not immediately importable.** JetStream's pinned build script compiles only the extended `libplayer.so` JNI bridge against its matching FFmpeg 9 headers/runtime using NDK r29, then verifies both ARM ABIs against the original JNI export set and runtime symbol table. It does not create the missing Java `MpvPlayer` API or solve the Exo ISO/subtitle/PCM API gaps.
7. **The current CI gate correctly exposes the distinction.** Run #99 completes BuildSrc tests, CatVod cancellation tests, dependency checks and duplicate-class checks, then fails at Java compilation. The exact missing local MPV AAR/source diagnostics appear before javac, so this is a reproducible dependency-input gap, not a transient Gradle cache failure.
8. **Parser review:** `LiveParser` is still a monolithic parser with separate M3U/TXT/JSON entry points; M3U line parsing mutates `Live` directly and uses interrupt checks. No production parser change was made because fixture tests are not yet present in the inspected test tree.
9. **Player engine review:** Exo and MPV implementations both consume the same wide `PlayerEngine` interface, while the Exo implementation also uses ISO navigation, PCM capture, libass and custom decoder controls. A narrow LG-owned port/adapters design can reduce compile coupling, but requires preserving all current behaviors with contract tests rather than returning defaults.
10. **Packaging and TV shell:** The existing app build remains TV/mobile flavor-based and ABI-split for ARM64/ARMv7. Keep this build topology and Leanback UI stable while restoring the engine compile graph.

### Revised order of engineering work

- **P0-A — restore compile-time API provenance:** identify exact source commit and license for each Exo private API family; define an LG-owned API module only for contracts that cannot be recovered from a compatible open source dependency.
- **P0-B — restore MPV compile-time API:** recover a compatible Java player API source/module and its API tests separately from the native Runtime APK. Do not copy binary AARs without provenance, checksums, ABI inventory and JNI compatibility verification.
- **P0-C — native MPV Runtime:** pin MPV/FFmpeg/NDK versions, reproduce JNI bridge, verify JNI exports and ELF symbols for both ARM ABIs, then connect the Java API to the external Runtime contract.
- **P1 — preserve advanced Exo features:** subtitle/PCM/ISO/HLS contracts and behavior tests, not stubs or silent feature removal.
- **P1 — multi-source quality:** add M3U/JSON fixtures and cancellation race tests before changing parsing/retry logic.
- **P2 — independent LG UI:** preserve Leanback/mobile shells until the app compiles and playback tests pass.

Research-only addendum: no production code, dependency coordinates, repository configuration, AAR/native payload, signing behavior or APK was changed in this continuation.


## 2026-12-14 continuation 3: ten-track repository and Media3 provenance verification

### Ten parallel checks completed

1. **Branch safety:** GitHub confirms `fongmi` remains at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`; the repair branch is at `6e60cba1adcceefe2103355f7bbe178917726ca2`. No write was made to `fongmi`.
2. **PR state:** PR #1 remains open, Draft, and unmerged. Its head is still the repair branch. Keep it Draft; do not merge while compilation is failing.
3. **Latest CI job:** Run #99 is still failed. Setup, BuildSrc tests, cancellation tests, MPV input diagnostics and Media3 classpath diagnostics succeeded; the Leanback Java compile failed; APK upload was skipped.
4. **Artifact audit:** Run #99 has a JUnit-report artifact only. There is no `LG-TV-Player-APK` artifact. Thus there is still no verified APK from this run.
5. **Workflow policy:** `.github/workflows/android.yml` ignores Markdown-only pushes. A documentation checkpoint will not trigger a new Android build; a source/dependency change or manual dispatch is required.
6. **Media3 pin provenance:** LG's `settings.gradle` points to the immutable WebHTV snapshot `0eedf2f806dd569c95c82269945bb8ce30a5d495`. The lock at that exact snapshot pins FongMi Media3 source commit `e3e922d5c01bc0b564849940fe589daf37360d15`, version `1.11.0-alpha01-fongmi`, and 19 ordered patches plus six artifact overrides with AAR/source SHA-256 values. This is a real reproducible Media3 source/artifact baseline, not merely an unpinned Maven mirror.
7. **Important boundary of that pin:** The pinned lock's patch list is focused on Media3 playback/parser safety, ISO data-source behavior, HLS cache safety, AVS3/ALAC and diagnostics. It does not establish provenance for the private app contracts imported by LG, such as `DiscMenuController`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, PCM capture contracts, `AudioClipReader` or the separate `androidx.media3.mpvplayer` package. Therefore the Maven pin is valid for the base/forked Media3 modules but not sufficient to compile all LG player sources.
8. **Actual LG engine coupling:** The inspected `PlayerEngine.java` interface directly exposes private Media3 subtitle, decoder-mode and disc-menu types. `ExoPlayerEngine.java` additionally imports Media3 PCM capture, FFmpeg motion interpolation, ISO navigation and end-trim source classes. `MpvPlayerEngine.java` imports the same shared subtitle/decoder types plus `MpvPlayer`, `MpvPlayerConfig`, `MpvDecoderMode` and `MpvEdl`. This confirms there are at least three separable contracts: shared player/subtitle API, Exo-only ISO/PCM/decoder API, and MPV bridge API.
9. **MPV Runtime packaging:** `runtime/build.gradle` confirms the MPV Runtime APK takes `app/libs/lib-mpvplayer-release.aar` as its input and `app/libs/lib-decoder-ffmpeg-release.aar` as its FFmpeg AAR. The current Git tree contains only `hook-release.aar` and `tvbus-release.aar` in `app/libs`; neither required MPV AAR exists. `runtime/src` contains OCR and Silero sources but no MPV Java bridge. This is a direct repository-tree confirmation, not only a CI log inference.
10. **Live-source and test boundary:** `LiveParser` currently parses M3U/TXT/JSON in the app source tree and uses interrupt checks in the M3U/TXT loops. The parser has not been modified. Deterministic fixture coverage should be added in the existing test source sets only after confirming their dependencies and source-set wiring; do not alter parser semantics as part of the Media3 recovery.

### Engineering decisions from this pass

- Keep the WebHTV pinned Media3 Maven repository; do not add another duplicate repository or bump Media3 just to chase absent app-private APIs.
- Treat the 19-patch Media3 lock as the verified base Media3 layer. Continue API provenance work outside that dependency: shared subtitle/player contracts, Exo ISO/PCM contracts, and MPV Java/JNI bridge.
- The next implementation candidate is a narrow LG-owned boundary around subtitle selection/content/offsets and decoder/disc capabilities, with adapters that preserve existing behavior. The Exo ISO/PCM and MPV bridge remain separate modules/contracts; do not fabricate default/no-op implementations.
- Restore MPV compile-time Java API separately from the separately installed Runtime APK. Then validate the runtime payload and Java/JNI/native ABI compatibility as a distinct gate.
- Keep parser fixture tests and stale-generation cancellation tests independent of Media3 work.
- No production source, Gradle dependency, Maven pin, AAR, native payload, signing rule, runtime verification rule, or UI was changed in this pass. Only this research checkpoint is updated. Because the workflow ignores Markdown-only changes, no new build was triggered.


## 2026-12-14 continuation 4: self-hosted MPV bridge route and integration boundaries

### Ten-track findings

1. **A real alternative to the missing MPV AAR was located.** JetStream's pinned branch `wobuhui666/TV@0a77300ad13568b26170f54bb87f334a42871dd9` has an app-owned `MpvPlayer` extending Media3 `SimpleBasePlayer`. It uses `is.xyz.mpv.MPVLib` directly rather than `androidx.media3.mpvplayer.MpvPlayer`. This is an architectural candidate, not a drop-in replacement.
2. **The JNI Java API has a public source baseline.** JetStream's `app/libs/mpv-android-lib-v0.0.3.aar` is unpacked by `:mpv`; its `classes.jar` is consumed as the Java API while the original JNI folder and manifest are excluded. The upstream source project is `FongMi/mpv-android@99a60ad2141d5ace94453590903c2c6b9a0a2443`, with `is.xyz.mpv.MPVLib.kt` and native C++ sources available. Its bridge license is MIT; MPV, FFmpeg and dependent native components retain their own licenses and must be audited separately.
3. **The AAR's original native bridge is not accepted blindly.** JetStream's Gradle task replaces the original AAR JNI libraries with a rebuilt `libplayer.so` from `third_party/mpv/bridge`, linked against the bundled FFmpeg 9 runtime. The task keeps the AAR Java classes but uses the verified replacement JNI bridge and runtime libraries.
4. **JNI compatibility is checked mechanically.** `third_party/mpv/verify_bridge.py` compares every exported `Java_is_xyz_mpv_MPVLib_*` symbol in the base AAR against the rebuilt bridge for both `arm64-v8a` and `armeabi-v7a`, then checks media imports against runtime exports and requires the FFmpeg 9 `av_jni_set_java_vm@LIBAVCODEC_63` import. This is stronger than copying an AAR or merely checking that `libplayer.so` exists.
5. **The native source/build inputs are pinned.** The bridge build script fixes FFmpeg commit `03d9533176e98bb9fbf569c1f34968e73e948dd9`, MPV public header commit `cca559b41ceb0bb7731cf6ef2e1f33276cd30c42`, and NDK `29.0.14206865`; it verifies downloaded source hashes. The native MPV rebuild also pins MPV, libass and libplacebo commits and writes per-ABI provenance. This is a reproducible build pattern worth adopting, not a binary payload to copy.
6. **The app-owned wrapper is substantial.** JetStream's `MpvPlayer.java` implements Media3 `SimpleBasePlayer`, tracks/surface lifecycle, seeks, buffering, audio/video state, subtitles and recovery. Its wrapper is much larger than the JNI `MPVLib` surface. Replacing LG's current `androidx.media3.mpvplayer.MpvPlayer` therefore requires a deliberate port/adaptation of this wrapper, not a small import rename.
7. **LG's player contract is richer than JetStream's current engine interface.** LG's `PlayerEngine` exposes disc menu, subtitle content/transcript, subtitle offsets, subtitle selection state, subtitle track info/live output, retry, secondary subtitle restoration and decoder modes. JetStream's inspected `PlayerEngine` exposes a narrower set. The candidate wrapper does not prove parity for every LG feature. Preserve the LG interface and build an adapter/implementation matrix before replacing the current engine.
8. **The MPV and Media3 problems remain separate.** The pinned WebHTV Media3 source commit `e3e922d5c01bc0b564849940fe589daf37360d15` and FongMi/media `release` tree do not contain the LG-private API classes queried in this pass (`DiscMenuController`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleTrackInfo`, `AudioPcmSource`, `PlaybackPcmCapture`, `IsoDiscPreparation`, or `androidx.media3.mpvplayer`). The self-hosted MPV route can remove dependence on the missing MPV player AAR, but it does not repair Exo's private subtitle/PCM/ISO APIs or LG's shared PlayerEngine signatures.
9. **LG's external Runtime loader can host the native split, in principle.** `RuntimeModule.MPV` already declares `libmpv.so` and `libplayer.so`, verifies both ABI payload paths and SHA-256 values, checks the runtime compatibility ID, signer equality, and host `libc++_shared.so` hash. Its load order is `libmpv.so` then `libplayer.so`. A self-hosted MPV port could keep Java API/wrapper classes in the host app and package native libraries in the separate MPV Runtime APK, but this needs a build-contract implementation and tests; do not weaken the existing verification.
10. **Existing tests give a useful starting point, but parser coverage is still absent.** LG already has JVM tests for cancellation registration races, completion races and playback-generation invalidation. The inspected app test tree has broad unit-test infrastructure, but no `LiveParserTest` was found. Add M3U/TXT/JSON fixture tests and an end-to-end stale-source completion test before changing parser behavior. The current M3U/TXT parser checks `Thread.interrupted()` within line loops, but a fixture suite should establish exact behavior before any parser refactor.

### Recommended route after this pass

- **MPV candidate:** prototype an LG-owned `MpvPlayer` wrapper around the pinned `is.xyz.mpv.MPVLib` JNI API, keeping the existing LG `PlayerEngine` contract. Start with a compile-only API comparison and a no-native fake bridge test; then add native smoke tests per ABI. Reuse the source/build recipe and verification principles, not unverified binary artifacts.
- **Runtime integration:** retain the separate Runtime APK architecture. Add a reproducible task that packages `libmpv.so`, `libplayer.so`, required FFmpeg/renderer dependencies and a complete metadata manifest for each ABI. Verify signer, compatibility ID, host C++ runtime digest, ELF machine, SONAME/DT_NEEDED, JNI symbol parity, and every payload SHA-256 before installing or loading.
- **Shared Media3 API:** design LG-owned data/contracts for subtitles, PCM capture and disc navigation independently from the MPV JNI work. Exo adapters must preserve real feature behavior; no no-op stubs or silent feature downgrades.
- **Testing:** create parser fixture coverage separately from player work. Existing cancellation primitives are unit-tested, but the integration-level guarantee that an old live-source parse cannot overwrite a newer source still needs direct coverage.
- **License:** JetStream repository is GPL-3.0; the MPV Android bridge has MIT notices, while MPV/FFmpeg/libass/libplacebo and codec components have separate terms. Before porting code or distributing native binaries, preserve notices and produce a component-level license/provenance manifest.

### Branch and PR safety at checkpoint

- Repair branch head before this note: `5001f1571df6619a68daddfcfc11d85bd14c6484`.
- Main `fongmi` branch remains `629ab68c2343457d1e323a2e786a9f0767a3b0ca`; no main-branch write was made.
- PR #1 remains open, Draft, unmerged; head `repair/rtmp-classpath-fix`, base `repair/media3-baseline`.
- This pass changes only this research document. No AAR, native library, Gradle dependency, runtime loader, player source, signing rule or UI was changed. Markdown-only pushes are ignored by the Android workflow, so no build was triggered.


## 2026-12-14 continuation 5: test strategy and feature-parity audit (ten workstreams)

### Ten checks completed

1. **Current branch/PR/CI revalidation:** repair branch is at `95349c7f3a8bc088c1318091b155839d4bf6c7c2`; `fongmi` remains at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`; PR #1 remains open/Draft/unmerged. Latest visible Android run is still #99 failure (the subsequent commits were Markdown-only and the workflow ignores those paths). No APK artifact is established by this check.
2. **JetStream MPV semantics suite:** found real-device instrumentation for replay from playing/paused/EOF, refresh preserving position, Exo→MPV engine switch, seek-before-file-loaded, subtitle picker cancellation/selection and TextureView surface recreation. It uses a disposable package guard, local/private media or loopback fixtures, native MPV event observers, playback clock assertions and actual TextureView pixel checks. This is a high-value test design reference; it is not safe to copy blindly into LG because the package guard, activities, preferences and fixture infrastructure are JetStream-specific.
3. **MPV format matrix:** found a generated loopback HTTP fixture matrix that checks format detection, expected dimensions, advancing media clock, changing decoded pixels, audio output initialization, sample rate, seek and repeated playback. This gives LG a concrete future acceptance test after a Java/JNI bridge exists.
4. **Manifest/MIME regression:** found a focused test for HLS served from a `.php` URL with an intentionally incorrect `image/png` response MIME, then a second MP4 request through the same native instance. It tests both manifest probing and reset of per-item demuxer override. Add this only after LG MPV engine is runnable; it is not a compile-time substitute.
5. **Exo PCM integration strategy:** found JetStream's Exo spectrum instrumentation. It checks PCM output through the real MediaController/AudioOutput path, enable/disable/re-enable, pause/resume, hidden controls, worker shutdown, engine rebuild, passthrough state and source ownership. This is relevant to LG's PCM capture/AI subtitle path, but JetStream's analyzer is app-owned and not proof that LG's missing `BufferedPlaybackPcmCapture` APIs exist.
6. **Timeshift/Exo integration strategy:** found production PlayerManager + Exo tests using generated PCM WAV and an in-process HTTP fixture. Coverage includes live→replay→live resolution, preservation of pause/position/speed/headers, resolver failure behavior, no credential leakage to resolver, and decoder retry budget across successful timeshift resolution. This is a strong future test model for LG's live and catch-up path.
7. **MPV wrapper parity:** JetStream's app-owned `MpvPlayer` is a large `SimpleBasePlayer` implementation with Media3 track selection, surface lifecycle, secondary subtitles, audio effects and spectrum. LG's current `MpvPlayerEngine` additionally relies on missing custom Media3 types for subtitle content/selection/offsets, PCM capture, Dolby policy, decoder modes and EDL. Porting the wrapper alone will not satisfy LG's current `PlayerEngine` contract; an explicit capability matrix is required.
8. **Runtime and native build boundary:** JetStream's `:mpv` Gradle module preserves the AAR Java classes while replacing its original JNI libraries with an FFmpeg-9-compatible bridge archive. The bridge verifier checks both ABIs, all original JNI exports, runtime media imports and the FFmpeg symbol version. LG's RuntimeModule independently validates signer, compatibility ID, ABI, required library names, SHA-256 and host `libc++_shared.so`; preserve those checks. This validates the architecture, not the compatibility of JetStream's native binaries with LG's runtime.
9. **LG test infrastructure gap:** current repair-branch tree has zero `app/src/test` files and zero `app/src/androidTest` files. It has three `catvod/src/test` concurrency test classes and one BuildSrc native-library test. App module currently declares JUnit only via its version catalog; no app Android instrumentation test source tree/dependency set is present. Therefore parser and player regression tests are not merely missing cases: the app test harness itself must first be introduced and wired.
10. **LiveParser behavior boundary:** the inspected parser accepts JSON arrays, M3U and TXT; M3U reads group-title, tvg metadata, user-agent, catch-up attributes, URL headers and channel URLs. It uses `Thread.interrupted()` in the line loop and has a mutable per-source setting/catch-up state. No parser tests exist in the LG app. Before refactoring, build fixtures for quoted/escaped attributes, empty groups, malformed EXTINF/URL pairs, CRLF, mixed TXT/M3U, JSON shape variants, per-channel headers, catch-up inheritance, cancellation midway, and old-source completion after a newer source starts.

### Engineering consequences

- **Do not start by importing JetStream tests wholesale.** First establish an LG-owned `app/src/androidTest` setup with a dedicated test-only application ID, AndroidX test runner, instrumentation dependencies, deterministic loopback fixtures and preference restoration. Ensure test APK package/signing cannot overwrite the user's normal install.
- **First low-risk app tests after compile restoration:** (a) LiveParser fixture tests; (b) PlayerEngine capability contract tests; (c) MPV manifest MIME reset; (d) Exo timeshift resolver/credential-isolation test. Then add device-only MPV surface/seek/track tests.
- **MPV feature-parity table must separate shared, Exo-only and MPV-only behaviors:** shared subtitle UI/selection state; Exo PCM tap/AI transcript and ISO navigation; MPV native subtitle tracks/secondary SID/EDL/audio filters/surface recovery. Avoid treating one generic Media3 type as the owner of all three.
- **No production source or test source was changed in this pass.** The app test harness is not yet configured; adding instrumentation tests before the player Java compile baseline is restored would create an unverified second failure layer.
- **No dependency version, AAR, native archive, Runtime APK metadata, signer policy, ABI list, JNI contract or parser behavior was changed.**

### Next implementation sequence

1. Restore compile-time API baseline for shared PlayerEngine contracts (without no-op implementations).
2. Introduce app instrumentation test wiring in a separate, test-only application ID and prove the empty smoke test can install/run.
3. Add LiveParser fixture tests before any parser refactor.
4. Design LG-owned MPV wrapper against pinned `MPVLib` Java signatures; prove both ABI JNI parity before runtime packaging.
5. Port only the needed MPV semantics tests and Exo PCM/timeshift tests after their respective engines compile.


## 2026-12-14 continuation 6: Run #107 failure and Media3 source-branch audit

### Ten workstreams checked

1. **Run #107 final status:** Actions run `49297338138`, commit `01738cf6a3c9c037b04659d45725a6b0d8f5e0b5`, completed with `failure`. Job `Build Android TV APK` failed. The active build step was `Build Android TV Debug APK`; the APK upload step was skipped.
2. **Artifact verification:** Run #107 has only `LG-TV-Player-JUnit-reports` (21,887 bytes). There is no `LG-TV-Player-APK` artifact. No APK was produced or verified in this run.
3. **Tests and setup:** Java 21 setup, Android SDK setup, BuildSrc unit tests, Google Maven endpoint checks, playback/parse cancellation tests, MPV integration input diagnostics and Media3 compile-classpath diagnostics all completed successfully.
4. **Compiler failure size:** Javac emitted 300 `error:` diagnostics across 12 LG source files. This is a broad compile-time API mismatch, not a single missing Maven coordinate or a transient download failure.
5. **Missing shared/player APIs:** The compiler reports missing `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `PlayerTransferState.PlaybackSettings`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `TrackSelectionRestorer`, `VideoTransform` and related contracts.
6. **Missing Exo/ISO/subtitle/audio APIs:** The compiler reports missing `HlsPlaybackTimeline`, `IsoDiscPreparation`, `SubtitleTrackInfo`, `AudioClipReader`, `TimeshiftTimeline`, `MatroskaSubtitleFileReader`, `MatroskaExtractor.CueIndex`, `FfmpegMotionInterpolationController`, and PCM types including `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer` and `Pcm16MonoConverter`.
7. **MPV bridge inputs:** The compiler reports missing `androidx.media3.mpvplayer.MpvPlayer`, `MpvPlayerConfig`, `MpvDecoderMode`, `MpvEdl` and nested MPV types. CI's MPV input diagnostic ran, but the expected local MPV AAR/source entry points are absent. An external Runtime APK cannot satisfy Java compile-time imports in the host app.
8. **Separate Media3 source branch checked:** The exact WebHomeTV lock at `webhtv/webhtv@0eedf2f806dd569c95c82269945bb8ce30a5d495` points to a separate Media3 source branch at commit `e3e922d5c01bc0b564849940fe589daf37360d15`. Its recursive tree contains 8,955 entries. A source-path scan found no files named for the missing private contracts queried (including DecoderMode, DiscMenuController, SubtitleContent, SubtitleOffsets, SubtitleSelectionState, SubtitleTrackInfo, TimeshiftTimeline, FfmpegMotionInterpolationController, AudioClipReader or MpvPlayer). This is a source-tree audit, not a claim that every generated binary was independently decompiled.
9. **Two concrete API mismatches verified:** At that exact Media3 source commit, `PlayerTransferState.java` does not define nested `PlaybackSettings`. `TrackSelectionUtil` exists under `androidx.media3.exoplayer.trackselection`, while LG imports `androidx.media3.common.util.TrackSelectionUtil`. Merely resolving the pinned Media3 artifacts cannot resolve these mismatches.
10. **Branch/PR/audit safety:** PR #1 remains open and Draft, targeting `repair/media3-baseline`. The `fongmi` branch remains at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`. The MPV AAR audit job was skipped because it runs only for `workflow_dispatch`; its ELF audit should be hardened to fail if a native library has no PT_LOAD segments, since an empty alignment loop can currently pass.

### Current engineering decision

- Do not add more repositories or simply bump Media3: dependency resolution and the required published module checks already pass.
- Do not add empty stubs or replace subtitle/PCM/disc features with `null`, empty buffers or `UNSUPPORTED`.
- Split the recovery into three compile-time boundaries: (a) LG-owned shared PlayerEngine/subtitle contracts, (b) Exo-specific HLS/ISO/PCM/decoder contracts, and (c) an independently sourced MPV Java/JNI bridge.
- The WebHomeTV Media3 source branch is a useful reproducible base, but the exact source tree and the two verified package/API mismatches show it is not a drop-in source for LG's private API set.
- Next: build a missing-type-to-call-site matrix, then implement one behavior-preserving adapter slice and run focused tests before triggering another full APK build.

### Run and source references

- Run #107: https://github.com/luo1762531/LG-TV-Player/actions/runs/49297338138
- PR #1: https://github.com/luo1762531/LG-TV-Player/pull/1
- WebHomeTV source commit: https://github.com/webhtv/webhtv/commit/e3e922d5c01bc0b564849940fe589daf37360d15
- WebHomeTV lock snapshot: https://github.com/webhtv/webhtv/tree/0eedf2f806dd569c95c82269945bb8ce30a5d495/third_party

No production Java/Kotlin source, Gradle dependency, AAR, native payload, signing policy or UI was changed in this continuation. The research checkpoint was updated only; the Android workflow ignores Markdown-only pushes, so no redundant build was triggered.
