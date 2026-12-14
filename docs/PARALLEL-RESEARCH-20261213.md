# LG-TV-Player parallel research checkpoint — 2026-12-13

This is a documentation checkpoint on `repair/rtmp-classpath-fix`. It does not replace or merge the production branch.

## Repository and CI snapshot

- Main branch: `fongmi` at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`.
- Working branch: `repair/rtmp-classpath-fix` at `c7633d57c1fa5c12328feea6a0343edee11b34f6`.
- PR #1 remains open and Draft: https://github.com/luo1762531/LG-TV-Player/pull/1
- Latest inspected workflow: run `49055039711`, failed at `:app:compileLeanbackDebugJavaWithJavac`; APK upload was skipped.
- BuildSrc native-verification tests: 16 passed.
- `:app:checkLeanbackDebugDuplicateClasses`: BUILD SUCCESSFUL. The RTMP duplicate-class check is no longer the current blocker.

## Five parallel workstreams

### 1. Media3 API recovery

The pinned coordinate `androidx.media3:1.11.0-alpha01-fongmi` resolves, but the AAR class scan in CI does not contain the app's required custom APIs. Current missing groups include:

- Common/player contracts: `DecoderMode`, `DiscMenuController`, `DiscMenuState`, `DolbyVisionOutputPolicy`, `PlayerTransferState.PlaybackSettings`.
- Subtitle/audio contracts: `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, `AudioPcmSource`, `TimedPcmBuffer`.
- Playback extensions: `HlsPlaybackTimeline`, `IsoDiscPreparation`, `FfmpegMotionInterpolationController`, `AudioClipReader`, plus Transformer/Muxer APIs.

The WebHomeTV Maven repository is useful for the standard patched Media3 and NextLib baseline, but its public source tree does not define these LG/FongMi-specific types. Do not assume that matching the version string means the binary API matches.

Reference: https://github.com/webhtv/webhtv/tree/0eedf2f806dd569c95c82269945bb8ce30a5d495

#### API provenance check — important

The WebHomeTV `third_party/media-lock.json` pins a separate Media3 source fork: `fish2018/webhtv`, branch `media/release-1.11.0-alpha01-fongmi`, commit `e3e922d5c01bc0b564849940fe589daf37360d15` (2026-07-06). This branch is a patched AndroidX Media3 source tree, not the private app API layer used by the current LG player code.

Inspection of that fork's module/source tree confirms it contains standard modules such as `decoder_ffmpeg`, `exoplayer_hls`, `muxer`, and `transformer`, but it does not define the missing LG contracts listed above. Its `PlayerTransferState` source has no nested `PlaybackSettings`; the public fields cover the standard playback state and `TrackSelectionParameters`. The current public `FongMi/media` main tree (updated 2026-12-10) also contains the standard Media3 modules but none of the missing private class files. The separate `androidx.media3.mpvplayer` package is app-owned in WebHomeTV, not a Media3 library module.

This changes the recovery plan: simply pointing LG at WebHomeTV's Maven repository or rebuilding that July Media3 fork cannot satisfy the full December LG source API. Standard Media3 modules can be restored from the matching fork, but private playback, subtitle/PCM, ISO, HLS timeline, and motion-interpolation contracts need their own exact source provenance or a deliberate LG-owned implementation/refactor. Keep all behavior-bearing contracts intact; no same-package empty stubs.

#### Alternative compatibility-layer reference

`ctowl2018/NewTV2` demonstrates a narrower app-owned compatibility approach: its `DecoderMode`, `SubtitleOffsets`, and `SubtitleSelectionState` are documented as pure value types that are not consumed by the AAR boundary. That pattern may be assessed type-by-type after tracing every LG caller and binary signature. Its `SubtitleContent`, however, explicitly returns `UNSUPPORTED` because transcript extraction was removed. Do not copy that downgrade into LG; preserve the existing subtitle transcript and bitmap/text content features.

Reference: https://github.com/ctowl2018/NewTV2/tree/350d6301e18c5a695d6bcc134859635b60882e2c/app/src/main/java/com/fongmi/android/tv/player/compat

Next action: recover a source revision/artifact set that actually contains each required class, or design a type-by-type LG-owned compatibility refactor. Keep behavior-bearing subtitle transcript and PCM capture APIs intact; do not add empty stubs or silently downgrade features.

### 2. MPV engine and Runtime integration

CI confirms the following are absent:

- `app/libs/lib-mpvplayer-release.aar`
- `app/libs/lib-decoder-ffmpeg-release.aar`
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java`
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayerConfig.java`
- `app/src/main/java/is/xyz/mpv/MPVLib.java`

The WebHomeTV project has an app-owned MPV player/JNI implementation, but its packaging model embeds native assets in the app. LG currently expects an independently installed MPV Runtime and loads it through `RuntimeModule.MPV` / `MpvUtil.loadRuntime()`.

Next action: use WebHomeTV's MPV source/JNI and native build manifests as technical reference only; adapt the bridge to LG's Runtime loader and compatibility-ID / host-`libc++_shared.so` checks. Do not replace the Runtime architecture with app-embedded libraries without an explicit migration.

Reference: https://github.com/webhtv/webhtv/tree/main/app/src/main/java/androidx/media3/mpvplayer

### 3. FFmpeg / NextLib / renderer

LG pins NextLib `1.10.0-0.12.1-fongmi-softload-av3a-avs3-ffmpeg901-r5`. WebHomeTV documents a matching FFmpeg 9.0.1 NextLib build, but MPV must use its own consistently rebuilt native FFmpeg set with renamed `libmv*` / `libmw*` SONAMEs and DT_NEEDED entries to avoid linker collisions.

Next action: keep Exo's NextLib FFmpeg renderer and MPV's FFmpeg runtime isolated; verify exact source revisions, ABI pairing, SONAME and DT_NEEDED before packaging. Do not mix FFmpeg 8/9 bridges or rename filenames alone.

Reference: https://github.com/webhtv/webhtv/blob/main/README.md

### 4. Multi-source, HLS/ISO, subtitle and playback features

LG already contains Push, Video, WebView, Strm, Thunder, TVBus and YouTube extractors, plus subtitle translation/capture features. WebHomeTV/AVBox are useful for HLS proxying, source retries, MPD sanitation, parser cancellation and playback recovery patterns.

Next action: port concepts behind LG's existing extractor/player contracts rather than copying a second app's whole source tree. Preserve dual-engine behavior, subtitle transcript support, PCM capture, source switching and current UI behavior.

### 5. Native safety and APK pipeline

The current BuildSrc tests cover ABI selection, split FFmpeg rejection, SONAME/DT_NEEDED validation and 16-KiB ELF load alignment; all 16 tests passed in the inspected CI run. This is static test evidence only: the actual MPV/FFmpeg payload archives are still absent, so real ELF validation and runtime playback tests have not yet occurred.

Next action: restore reproducible, license-compatible runtime inputs; then run full ELF checks for arm64-v8a and armeabi-v7a, build Leanback and Mobile APK variants, inspect APK contents, and test installation/playback. No APK was produced by run `49055039711`.

## Additional findings from the next parallel pass

### Compile error inventory

The latest failed job has **300 compiler diagnostic lines representing 50 distinct missing symbol/package groups**. They cluster into:

- App/player contract and value APIs: `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `PlayerTransferState.PlaybackSettings`, `VideoTransform`, `TimeshiftTimeline`, `TrackSelectionRestorer`, `TrackSelectionUtil`.
- Subtitle parsing/transcript: `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo.LiveOutput`, `DefaultSubtitleContentLoader`, `MatroskaSubtitleFileReader`, `SubtitleTranscriptSession`, `MpvSubtitleContentLoader`.
- PCM/audio translation: `AudioPcmSource`, `PlaybackPcmCapture`, `BufferedPlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`.
- Media-source and extraction: `HlsPlaybackTimeline`, `IsoDiscPreparation`, `IsoNavigationPlayerController`, `MatroskaExtractor.CueIndex`, `EndTrimMediaSource`.
- MPV and renderer: `MpvPlayer`, `MpvPlayerConfig`, `MpvDecoderMode`, `MpvEdl`, `MpvSubtitleContentLoader`, `FfmpegMotionInterpolationController`, `AudioClipReader`, plus missing Transformer/Muxer/FFmpeg packages.

This confirms that the next build step must be API/source restoration, not more RTMP dependency tweaking. The failed run produced no workflow artifacts.

### Newly found public source reference: DIY_TvBox

Repository: https://github.com/zhoujck/DIY_TvBox (Apache-2.0; commit `1ce2c56267cd743e2abc934f56ff36c6a03b0d4e`).

Its `DIY/media3-extra/patch.py` patches only a small set of Media3 methods (MPV motion-interpolation capability, FFmpeg renderer runtime setters, ExoPlayer live output setters, preload-manager setters and decoder track-selector hook). It does **not** supply the full custom API set required by LG.

Its `DefaultSubtitleContentLoader` is a genuine parser-backed implementation for external subtitle files using Media3's stock `DefaultSubtitleParserFactory`, including text and bitmap cues. However, its `SubtitleTranscriptSession.forMediaItem()` returns null, and its comments explicitly say the playable transcript/libass path is still unavailable. This is a useful narrow reference for external subtitle-file loading, but not a replacement for LG's live subtitle transcript, dual subtitles, OCR/translation or PCM audio-capture paths.

Its `FfmpegMotionInterpolationController` shim reports interpolation as unsupported. Do not port it as a feature-complete controller.

Reference: https://github.com/zhoujck/DIY_TvBox/tree/1ce2c56267cd743e2abc934f56ff36c6a03b0d4e

### MPV AAR candidate check

The official `mpv-android` project explicitly says it is an application, not an importable AAR/library; its `MPVLib`, view and native code are reference material for an app-owned integration. The candidate `Riteshp2001/mpvlibAndroid` advertises a MIT AAR, but its published component table reports FFmpeg n8.1.2. LG's current NextLib path is FFmpeg 9.0.1 and the Runtime expects a specifically verified `libplayer.so` bridge plus compatibility ID and host C++ runtime digest. Therefore this AAR is not a safe drop-in; a matching native rebuild and ABI/symbol audit would still be required.

References:
- https://github.com/mpv-android/mpv-android
- https://github.com/Riteshp2001/mpvlibAndroid

### AVBox source-level review (design reference only)

The AVBox main branch tree confirms the previously identified modules are real, test-backed code paths:

- `PlayUrlResolver`: JSON URL/header extraction, WebView sniffing, parser generations, timeout/cancellation and discovered-URL retry.
- `PlaybackAttemptState` + `PlaybackRetryDelegate`: explicit state transitions for same-URL retry, source-line switch, engine/decode fallback, preserving progress, and stopping retry loops.
- `KernelReusePolicy`: a small deterministic decision function that separates "kernel exists", "rebuild required", dedicated playback path, and cross-content reuse.
- `EngineRenderersFactory`: renderer customization and codec selection separated from playback orchestration.
- AVBox includes unit tests for attempt-state transitions, retry policy, ISO retry decisions and kernel reuse.

These patterns are good architectural references for LG's existing `Source`/extractor and `PlayerEngine` layers. AVBox is AGPL-3.0; do not copy its implementation into the GPL-3.0 LG project without a specific license review. The current plan is to reproduce only the behavior contract independently and keep LG's own classes, tests, naming and architecture.

Reference: https://github.com/XiaochangXu/AVBox/tree/main/app/src/main/kotlin/com/github/avbox/osc/player

### Build/PR state verified

- `repair/rtmp-classpath-fix` is 51 commits ahead of `repair/media3-baseline`; it is not behind.
- PR #1 is still open and Draft, targeting `repair/media3-baseline`.
- Run `49055039711` has one failed Android TV APK job and zero uploaded artifacts.
- No new source implementation has been committed in this pass; this document is the only current-pass repository write.

## Guardrails

- Keep `fongmi` untouched; work on `repair/rtmp-classpath-fix` and review PR #1.
- Preserve LG's Runtime architecture, native safety checks and existing playback/subtitle functionality.
- Do not merge Draft PR #1 until the Media3 compile classpath and MPV bridge are real, compatible and verified.
- GPL-3.0 project sources may be studied/ported only with file-level license and notice review; Apache-2.0 Media3 source and MIT JNI components retain their notices.

## 2026-12-13 follow-up: dependency boundary and existing recovery behavior

### Media3 Transformer/Muxer dependency result

- Added explicit media3-transformer and media3-muxer aliases at the public 1.11.0-alpha01 baseline in the version catalog, and explicit app dependencies. The version-force rule deliberately leaves these two coordinates at that public version while keeping the rest of the Media3 group pinned to 1.11.0-alpha01-fongmi.
- This is justified for existing imports androidx.media3.muxer.WavMuxer, BufferInfo, FileOutputStreamSeekableMuxerOutput, and MuxerException: Media3 1.11 documents the WAV muxer as a dedicated muxer API. Keep these public module dependencies aligned to the fork's 1.11.0-alpha01 base until a compile result proves the exact binary combination.
- Important limit: the public Transformer artifact does not establish provenance for FongMi's androidx.media3.transformer.AudioClipReader. Global GitHub code search finds the import in FongMi app code, but not a public AndroidX AudioClipReader implementation. The added Transformer artifact must not be described as restoring AudioClipReader.
- Current CI run 49056925451 for head 108ba1e10ab00943400e64ab4eeb5d5b75082beb remained queued at the latest check; no compile verdict or APK artifact exists yet.

### Upstream build provenance check

- Inspected FongMi/TV commit e31a664b0fe55dcce2a60de711247c4599d6168d, including settings.gradle, app/build.gradle, gradle/libs.versions.toml, and app/libs.
- Its visible app dependency catalog/build file does not declare the custom Media3 modules; app/libs contains only hook-release.aar and tvbus-release.aar. The app source imports custom Media3/MPV APIs nonetheless.
- Therefore public FongMi app source is useful for call-site/behavior reference, but is not by itself a complete reproducible dependency lock or proof of a clean public build. Do not claim its source files alone resolve the missing classes.

### Existing LG playback recovery inventory (avoid duplicate implementations)

- Source already has extractor dispatch, cancellation, playback sequence guards, and stale-result rejection.
- ParseJob already supports JSON, webview and parallel super-parse paths with timeout/cancellation.
- PlayerEngineFactory selects MPV/Exo and routes selected cases (e.g. SMB, DRM unsupported by MPV, CMG) to Exo.
- PlayerManager already preserves a playback snapshot and falls back MPV -> Exo for DRM-license acquisition failure exactly once per new media.
- Exo error policy already recovers behind-live-window and requests URL refresh for bad HTTP status. MPV currently returns fatal for all errors; broader MPV -> Exo fallback is a candidate, but must first be classified/tested so network/source errors do not create misleading duplicate retries.
- AVBox-style retry work should extend these existing state boundaries rather than introduce a second independent resolver or retry loop.
## 2026-12-13 follow-up: CI truthfulness, MPV error contract, and audio extraction

### CI diagnosis corrected
- The earlier workflow's Media3 dependency diagnosis used `|| true` for every dependency command. Gradle's `dependencyInsight` can exit successfully while printing `No dependencies matching given input were found`; therefore the old green diagnostic step did not prove the required modules were on `leanbackDebugCompileClasspath`.
- Updated `.github/workflows/android.yml` to require `androidx.media3:media3-common`, `media3-exoplayer`, `media3-transformer`, and `media3-muxer` to appear in dependencyInsight output, and made duplicate-class checking fail the step instead of silently passing.
- A later CI run for the dependency changes is queued; no result is claimed until it actually runs.

### MPV fallback narrowed to the bridge's observed error contract
- Inspected the independent public MPV bridge source at webhtv commit `0eedf2f806dd569c95c82269945bb8ce30a5d495`. Its native decoder failures are surfaced as `PlaybackException.ERROR_CODE_DECODING_FAILED`; DRM unsupported and source/load errors use separate codes.
- Narrowed LG's MPV-to-Exo fallback classifier to `ERROR_CODE_DECODING_FAILED` only, while retaining the existing one-shot per-media guard and DRM-license fallback. This avoids treating Exo-specific decoder initialization/query errors or Android codec-resource reclamation as proof that MPV failed.
- This is a conservative compatibility contract based on a public reference bridge, not proof that the missing LG MPV runtime emits every identical code. Verify against the actual runtime once restored.

### AudioClipReader provenance remains unresolved
- `PrefetchedAudioSubtitleTranslation` requires `AudioClipReader.supports(MediaItem)`, constructor `(Context, MediaSource.Factory, sampleRate, bitrate, TrackSelectionOverride)`, `export(MediaItem,startMs,endMs,Consumer<File>,Consumer<ExportException>)`, and `readPcm(MediaItem,startMs,endMs,SpeechAudioWindows,completion,error)`; both ordinary clip export and incremental PCM streaming are required.
- Global GitHub code search and the inspected public Media3 fork/source tree did not reveal an implementation of `androidx.media3.transformer.AudioClipReader`. It is not a standard public Media3 1.11 API. Do not claim that adding the official Transformer artifact supplies this class.
- Official Media3 1.11 documentation confirms a separate Muxer API and the `WavMuxer` for PCM WAV output. This can support the final WAV-writing stage, but it does not implement timed source decoding, audio-track selection, HLS timeline mapping, or incremental PCM delivery.
- Keep the existing subtitle translation pipeline intact. Next implementation decision requires either recovering the original private source/artifact or designing and testing an app-owned ExoPlayer PCM extraction pipeline that honors source headers, selected audio track, clipping, HLS and Matroska cue behavior.
## 2026-12-13 additional parallel pass

### 1. CI gate and current run
- Run 49057724763 has passed setup, Java/Android SDK setup, BuildSrc unit tests, and MPV integration-input diagnostics. At the latest poll, the required Media3 compile-classpath gate was still running; the Android APK compile and artifact upload had not started. Do not treat this as a build success.
- The branch head is `8022f75c331743781c6442b3821c08e82b4bccab`; run 49057724763 builds code SHA `d29c65e6ea429a8762154fa05750b76f83c52cee`.

### 2. Official Media3 Muxer API cross-check
- Android's public API reference confirms `androidx.media3.muxer.WavMuxer`, `BufferInfo`, `FileOutputStreamSeekableMuxerOutput`, and `MuxerException` all belong to the `androidx.media3:media3-muxer` artifact. WavMuxer accepts `AUDIO_RAW` PCM formats, and the output wrapper owns a seekable FileOutputStream target.
- This confirms SpeechAudioFile's Muxer package imports are aligned with the official public package. It does not confirm artifact resolution on the current CI or supply AudioClipReader.
- References: https://developer.android.com/reference/androidx/media3/muxer/WavMuxer and https://developer.android.com/reference/androidx/media3/muxer/package-summary

### 3. MPV runtime/error path
- Rechecked `MpvPlayerEngine.handleError`: MPV currently returns FATAL for all errors at the engine level. The new PlayerManager-level engine replacement is therefore the only cross-engine recovery path and must remain narrowly guarded.
- `MpvUtil.isAvailable()` catches RuntimeException and LinkageError and marks the MPV runtime unavailable; `loadRuntime()` installs the separately packaged RuntimeModule.MPV. Do not bundle a random MPV AAR or remove the runtime boundary.
- Public webhtv MPV bridge source is useful for the native error-code contract, but the actual LG runtime payload is still missing. Verify `ERROR_CODE_DECODING_FAILED` against the restored runtime before declaring fallback behavior validated.

### 4. HLS timeline alternative reference
- A separate public project, wayforge/iCinema commit `7919d64371106553b5651c6f7d5176b6665919d6`, contains an app-owned `HlsPlaybackTimeline` with explicit original-time/playback-time conversion across removed segments, segment lookup, ad-boundary snapping, and tests for consecutive/leading/trailing ads.
- This is a useful independent design reference for the LG HLS timeline compatibility surface. It is not proven API-compatible with LG's missing `androidx.media3.exoplayer.hls.HlsPlaybackTimeline`, and the checked paths did not establish a license file. Treat it as behavior/design inspiration only; do not copy code.
- Candidate LG-owned tests once the missing timeline contract is reconstructed: stable original↔playback time mapping across segment removal; gaps and discontinuities; leading/trailing cuts; no snap beyond episode end; segment lookup after mapping; live playlist refresh without stale position jumps.

### 5. Subtitle/PCM and resolver boundaries
- Confirmed the app's `SpeechAudioFile` is only the PCM-to-WAV writer. `PrefetchedAudioSubtitleTranslation` separately requires `AudioClipReader` for export and incremental PCM windows; WAV muxing alone cannot restore speech extraction.
- Confirmed the MPV engine constructs `AudioSubtitleTranslation` around `BufferedPlaybackPcmCapture(player.getPlaybackPcmCapture())`; this is a separate live capture path from prefetch clip extraction. Keep the two APIs separate in recovery planning.
- Rechecked Source and ParseJob: Source uses playback sequence tokens and rejects stale extractor results; ParseJob has a one-shot completion gate, timeout, request cancellation and WebView release. Avoid adding another parallel resolver/retry layer before finding a concrete uncovered failure case.

## 2026-12-13 verified follow-up — run 49057724763 and alternatives

### CI result (supersedes the earlier “still running” note above)
- Branch ref was rechecked at `5089fb9c435028bfa475497064b9721504f50832`; PR #1 remains open, Draft, and unmerged.
- Workflow run `49057724763` completed with **failure**. BuildSrc tests passed; MPV-input diagnostics passed; Media3 classpath diagnostic passed; `:app:assembleLeanbackDebug` failed. APK upload was skipped; there is no APK artifact.
- The failed Java compilation still reports missing Media3/FongMi app contracts and packages: MPV bridge types/packages, FFmpeg decoder package, ISO/HLS types, subtitle-track metadata, PCM capture/source/buffer contracts and dependent player APIs. This is not an RTMP duplicate-class failure: the duplicate-class gate and dependency diagnostic have already passed.
- Do not report the prior run’s green diagnostic step as proof that the APK compiles. Next CI iteration must reduce the actual Java compiler error inventory, not repeat dependency-insight-only changes.

### AVBox source review (behavior reference only)
- Confirmed the AVBox player source directory contains `PlayUrlResolver`, `PlaybackAttemptState`, `KernelReusePolicy`, `EngineRenderersFactory`, and related playback classes. This supports a five-part behavior design: resolver generations/cancellation; bounded retry state machine; kernel reuse decision; renderer customization; testable state transitions.
- AVBox is AGPL-3.0. Keep it as a design reference; do not copy implementation into LG without a separate license decision. Reproduce required behavior in LG-owned code and tests, extending existing `Source`, `ParseJob`, and `PlayerEngine` rather than creating duplicate retry loops.
- A repository search also returned `jamesht88/AVBOX`, but its GitHub repository is empty; it is not a usable source candidate. The substantive reference is `XiaochangXu/AVBox`.

### WebHomeTV / MPV / HLS follow-up
- Current WebHomeTV tree contains app-owned MPV-related sources and separate HLS helpers including `HlsAdTimeline`, `HlsManifestTimelineTracker`, `HlsPlaylistRewriter`, and `HlsProxyLiveLagTracker`. These are useful to compare against LG's HLS timeline/proxy requirements.
- Its MPV Java bridge remains app-owned and is not a drop-in Media3 artifact. LG must adapt the bridge to its own `RuntimeModule.MPV` loading, compatibility ID, host `libc++_shared.so` digest, and native ABI/SONAME checks. No MPV AAR or native payload has been verified for LG.
- Keep WebHomeTV's separate FFmpeg/NextLib and MPV FFmpeg native stacks isolated; filenames alone are not evidence of ABI/SONAME compatibility.

### Five workstream decisions after this pass
1. **Media3/API:** stop changing standard dependency versions blindly; recover exact private API provenance or refactor each contract deliberately, preserving behavior-bearing APIs.
2. **MPV/JNI:** port only after native runtime inputs and loader contract are reproducible; current MPV fallback change is not validated until the native error mapping is verified.
3. **FFmpeg/renderers:** keep Exo NextLib and MPV FFmpeg separate; require ELF, SONAME, DT_NEEDED and ABI evidence for both.
4. **Multi-source/HLS/retry:** reuse LG's existing cancellation and sequence guards; implement bounded, observable retry states only for uncovered cases; use AVBox/WebHomeTV as behavioral references, not copied code.
5. **Subtitles/PCM/native/APK:** preserve transcript, bitmap/text subtitle and PCM capture behavior; Muxer/WAV output alone does not replace timed PCM extraction. Do not claim APK readiness until Leanback and Mobile builds, native checks, and artifact inspection pass.

## 2026-12-13 CI log audit — run 49057724763 (run #44)

- Retrieved the failed job log directly (job `150901763080`) and confirmed 300 Java compiler error diagnostics. The errors are repeated call-site failures from a much smaller set of absent API/package groups; they are not 300 independent bugs.
- The first compiler failures establish the missing dependency/API boundary: `androidx.media3.common` value/controller types (`DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `TimeshiftTimeline`, `VideoTransform`); `common.text` subtitle contracts (`SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`); `common.audio` PCM contracts (`AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`); and `common.util` track helpers (`TrackSelectionRestorer`, `TrackSelectionUtil`).
- Additional missing boundaries are `exoplayer.hls.HlsPlaybackTimeline`, `exoplayer.iso` preparation/navigation classes, `exoplayer.text.SubtitleTrackInfo` and Matroska subtitle readers/cue index, `decoder.ffmpeg`, `transformer.AudioClipReader`, the MPV Java bridge package, and app-specific renderer/controller types. These failures span PlayerManager, PlayerEngine, subtitle translation, PCM translation, timeshift and MPV script integration.
- Run #44 is a **push** run for code SHA `d29c65e6ea429a8762154fa05750b76f83c52cee`, not for the later documentation-only commit `b4aec7c4bf536b194af626b9b4ff6034388009ab`. The latest PR head is still `b4aec7c4bf536b194af626b9b4ff6034388009ab`; that commit changes only this Markdown file, and the workflow's `paths-ignore: '**/*.md'` means no new build is expected from it. Do not rerun run #44 and present it as a build of the current PR head.
- The run's job summary confirms BuildSrc tests, MPV-input diagnostics and Media3 compile-classpath diagnostics passed; `:app:assembleLeanbackDebug` failed; APK upload was skipped; artifact inventory is empty.

### Updated implementation order (all five tracks)

1. **Media3/API provenance first:** build a symbol-to-source/artifact matrix from actual imports and method signatures. The public Media3 1.11 artifacts can provide standard modules only; do not replace custom contracts with empty stubs or assume the FongMi version suffix proves binary compatibility.
2. **MPV/JNI:** treat missing Java bridge classes and missing AAR inputs as two separate blockers. Do not attempt native runtime validation until a reproducible AAR/JNI/native input set exists; retain the independent Runtime loader contract.
3. **FFmpeg:** keep the existing static verifier and its tests; no real payload was present in this CI job, so ABI/SONAME/DT_NEEDED conclusions remain unverified for runtime binaries.
4. **Source/HLS/retry:** no new resolver layer is justified by this compile log. Continue tracing LG's existing Source sequence guards, ParseJob cancellation and PlayerManager engine fallback; add only a narrowly tested missing behavior.
5. **Subtitle/PCM:** do not downgrade subtitle content or PCM capture to get a green compile. Recover or independently implement the exact timed PCM reader contract, including selected audio track, clipping, HLS mapping and Matroska cues; keep live PCM capture separate from prefetch extraction.

## 2026-12-13 source-provenance follow-up — upstream MPV and Media3 audit

- Compared LG branch `app/src/main/java/com/fongmi/android/tv/player/mpv/MpvPlayerEngine.java` and `PlayerManager.java` against the corresponding FongMi/TV files at upstream commit `e31a664b0fe55dcce2a60de711247c4599d6168d`. The LG files retain the same FongMi app integration and import boundary. Therefore the MPV compile failure is not explained by an absent app-side `MpvPlayerEngine`; the missing classes are the external `androidx.media3.mpvplayer` bridge and its AAR/native inputs.
- LG CI's own diagnostic step checks `app/libs/lib-mpvplayer-release.aar` and `app/libs/lib-decoder-ffmpeg-release.aar`, and both were reported missing in run #44. `app/build.gradle` includes local AARs by fileTree, but no Maven coordinates currently supply the MPV bridge.
- Important verifier qualification: `MpvNativeLibraries.groovy` contains ELF/SONAME/DT_NEEDED/16-KB-alignment verification logic, but current `AbiApkPackaging.configureNativeLibraries` explicitly comments that MPV native AAR verification is temporarily disabled because the AARs are unavailable. Thus BuildSrc unit tests prove parser logic, **not** that a real MPV/FFmpeg payload was checked during the APK build. Re-enable task wiring only when the correct archives are available.
- A public Media3 source candidate, `HITVHDU/media3fongmi` (release branch), exposes standard Media3 modules such as `common`, `exoplayer`, `decoder_ffmpeg`, `transformer`, and `muxer`; direct path checks show that it does not contain the FongMi-specific `transformer/AudioClipReader.java` or the private app contracts such as `common.text.SubtitleContent` and `common.DiscMenuController`. It is useful as a standard Media3 source reference only, not as a drop-in replacement for the FongMi-patched artifact set. Do not change LG's pinned dependency to this repository on name similarity alone.
- The FongMi upstream app itself has no Media3 artifacts in its ordinary app dependency list; its integration relies on its pinned runtime/build environment. Recover the exact Media3 artifact provenance (repository URL, immutable commit/tag, publication coordinates, and checksums) before attempting to wire the source into LG.

### Revised five-track execution notes

1. **Media3/API:** distinguish standard public Media3 source from the exact FongMi-patched source. Build a provenance table for every missing class: upstream module, FongMi patch commit, published coordinate, and whether it is source-built or AAR-provided.
2. **MPV/JNI:** app-side FongMi integration is already present. Recover the exact MPV bridge AAR and native AAR inputs, or keep MPV disabled as an optional engine while EXO remains buildable; do not create replacement classes with fake behavior.
3. **FFmpeg/native:** verifier code exists but its build-variant task wiring is currently disabled. Restore wiring only after valid payloads are present, and require arm64-v8a plus armeabi-v7a checks.
4. **Multi-source/HLS:** keep existing FongMi Source/ParseJob/PlayerManager behavior intact; the current compile blocker is missing custom Media3 APIs, not evidence of a source resolver defect. Any future change needs a focused cancellation/retry regression test.
5. **Subtitle/PCM:** exact FongMi-specific timed subtitle/PCM APIs are part of the same missing Media3 source provenance problem. Preserve the feature contract and do not substitute stock Media3 Transformer or WAV muxing.

## 2026-12-13 WebHomeTV exact-source audit — dependency repository and MPV bridge

- Confirmed LG's `settings.gradle` already pins WebHomeTV's generated local Maven repository at immutable app commit `0eedf2f806dd569c95c82269945bb8ce30a5d495`. This is not an absent-repository problem. The pinned repository contains the ordinary Media3 module artifacts, but those artifacts do not supply the extra FongMi app contracts reported by the compiler.
- WebHomeTV's `third_party/media-lock.json` identifies its Media3 source branch as `media/release-1.11.0-alpha01-fongmi`, commit `e3e922d5c01bc0b564849940fe589daf37360d15`, version `1.11.0-alpha01-fongmi`, plus 19 ordered patch files and six artifact overrides with AAR/source-JAR SHA-256 values. Its build script publishes AAR, POM, Gradle module metadata and checksums into `third_party/maven`. This is a reproducible baseline for the Media3 modules, but the actual source tree at that Media3 commit does not contain the missing `DiscMenuController`, `SubtitleContent`, `AudioPcmSource`, `HlsPlaybackTimeline`, `IsoDiscPreparation` or `AudioClipReader` symbols. Do not assume those classes appear merely by pointing LG at the same Maven repo.
- Corrected source distinction: `HITVHDU/media3fongmi` is a standard Media3 source mirror and is not the same thing as the WebHomeTV app's pinned FongMi Media3 build. The exact WebHomeTV media source branch and generated Maven artifacts are documented by the lock and build script above.
- WebHomeTV's app commit `0eedf2f...` contains a substantial app-owned `androidx.media3.mpvplayer` bridge, including `MpvPlayer.java` and `MpvPlayerConfig.java`, plus `is.xyz.mpv.MPVLib` and HLS helpers (`HlsAdTimeline`, `HlsManifestTimelineTracker`, `HlsPlaylistRewriter`, `HlsProxyLiveLagTracker`). These are app-side bridge/helper sources, not classes supplied by the Media3 Maven artifacts. WebHomeTV also documents native MPV/FFmpeg assets as separate ABI-specific `app/src/*/assets/mpv-libs` payloads, and a separate JNI build script for `libplayer.so`.
- The WebHomeTV repository declares GPL-3.0. Treat its bridge and helper code as behavior/architecture references only until a deliberate license and attribution review is completed. Do not copy source into LG just to clear compilation.
- Consequence for LG: the current pinned Maven URL is already configured, but its contents cannot close the FongMi-private API gap. The next Media3 task is now a two-source map: (a) standard/custom Media3 module artifacts from the pinned WebHomeTV repository, and (b) FongMi-only app contracts whose provenance remains unverified. The MPV task should separately compare required FongMi bridge signatures against WebHomeTV's app-owned bridge, then decide whether a clean-room LG bridge is feasible or MPV remains disabled until native inputs are licensed and reproducible.
- HLS helpers in WebHomeTV are not a drop-in implementation of FongMi's `HlsPlaybackTimeline`; they operate on MPV proxy/manifest observations and use app-owned playback classification. They are useful as separate behavior references for HLS manifest freshness, ad-boundary tracking, URI rewriting and live-lag observation only.

### MPV bridge API compatibility check

- Compared FongMi/TV `MpvPlayerEngine.java` at `e31a664b0fe55dcce2a60de711247c4599d6168d` with WebHomeTV's app-owned `MpvPlayer.java` at `0eedf2f806dd569c95c82269945bb8ce30a5d495`.
- The FongMi engine calls a broad MPV-specific surface: subtitle content add/retry/selection/live-output APIs, playback PCM capture, motion interpolation, Dolby Vision policy, disc data-source setup, video decoder mode, external subtitle URI, end-trim handling and output listeners. The WebHomeTV class does not expose those matching method declarations (apart from the shared video-output setter; generic Player methods may be inherited). It is therefore **not a drop-in bridge** for the current FongMi engine.
- MPV migration requires an explicit compatibility adapter and a feature-by-feature matrix; subtitle/PCM and disc menu cannot be silently removed. If that adapter and matching native stack cannot be reproduced, keep MPV optional/disabled while EXO is brought to a working build.
- WebHomeTV HLS helper classes depend on app-owned `PlaybackAutoContext` and `PlaybackResourceClassifier`; their HLS freshness/rewriting logic is reference material, not a direct copy-in for LG's existing Source/ParseJob architecture.

## 2026-12-13 API inventory cross-check — vendored source JARs and lite alternative

- Inspected the actual source JARs vendored at WebHomeTV app commit `0eedf2f806dd569c95c82269945bb8ce30a5d495`, not just the upstream Media3 source tree:
  - `media3-common 1.11.0-alpha01-fongmi` source JAR has 171 ZIP entries and contains none of the missing app contracts: `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController/State`, `SubtitleContent/Offsets/SelectionState`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`, or `TrackSelectionRestorer`.
  - `media3-exoplayer 1.11.0-alpha01-fongmi` source JAR has 391 entries. It includes `TrackSelectionUtil` only under `androidx.media3.exoplayer.trackselection` (not the missing `androidx.media3.common.util.TrackSelectionRestorer`) and ISO helpers under `androidx.media3.exoplayer.source.iso` (not `androidx.media3.exoplayer.iso.IsoDiscPreparation`). It does not include `SubtitleTrackInfo` or `HlsPlaybackTimeline`.
  - `media3-exoplayer-hls` source JAR does not contain `HlsPlaybackTimeline`.
  - The exact NextLib version matching LG's catalog (`...ffmpeg901-r5`) source JAR has only 20 entries, including `FfmpegAudioRenderer` and `FfmpegVideoRenderer`; it does not contain `FfmpegMotionInterpolationController`.
  - The pinned WebHomeTV local Maven tree does not contain `media3-transformer` or `media3-muxer`; LG obtains the standard published artifacts separately. Those standard artifacts do not supply the FongMi-specific `AudioClipReader` API.
- This closes an earlier ambiguity: pointing LG at WebHomeTV's Maven repository is already done and the published AAR/source-JAR contents have now been checked. The missing API families are genuinely absent from those artifacts; adding the same repository again or merely forcing the same version cannot fix the compile.
- A second fallback reference, `ctowl2018/NewTV2` at `350d6301e18c5a695d6bcc134859635b60882e2c`, moves simple value contracts such as `DecoderMode`, `SubtitleContent`, `SubtitleOffsets` and `SubtitleSelectionState` into app-owned `player.compat` types. It also explicitly labels itself a **lite** build: it removes the MPV engine, ISO navigation/BD menu, end-trim wrapper, decoder manager, subtitle transcript and secondary subtitle. The repo is GPL-3.0. Use this only as a design comparison; do not copy its code or silently adopt its feature cuts.
- Compatibility migration classification for LG:
  1. **Potentially safe app-owned value types** (after call-site audit): decoder-mode enum, subtitle offsets, subtitle-selection snapshot, subtitle-content result model. These can move out of the Media3 namespace without changing playback behavior only if all producers/consumers and persistence semantics are migrated together.
  2. **Requires real playback implementation, not a type shim:** PCM capture/source/buffer/conversion; subtitle transcript/Matroska cue extraction; HLS original/playback timeline mapping; ISO preparation/disc navigation; Dolby Vision output policy; track restoration. Keep existing user-visible features intact.
  3. **Engine-specific missing input:** MPV Java bridge/AAR plus MPV native assets; current LG tree contains neither the expected MPV AARs nor `app/src/*/assets/mpv-libs`. Do not enable MPV until both bridge API and ABI/native runtime are reproducible.
- Source/ParseJob audit confirms LG already has source and playback sequence guards, cancellation checks, active-extractor shutdown and HTTP-call cancellation. No evidence justifies adding a second resolver/retry system; next tests should target stale parse completion and cancellation races.
- FFmpeg/MPV verifier task remains unwired because the expected AAR inputs are absent. The NextLib renderer artifact is not proof of a complete MPV FFmpeg native stack.
- Updated five-track plan: (1) migrate only audited pure value contracts to an LG-owned compat package while preserving their behavior; (2) keep MPV disabled/isolated pending exact bridge+native provenance; (3) verify real ABI/SONAME/DT_NEEDED once binaries exist; (4) add focused tests around existing Source/ParseJob sequence and cancellation logic; (5) keep subtitle/PCM/HLS/ISO implementation as a separate recovery stream, with no lite downgrade.

## 2026-12-13 independent shim-repository audit — root cause confirmed

- Audited `zhoujck/DIY_TvBox` and its pinned workflow. It builds against public `ciweihaha/media` commit `3c2cbe8ac742c2fe15eff52f03eeb3b1b648848d` and separately checks out `ciweihaha/TV` commit `953331b008e53a64e8710728d4cbc2e3ef53d8f3` for `scripts/media3-stubs`. The public Media3 repo is Apache-2.0; the shim repository is GPL-3.0. The wrapper repository's Apache-2.0 root license must not be assumed to relicense nested GPL-3.0 sources.
- The shim README explicitly states that the public FongMi/media source lacks the private extensions used by FongMi/TV and that these APIs exist only in FongMi's official APK. It provides 45 minimal compatibility classes and patches 15 stock Media3 files to make an older FongMi/TV 5.8.7 tree compile. This independently confirms the root cause of LG's missing-symbol errors: the pinned public Maven artifacts cannot provide the private API surface.
- The shim set is deliberately incomplete and documents feature degradation:
  - `DiscMenuController`/state return unavailable/empty; ISO detection is URI-suffix based and ISO plays as a plain file without disc navigation/menus.
  - `FfmpegMotionRenderersFactory` falls back to stock renderers with no motion interpolation or decoder-mode switching.
  - Decoder manager remembers selection but does not recreate/switch renderers.
  - Subtitle transcript has no active playback-track transcript path in the shim; only external subtitle files are loaded by the app helper. Libass/danmaku view controllers are inactive.
  - CMG detection always returns null; some audio effects are passthrough.
- Tree comparison shows this shim package still does not provide LG's newer `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`, `HlsPlaybackTimeline`, `AudioClipReader`, or `TrackSelectionRestorer` contracts. It is therefore not a complete fix for the current LG compile log even before considering its no-op behavior.
- `ctowl2018/NewTV2` is a second independent confirmation of the same constraint: it moved simple value types into app-owned compat classes and disabled MPV, while explicitly removing ISO navigation, subtitle transcript and secondary subtitles. It is GPL-3.0 and not a feature-preserving drop-in.
- Decision: do **not** install the minimal shims or adopt the Lite branch wholesale. Keep them as an API map and negative test/reference. LG's next implementation must be split into (a) app-owned pure value contracts that can be recreated without Media3 internals, and (b) real engine-backed services that need full behavior. For the latter, either recover a compatible licensed full implementation/artifact set or implement and test LG-owned equivalents; no no-op placeholders in shipping playback paths.

## 2026-12-13 additional five-track audit: upstream disclosure, DIY_TvBox, and exact CI symbols

### Track 1 — Original dependency provenance (confirmed blocker)
- Re-read FongMi/TV issue #817 and its owner reply. The issue asks for the missing lib-mpvplayer-release.aar, lib-decoder-ffmpeg-release.aar, FfmpegMotionInterpolationController, MpvPlayer.VideoOutputOption, SubtitleFontFile, and related PlayerView APIs. FongMi's owner reply on 2026-12-04 is explicit: "沒有開源哦 請參考其他 fork 倉庫" (not open source; refer to other forks).
- This closes the question of whether simply searching the public FongMi/media branches will recover the official private AAR sources. No public-source provenance or reproducible official AAR build has been provided by upstream. Do not claim the original artifacts can be reconstructed from public Media3.
- Reference: https://github.com/FongMi/TV/issues/817#issuecomment-7403543410

### Track 2 — DIY_TvBox fork audit (useful partial implementation, not a drop-in)
- Audited zhoujck/DIY_TvBox at commit 1ce2c56267cd743e2abc934f56ff36c6a03b0d4e. Root LICENSE is Apache-2.0; retain actual file-level attribution/license notices and verify nested source provenance before copying any code.
- It contains an actual DefaultSubtitleContentLoader that downloads a selected external subtitle through Media3 DataSource and parses supported formats using DefaultSubtitleParserFactory; it also contains a SubtitleTranscriptSession with background loading, per-track cache, retry and offset handling.
- However, its own source comments explicitly say SubtitleTranscriptSession.forMediaItem() returns null, so the transcript-as-playable-track path remains inactive. The loader covers a parsed subtitle-content dialog path, not the full FongMi subtitle transcript/MPV contract.
- Its FfmpegMotionInterpolationController is a compile-only shim: reports UNSUPPORTED/INACTIVE, returns immediate completion for target FPS and does not perform interpolation. The repo search found no implementations for DiscMenuController, AudioPcmSource, PlaybackPcmCapture, HlsPlaybackTimeline, IsoDiscPreparation, or AudioClipReader in that fork.
- Decision: do not adopt its fork wholesale. Treat its subtitle file parser/cache as a behavior reference only; independently review cancellation, file size limits, parser support, bitmap cues and selected-track identity before considering an LG-owned equivalent.

### Track 3 — Subtitle and PCM API boundary
- The DIY subtitle loader proves that a useful subset of subtitle-content extraction can be implemented with public Media3 parser APIs, but it does not solve transcript playback, embedded-track extraction, MPV subtitle content, secondary subtitles or full cue/offset lifecycle.
- The PCM types remain absent from the audited public forks. Keep real-time PlaybackPcmCapture and prefetched AudioClipReader as separate required paths. Do not substitute a file WAV muxer or a no-op capture class.
- Before implementation, define independent tests for selected track identity, cue PTS/duration, external-vs-embedded sources, subtitle delay, item changes during background loads, cancellation, retries and PCM timestamp continuity.

### Track 4 — HLS timeline and ISO navigation
- Exact-symbol searches found the FongMi HlsPlaybackTimeline and IsoDiscPreparation references in the app, but no matching implementation in the audited DIY_TvBox source. A separate HLS proxy project has a similarly named timeline abstraction, but it is app-specific and not a Media3 drop-in.
- Keep the existing LG source-generation/cancellation boundary. If an LG-owned HLS timeline is needed, model playlist sequence/discontinuity/PDT mapping and ad-cut boundaries explicitly; do not transplant an unrelated same-name class.
- ISO/BD navigation remains an engine-backed capability, not a data-class shim. No safe complete public implementation was established in this pass.

### Track 5 — CI log and repository guardrails
- Re-downloaded Run #44 job logs. The failure is still Java compilation in :app:assembleLeanbackDebug, with missing symbols including TimedPcmBuffer, MpvPlayer, DiscMenuController, DecoderMode, SubtitleSelectionState, SubtitleContent, SubtitleOffsets, SubtitleTrackInfo, CueIndex, HlsPlaybackTimeline, AudioClipReader, DefaultSubtitleContentLoader, MpvSubtitleContentLoader, TimeshiftTimeline, and the ISO package. Build ended BUILD FAILED; APK upload was not reached.
- Current PR head is 1233e5bfaac2fca3a68b189418163e0ebd15ab5d; PR #1 remains Open + Draft + unmerged. The only recorded Android build is Run #44 on older source SHA d29c65e6ea429a8762154fa05750b76f83c52cee, failed. Markdown-only documentation updates are ignored by the Android workflow's paths-ignore: '**/*.md', so this research commit will not create a new build result.
- Main fongmi remains 629ab68c2343457d1e323a2e786a9f0767a3b0ca. No production Java/Kotlin/native source was changed in this audit.

### Updated decision
- Original FongMi private AARs are not publicly open-sourced. Do not spend more cycles searching public Media3 mirrors for them.
- Use DIY_TvBox only as a narrowly scoped subtitle parser/cache reference after file-level license/provenance review. Reject its motion shim and do not assume its app-owned tree is a complete Media3 fork.
- Continue the five workstreams with the goal of preserving the full feature surface: (1) map each compile symbol to its consumer and minimum behavior contract; (2) implement app-owned value contracts where safe; (3) design/test subtitle and PCM services independently; (4) keep HLS and ISO as real timeline/navigation work; (5) add compile gates and regression tests before enabling any native payload.
- No no-op placeholders, no deletion of subtitle/PCM/ISO behavior, no MPV bridge substitution without method-level compatibility, no PR merge, and no claim of a generated APK.
## 2026-12-13 five-track follow-up: native build pipeline vs LG runtime packaging

### New repository-level evidence
- Revalidated PR #1 head: 05484fa6a9da35ae58f74846f170cafa2c5322fe. PR remains open/draft/unmerged; fongmi remains 629ab68c2343457d1e323a2e786a9f0767a3b0ca. Latest Android run remains Run #44 (49057724763), failure on older code SHA d29c65e6ea429a8762154fa05750b76f83c52cee. No new APK or successful build is established.
- LG's MPV architecture is explicitly an external Runtime APK, not app-bundled native assets: MpvUtil.loadRuntime() delegates to RuntimeModule.MPV.load(); the runtime module uses compatibility ID mpv-jni-ffmpeg-shared-v1, expects libplayer.so, and validates the external APK's ABI, payload hashes and host libc++_shared.so digest before loading. RuntimeModule also rejects a runtime requiring a different host C++ library.
- LG runtime/build.gradle already defines the packaging boundary for module=mpv: lib-mpvplayer-release.aar is the bridge input and lib-decoder-ffmpeg-release.aar is the FFmpeg payload input. Both AARs are absent from app/libs. runtime/src currently contains only OCR and Silero source modules; there is no MPV runtime source module in this branch. Therefore the missing deliverable is not merely native .so files: it is a reproducible bridge AAR + FFmpeg payload AAR + ABI-specific external Runtime APK with matching metadata.
- The WebHomeTV README and scripts/build_mpv_native.sh / scripts/build_mpv_player_jni.sh describe a reproducible MPV/FFmpeg/libplacebo/JNI source build and provide both ARM ABI assets. That project normally bundles those assets into its main App APK, which is architecturally different from LG's external Runtime APK. Its JNI method surface and dependency/file-level licensing prevent treating its files or AARs as drop-in LG dependencies. Use the build sequence, lock discipline, symbol/ELF checks and ABI separation as a design reference only.
- WebHomeTV was pinned for this audit at app commit 0eedf2f806dd569c95c82269945bb8ce30a5d495. Its native build script distinguishes normal Gradle APK assembly (reuses committed assets) from maintainer native rebuild (pinned sources/patches, per-ABI prefix, stage and verify). Its JNI script requires the native prefix and separately links libplayer.so. Its nested third_party/mpv-player-jni/LICENSE is MIT and the README points to FongMi/mpv-android commit 99a60ad2141d5ace94453590903c2c6b9a0a2443; this does not grant blanket rights to the full WebHomeTV app, MPV, FFmpeg, patches, or other vendored dependencies. Check every source/dependency license separately before reuse. It also renames FFmpeg SONAMEs/libraries to libmv*/libmw* to avoid colliding with NextLib's FFmpeg namespace. LG must decide and document its own runtime namespace before importing any binary.

### Five workstreams — updated implementation boundary
1. Media3/API: no new public artifact was found that supplies the complete private FongMi contracts. Keep the current pinned WebHomeTV Maven source for its standard patched Media3 baseline, but do not assume its AAR includes MpvPlayer or all private APIs. The compile blocker remains a separate shared-contract / Exo-extension source recovery task.
2. MPV/JNI: preserve LG's external RuntimeModule flow. Next deliverable should be a separately built MPV bridge AAR whose Java API matches the exact call surface used by MpvPlayerEngine and MpvUtil, plus a runtime APK assembled through runtime/build.gradle. Reuse of WebHomeTV JNI requires license review and a method-by-method adapter; it is not a direct drop-in.
3. FFmpeg/native: build and validate each ABI independently from a locked source set. Resolve collision with NextLib by agreeing one consistent SONAME/DT_NEEDED namespace across the MPV runtime and FFmpeg payload AAR; verify 16 KB PT_LOAD alignment, SONAME, DT_NEEDED, required symbols and host libc++ digest before generating runtime metadata. Never copy one ABI's libraries into the other.
4. Multi-source/HLS: current Source already has playbackSequence invalidation, cancellation checks, Thunder pending cancellation and extractor stop/exit. ParseJob already tracks OkHttp calls, timeouts and WebViews and cancels them on completion/stop. Do not add another resolver/retry layer. The next implementation task is deterministic race tests for superseded playback, stop during in-flight extraction, timeout-vs-success and late callback suppression; current tree has no dedicated Source/ParseJob tests.
5. Subtitle/PCM/ISO: LG source currently consumes Media3 private SubtitleContent/Offsets/SelectionState, SubtitleTrackInfo, AudioPcmSource/TimedPcmBuffer and MPV subtitle loader APIs. Existing SubtitleFileContent delegates to DefaultSubtitleContentLoader and preserves cancellation; AudioSubtitleTranslation drains a timestamped AudioPcmSource stream. These consumers confirm that replacing the APIs with value-only classes or a WAV/file path would break real behavior. Restore the matching service semantics first, then add tests for cue timestamps/offsets, selected track and period identity, cancellation/item changes, PCM discontinuity/flush and secondary/bitmap subtitle output.

### Safety / next code milestone
- Do not copy WebHomeTV GPL-3.0 JNI or native patches into LG without explicit license compatibility review. Do not change LG RuntimeModule's host digest/compatibility checks to accept arbitrary payloads.
- No production source changed in this follow-up. No PR merge, no fongmi changes, no APK build claim. This is a source/architecture audit and implementation plan; the Android compile blocker remains unresolved.
- The first source-code milestone should be a narrow LG-owned MPV Runtime module skeleton only after its bridge ABI and license-reviewed source are selected; in parallel, write Source/ParseJob cancellation race tests. Avoid inventing bridge classes or no-op media contracts merely to make the compiler pass.

## 2026-12-13 live verification — Run #46 and source-boundary recheck

### Current repository / CI facts
- Rechecked PR #1 directly: Open, Draft, unmerged; head branch `repair/rtmp-classpath-fix`, head SHA `06e3695941bf86dbf79fdcefa3debde9ee84cab9`, base `repair/media3-baseline`. Main `fongmi` remains outside this PR.
- Latest workflow is Run #46, ID `49071276365`, for the same head SHA. It completed with **failure**.
- BuildSrc unit tests passed. `:catvod:testDebugUnitTest` passed, including the PlaybackGeneration and ParseCompletionGate tests. MPV integration-input diagnostics and the required Media3 compile-classpath/duplicate-class diagnostic step also passed.
- The failure occurred only at `:app:assembleLeanbackDebug`; APK upload was skipped. Actions reports zero artifacts for Run #46. This is not an APK build.
- The raw job log was subsequently retrieved (4,071 lines) and parsed; the exact 301 compiler error lines and distinct missing symbols are recorded in the Run #46 compiler-log extraction section below.

### Five-track source-level recheck
1. **Media3/API:** PlayerManager and PlayerEngine still import the private FongMi contracts directly, including DiscMenuController/State, DecoderMode, PlaybackSettings, SubtitleContent/Offsets/SelectionState, SubtitleTrackInfo, HlsPlaybackTimeline, IsoDiscPreparation and AudioClipReader. Public Media3 dependency diagnostics being green does not supply these app-private classes. Continue with a call-site/API contract map and recover/implement real behavior, not empty classes.
2. **MPV/JNI:** PlayerEngineFactory selects MPV only when PlayerSetting enables it and MpvPlayerEngine reports availability; the compile-time MPV bridge remains a hard dependency. runtime/build.gradle still expects `app/libs/lib-mpvplayer-release.aar` and `app/libs/lib-decoder-ffmpeg-release.aar`. Keep the external Runtime packaging and compatibility/digest validation unchanged until a matching bridge and both ABI payloads exist.
3. **FFmpeg/native:** BuildSrc ELF verifier tests are green, but those tests use synthetic ELF fixtures. Run #46's MPV input diagnostic does not establish that the real bridge or FFmpeg AAR exists or passes SONAME, DT_NEEDED, ABI and 16-KB alignment checks. Real binary validation remains blocked on licensed, reproducible inputs.
4. **Multi-source/concurrency:** Re-read the actual extractor Source and ParseJob. Source has a PlaybackGeneration guard, extractor stop/cancel hooks and active-operation tracking. ParseJob has a one-shot ParseCompletionGate, OkHttp cancellation, timeout, executor shutdown and main-thread WebView cleanup. Current tests validate the two concurrency primitives, not full Android Source/ParseJob integration races. Next safe test targets: late extractor result after a newer playback, stop during in-flight extraction, timeout racing parse success, and WebView start-vs-cleanup ordering.
5. **Subtitle/PCM/HLS/ISO:** PlayerEngine's defaults intentionally expose unsupported behavior for optional capabilities, while concrete engine/PlayerManager call sites require full subtitle selection, content, transcript, bitmap/text, offsets, secondary subtitle and PCM services. Do not convert required paths to defaults/no-ops. HLS timeline and ISO navigation remain engine-level work; no compatible drop-in implementation has been established.

### Next execution gate
- First retrieve the exact compiler diagnostics for Run #46 through a log-capable route, then group errors by missing artifact/package versus missing app-owned contract.
- In parallel, prepare deterministic unit tests at the existing Source/ParseJob boundaries without introducing a second resolver or retry loop.
- Only after API provenance and bridge ABI are concrete should production source or native packaging be changed. Keep PR #1 Draft, do not merge, do not touch `fongmi`, and do not claim an APK until an artifact is uploaded and inspected.


### Run #46 compiler-log extraction (job 150945176236)
- Retrieved and parsed the full 4,071-line GitHub Actions job log. Javac reports **301 compiler error lines**; the primary failure is not dependency resolution for the four standard Media3 modules (the diagnostic gate for those passed), but missing app-private/custom API classes and separate integration artifacts.
- The distinct missing symbol set includes: `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `PlayerTransferState.PlaybackSettings`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `TrackSelectionRestorer`, `HlsPlaybackTimeline`, `SubtitleTrackInfo` / `LiveOutput`, `AudioClipReader`, `TimeshiftTimeline`, `MatroskaSubtitleFileReader`, `CueIndex`, `FfmpegMotionInterpolationController`, `VideoTransform`, `TrackSelectionUtil`, MPV bridge types `MpvPlayer`, `VideoOutputOption`, `AudioPassthroughChange`, plus `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer` and `Pcm16MonoConverter`.
- Missing package groups include `androidx.media3.decoder.ffmpeg`, `androidx.media3.exoplayer.iso`, `androidx.media3.exoplayer.text.SubtitleTrackInfo`, `androidx.media3.mpvplayer`, and PCM capture packages. Errors span PlayerManager, PlayerEngine, TimeshiftPlayback, ExoCommand, MpvScriptSession, audio translation and subtitle loading/cache code.
- The log also contains a non-fatal javac warning that `javax.annotation.meta.When` is absent (`unknown enum constant When.MAYBE`). It is not the build-stopping error; do not mistake it for the primary blocker.
- This diagnostic confirms two separate recovery fronts: (a) private Media3/FongMi feature contracts (subtitle, PCM, HLS/ISO, decoder and track APIs); (b) the missing MPV bridge and FFmpeg renderer artifacts. Adding only public Media3 modules or a generic annotation jar cannot resolve these groups.
- No APK artifact was uploaded. The correct next action is to source or implement each API behind its real behavior contract, then re-run compile; do not mass-generate placeholders.


### Public-source search cross-check after Run #46
- Repeated repository-wide symbol searches for `AudioPcmSource`, `AudioClipReader`, `SubtitleTrackInfo LiveOutput`, `HlsPlaybackTimeline`, `DiscMenuController` and `TimedPcmBuffer`.
- Results for the Android Media3/FongMi-specific types resolve to FongMi app call sites (for example PlayerManager, PlayerEngine, MpvPlayerEngine, ExoPlayerEngine and audio translation consumers), not a public implementation artifact. Unrelated projects contain similarly named types in other languages or domains; those are not compatible evidence.
- This reinforces that searching generic symbol names across GitHub is producing false positives rather than a usable dependency. Stop broad name-only searches; focus on recovering the exact upstream binary/source provenance or designing a tested LG-owned implementation from the actual consumers.


## 2026-12-13 upstream artifact provenance and five-track continuation

### Upstream dependency-source audit (pinned FongMi/TV commit e31a664b0fe55dcce2a60de711247c4599d6168d)
- Read `settings.gradle`, `gradle/libs.versions.toml`, `app/build.gradle`, and `runtime/build.gradle`. Dependency repositories are Gradle Plugin Portal, Maven Central, Google, a local `flatDir` at `app/libs`, and JitPack. There is no private Maven repository or dependency coordinate for the two MPV/FFmpeg AARs in these files.
- `app/build.gradle` consumes local AARs through `implementation fileTree(dir: "libs", include: ["*.aar"])`. The pinned commit's `app/libs` directory contains only `hook-release.aar` and `tvbus-release.aar`; neither `lib-mpvplayer-release.aar` nor `lib-decoder-ffmpeg-release.aar` is tracked there.
- `runtime/build.gradle` confirms the MPV runtime payload is sourced from `app/libs/lib-mpvplayer-release.aar`, and the MPV runtime's FFmpeg payload from `app/libs/lib-decoder-ffmpeg-release.aar`. The runtime packaging is a separate APK module with compatibility ID `mpv-jni-ffmpeg-shared-v1` and library `libplayer.so`; this is not equivalent to putting an arbitrary MPV AAR in the app.
- The FongMi/Release repository's default branch is `fongmi`. Its latest 5.9.3 GitHub Release currently lists four host APK assets (Leanback/Mobile × arm64/arm32), not the MPV or FFmpeg AARs or a `module/catalog.json` asset. Thus this public Release listing does not establish the missing AAR download provenance. Keep runtime catalog provenance unresolved until its actual hosting/build source is identified.
- The MPV Java consumer is at `app/src/main/java/com/fongmi/android/tv/player/mpv/MpvPlayerEngine.java` (not under the `engine` subpackage). It directly requires `androidx.media3.mpvplayer.MpvPlayer`, `MpvPlayerConfig`, `MpvDecoderMode`, `MpvEdl`, `MpvSubtitleOptions`, PCM capture, subtitle transcript/live output, disc menu control, video output control, and audio passthrough. `MpvUtil` also configures the custom DataSourceFactory, subtitle loader, Android options, motion interpolation and runtime loader. This is a substantial JNI/Media3 bridge contract, not a single class dependency.

### Alternative AAR discovery — reference only, not adopted
- A GitHub tree search found `kukuqi666/TVboxOSC` commit `793e60e6b4f1fb607f728909e8c410eccfdeb736` tracking both `engine/core/libs/lib-mpvplayer-release.aar` and `lib-decoder-ffmpeg-release.aar`, alongside the associated runtime module and validation scripts. This is a concrete artifact-bearing reference, unlike the FongMi/TV source checkout.
- The same repository contains `app/src/main/assets/licenses/core-engine-gpl-3.0.txt`; its top-level LICENSE is AGPL-3.0. Its README says its MPV module and native validation were added in the 2026-11-20 release. The presence of binary AARs alone does not prove that they are byte-identical to FongMi's expected artifacts, ABI-compatible with LG, reproducibly built from an identified source revision, or safe to redistribute under LG's intended license/distribution model.
- Decision: do not copy or wire those AARs into LG. Use the repository only as a technical reference for its AAR packaging, hashes, runtime staging, and ELF validation approach after a license review. Obtain the exact bridge source/build provenance and validate both ABIs before considering any artifact.

### Updated five-track execution notes
1. **Media3/private APIs:** the pinned upstream PlayerEngine and MpvPlayerEngine confirm the missing APIs are actively consumed: DecoderMode and DolbyVisionOutputPolicy, DiscMenuController, SubtitleContent/Offsets/SelectionState, SubtitleTrackInfo.LiveOutput, PCM capture, and MPV bridge types. Continue mapping each public consumer method to its actual engine behavior. No empty compatibility stubs.
2. **MPV/JNI runtime:** upstream confirms local AAR inputs and a separately installed runtime contract. TVboxOSC offers a candidate architecture reference only; no AAR is adopted. Next gate is exact source revision, license, ABI, SONAME/DT_NEEDED, libc++ ownership, and runtime compatibility-ID verification.
3. **FFmpeg/native:** the AAR-bearing reference contains a unified-FFmpeg validation design that checks split-library rejection and dependency linkage. LG's synthetic ELF tests remain test-fixture evidence only. Do not claim real native validation until the actual two AARs are available and inspected for both ABIs, including 16-KiB load alignment.
4. **Multi-source/cancellation:** re-read LG Source and ParseJob. Source increments PlaybackGeneration at each playback start and checks it before publishing; stop/prepare invalidates the generation and stops extractors. ParseJob has a one-shot terminal gate, tracked OkHttp calls, timeout, executor shutdown and main-thread WebView cleanup. Existing tests cover primitives, not the Android orchestration. Add deterministic boundary tests only after extracting a small pure-Java seam; avoid testing Android WebView behavior with a misleading fake.
5. **Subtitle/PCM/HLS/ISO/APK:** upstream MpvPlayerEngine confirms real transcript, text/bitmap output, secondary subtitle selection, subtitle offsets, external/translated subtitle insertion, and PCM capture are part of the MPV integration. Preserve these as required contracts. HLS timeline/ISO navigation remain separately unproven. APK status is unchanged: no LG APK has been built or uploaded.

### Immediate next actions
- Trace the runtime catalog generation/hosting path and module APK publication in the FongMi release tooling; the current public Release asset list is insufficient.
- Inspect TVboxOSC's native build/verification scripts and recorded artifact hashes only to understand reproducibility and binary boundaries; do not import its binaries.
- Build a method-level contract table for MpvPlayerEngine and PlayerEngine consumers, separating public Media3 replacement candidates from custom JNI behavior.
- Continue concurrency work with a small testable Java seam for stale-result publication and terminal parse completion; keep current source implementation unchanged until a failing race is reproduced.
- Keep PR #1 Draft, preserve the `fongmi` branch, and do not report APK completion without a successful build artifact and inspection.


### Runtime module publication path — resolved from upstream source
- Followed `RuntimeInstaller`, `RuntimeModule`, and `scripts/runtime_catalog.py`. The app reads the runtime catalog URL from manifest metadata; the pinned upstream default catalog base in the publisher is `https://github.com/FongMi/Release/releases/download/module`. The 5.9.3 host-app release is a separate release and is not expected to list runtime module APKs.
- The catalog publisher consumes finalized APK pairs from `Release/apk`, validates module identity/compatibility ID/version, verifies both ABIs, extracts APK metadata and SHA-256, and publishes versioned APKs plus `catalog.json`. MPV metadata must use compatibility ID `mpv-jni-ffmpeg-shared-v1`, package `com.fongmi.runtime.mpv`, both ABI artifacts, and a host-library digest map containing exactly `libc++_shared.so`.
- Runtime installation checks package name, compatibility ID, version, ABI/minSdk, file size and SHA-256 before installation; the runtime loader separately validates metadata, host library digest and payload structure. This is a strong integrity boundary and must remain intact in LG.
- This resolves the earlier apparent mismatch: the four assets in Release tag 5.9.3 are host application APKs; MPV runtime APKs are published under the separate `module` release tag. It does **not** resolve the missing source AAR provenance or supply the host compile-time Media3/JNI bridge.

### TVboxOSC AAR-bearing reference compatibility check
- Its `prepare_optional_runtimes.py` records SHA-256 for both AAR inputs, but its MPV payload builder extracts only `libmpv.so` and `libplayer.so` from arm64-v8a, writes a different provenance manifest, and explicitly expects C++ plus split FFmpeg libraries from the host.
- Its MPV runtime Gradle config sets `abiFilters 'arm64-v8a'` only. Its manifest/provenance contract is therefore not the same as FongMi's dual-ABI module catalog contract or LG's current native verifier (which expects unified `libffmpeg.so` linkage and checks both supported ABIs). The binary AARs in that repository are not drop-in compatible even before license/provenance review.
- Decision strengthened: keep TVboxOSC as a reference for pinning inputs and reproducible staging only. Do not copy either AAR, do not transplant its runtime APK, and do not use its arm64-only native result for LG.

### MPV method-level contract map (from upstream consumers)
- **Player/lifecycle:** construct configured MpvPlayer, expose Player and DiscMenuController, prepare/set/stop/release, audio channel count, player listeners, and playback log/error behavior.
- **Native output/config:** decoder mode mapping (AUTO/HARDWARE/FFMPEG), Dolby Vision output policy, audio passthrough changes, GPU Next/Vulkan output toggles, motion interpolation FPS, and rebuild decisions.
- **Media/data source:** custom DataSourceFactory with headers/auth, progressive ISO cache, concatenated URL to MPV EDL conversion, end-trim/original duration, and disc data-source factory.
- **Subtitle:** primary/secondary selection and auto-selection, text and bitmap observers with cancellation handles, SubtitleContent/transcript retrieval/retry, external subtitle URI, subtitle offsets/style/visibility, subtitle addition and translated subtitle insertion.
- **PCM/audio translation:** BufferedPlaybackPcmCapture backed by MPV's PlaybackPcmCapture, status/error mapping, audio-output change notification, and live translation socket integration.
- **Scripts/effects:** script session lifecycle and status/bindings, player effects, video/audio effect application, and logging listeners.
- These are actual behavior categories consumed by MpvPlayerEngine/MpvUtil, not speculative desired features. Any LG-owned bridge must provide a documented implementation and tests for the categories it claims to support; unsupported items must be surfaced as explicit capability limits rather than no-op methods.


### Upstream maintainer confirmation — private AAR/API source is not published
- Rechecked FongMi/TV issue #817 directly. The issue asks for the exact MPV/FFmpeg AARs or source branch/build instructions; the repository owner replied on 2026-12-04: `沒有開源哦 請參考其他 fork 倉庫` (not open-sourced; refer to other forks). Issue: https://github.com/FongMi/TV/issues/817#issuecomment-7403543410.
- This is an explicit upstream boundary, not merely a failed search. Stop looking for a public official AAR/source branch in FongMi/media or the FongMi/TV repository. The viable paths are: (a) choose a license-reviewed fork with complete matching source and adapt it to LG's contracts; or (b) build an LG-owned Media3/JNI layer from public sources while preserving LG-required behavior. A random fork's AAR is not equivalent to the private upstream build.
- The runtime catalog path is now explained: `scripts/runtime_catalog.py` publishes module APKs to the separate `module` release, and `RuntimeInstaller` validates package/compatibility ID/version/ABI/size/SHA-256 before install. This catalog path is distinct from the missing source AAR path.
- TVboxOSC's tracked AAR pair remains non-drop-in: its MPV runtime is arm64-only and its packer expects host-provided split FFmpeg/C++ libraries, while LG's current verifier and FongMi module catalog expect a different unified-FFmpeg and host-library digest contract. No binary was downloaded, copied, or added to LG.

### Current action boundary
- Docs-only research updates on `repair/rtmp-classpath-fix`; latest commit `78a9a5e10e9ea71ef07ce8027a5f5a9d2e35b76d` followed by this checkpoint update. GitHub reports no workflow run for the docs-only commit, consistent with Markdown path filtering.
- PR #1 remains Open/Draft/unmerged. Do not merge, do not touch `fongmi`, and do not claim an APK. Production code remains unchanged in this pass because the available MPV binary reference is incompatible and upstream explicitly does not publish the private source.


## 2026-12-13 five-track implementation checkpoint (ELF guard + consumer contracts)

### Track 1 — Media3/API ownership clarified from LG call sites
- Re-read the current `PlayerEngine`, `ExoPlayerEngine`, `ExoPlayerSession`, `ExoSubtitleController`, `MpvPlayerEngine`, and `PlayerManager` consumers. The shared contract spans both engines: decoder-mode settings, disc menu state/controller, Dolby Vision policy, subtitle offsets/selection/content, subtitle track metadata/live output, and track-selection restoration.
- Exo-only extensions are a distinct dependency boundary: `DecoderManager`, `FfmpegMotionInterpolationController`, `IsoDiscPreparation`, `IsoNavigationPlayerController`, `EndTrimMediaSource`, `SubtitleTranscriptSession`, and libass subtitle rendering. They cannot be satisfied by a MPV AAR alone.
- Do not recreate classes in `androidx.media3.*` while retaining binaries compiled against the private package signatures. A future LG-owned migration must move ownership deliberately and adapt both engines; current production sources were not mass-renamed in this checkpoint.

### Track 2 — MPV/JNI boundary confirmed
- `MpvUtil.buildPlayer()` constructs `MpvPlayer` with a custom DataSourceFactory, Android/video options, TLS CA asset, subtitle loader, track-selection parameters, and runtime loading delegated through LG's existing `RuntimeModule.MPV` flow.
- `MpvPlayerEngine` additionally expects the bridge to implement subtitle transcript/content retry, primary/secondary subtitle state and live output, PCM capture, decoder mode, audio passthrough, Dolby Vision policy, GPU Next/Vulkan output changes, motion interpolation, disc menu, EDL and end-trim behavior, player scripts/effects, and audio-output callbacks.
- WebHomeTV's MIT-noticed JNI subdirectory is only a low-level JNI reference; its app player depends on a large app service graph and loads split FFmpeg libraries from app assets. It cannot be copied wholesale or loaded through LG's RuntimeModule without a dedicated adapter. No WebHomeTV/TVboxOSC binary or source file was imported.

### Track 3 — Native verifier hardening implemented
- Updated `buildSrc/.../MpvNativeLibraries.groovy`: `readDynamic()` now rejects a second `DT_SONAME` tag rather than silently accepting the last value. A malformed or ambiguous ELF SONAME can no longer pass the filename/SONAME match check.
- Added `rejectsDuplicateSonameEntries` to `MpvNativeLibrariesTest.groovy` using the existing ARM64 synthetic ELF fixture. This supplements the existing ELF32/ELF64 SONAME, DT_NEEDED, 16-KiB PT_LOAD alignment, path-based dependency, and split-FFmpeg tests.
- Commits: parser `876a16f05a4f402d09656c6e4c1ffd5cb49e81b9`; regression test `8ed54b97d4598188b594e467565a4f12db913581`.
- Evidence limit: these tests validate the parser and fixture behavior only. No real MPV/FFmpeg AAR is available, so no real binary's SONAME, DT_NEEDED, ABI or 16-KiB alignment has been certified.

### Track 4 — Source/Parse cancellation behavior rechecked
- `Source.fetch()` creates a generation token before resolving/fetching, validates resolved episodes and proxy routing, and rejects publication if a newer playback generation or interruption supersedes it. `prepareVodPlayback()` and `stop()` invalidate the token and stop/cancel extractors; active-operation accounting gates delayed extractor exit.
- `ParseJob` has a one-shot `ParseCompletionGate`, a scheduled timeout, tracked OkHttp calls, cancellation of both executor pools, and main-thread WebView creation/cleanup. WebView additions and cleanup are serialized through `App.post`; late callbacks are blocked by the completion gate.
- Existing pure-Java tests already cover monotonic supersession, stop invalidation, one-shot completion, cancellation-before-late-success, and success-vs-timeout race. No new Android orchestration test was added because these paths depend on Android/WebView and a fake would not prove main-thread lifecycle behavior. The next safe test seam should isolate only generation-bound result publication or a small injected WebView scheduler, with a reproducible failing interleaving first.

### Track 5 — Subtitle/audio/HLS/ISO contracts clarified
- Exo subtitles are not just a text parser: `ExoPlayerSession` owns `SubtitleTranscriptSession`, `LibassPlaybackSession`, `LibassSubtitleController`, secondary-text selection/output, and `SubtitleFileContent` loading. `ExoPlayerEngine` exposes track info/live output, text/bitmap observers, external subtitle lookup, sideloaded subtitles and translated subtitle insertion. Preserve transcript and bitmap paths.
- Live audio translation uses `AudioPcmSource`/stream and `PlaybackPcmCapture` status semantics (AVAILABLE, PENDING, PASSTHROUGH, TUNNELING, NATIVE_CAPTURE_UNAVAILABLE, UNSUPPORTED_OUTPUT); both Exo and MPV wrap engine-specific capture providers. A generic audio player interface is not sufficient without timestamped PCM, stream lifecycle and output-state behavior.
- Prefetched audio translation specifically uses `AudioClipReader`, `HlsPlaybackTimeline.canRead()`, and Matroska `CueIndex`; it rejects live/non-seekable/concatenated cases and MPV external-audio tracks. `TimeshiftPlayback` separately depends on `TimeshiftTimeline` and asynchronous seek resolution. HLS, Matroska cue indexing, timeshift, and ISO disc navigation are distinct timeline/source contracts, not interchangeable placeholders.
- ISO playback is explicitly routed through `IsoDiscPreparation` and `IsoNavigationPlayerController`; preload/end-trim behavior changes when ISO navigation is active. A feature-preserving compatibility plan must separately validate ISO preparation/navigation, HLS prefetch timeline, Matroska cue index and timeshift.

### CI state for this checkpoint
- Android workflow Run #48, ID `49094370571`, started for code/test commit `8ed54b97d4598188b594e467565a4f12db913581`; it was observed in progress during this checkpoint. BuildSrc unit tests and app compilation have not yet been confirmed by this run.
- The preceding code commit `d29c65e6ea429a8762154fa05750b76f83c52cee` corresponds to Run #44 and failed at app compilation. Documentation-only commits remain excluded by `paths-ignore: '**/*.md'`.
- PR #1 remains Open/Draft/unmerged. `fongmi` remains untouched. No APK artifact is confirmed.


## 2026-12-13 five-track checkpoint — Run #59 and compile dependency boundary

### CI Run #59
- Run #59: https://github.com/luo1762531/LG-TV-Player/actions/runs/49105973189
- Head: `bc36f6f024ba0cf653f344112d9b692d36159686` (`test: correct ARM32 PT_DYNAMIC offset fixture`).
- BuildSrc unit tests: passed. Playback/parse cancellation gate tests: passed. MPV integration input diagnostics: passed. Media3 compile-classpath diagnostics: passed.
- `:app:assembleLeanbackDebug` still fails in `compileLeanbackDebugJavaWithJavac`; javac reaches its 100-error limit. APK upload is skipped and the run has no artifacts.
- The ARM32 test fixture correction moved the changed field to the second program-header's `p_offset`; this fixed the fixture setup. It does not provide real AAR/ELF validation.
- The failure remains source/API absence, not Gradle dependency resolution: missing symbols include `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`/`DiscMenuState`, `PlaybackSettings`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `TrackSelectionRestorer`, `SubtitleTrackInfo`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`, `HlsPlaybackTimeline`, `CueIndex`, `AudioClipReader`, `TimeshiftTimeline`, ISO classes, and the `androidx.media3.mpvplayer` bridge.
- The diagnostic steps passing means the configured public Media3 classpath is resolved; it does not mean it contains these private FongMi contracts.

### Cross-engine contract split (verified at LG call sites)
- **Shared engine-facing API:** `PlayerEngine` exposes decoder mode, disc menu controller, subtitle selection/content/offsets, subtitle track metadata/live output, subtitle text/bitmap observers, translated subtitle insertion, audio channel count and output-change callbacks. Both `ExoPlayerEngine` and `MpvPlayerEngine` implement this interface.
- **Exo implementation:** `ExoPlayerSession` and `ExoSubtitleController` provide libass session/view binding, transcript session, secondary subtitle behavior, PCM capture processor, ISO navigation and preload/end-trim integration. Restoring MPV classes alone cannot make Exo compile.
- **MPV implementation:** `MpvPlayerEngine` additionally calls bridge-specific methods for PCM capture, audio passthrough, Dolby Vision policy, GPU Next/Vulkan output, motion interpolation, disc data-source factory, EDL, end trim, subtitle content loader/retry, secondary subtitle control, live text/bitmap output and scripts.
- **Subtitle-file loader:** LG's `SubtitleFileContent` implements `MpvSubtitleContentLoader` but delegates actual loading to `DefaultSubtitleContentLoader`; both types are absent from the compile classpath. This is a concrete shared loader contract, not an optional MPV-only helper.
- **Timeshift/HLS/audio clip:** `TimeshiftPlayback` consumes `TimeshiftTimeline`; prefetched audio translation consumes HLS timeline, Matroska cue index and `AudioClipReader`. These need independent behavioral contracts and tests, not aliases to a generic Media3 Timeline.
- **Implementation decision:** Do not add package-shadow classes under `androidx.media3.*` just to clear javac. The safer migration is an LG-owned namespace for app-level contracts, then adapt Exo and MPV consumers in separate reviewed changes. For Media3-internal extension points (ISO/HLS/Matroska/Transformer), use a source-pinned, license-reviewed fork or explicit upstream patches with reproducible artifacts. Keep feature behavior and tests before removing old symbols.

### Current five-track status
1. Media3: classpath resolution is healthy; private API/source implementation is still the primary compile blocker.
2. MPV: Java bridge AAR/classes and matching runtime/native inputs remain absent; no drop-in substitute established.
3. ELF/FFmpeg: synthetic ELF32/ELF64 parser tests pass in Run #59; real AAR verification remains unperformed.
4. Multi-source: Source generation/cancellation and ParseJob completion/timeout/call/WebView cleanup tests pass; no new production race demonstrated in this run.
5. Subtitle/audio/APK: required subtitle, PCM, HLS, Matroska and ISO contracts remain absent; APK not generated.

- PR #1 remains Open/Draft/unmerged; branch remains `repair/rtmp-classpath-fix`. Do not merge and do not modify the original `fongmi` branch.


## 2026-12-13 five-track checkpoint — JetStream source candidate audit

### Immutable candidate and licensing
- Candidate: `wobuhui666/TV`, JetStream, source commit `0a77300ad13568b26170f54bb87f334a42871dd9` (2026-12-12); current default branch is `ui/apple-tv-redesign`.
- Repository root license is GPL-3.0, matching this repository's GPL-3.0 project license. This does not blanket-license bundled third-party code: retain each component's own notice and verify every imported file/dependency separately.
- Its Media3 fork is `wobuhui666/media` commit `342f6590e02ac390e0bd6b4488b8a1bff55747c1`, Apache-2.0. This commit is a public source checkout based on FongMi/media commit `3c2cbe8ac742c2fe15eff52f03eeb3b1b648848d`; it is not the unpublished official FongMi MPV/FFmpeg AAR source.
- JetStream documents JDK 21, Android SDK 37 and NDK r29. Its source tree contains pinned build instructions and tests; a documented release verification records four APKs and two OTA manifests, with explicit limits that the reported ARM node was redroid rather than physical Samsung hardware.

### Why it is a closer technical candidate than WebHomeTV
- Product/source lineage is FongMi/TV 5.8.7 + CatVod; it has TV and mobile variants, two playback engines, source parsing, live timeshift, dual subtitles, MPV and Exo-specific audio/subtitle work.
- Unlike LG's current missing `androidx.media3.mpvplayer` binary bridge, JetStream app code owns `com.fongmi.android.tv.player.mpv.MpvPlayer`: it extends Media3 `SimpleBasePlayer`, implements `MPVLib.EventObserver`/`LogObserver`, and talks to `is.xyz.mpv.MPVLib` directly. Its `MpvPlayerEngine` wraps this app-owned player and does not import the private `androidx.media3.mpvplayer.MpvPlayer` type. This is a viable architectural route to eliminate LG's dependency on the missing FongMi MPV Java bridge, but the ~92 KB player source is deeply coupled to JetStream app classes and must be ported in small, reviewed units.
- The JetStream tree tracks `app/libs/mpv-android-lib-v0.0.3.aar` (68,381,344 bytes), `third_party/mpv/mpv-android-ffmpeg9-native.zip` (40,498,854 bytes), and `third_party/mpv/mpv-android-ffmpeg9-bridge.zip` (34,314 bytes). Its `mpv/build.gradle` assembles the classes/assets and native libraries into a local Gradle module. The native README pins MPV `cca559b41ceb0bb7731cf6ef2e1f33276cd30c42`, FFmpeg `04482c8d13ac27b2a9fe93f5d388929eef8af5f4`, JNI bridge source `5d658fe77b607db7f6e4141770fe7861c888b1e0` (MIT notice), NDK r29, and both `arm64-v8a` and `armeabi-v7a`. These are strong provenance leads, not yet imported or independently revalidated by LG.
- Important distinction: JetStream's Media3 fork also contains a `libraries/mpvplayer` implementation and an FFmpeg decoder module, but JetStream's current app player uses its own `app/.../player/mpv/MpvPlayer.java` path. Do not mix those two MPV implementations or their binary/load contracts.

### What JetStream can replace or inform
- **Engine boundary:** its small app-owned `PlayerEngine` interface uses simple hard/soft decode values and public Media3 `Player` APIs. Its Exo and MPV implementations avoid LG's current broad private `DecoderMode`, disc-menu, subtitle-state and MPV bridge surface. This is a migration design reference, not proof that every LG setting can be preserved.
- **Subtitle:** `AdvancedSubtitleController` is an app-owned path for dual text tracks, libass ASS rendering, Matroska font extraction and DVB handling, with Android tests. It is a useful alternative to relying on unavailable `SubtitleTrackInfo` and private secondary-track hooks. It does not establish LG's complete transcript-track, retryable `SubtitleContent`, bitmap live-output and all selection-restoration contracts.
- **Audio/AI subtitles:** JetStream uses `PcmTapAudioProcessor` after Exo audio processing, `AiAudioOutputProvider` for the actual AudioTrack presentation clock, and `SherpaSubtitleController` for queued PCM/VAD/ASR. This is a concrete app-owned Exo PCM path. Its documented AI subtitle path is Exo-specific; it is not a replacement for LG's dual-engine `AudioPcmSource`/`PlaybackPcmCapture` status semantics or MPV PCM capture.
- **Timeshift:** `TimeshiftPlayback`, `TimeshiftWindow`, `TimeshiftRequest` and `TimeshiftSourceValidator` implement a moving window and cancellable provider resolution in app code, with unit/instrumentation coverage. This is a useful design/test reference for LG's missing `TimeshiftTimeline`, but the LG current `TimeshiftPlayback` call sites and seek semantics must be compared before porting.
- **Preload:** `NextMediaPreload` uses public Media3 `DefaultPreloadManager`, with explicit ownership, cancellation, budget leases and integration tests. It can inform LG's preload boundary without requiring a custom HLS timeline.

### Remaining feature gaps — do not wholesale replace LG
- A source-tree scan of the pinned `wobuhui666/media` commit found `DolbyVisionOutputPolicy`, `MediaChapter`, `MediaEdition`, danmaku and MPV modules, but did not find LG's private `DiscMenuController`/`DiscMenuState`, `SubtitleContent`/`SubtitleOffsets`/`SubtitleSelectionState`, `TrackSelectionRestorer`, `SubtitleTrackInfo`, `AudioPcmSource`/`PlaybackPcmCapture`/`TimedPcmBuffer`/`Pcm16MonoConverter`, `HlsPlaybackTimeline`, `CueIndex`, `AudioClipReader`, `TimeshiftTimeline`, `VideoTransform` or `FfmpegMotionInterpolationController`.
- JetStream does not supply LG's ISO disc preparation/navigation stack, Matroska cue-indexed prefetched audio translation, transcript-session behavior, or equivalent end-trim/MPV disc-data-source contracts as a feature-preserving drop-in. Its own README distinguishes its supported Exo PCM AI subtitles from MPV's normal subtitle playback.
- The fork does include `DolbyVisionOutputPolicy`, but that alone does not restore LG's missing playback settings, decoder manager, ISO, HLS timeline, subtitle and PCM interfaces. A public Media3 source fork cannot be treated as the missing official private API bundle.

### Adoption decision and next work
1. Keep the existing LG branch and pinned dependencies intact while building a file-level comparison against JetStream commit `0a77300...`.
2. Prioritize a small proof-of-concept port of the self-owned MPV engine boundary and runtime provenance, first proving both ABIs and native load order in an isolated branch/workflow. Do not copy the 92 KB player as a single file and do not overwrite LG's RuntimeModule.
3. Separately map JetStream's app-owned Exo subtitle/audio path to LG's transcript, secondary subtitle, bitmap and live PCM requirements. Preserve LG-only capabilities with explicit implementations or report a real capability gap; do not silently downgrade.
4. Use JetStream's timeshift/preload tests as behavioral references, not as direct class substitutions.
5. Review GPL-3.0 source attribution, Apache-2.0 Media3 notices, MIT bridge notice, MPV/FFmpeg/libplacebo/libass licenses and binary/source checksums before any source or artifact import.

No JetStream source or binary has been copied into LG in this checkpoint. The current LG branch remains independent; no APK is claimed.


### Build/runtime integration comparison (LG vs JetStream)
- LG `settings.gradle` currently resolves FongMi-patched Media3 artifacts from WebHomeTV's immutable `third_party/maven` URL at `0eedf2f806dd569c95c82269945bb8ce30a5d495`; LG's app pins Media3 `1.11.0`. Its Android workflow diagnostics prove those published public modules resolve, but not the private LG/FongMi app contracts.
- JetStream instead optionally uses `MEDIA3_SOURCE_DIR` as a Gradle composite build, pinned by its build guide to `wobuhui666/media` commit `342f6590e02ac390e0bd6b4488b8a1bff55747c1`; `settings.gradle` substitutes standard Media3 modules with source projects and runs its patch/runtime synchronization scripts before including the composite. This is a reproducible source-build pattern, not a Maven URL swap.
- JetStream's app includes a separate `:mpv` Gradle module. It assembles `classes.jar`/assets from `mpv-android-lib-v0.0.3.aar` plus both-ABI FFmpeg9 native and rebuilt bridge archives. Its APK packages this module's JNI payload in the app. LG currently uses a separately installed MPV Runtime APK, `RuntimeModule` compatibility ID, and host `libc++_shared.so` digest verification. Therefore JetStream's `:mpv` module cannot be plugged into LG's existing RuntimeModule unchanged; either preserve the current external runtime contract with a newly built matching payload, or design and validate an explicit packaging migration.
- Decision: JetStream is now the leading *source/architecture candidate* for a controlled MPV bridge prototype and selected Exo subtitle/PCM components. It is not the leading candidate for wholesale Media3 API recovery, and it does not prove LG's ISO, transcript, MPV PCM-capture, HLS prefetch or Matroska cue-index features are preserved.


## 2026-12-13 five-track checkpoint — JetStream port boundary and test plan

### 1. Player API migration: exact architectural difference
- LG's `PlayerEngine` currently exposes a broad shared contract: decoder modes, disc-menu controller, subtitle selection/content/offsets, live subtitle text/bitmap observers, retryable external subtitle content, translated subtitle insertion, PCM translation status and preload behavior. Both `ExoPlayerEngine` and `MpvPlayerEngine` implement it.
- JetStream's `PlayerEngine` is intentionally much smaller: SOFT/HARD decode, Player, release/rebuild, start, preload, subtitle style/add, secondary text track, live/VOD and error handling. Its MPV implementation is self-owned and its Exo implementation carries subtitle/AI PCM features separately.
- This confirms that copying JetStream's `PlayerEngine` interface into LG would silently discard LG-only behavior. Migration must split the current shared interface into (a) required playback lifecycle, (b) optional engine capabilities with explicit capability reporting, and (c) LG-owned subtitle/audio/disc contracts. Do not make optional methods default no-ops where LG UI currently relies on them.
- LG's current MPV adapter invokes the external bridge for MPV EDL, decoder mode, PCM capture, motion interpolation, Dolby Vision, passthrough, GPU Next/Vulkan, disc data-source factory, subtitle content/retry/secondary selection/live output, end trim, and scripts. JetStream's self-owned `MpvPlayer` directly uses `is.xyz.mpv.MPVLib` and Media3 `SimpleBasePlayer`; its `MpvPlayerEngine` is a thin adapter. The Java API shape is different, so this is an architectural port, not a drop-in class rename.
- A safe prototype should first implement a LG-owned `MpvBackend` interface for lifecycle, media load, seek, tracks, surface, error and release, then bind one small vertical slice end-to-end. Add capabilities for disc/EDL, secondary subtitles, PCM capture and output settings only when each has real behavior and tests. Keep the existing Exo engine untouched during the MPV prototype.

### 2. MPV/native: binary provenance and ABI gates
- JetStream's `mpv/build.gradle` builds its module from `app/libs/mpv-android-lib-v0.0.3.aar`, `third_party/mpv/mpv-android-ffmpeg9-native.zip` and a separately rebuilt FFmpeg-9 JNI bridge archive; the stock bridge is excluded. This avoids mixing an FFmpeg-8 JNI bridge with FFmpeg-9 libraries.
- Its native README records two ABI archives, SHA-256 values, MPV/FFmpeg source commits, NDK r29, and a bridge verifier that compares JNI exports and versioned media symbols. It explicitly says ELF checks complement device tests rather than replace them. This is stronger provenance than an unpinned AAR download, but the archive bytes have not yet been independently fetched/hashed/ELF-inspected by LG.
- Critical LG decision: JetStream packages its MPV libraries in the app module; LG's current RuntimeModule expects a separately installed runtime payload and host-shared FFmpeg/C++ digest. Do not feed JetStream's APK-layout archive into LG's runtime extractor. A proof must choose one contract and verify it end-to-end.
- Next gate before any binary import: obtain exact archive bytes and license notices; verify archive SHA-256, classes/API identity, both ABI ELF class/machine, SONAME, DT_NEEDED and symbol versions, JNI exports, 16 KiB PT_LOAD alignment where required, libc++ strategy, and actual load order. Then run a small Android smoke app on both ABIs. No such binary or device validation is claimed in this checkpoint.

### 3. PCM/AI subtitle: preserve the LG timing contract
- JetStream's `PcmTapAudioProcessor` accepts PCM16, averages interleaved channels into mono float samples and forwards sample rate to Sherpa. It is a concise Exo PCM tap, but its callback does not carry LG's explicit presentation timestamp/discontinuity contract.
- LG's realtime translation imports `Pcm16MonoConverter` and `TimedPcmBuffer`; its socket pipeline uses bounded send queue, playback clock tolerance, discontinuity detection, connect/drain/finish timeouts, retry and session state. Replacing it with a raw mono-float callback would lose timing/backpressure behavior and cannot serve MPV unless MPV has an equivalent PCM tap.
- Port candidate: reuse only the algorithmic pattern for an Exo-side PCM observer after confirming processor buffer ownership and real-time callback cost. Keep LG's timestamped mono conversion, queue bounds, clock synchronization and reconnect lifecycle. Add tests for channel count, partial frames, byte order, PTS jumps, queue overflow, output reconfiguration and stop-vs-callback before considering it complete.

### 4. Multi-source parsing: integration coverage gap, not a confirmed defect
- Current LG `ParseCompletionGateTest` covers one-winner completion, cancellation suppressing late completion and a simultaneous success/timeout race. `ParseJob` tracks OkHttp calls and WebViews, cancels executors/timeouts, and posts WebView cleanup to main; `ParseWebView` guards page callbacks with stopped/loadFailed/page-generation state.
- The current test tree has no direct `ParseJobTest` or `ParseWebViewTest`. The remaining risk is therefore at lifecycle seams, not evidence of a production race.
- Next tests should introduce narrow injectable seams (WebView factory/main-thread poster and a call registrar) and cover: cancellation before a queued WebView creation executes; timeout vs callback while a network call is being registered; child WebView creation after parent release; and duplicate callback after renderer failure. Preserve real Android WebView behavior in instrumentation tests; don't replace it with a fake-only claim.
- JetStream's timeshift tests cover provider URL validation, moving-window growth, epoch-to-relative mapping, clamping and explicit live-edge return. Use those as behavioral cases when comparing LG's own `TimeshiftTimeline`; do not substitute `TimeshiftWindow` until units, clock source and provider zero/live semantics match.

### 5. Subtitle/ISO and APK readiness
- JetStream's secondary subtitle path and Exo PCM AI path are useful references, but the pinned source still does not supply LG's full transcript session, retryable `SubtitleContent`, subtitle live bitmap/text metadata, ISO preparation/navigation, Matroska cue-indexed audio clips, or MPV PCM capture contract.
- Keep those as explicit capability requirements in the migration checklist. Any unsupported item must remain implemented in LG or be marked unavailable in the UI with an intentional product decision; it must not silently become a no-op.
- The latest completed LG CI remains Run #59 (`49105973189`): BuildSrc/diagnostic/cancellation gates passed, app Java compilation failed at the private API boundary, no APK artifact. The two latest commits in this checkpoint are documentation-only, and the repository has no new workflow run for them. PR #1 remains Draft/open/unmerged at `08013a23fb8da9f172fb64e2cb8b077ecc252500`.

### Next execution order
1. Build a method-by-method capability matrix for LG `MpvPlayerEngine` vs JetStream's self-owned `MpvPlayer`, including lifecycle, surface, tracks, subtitles, audio, disc and output controls.
2. Prototype one LG-owned MPV backend slice (native availability + create/load/stop/release) in an isolated branch without changing Exo or RuntimeModule.
3. In parallel, add deterministic ParseJob/ParseWebView integration seams and tests; only change production logic if a test demonstrates a real race.
4. Compare LG's actual timeshift/PCM contracts to JetStream tests and preserve the LG timing semantics.
5. Only after source/build proof, fetch and verify the real dual-ABI runtime artifacts; then enable APK packaging and run device playback tests.

No production source, binary, dependency version, runtime packaging rule or original FongMi branch was changed in this checkpoint.


## 2026-12-13 source-level execution checkpoint — MPV contract and parser race audit

### 1. LG MPV adapter versus pinned JetStream source: verified boundary
- Re-read LG `MpvPlayerEngine.java` at branch `repair/rtmp-classpath-fix` (blob `475718380ffe215a853dc436a1786fcf3a3cdd39`), JetStream `PlayerEngine.java` and `MpvPlayer.java` at immutable commit `0a77300ad13568b26170f54bb87f334a42871dd9`.
- LG's adapter is not a thin lifecycle wrapper. It currently wires: (a) `DiscMenuController` via the MPV player; (b) audio channel count and output-change notifications; (c) `BufferedPlaybackPcmCapture` into `AudioSubtitleTranslation`; (d) motion-interpolation listeners and scripts; (e) Dolby Vision output policy, audio passthrough, GPU Next and Vulkan settings; (f) subtitle content/transcript, retry, offsets, secondary selection, live text and bitmap observers; (g) external subtitle URI and translated subtitle insertion; (h) end-trim and original-duration semantics; (i) video decoder modes; (j) concatenated URL to MPV EDL conversion; and (k) disc data-source factory built from the PlaySpec headers/auth.
- JetStream's pinned `MpvPlayerEngine` exposes a different lifecycle contract: `rebuild()`, `setDecode()`, `start()`, live/VOD, secondary text track, audio effects, subtitle style/add, and error recovery. It constructs its own `com.fongmi.android.tv.player.mpv.MpvPlayer`, not LG's missing `androidx.media3.mpvplayer.MpvPlayer`.
- Exact-source probes of JetStream's 92,613-character `MpvPlayer.java` found no LG-equivalent symbols for `getPlaybackPcmCapture`, `DiscMenuController`, `getSubtitleSelectionState`, `getSubtitleContentForSelection`, `getSubtitleLiveOutput`, `observeBitmapSubtitleOutput`, `setDolbyVisionOutputPolicy`, `setAudioPassthroughEnabled`, `setEndTrimDurationMs`, or `MpvEdl`. It does have its own Media3 `SimpleBasePlayer` video-output handling and playback-spec reporting. This is evidence of API/behavior mismatch, not evidence that every corresponding feature is impossible to implement.
- Port decision: do not transplant JetStream's engine adapter. The first LG-owned backend vertical slice must be lifecycle + load/stop/release + surface ownership + error propagation, with a real native availability check. Keep PCM, disc/EDL, end-trim, advanced subtitles and output controls outside that first slice until their contracts and tests exist.

### 2. Multi-source parsing: race audit narrowed, not yet an integration pass
- Re-read LG `ParseJob.java`, `ParseWebView.java`, `ParseCompletionGate.java` and its unit tests from the current branch.
- The network-call registration order is protective: `Call` is inserted into the concurrent set before checking the completion gate. If stop wins before registration, the subsequent gate check prevents execution; if stop wins after registration, the tracked call is available for cancellation. This reduces the suspected register-vs-stop leak window.
- WebView creation and cleanup are posted to the main thread. `ParseJob.stop()` first cancels the gate, then posts cleanup; queued creation checks the same gate before constructing a WebView. Main-thread serialization means a creation already executing is followed by the queued cleanup. `ParseWebView` also guards children with stopped/loadFailed/callback state and releases children on parent stop.
- The existing gate tests prove only the atomic terminal-result gate, not Android WebView lifecycle. No deterministic seam test currently proves the four integration cases (queued create vs cancel, timeout vs network registration, child creation vs parent release, duplicate callback after renderer loss). No production race was demonstrated in this audit; do not change parser logic speculatively.

### 3. PCM / subtitle contract
- LG's MPV adapter explicitly wraps `player.getPlaybackPcmCapture()` with `BufferedPlaybackPcmCapture` and sends it into `AudioSubtitleTranslation`; output reconfiguration calls `audioTranslation.onOutputChanged()`. This confirms MPV PCM capture is a first-class LG requirement, not an Exo-only convenience.
- JetStream's pinned MPV player does not expose that PCM capture symbol. Its separate Exo `PcmTapAudioProcessor` remains a reference for Exo only; it cannot be treated as a replacement for the MPV capture source or LG's timestamped PCM buffer/session contract.
- Subtitle migration remains gated on retryable content, selection restore, offsets, secondary track, text/bitmap live output and transcript behavior. JetStream's public secondary subtitle feature is useful UX reference but does not prove those LG contracts are preserved.

### 4. Native runtime / FFmpeg
- This turn did not independently download the JetStream AAR/ZIP bytes. No archive hash, real ELF header, SONAME, DT_NEEDED, JNI export or 16 KiB segment alignment is newly verified. Existing synthetic ELF tests remain parser tests only.
- Keep LG's external Runtime APK and host `libc++_shared.so` digest contract unchanged until an end-to-end replacement has been built and tested for both ARM ABIs. JetStream's app-packaged native layout is not interchangeable.

### 5. APK / CI / repository status
- Current PR #1 was re-read from GitHub: Open, Draft, not merged; base `repair/media3-baseline`, head `repair/rtmp-classpath-fix`, head SHA `0be5df678bde0687a9dc8a49a9517b0ace5094fd`.
- No pull_request workflow run is associated with that docs-only head. No new APK or artifact exists from this checkpoint. The latest known executable build remains Run #59, where BuildSrc and diagnostics passed but Java compilation failed on missing private Media3/FongMi APIs; APK upload was skipped.
- This update is documentation-only. No production Java/Kotlin, Gradle dependency, native binary, Runtime packaging, or FongMi original branch was changed.

### Next implementation gates
1. Add a method/capability table to the MPV prototype itself and implement only the LG-owned lifecycle/load slice; do not import JetStream's adapter wholesale.
2. Introduce narrow injectable seams for ParseJob WebView creation/main-thread posting and network-call registration; add deterministic unit tests, then instrumentation coverage for actual Android WebView behavior.
3. Keep the PCM capture requirement explicit for both Exo and MPV; do not silently degrade AI subtitles when an engine lacks PCM capture.
4. Acquire exact pinned native archives and license notices before any binary import; run both-ABI ELF/JNI and device smoke checks.
5. Restore missing private Media3 APIs through a reviewed source-pinned fork or LG-owned contracts; only then rerun Leanback and Mobile APK builds.


## Run #63 and cancellation registry checkpoint — 2026-12-13 12:42 UTC

- Workflow run #63: https://github.com/luo1762531/LG-TV-Player/actions/runs/49110303788
- Head: `d3a7deafd181c33ee5eefdc46a051afe7f9019d0` on `repair/rtmp-classpath-fix`.
- BuildSrc tests passed; CatVod playback/parse cancellation tests passed; MPV integration-input diagnostics passed; Media3 compile-classpath diagnostics passed.
- `:app:assembleLeanbackDebug` still failed at `compileLeanbackDebugJavaWithJavac`, reaching javac's 100-error limit. APK upload was skipped; run artifacts list is empty.
- The failure is not repository resolution: the diagnostic step completed successfully, but the resolved compile classpath does not provide the app's private API surface. The first 100 errors again include `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `PlayerTransferState.PlaybackSettings`, subtitle contracts (`SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`), PCM contracts (`AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`), `HlsPlaybackTimeline`, ISO package types, `MpvPlayer` / `MpvPlayerConfig`, `FfmpegMotionInterpolationController`, `AudioClipReader`, `MatroskaSubtitleFileReader`, `CueIndex`, and `TimeshiftTimeline`.
- Do not interpret a successful dependency diagnostic as a successful API compile. Do not add empty stubs or package-shadow classes under `androidx.media3.*`.

### Parse cancellation registry implementation

- Added `catvod/src/main/java/com/github/catvod/utils/concurrent/CancellationRegistry.java` and `CancellationRegistryTest.java`.
- `ParseJob` now uses the registry to synchronize request registration against `cancelAll()`. Tests cover post-cancel registration, completed-call removal, and 200 register-vs-cancel races.
- Run #63 confirms BuildSrc and CatVod unit tests pass with this change. This verifies the registry abstraction and its integration at the unit-test level; it does not prove Android WebView creation/cleanup lifecycle correctness. Dedicated WebView factory/main-thread poster integration tests remain open.
- This is a concurrency contract hardening; no prior deterministic production failure was demonstrated.

### Next work after Run #63

1. Keep PR #1 Draft/open/unmerged and keep the original `fongmi` branch untouched.
2. Stop spending cycles on dependency URL changes: the pinned WebHTV Media3 source baseline resolves but does not include the LG private API contracts.
3. Trace each missing API to its actual call sites and binary/source provenance. Separate pure app-owned value/contracts from Media3 internal extension points; only move contracts into an LG-owned namespace where all consumers can be adapted without changing behavior.
4. Prioritize a real Exo compile path as well as MPV: restoring only MPV bridge classes cannot fix common PlayerManager/Exo compilation.
5. Continue MPV lifecycle design, native Runtime provenance/ABI verification, timestamped PCM and subtitle behavior, and parser WebView lifecycle tests independently. No APK is available until a subsequent full compile and packaging pass succeeds.

## Additional MPV/FFmpeg AAR candidate provenance — 2026-12-13

### Candidate A: kukuqi666/TVboxOSC

- Immutable commit inspected: `793e60e6b4f1fb607f728909e8c410eccfdeb736` (v3.1.2 sync metadata commit).
- Repository declares AGPL-3.0; this is not automatically interchangeable with LG's GPL-3.0 licensing. Do not copy its binaries or source into LG without a separate license/notice and compatibility review.
- Its tree actually contains:
  - `engine/core/libs/lib-mpvplayer-release.aar`: 14,669,818 bytes; Git blob `5747b13b68203afd59d9e8a5556d55f68a1a15b0`.
  - `engine/core/libs/lib-decoder-ffmpeg-release.aar`: 23,417,470 bytes; Git blob `d5ec37f244cc20e71aa53019c62c848620a162c8`.
- Its build pins a runtime ID from SHA-256 of both AAR byte streams, demonstrating paired-artifact identity is part of its build contract. The Git blob IDs above are not SHA-256 archive digests; LG has not independently downloaded or hashed these AAR bytes.
- Its app-owned MPV adapter is strongly simplified relative to LG. It exposes ordinary player lifecycle, audio channel count, manual secondary text subtitle selection, and a subtitle insertion helper. The source explicitly rejects interactive Blu-ray menu playback and offers main-title/chapters as fallback. It is therefore not a feature-preserving replacement for LG's `MpvPlayerEngine`.
- README release notes describe MPV secondary subtitles and Exo dual text/ASS bitmap subtitles, while interactive Blu-ray menu support remains pending. This does not establish LG's timestamped PCM capture, Dolby Vision policy, end-trim, disc menu or full subtitle transcript/live-output contracts.
- Verdict: useful as a paired AAR provenance lead and simplified adapter comparison, but not an import candidate until AGPL obligations, full AAR byte hashes, class/API surface, both ABI ELF metadata, JNI exports, 16 KiB alignment and runtime smoke tests are independently checked.

### Candidate B: ctowl2018/NewTV2

- Immutable commit inspected: `350d6301e18c5a695d6bcc134859635b60882e2c`; repository declares GPL-3.0, which is closer to LG's project license family than Candidate A but still requires file-level notices and provenance review.
- Its tree contains `app/libs/lib-mpvplayer-release.aar` (15,032,957 bytes; Git blob `eb094889a52517482669777fb88cdd5385bc462c`) and `app/libs/lib-decoder-ffmpeg-release.aar` (27,831,856 bytes; Git blob `a57af349ae9c39b1c2fd71b481e7d38efd61ce40`). These are different byte objects and sizes from Candidate A; do not assume interchangeability or common ABI/API.
- Its README explicitly says the project removes the second playback engine and dual subtitles, as well as live TV and mobile build support. The presence of AAR files in its tree does not prove those features are wired into the shipped app or suitable for LG.
- Verdict: a GPL-3.0 paired-binary lead only; its documented product direction deliberately removes capabilities LG wants to retain. No binaries have been imported or independently inspected.

### Five-track implications

1. **Media3 contracts:** the public `FongMi/media` release tree was checked recursively and contains no source paths for LG's private symbols such as `PlaybackPcmCapture`, `DecoderMode`, `SubtitleContent`, or `HlsPlaybackTimeline`. This reinforces that a public Media3 fork URL alone is insufficient; these contracts must be traced to the exact private/prebuilt artifacts or reconstructed from source with behavior tests.
2. **MPV:** Candidate A's adapter is a reference for a smaller lifecycle/secondary-subtitle implementation, not a drop-in LG engine. Preserve LG's disc/PCM/output/EDL requirements in the compatibility matrix.
3. **FFmpeg/native:** both candidates have paired MPV and FFmpeg AARs committed, but no real ELF/SONAME/DT_NEEDED/JNI/16 KiB verification has been performed. Git blob SHA-1 identifiers are provenance metadata, not archive SHA-256 validation.
4. **Multi-source:** no parser production changes were made in this candidate audit; CancellationRegistry tests remain green from Run #63, while Android WebView integration tests remain outstanding.
5. **Subtitles/APK:** Candidate A reports secondary MPV subtitles and Exo dual/ASS subtitle support but still lacks verified LG PCM capture; Candidate B explicitly trims dual subtitles and the second engine. Neither resolves the current LG Java compile blockers. No APK was produced.

No production code, dependency declaration, native library, binary asset, or original `fongmi` branch was changed in this candidate audit.

## Compile blocker call-site classification and 16 KiB gate — 2026-12-13

### Rechecked source call sites

The Run #63 compiler log was correlated with the actual app sources on `repair/rtmp-classpath-fix`:

- `PlayerManager.java` imports the missing common contracts together and consumes subtitle selection/content/offset APIs, decoder modes, disc-menu state, HLS timeline, ISO preparation, audio clip reading and the MPV player bridge. This is the shared orchestration layer, not an MPV-only failure.
- `engine/PlayerEngine.java` exposes decoder mode, disc-menu, subtitle selection/content/offset, subtitle track info, live output and bitmap/text observation across both engines. Any namespace migration must update this contract and both concrete engines together.
- `exo/ExoPlayerEngine.java` uses `BufferedPlaybackPcmCapture` around its Exo audio tap; owns the ISO navigation controller, ISO preparation and end-trim media source; obtains subtitle content/track info from the libass/transcript controllers; maps the Exo decoder mode; and exposes the FFmpeg motion interpolation controller.
- `mpv/MpvPlayerEngine.java` uses the paired MPV bridge for player configuration, PCM capture, Dolby Vision output policy, disc menu, subtitle selection/content/offset/live output, decoder-mode conversion and EDL. Replacing this bridge with a simplified fork adapter would lose required behaviors.
- `exo/ExoCommand.java` uses `VideoTransform`, `SubtitleOffsets` and `TrackSelectionUtil` for user-facing video scaling, subtitle delay and audio track selection. This is a plausible first narrow porting seam, but it still needs behavior tests for track override ordering, disabled/default selection and scale bounds.
- `subtitle/SubtitleFileContent.java` is not just a data holder: it implements the MPV-specific `MpvSubtitleContentLoader` boundary and delegates file loading to `DefaultSubtitleContentLoader`. An LG-owned content model can be separated from this loader SPI, but the actual URI/data-source, cancellation and format behavior must remain intact.
- `audio/RealtimeAudioTranslation.java` consumes `Pcm16MonoConverter` and `TimedPcmBuffer`; Exo and MPV construct the shared buffered capture through different engine taps. Preserve timestamp/discontinuity, channel conversion, bounded buffering and close/drain semantics.
- `TimeshiftPlayback.java` is the direct consumer of `TimeshiftTimeline`; it is a narrower isolated contract than the HLS/Matroska subtitle extraction internals.

### Migration boundary (do not bulk-rewrite)

1. **LG-owned contract candidates:** decoder/output policy value types, subtitle offsets and selection snapshots, subtitle-content domain model, and a narrow disc-menu/player-engine interface. These are candidates only after all consumers and default/unsupported semantics are mapped; do not create a parallel type while leaving call sites on the missing Media3 package.
2. **Public Media3 wrappers that may be replaceable locally:** video transform and track-selection helper usage in `ExoCommand`, plus the isolated timeshift window model. Implement only after tests capture existing behavior and public Player/Timeline APIs provide the required semantics.
3. **Source-pinned Media3 internals / substantial implementation required:** HLS playback timeline, Matroska Cue index and subtitle reader, AudioClipReader, ISO disc preparation/navigation, end-trim source, libass/transcript/live bitmap subtitle integration, and FFmpeg motion interpolation. These cannot be fixed by moving DTOs or adding interface stubs.
4. **Paired MPV runtime API:** `MpvPlayer`, `MpvPlayerConfig`, decoder mapping, EDL, subtitle loader SPI and PCM/disc/output hooks. Must be matched to an independently verified MPV + FFmpeg runtime pair and both ABI payloads.
5. **Shared PCM contract:** the app needs one engine-neutral, timestamp-aware capture interface, with Exo and MPV adapters. Do not downgrade to an untimed float callback or make AI audio subtitles silently unavailable on one engine.

### Five-track next actions

- **Track 1 — Media3:** inventory the public call surface by symbol and consumer; prototype the smallest LG-owned contract migration first, starting with the ExoCommand helper boundary only after adding unit tests. Keep Media3 internals on a pinned source fork until their behavior is reconstructed.
- **Track 2 — MPV:** treat TVboxOSC/NewTV2 AARs as binary provenance leads only. Compare their Java API surface against every MPV call above before selecting one; neither AAR has been downloaded or validated yet.
- **Track 3 — Native/FFmpeg:** after obtaining real archive bytes, compute SHA-256, unpack both AARs, inspect arm64-v8a and armeabi-v7a ELF headers, SONAME/DT_NEEDED/JNI exports and host C++ linkage, then run 16 KiB alignment checks. Git blob SHA-1 is not a substitute.
- **Track 4 — Multi-source:** keep the passing CancellationRegistry unit tests; next add deterministic tests around queued WebView creation, network-call registration vs timeout, child WebView after parent release and duplicate callback after renderer failure. No new resolver/retry layer is justified by current evidence.
- **Track 5 — Subtitle/APK:** preserve timestamped PCM and subtitle content/live-output behavior; do not claim APK readiness until both Leanback and Mobile variants compile, package, produce artifacts and pass install/runtime smoke checks.

### 16 KiB native validation rule

Android's official guidance states that Android 15 supports 16 KiB page-size devices and that apps using native code directly or through SDKs must ensure native shared-library ELF alignment. Android's current developer guidance recommends checking every packaged shared library, including prebuilt SDK payloads, and testing on a 16 KiB environment. NDK r28+ defaults to 16 KiB ELF alignment for newly built native code, but this does not repair prebuilt AAR libraries. See:

- https://developer.android.com/guide/practices/page-sizes
- https://source.android.com/docs/core/architecture/16kb-page-size/16kb

For LG this remains a hard gate for both the external MPV Runtime APK and the host APK: do not enable native packaging verification based only on synthetic ELF fixtures, and do not infer compliance from an NDK version when consuming prebuilt AARs.

No production source, Gradle dependency, binary, Runtime payload, or original `fongmi` branch was changed in this call-site audit. PR #1 remains Draft/open/unmerged; Run #63 remains failed with no APK artifact.


## 2026-12-13 follow-up: fresh CI #67 and upstream dependency provenance

### Fresh branch / PR / CI verification

- Working branch head is `73d536fe11ddde0fc3cf9e5ed34c143f0c5ff609` (commit: `fix: reject overflowing ELF load address ranges`).
- PR #1 remains open and Draft; no merge performed.
- Latest inspected push workflow is run `49112511276` (job `151076442012`); the Android TV APK job failed and APK upload was skipped.
- The build-logic and cancellation test steps passed. MPV input diagnosis and Media3 classpath diagnosis steps also completed, but Java compilation then failed because required custom Media3/FongMi symbols are absent.
- The log explicitly reports missing packages/classes including `androidx.media3.decoder.ffmpeg`, `androidx.media3.exoplayer.iso`, `androidx.media3.exoplayer.text.SubtitleTrackInfo`, `androidx.media3.mpvplayer`, `androidx.media3.common.audio.AudioPcmSource`, `PlaybackPcmCapture`, and `TimedPcmBuffer`. These are not ordinary missing standard modules that can be fixed by adding Transformer/Muxer alone.

### Upstream FongMi source provenance

- Inspected the public `FongMi/TV` source tree at commit `e31a664b0fe55dcce2a60de711247c4599d6168d`. The current app sources import the same extended Media3 API surface as LG's branch, including MPV bridge classes, audio PCM capture, subtitle-track metadata, HLS playback timeline, ISO-disc preparation, and `AudioClipReader`.
- At that inspected upstream commit, `app/build.gradle` does not declare the Media3 bundle or the custom MPV/FFmpeg AARs; the visible `app/libs` tree contains only `hook-release.aar` and `tvbus-release.aar`. Therefore the public source snapshot alone does not provide a reproducible binary dependency recipe for those APIs. Do not infer that public AndroidX Media3 artifacts contain these classes.
- The upstream tree does include native MPV verification/build logic (`MpvNativeLibraries.groovy`, `VerifyMpvNativeTask.groovy`) and a Runtime MPV packaging path. These are useful architectural/provenance leads, but the matching binary inputs still need to be acquired from a traceable, license-compatible source and audited.
- A broad GitHub search for `AudioPcmSource` did not find a matching AndroidX Media3 implementation; it returned unrelated C++/other-language projects. This reinforces that adding a guessed public dependency is unsafe.
- The current public source reference is for investigation only. Do not copy GPL-3.0 source or substitute third-party fork code without file-level license and provenance review.

### Updated five-workstream decisions

1. **Media3:** stop adding unrelated public modules as a proxy for custom APIs. Build a symbol-to-artifact provenance matrix from exact imports and class definitions; first seek the matching FongMi binary/source revision, then decide whether to isolate a minimal LG-owned compatibility layer. Do not stub playback-critical APIs just to make javac green.
2. **MPV:** retain the existing Runtime architecture. Inspect the upstream native verifier and package contract; require exact AAR hashes, ABI coverage, JNI class inventory, ELF dependencies, and C++ runtime compatibility before accepting an artifact.
3. **FFmpeg:** keep unified-FFmpeg and ELF safety gates. No native artifact is approved merely because its version label looks close; compare SONAME/DT_NEEDED, exported symbols, ABI, and FFmpeg build configuration.
4. **Multi-source parsing:** cancellation/completion unit tests passed in CI. Continue with lifecycle tests for WebView teardown, timeout-vs-success races, duplicate callbacks, and generation invalidation; no parser rewrite is justified by current CI evidence.
5. **Subtitles/audio:** preserve subtitle translation and real PCM capture semantics. Treat `AudioPcmSource`/`TimedPcmBuffer` as unresolved engine integration contracts until their exact producer API is identified; do not silently downgrade real-time audio translation to file-only subtitle translation.

### Safety / release status

- No APK was produced by run `49112511276`.
- PR #1 remains Draft and unmerged.
- No production branch or FongMi upstream branch was modified.
- Next implementation gate: establish the exact Media3/FongMi artifact provenance and MPV runtime input provenance before making a dependency or native binary change.


### CI #67 hard evidence: MPV inputs are absent, not merely incompatible

- The job's own inventory lists only `app/libs/hook-release.aar` and `app/libs/tvbus-release.aar`.
- Both Runtime-required archives are explicitly missing: `app/libs/lib-mpvplayer-release.aar` and `app/libs/lib-decoder-ffmpeg-release.aar`.
- The expected Java/JNI entry points are also absent from the checkout: `androidx/media3/mpvplayer/MpvPlayer.java`, `MpvPlayerConfig.java`, and `is/xyz/mpv/MPVLib.java`.
- Therefore MPV cannot be repaired by changing an import or a Maven coordinate alone. The build is missing the bridge's Java API and both native/runtime AAR inputs. Continue with the documented source/build provenance investigation; no guessed AAR is acceptable.
- The Media3 dependency gate confirms the baseline modules resolve, but javac then fails on FongMi extension symbols. This separates the issue into (a) standard Media3 modules present and (b) custom FongMi extensions missing. The latter remains the compile blocker.


## 2026-12-13 follow-up: exact Media3 artifact identity and MPV source alternative

### Important correction: Media3 repository resolution is already working

- The current LG branch pins `androidx.media3:1.11.0-alpha01-fongmi` in `gradle/libs.versions.toml` and declares the immutable WebHTV raw Maven repository in `settings.gradle`.
- CI #67 dependency output confirms that `media3-common`, `media3-exoplayer`, and their HLS/DASH/RTSP/SmoothStreaming companions resolve at `1.11.0-alpha01-fongmi`; this is not a Maven Central fallback to the stock version.
- Strong provenance confirmation: the Gradle cache SHA-1 directory for `media3-common` is `65d3594e8b7df98b29f5ad924a1aa21385d3653e`, exactly matching WebHTV's committed `.aar.sha1` sidecar. The `media3-exoplayer` cache SHA-1 `af019e2df98a476e50b6c813f9cad097631208a5` also exactly matches its WebHTV sidecar. Thus CI is consuming the same AAR bytes referenced by the immutable Maven URL.
- Despite correct artifact resolution, CI's own AAR class inventory found none of the required extension types (`DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `SubtitleContent`, `SubtitleTrackInfo`, `AudioClipReader`, or MPV bridge). The javac failure is therefore not fixed by merely adding/reordering repositories or changing the Media3 coordinate to the same version.
- WebHTV's public source tree at `webhtv/webhtv@0eedf2f806dd569c95c82269945bb8ce30a5d495` vendors the Media3 AARs and sources JARs, but the app-level Java tree only visibly supplies the `androidx.media3.mpvplayer` bridge. It does not expose the missing `androidx.media3.common`, `common.audio`, `common.text`, or `exoplayer.iso/text` extension source files in its app source tree. This is a version/API surface mismatch, not a missing network fetch.
- Next Media3 action: make an import-to-defining-source matrix for every missing type. Trace each symbol to the exact FongMi media fork commit/module or implement an LG-owned equivalent only where its behavior can be independently specified and tested. Do not point Gradle at another repository containing the same AAR bytes and expect missing classes to appear.

### MPV: a real, inspectable source/build route exists, but it is not a drop-in Runtime AAR

- WebHTV's public source tree contains `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java` (307,168 bytes), `MpvPlayerConfig.java`, and `app/src/main/java/is/xyz/mpv/MPVLib.java`, plus JNI source under `third_party/mpv-player-jni/src/`.
- It also contains `third_party/mpv-native-lock.json`, `scripts/build_media_deps.sh`, `scripts/build_mpv_native.sh`, `scripts/build_mpv_player_jni.sh`, and `scripts/verify_mpv_native_assets.sh`; its two ARM app asset trees include `libmpv.so`, `libplayer.so`, FFmpeg-family libraries, and `libc++_shared.so`.
- The documented build separates ordinary APK packaging from native rebuilds. The lock pins upstream commits and NDK; native verification checks required file sets, embedded version strings, ELF SONAME/DT_NEEDED, ABI, and optional strict readelf availability. This is a useful reproducibility and verification design to adapt conceptually.
- This does not directly satisfy LG's current Runtime packaging contract: LG expects `lib-mpvplayer-release.aar` and `lib-decoder-ffmpeg-release.aar` as Runtime input archives, while WebHTV's inspected route packages native libraries as app assets and supplies Java/JNI bridge sources in the main app. Do not rename or substitute these asset directories as AARs.
- WebHTV declares GPL-3.0 at repository level; Media3 Maven POMs identify upstream Apache-2.0 for the Media3 artifacts, but the project also includes separately licensed native components and patches. Before copying/adapting any Java/JNI/build source, perform file-level provenance and license review and preserve required notices/source obligations. Keep LG's branding/UI independently developed.

### Updated five-track execution decisions

1. **Media3:** repository and exact AAR resolution are proven good; stop treating this as a missing repository. Identify the separate extension source modules for the unresolved class families.
2. **MPV:** use WebHTV's lock/build/verify architecture as a technical reference; decide whether to adapt the existing Runtime AAR contract or intentionally move to an app-assets/native packaging contract. No binary substitution before that decision and full provenance audit.
3. **FFmpeg:** reuse the principle of pinned upstream commits + reproducible patches + dual-ABI ELF verification; validate actual LG target library set rather than importing WebHTV's different native stack.
4. **Multi-source:** CancellationRegistry remains green; next add lifecycle race tests without changing resolver behavior absent a reproduced defect.
5. **Subtitles/audio:** map `SubtitleTrackInfo`, `SubtitleContent`, `AudioPcmSource`, `PlaybackPcmCapture`, and `TimedPcmBuffer` individually to source modules and preserve timestamped PCM contract; do not infer that same Media3 version implies those APIs exist in the published AAR.

### Release guard

- This investigation changed documentation only; no Gradle coordinate, remote repository, binary archive, native asset, or player implementation was changed.
- PR #1 remains Draft/unmerged. No APK is claimed from this research pass.


## 2026-12-13 follow-up: locked Media3 source-tree audit and parser generation guard

### Media3 source audit closes an important ambiguity

- Inspected the complete Git tree at the WebHTV app fork's exact lock target, `fish2018/webhtv@e3e922d5c01bc0b564849940fe589daf37360d15` (now reachable as the transferred `webhtv/webhtv` repository commit), and its recorded upstream Media3 source target `FongMi/media@2bc207851df311340767e913931ca7b28cab1794`.
- Neither complete tree contains definitions for the app-imported extension types: `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `SubtitleTrackInfo`, `SubtitleContent`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `AudioClipReader`, `HlsPlaybackTimeline`, or `IsoDiscPreparation`.
- The Media3 source tree does contain the standard `AudioProcessor` / `AudioProcessingPipeline` APIs and ISO classes under `exoplayer/source/iso`, but these are not equivalent to the missing app-specific contracts. This confirms that simply building the publicly locked Media3 fork will not satisfy the current FongMi app imports.
- Consequence: do not change the Media3 Maven URL or version to `e3e922d5` expecting the missing symbols to appear. The real remaining options are (a) locate a separate, exact extension source/artifact revision with provenance, or (b) specify and implement LG-owned adapters/contracts in controlled groups, retaining behavior and tests. Some FongMi app imports appear to depend on code not present in the public Media3 source snapshots, so the public app snapshot alone is not a reproducible build recipe.

### MPV reference contract is different from LG Runtime AAR packaging

- At WebHTV app reference commit `0eedf2f806dd569c95c82269945bb8ce30a5d495`, the MPV Java bridge files exist: `MpvPlayer.java`, `MpvPlayerConfig.java`, and `is/xyz/mpv/MPVLib.java`. `MpvPlayer.java` is a large app-coupled player implementation importing WebHTV/FongMi app services, not a self-contained reusable Media3 module.
- Its MPV library loader expects an app-assets bundle with a ten-library load order (`libc++_shared`, renamed FFmpeg components, `libmpv`, `libplayer`), whereas LG Runtime currently consumes two AAR files (`lib-mpvplayer-release.aar`, `lib-decoder-ffmpeg-release.aar`). The reference bridge is therefore architectural evidence only; it cannot be dropped into the Runtime payload unchanged.
- WebHTV is GPL-3.0. Keep its source as a technical reference and do not copy app-coupled code or native binaries into LG without a file-level license/provenance decision and a compatible distribution plan.

### Parser race fix implemented

- In `ParseWebView`, `pageGeneration` is now volatile and every intercepted media/child-parse callback captures the page generation at request time.
- The callback is delivered only on the main-thread post if the WebView is still active, not failed, still owns a callback, and its generation is unchanged. Old-page network requests can no longer submit a stale play URL or spawn a child parser after navigation.
- Implementation commit: `5f1e3c9cfedf1b972919f95fde457bfc2f9f3d71`.
- This is a narrowly scoped lifecycle guard; it does not rewrite parser routing, timeout policy, or cancellation semantics. CI run `49117150830` was started for this source change and must be checked before treating it as verified.

### Updated five-track decisions

1. **Media3:** public locked source and binary both lack the imported custom extension classes; continue provenance search or implement tested LG-owned compatibility contracts. No fake stub classes.
2. **MPV:** reference asset-loader architecture and JNI build scripts are useful, but first decide whether LG keeps its Runtime AAR interface or moves to an app-assets bundle; no binary substitution.
3. **FFmpeg:** retain the current unified-library ELF/SONAME/DT_NEEDED checks. The reference lock pins FFmpeg 9.0.1-FongMi and NDK 29, but those values are not proof of compatibility with LG's missing AARs.
4. **Multi-source:** page-generation stale callback guard is implemented; next verify CI and add targeted lifecycle/race tests for timeout-vs-success and duplicate callbacks.
5. **Subtitles/audio:** the public Media3 source has standard audio processors, not the required timestamped PCM capture contract. Design an LG-owned capture adapter only after documenting format, PTS, discontinuity, queue bounds, backpressure, and teardown semantics.

### Current safety/release status

- No Media3 coordinate, remote repository, AAR, MPV/FFmpeg native asset, or player engine was replaced in this pass.
- The parser guard is the only product-code change in this follow-up.
- PR #1 remains Draft/unmerged. No APK is claimed until CI completes and the actual missing dependencies are resolved.


### Timestamped PCM contract extracted from the LG call sites

- `AudioSubtitleTranslation` obtains `AudioPcmSource.Stream` from the active player tap. A stream carries a generation, period UID, format, and a `TimedPcmBuffer`; the queue token must equal the active capture token.
- The consumer does not treat PCM as an un-timed byte stream. Each chunk has `startUs()`, `endUs()`, and `pcm()`; the translator gates chunks against current playback position and an allowed input lead, detects discontinuities, validates sample-duration versus media-time duration, and maps returned source-time offsets back onto the media clock.
- Pause, buffering, end-of-item, seek, audio-track changes, period transitions, output passthrough/tunneling, and native-capture-unavailable states have explicit handling. Queue overflow is a playback-level failure, not something to silently drop and continue.
- Therefore a future LG adapter must provide: stable capture-token ownership; period identity and generation changes; interleaved PCM format metadata (sample rate/channels/bytes per frame); timestamped chunk boundaries; bounded queue/backpressure and overflow reporting; discontinuity detection; listener teardown; and explicit output capability statuses. A basic `AudioProcessor` can tap PCM but does not by itself provide all of these lifecycle and timestamp guarantees.


## 2026-12-13 follow-up: independent MPV AAR candidate audit

### Candidate located; not a drop-in replacement

- Located a public project, `kukuqi666/TVboxOSC@793e60e6b4f1fb607f728909e8c410eccfdeb736`, which does contain both previously missing archive names:
  - `engine/core/libs/lib-mpvplayer-release.aar`: 14,669,818 bytes; Git blob `5747b13b68203afd59d9e8a5556d55f68a1a15b0`.
  - `engine/core/libs/lib-decoder-ffmpeg-release.aar`: 23,417,470 bytes; Git blob `d5ec37f244cc20e71aa53019c62c848620a162c8`.
- This closes the question of whether any public fork publishes similarly named AARs. It does **not** establish that the bytes match LG's expected Java/JNI API or FFmpeg ABI.
- The candidate's app and runtime Gradle configuration currently filter to `arm64-v8a` only; its MPV preparation script extracts only `jni/arm64-v8a/libmpv.so` and `libplayer.so`. LG's packaging/verifier is designed for both `arm64-v8a` and `armeabi-v7a`, so the candidate cannot satisfy LG's ABI matrix as-is.
- Its runtime contract is `tvbox-mpv-split-ffmpeg-v1`; the candidate pins the SHA-256 of both AARs into a host/runtime payload identity. Its own documentation says the host supplies split FFmpeg libraries (`libavcodec.so`, `libavformat.so`, etc.) and `libc++_shared.so`. LG's current verifier deliberately requires unified `libffmpeg.so` dependencies and the LG runtime compatibility ID `mpv-jni-ffmpeg-shared-v1`. These contracts are materially different.
- Candidate code uses the `androidx.media3.mpvplayer` namespace, but its exposed call surface is only partially visible through its host source; no binary class/symbol inspection has been completed. Do not infer method compatibility from package names or archive names.
- The candidate repository declares **AGPL-3.0** at its root. The AARs also bundle third-party native dependencies whose notices and licenses must be individually checked. No candidate binary or source was copied into LG.
- Decision: retain the candidate as a useful reference for optional-runtime APK assembly, payload hashing, signature/ABI validation, and release regression tests. Reject direct AAR substitution unless a future exact binary audit proves both ABIs, class/method compatibility, FFmpeg dependency topology, C++ runtime identity, and license obligations.

### Five-track checkpoint after candidate audit

1. **Media3 extensions:** public locked Media3 trees still do not define the imported FongMi-private API families. Keep source-provenance search separate from the public Media3 dependency coordinates; if no source is found, implement LG-owned adapters by feature group with behavior tests.
2. **MPV:** a second public AAR candidate exists, but its current single-ABI, split-FFmpeg, AGPL runtime contract differs from LG. Do not import it; continue the LG-owned runtime/build route and compare API surfaces only after obtaining inspectable source or approved binary evidence.
3. **FFmpeg:** candidate uses split FFmpeg host libraries, whereas LG's gate expects unified `libffmpeg.so`. Keep the current ELF/SONAME/DT_NEEDED verifier and require real two-ABI payloads before acceptance.
4. **Multi-source:** current ParseJob call cancellation, playback generation invalidation, and WebView page-generation guard remain the chosen design. CI run `49117150830` has passed BuildSrc tests, parse/cancellation tests, MPV diagnostics, and Media3 classpath diagnostics; its APK compile step is still reported in progress, with no artifact available. The completed earlier run `49057724763` failed at Java compilation on the missing extension/MPV API families.
5. **Subtitles/audio:** no evidence was found that the candidate AAR provides `AudioPcmSource`, `PlaybackPcmCapture`, or `TimedPcmBuffer`. Preserve the timestamped PCM contract; do not replace it with an untimed processor tap.

### Scope and release guard

- This checkpoint is documentation/research only. No external AAR, FFmpeg binary, native library, Gradle dependency, or player source was added.
- PR #1 remains Draft and unmerged; the `fongmi` upstream branch remains untouched.


### CI run #68 completed: APK compile still blocked by missing APIs

- Run `49117150830` (head `5f1e3c9cfedf1b972919f95fde457bfc2f9f3d71`) has now completed with **failure** at `:app:compileLeanbackDebugJavaWithJavac`; APK upload was skipped and the run has no artifacts.
- BuildSrc tests, playback/parse cancellation gate tests, MPV input diagnostics, and Media3 compile-classpath diagnostics all passed before the app compile step.
- The compiler emitted 301 error lines, including unresolved symbol families: `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `PlaybackSettings`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `TrackSelectionRestorer`, `FfmpegMotionInterpolationController`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `SubtitleTrackInfo`, `MpvPlayer`, `AudioClipReader`, `TimeshiftTimeline`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`, `MatroskaSubtitleFileReader`, `CueIndex`, `DefaultSubtitleContentLoader`, and `MpvSubtitleContentLoader`.
- This confirms that dependency resolution is not the blocker: the compile classpath resolves the expected published Media3 modules, but the app's private extension APIs and MPV bridge are absent. The alternate TVboxOSC AAR candidate does not remove that conclusion.
- Do not attempt to fix these errors by adding empty classes. Next implementation work must be grouped by actual behavior: standard Media3-compatible features first, then LG-owned contracts for subtitles/timeshift/PCM and MPV only after its runtime and license strategy is fixed.


## 2026-12-13 follow-up: compile-error grouping and parser generation fix

### API provenance / implementation groups

The current source and compiler diagnostics group into five independent API families. These are not missing Maven coordinates; the locked artifact hashes and classpath resolution were already verified.

| Group | Missing API families | Current app dependency | Safe implementation direction |
|---|---|---|---|
| Playback controls | `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController/State`, `PlaybackSettings`, `VideoOutputOption`, `AudioPassthroughChange` | PlayerEngine, PlayerManager, ExoPlayerSession, MpvPlayerEngine | First map standard Player/TrackSelection APIs; keep hardware decoder and Dolby policy as explicit LG adapter capability, not fake enum aliases. |
| Subtitle model/output | `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo.LiveOutput`, `SubtitleTrackInfo`, transcript/live-output observers | PlayerEngine, ExoSubtitleController, PlayerManager, subtitle translation/OCR | Introduce LG-owned immutable subtitle models and Exo adapter; preserve selection identity, cue timestamps, bitmap/text distinction, retry/loading states, secondary-track ownership. |
| Advanced media sources | `HlsPlaybackTimeline`, `IsoDiscPreparation`, `DiscMenuController`, `AudioClipReader`, `TimeshiftTimeline` | PlayerManager, ExoPlayerEngine, playback timeline/clip handling | Feature-gate ISO navigation and clip/transcript extraction until source implementations are available; retain normal HLS/Exo playback path. |
| Audio capture / FFmpeg | `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `FfmpegMotionInterpolationController`, PCM converters | AudioSubtitleTranslation, ExoPlayerEngine, ExoPlayerSession | Build an LG-owned timestamped PCM contract over a verified tap; preserve generation/period identity, backpressure and discontinuity semantics. Motion interpolation stays unavailable until compatible native code is verified. |
| MPV runtime | `MpvPlayer`, `MpvPlayerConfig`, `MpvDecoderMode`, `MpvEdl`, `MPVLib` | PlayerEngineFactory, MpvPlayerEngine, MPV scripts and output settings | Keep MPV unavailable and route to Exo until a compatible licensed runtime exists; do not stub player classes or silently claim MPV support. |

### Public Media3 baseline

- The public AndroidX Media3 1.11.0-alpha01 release notes describe standard Media3 changes (for example channel-mask support and ExoPlayer concurrency fixes), but do not document the FongMi-specific API families above. This corroborates the locked source-tree audit; it is not evidence that a same-version public AAR contains those private extensions.
- The app currently pins `1.11.0-alpha01-fongmi` for most Media3 modules and separately uses public `1.11.0-alpha01` for transformer/muxer. Do not unify or upgrade those coordinates as a substitute for restoring missing APIs.

### New multi-source race fix

- Re-reviewed `ParseWebView.shouldInterceptRequest` and found a second stale-page side effect: the URL dedupe set was updated on the WebView request thread **before** the main-thread page-generation check. A late request from an old page could therefore reserve a URL and prevent the active page from launching its child parser.
- The same branch posted Cloudflare/Turnstile dialog display without checking the captured generation.
- Commit `d2ede760d1397f107c16f048b658b2e68b8c3333` moves URL reservation inside the main-thread runnable after `isCurrentGeneration(generation)`, and applies the same guard before showing the Turnstile dialog. The MAX_URLS cap and deduplication behavior remain unchanged for active-page requests.
- CI run `49118032583` was queued immediately after the change. It must complete before this patch is considered verified.

### Five-track current status

1. **Media3:** missing imports are now grouped by actual behavior and app call sites; next step is LG-owned subtitle/playback adapters, not dependency churn.
2. **MPV:** TVboxOSC remains a non-drop-in AGPL/split-FFmpeg/ARM64-only reference. LG continues to fall back to Exo while runtime provenance is unresolved.
3. **FFmpeg:** current verifier checks unified FFmpeg dependency graph, SONAME, ELF architecture and 16 KB load alignment. No binary payload is accepted without both ABI artifacts and runtime compatibility proof.
4. **Multi-source:** stale WebView page callbacks, URL dedupe reservation, and Turnstile dialog display are now all guarded by page generation. New CI is pending.
5. **Subtitles/audio:** subtitle contracts are separated from standard Media3 APIs; PCM capture remains timestamped and lifecycle-aware. No fake or empty adapters added.

No AAR/JNI binaries were copied. PR #1 remains Draft and unmerged.


### External implementation cross-check: NewTV2 and DIY_TvBox

- A broader public-code search found `ctowl2018/NewTV2` (GPL-3.0) with app-owned compatibility value types for `SubtitleContent`, `SubtitleOffsets`, and `SubtitleSelectionState`. Its current branch explicitly disables subtitle transcript support and treats subtitle content as unsupported in its downgraded Exo engine. This is evidence that these three UI-facing types can be separated from the Media3 package boundary, but it is **not** a complete implementation of the current LG feature set. Do not copy its GPL source into LG.
- Found `zhoujck/DIY_TvBox` (Apache-2.0) with two relevant compatibility examples:
  - `FfmpegMotionInterpolationController` is a deliberate no-op shim which always reports interpolation unsupported.
  - `DefaultSubtitleContentLoader` loads and parses subtitle cues through stock `SubtitleParser`, but depends on `MpvSubtitleContentLoader` and the same app-owned subtitle model contract.
- The DIY examples are useful for understanding package boundaries and parser integration, but the no-op motion shim is not acceptable as a real playback feature. No files were copied.
- Decision: build LG-owned compatibility models only where they preserve the required behavior. Keep subtitle transcript as a separately capability-gated feature until a real loader/observer exists; keep motion interpolation disabled until compatible native code is available. Do not report a shim as feature parity.

This confirms the implementation split:
- **Can be made app-owned with real semantics:** subtitle offsets and selection snapshots; subtitle content model and stock subtitle-parser-backed loader.
- **Needs an engine adapter and lifecycle tests:** subtitle live output, track metadata, dual subtitle selection, PCM capture.
- **Needs native/runtime provenance:** MPV engine, FFmpeg motion interpolation, disc navigation controller.


### New MPV reference: SyntaxJester/AVBox (AGPL-3.0)

- Repository: `SyntaxJester/AVBox`, public main branch, root license AGPL-3.0. It contains an Android MPV wrapper (`MpvPlayer.kt`, `is/xyz/mpv/MPVLib.kt`) and checked-in JNI payloads for **both** `arm64-v8a` and `armeabi-v7a`.
- Its Android ABI payload contains separate `libmpv.so`, `libplayer.so`, FFmpeg libraries (`libavcodec.so`, `libavformat.so`, `libavutil.so`, `libavfilter.so`, `libswresample.so`, `libswscale.so`), and `libc++_shared.so`. The Java/Kotlin wrapper loads only `mpv` then `player`; the remaining dependencies are resolved by the platform linker. This is materially different from LG's current expected single `libffmpeg.so` + AAR runtime.
- The wrapper uses a process-global MPVLib, posts commands to the main looper, attaches Android `Surface` directly, and reads properties/events to synchronize playback state and track selection. It is an independent kernel wrapper, not an AndroidX Media3 `Player` implementation and not an AAR-compatible drop-in.
- Its app build currently pins Media3 1.11.1 and Jellyfin FFmpeg decoder 1.9.0+1, but the MPV JNI payloads are separately shipped under `app/src/main/jniLibs`. This is useful evidence for a possible **LG-owned native-loader branch** if we later choose to replace the current AAR contract.
- The payloads are not accepted for LG: no matching SHA-256 lock / reproducible build provenance has been established here; ELF SONAME/DT_NEEDED/exported symbol and 16 KB alignment checks have not been run; ABI payload compatibility with LG's native interface is unproven; and AGPL-3.0 obligations require a deliberate licensing decision. No files or binaries were copied.
- Compared with the earlier TVboxOSC candidate, this AVBox fork is more useful as a dual-ABI Android JNI architecture reference. It still does **not** solve LG's Media3 custom API imports, PCM capture contract, or current unified-FFmpeg ABI.

Decision: keep Exo as the active engine. Continue to model two MPV integration options separately (AAR bridge vs. LG-owned JNI loader); do not mix their packaging models. Before any MPV source implementation, choose a licensing path and generate a complete native manifest (SHA-256, ELF class/machine, SONAME, DT_NEEDED, exported JNI symbols, NEEDED closure, 16 KB alignment) for both ABIs.


### Multi-source follow-up: reset URL reservations per document

- A second edge case remained after the stale-request guard: the five-URL dedupe/candidate budget was stored for the entire WebView lifetime. A legitimate top-level navigation could inherit the previous document's URL reservations and suppress the same media URL on the new page.
- Commit `93f0a94cd9b25e49412052b422f901c49baa5bad` clears the synchronized URL set on each `onPageStarted`. This makes the dedupe set and `MAX_URLS=5` budget document-scoped, matching the generation guard. The existing stop-time cleanup remains.
- This change is intentionally narrow; it does not alter child parser behavior, candidate matching, or the maximum number of candidates within one document.


- AVBox source snapshot used for this review is pinned to `SyntaxJester/AVBox@61e8231eb76fe4de642281465e3f856001c1b41e`. Its `MPVLib.kt` loads `mpv` and then `player`; the native linker resolves the split FFmpeg and C++ runtime dependencies. The wrapper's `ensureEngine()` checks packaged ABI availability before initialization and configures Android GPU context, Surface attachment, cache, audio output, track properties and event observers.
- This is useful for a future LG-native adapter checklist (single-process engine ownership, main-thread command serialization, Surface lifecycle, event/property observation, track selection and ABI availability fallback). It is not evidence of LG compatibility or a reproducible native toolchain.


### Preferred MPV architecture reference: official mpv-android (MIT)

- Reviewed `mpv-android/mpv-android@2353421a51399e751780e90ef594dd72f781ef26` (root MIT license). Its README explicitly says the project is an Android application, **not an importable AAR/module**; it recommends using `MPVLib`, `BaseMPVView` and native code as implementation references.
- This is a cleaner legal starting point than the AGPL AVBox forks for an independently built LG engine adapter, subject to separate license review of every native dependency (mpv, FFmpeg, dav1d, libass, libplacebo, curl, fontconfig, etc.). MIT on the wrapper does not relicense those dependencies.
- The native build is a first-class, separate build step, not just a Gradle dependency. `buildscripts/buildall.sh` builds the dependency chain and mpv per ABI; `Android.mk` links split FFmpeg libraries and `libmpv` into a small `libplayer.so` JNI bridge. `MPVLib` loads `mpv` then `player`; `BaseMPVView` demonstrates Surface lifecycle integration.
- The build system explicitly sets `-Wl,-z,max-page-size=16384` and `APP_SUPPORT_FLEXIBLE_PAGE_SIZES := true`. Its build scripts document separate builds for `armv7l`, `arm64`, `x86`, and `x86_64`; NDK r30 is pinned in the reviewed snapshot.
- The current source script still uses some moving Git branches for dependencies, so LG must add its own immutable source commit lock, checksums, license manifest, and artifact verification before claiming reproducibility.
- This route matches the earlier AVBox findings but improves licensing posture and provides an upstream build process. It still requires LG to own the Media3 `Player` adapter, Java/Kotlin lifecycle, track mapping, network headers, subtitle integration, and fallback behavior. It does not restore FongMi's private Media3 contracts.
- Decision: **prioritize an isolated LG-owned JNI/libmpv build experiment based on the MIT mpv-android architecture**, not an AAR hunt. Keep it in a separate module/CI job until both ABIs pass build, ELF/SONAME/DT_NEEDED/symbol checks, 16 KB alignment checks, and playback smoke tests. Do not merge native payloads into the app yet.



### CI run 70 result and next implementation boundary

- Workflow run `49118505252` completed with **failure** at the Android TV Debug APK compile step; no APK artifact was uploaded. PR #1 remains open and Draft.
- The following gates passed on the tested product head `93f0a94cd9b25e49412052b422f901c49baa5bad`: BuildSrc unit tests, playback/parse cancellation gate tests, MPV integration-input diagnostics, and Media3 compile-classpath diagnostics.
- The Android Java compile still fails on absent custom contracts and integration modules. Representative unresolved imports include `androidx.media3.common.DecoderMode`, `DiscMenuController`, subtitle models (`SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`), `SubtitleTrackInfo`, `androidx.media3.mpvplayer.*`, `androidx.media3.decoder.ffmpeg`, `androidx.media3.exoplayer.iso`, and PCM capture interfaces (`AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`). This is not a Maven resolution outage: the classpath diagnostics passed, but the required custom API classes are not present in the locked artifacts.
- The failure is therefore still an integration-source/API-boundary problem, not evidence that changing repository URLs or bumping the Media3 version will fix it. Do not paper over it with empty interfaces or no-op implementations.
- The next safe Media3/subtitle slice is to extract only value models whose complete call-site semantics can be verified (offsets and immutable selection snapshots first), add focused unit tests, and keep transcript/live-output capabilities disabled until their real adapters exist. Subtitle content loading must preserve text-vs-bitmap cue distinctions and cancellation behavior.
- MPV/FFmpeg remain an isolated native-build feasibility track: use the MIT mpv-android architecture as a reference, pin all moving native dependencies, emit a license/source lock, and validate both Android ABIs before connecting any engine code to the app.
- Multi-source cancellation and page-generation gates passed in this run. The page-scoped URL reservation reset is included in the tested head; continue with regression coverage rather than broad parser rewrites.


## 2026-12-13 checkpoint: Run #70 and independent LGPL libmpv build route

### CI evidence (run 49118505252)

- Re-fetched the completed workflow job and decoded its logs. BuildSrc unit tests, playback/parse cancellation gate tests, MPV integration-input diagnostics, and Media3 compile-classpath diagnostics all passed.
- `:app:compileLeanbackDebugJavaWithJavac` failed. The job log contains 300 compiler error lines; the first unresolved groups again include `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController/State`, `PlaybackSettings`, subtitle model/output types, `TrackSelectionRestorer`, FFmpeg motion controller, HLS/ISO types, MPV bridge types, `AudioClipReader`, and timestamped PCM interfaces.
- Artifact listing is empty and APK upload was skipped. Do not report an APK or a successful Android build.
- Conclusion unchanged: dependency resolution is not the root cause. The locked public Media3 classpath does not contain the FongMi-private API surface imported by the application.

### New independent native-build reference: Weebox LGPL libmpv pipeline

- Reviewed `RimamashiroHina/Weebox` `android-libmpv/build.sh`, its workflow, and README. The build script pins mpv-android commit `fdf74f6830c47dbaa8a22ac79726e8303f1db5af` (2026-09-17 release) and applies two narrowly checked build-configuration changes: FFmpeg without GPL enablement and mpv with `-Dgpl=false`.
- The script explicitly verifies FFmpeg `CONFIG_GPL=0` and `CONFIG_NONFREE=0`, mpv `HAVE_GPL=0`, checks each shared library's DT_NEEDED closure, checks 16 KB LOAD-segment alignment for 64-bit ABIs, emits SHA-256/version manifest data, and packages the corresponding source archive and patch. Its workflow builds arm64-v8a, armeabi-v7a and x86_64 separately.
- This is a stronger independent reference for LG's isolated native pipeline than another prebuilt AAR: it demonstrates per-ABI reproducible-source packaging and explicit licensing/ELF gates. The upstream mpv-android README also explicitly says mpv-android is an app, not an importable AAR; native build is separate from Gradle.
- It is **not** a drop-in for LG. Its output uses split FFmpeg shared libraries, while LG's current runtime verifier/compatibility contract expects the unified `libffmpeg.so` topology and `mpv-jni-ffmpeg-shared-v1`. It also does not provide LG's Media3 `Player` adapter or FongMi-private Java APIs.
- The Weebox repository root did not expose a LICENSE file in the inspected paths. Its script's LGPL build checks are useful technical evidence, not a blanket permission to copy Weebox code or assume every transitive dependency is LGPL. No source or binaries were copied. Before reuse, audit every component license and decide whether LG should retain its unified FFmpeg ABI or deliberately migrate its runtime contract.

### Five-track implementation checkpoint

1. **Media3 compatibility:** keep the five missing API families separated by behavior. Next safe source slice remains LG-owned value models and adapters only after complete call-site semantics/tests are mapped; no empty classes or no-op behavior.
2. **MPV Runtime:** keep current Runtime APK module and loader intact. Add a separate native-build feasibility job based on pinned mpv-android scripts, but first decide split-vs-unified FFmpeg contract and create immutable source/license lock. Exo remains active fallback.
3. **FFmpeg:** keep existing verifier; extend its acceptance criteria to the chosen library topology. Require both ABI outputs, SONAME/DT_NEEDED closure, checksums and 16 KB checks before runtime packaging.
4. **Multi-source:** Run #70 confirms BuildSrc and playback/parse cancellation gates pass. Existing page-generation guard and per-document URL reservation reset remain the selected implementation; next work is deterministic stale-page/concurrent-parse regression coverage, not a second resolver.
5. **Subtitles/audio:** compiler evidence still confirms missing subtitle model/live-output and timestamped PCM contracts. Preserve text/bitmap distinction, secondary-track identity, generation/period binding, timestamps, backpressure and discontinuity semantics; do not substitute untimed PCM taps.

### Scope guard

- This checkpoint adds research evidence only. No production Java/Kotlin, Gradle dependency, AAR, JNI binary or FFmpeg payload changed.
- PR #1 remains Draft and unmerged. The upstream `fongmi` branch remains untouched. No APK artifact exists for Run #70.


## 2026-12-13 follow-up: source-level integration audit

This section was checked against the current branch ref after the previous checkpoint.

### Repository/CI identity correction

- Current branch ref resolves to `7b438c3e71933bf630b76b26cb464d7b8c4119fc`.
- Run #70 (`49118505252`) is still a failed push run whose recorded tested head is `93f0a94cd9b25e49412052b422f901c49baa5bad`; do not attribute its result to the documentation-only `7b438c3` commit as if that commit had been rebuilt.
- PR #1 was re-queried and remains open + Draft. No merge or base-branch change was made.

### Five-track source audit

1. **Media3 private API boundary**
   - The current application sources directly import and call the missing MPV, subtitle, disc, playback-settings, FFmpeg motion, ISO/HLS and PCM contracts; these are not incidental unused imports.
   - The existing MPV engine adapter delegates behavior such as subtitle-content retrieval, offsets, transcript support, secondary text-track selection and retries to the custom Player API. Therefore a compile-only stub or no-op replacement would remove real functionality. Keep the adapter blocked until a matching source/API revision or a complete LG-owned adapter is available.

2. **MPV Runtime**
   - `RuntimeModule.MPV` declares `libplayer.so` as its native entry library and compatibility ID `mpv-jni-ffmpeg-shared-v1`.
   - `runtime/build.gradle` still consumes external `app/libs/lib-mpvplayer-release.aar` and `app/libs/lib-decoder-ffmpeg-release.aar`; `runtime/src/main` contains only the Android manifest (no MPV JNI implementation).
   - This confirms the Runtime packaging shell exists, but the native bridge itself has not been authored in this repository. Keep the shell/loader intact and build a separately testable bridge before connecting it.

3. **FFmpeg native contract**
   - `MpvNativeLibrariesTest.rejectsSplitFfmpegDependencies` explicitly rejects a `libplayer.so` dependency set containing both unified `libffmpeg.so` and split `libavcodec.so`.
   - Consequently the Weebox split-library pipeline cannot be placed into the current Runtime contract unchanged. It remains a reference for LGPL build checks, source archives, ABI manifests, dependency closure and 16 KB alignment—not an accepted payload. A topology migration would require changing the verifier, compatibility ID, loader and both ABI test fixtures together.

4. **Multi-source cancellation**
   - `Source.fetch` uses a monotonically increasing playback generation; a newer playback request or `stop/prepareVodPlayback` invalidates older work, and `completePlayback` rejects stale generations before publishing.
   - `ParseJob` has a single-terminal-result gate, a cancellable OkHttp call registry, executor shutdown, and main-thread WebView cleanup. Existing pure-Java tests cover the generation/completion primitives.
   - The repository has no `app/src/test` or `app/src/androidTest` suite. Current tests validate primitives, not full Source/ParseJob/WebView integration. Next tests should target stale completion and WebView creation-vs-stop ordering through injectable seams; do not rewrite the resolver.

5. **Subtitle/audio**
   - The MPV adapter calls custom subtitle APIs for text/bitmap content, track selection, offsets, retry and secondary subtitle behavior. These call sites confirm the missing API group is behavior-bearing.
   - PCM timestamp/capture contracts remain unresolved; do not replace them with a basic audio tap that loses timestamps, period/generation identity or backpressure.

### Implementation boundary

- No production code was changed in this audit. No binary/AAR was downloaded or copied.
- The next safe implementation slice is testability around Source/ParseJob lifecycle and a standalone MPV bridge feasibility build; Media3 API restoration remains gated on exact API provenance. Keep Exo as active fallback and preserve the unified FFmpeg Runtime contract until a complete, tested migration is justified.


## 2026-12-13 follow-up: five-track continuation pass

### CI evidence, tied to the exact tested commit

- Re-fetched Run #70 (`49118505252`), job `151094271368`. The runner checked out code SHA `93f0a94cd9b25e49412052b422f901c49baa5bad`.
- BuildSrc native-verifier tests and the CatVod unit-test step completed successfully. The dependency/classpath diagnostics and duplicate-class gate also completed successfully.
- The app then failed at `:app:compileLeanbackDebugJavaWithJavac`. The log confirms missing custom API groups including `DecoderMode`, `DiscMenuController`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo.LiveOutput`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `AudioClipReader`, and the `androidx.media3.mpvplayer` / FFmpeg decoder packages.
- MPV input diagnostics still report both expected AARs and the three Java/JNI entry points missing. The workflow ends with BUILD FAILED; no APK upload or artifact exists.
- This run validates the synthetic verifier and dependency checks only. It does not validate a real native archive, MPV runtime, install, or playback.

### Five workstreams — current next actions

1. **Media3 API recovery:** the failure is not a missing standard Media3 coordinate. The application directly calls behavior-bearing FongMi/LG contracts, including subtitle transcript/bitmap output, disc navigation, decoder policy, HLS/ISO timelines and PCM capture. Keep empty stubs and feature downgrades prohibited. Continue API-by-API provenance and signature mapping; if no compatible source is available, isolate a planned LG-owned compatibility layer before touching the Exo/MPV call sites.
2. **MPV Runtime:** `runtime/src/main` contains only the manifest; `runtime/build.gradle` still expects `lib-mpvplayer-release.aar` and `lib-decoder-ffmpeg-release.aar`. The Runtime loader contract remains `mpv-jni-ffmpeg-shared-v1`. Next: a standalone LG-owned bridge feasibility build with a method-by-method contract matrix; do not copy the WebHomeTV bridge wholesale or replace the external Runtime model.
3. **FFmpeg/native:** the current verifier deliberately requires unified `libffmpeg.so` and rejects split FFmpeg dependencies, including renamed split libraries. Run #70's synthetic ELF tests passed, including ABI, SONAME/DT_NEEDED and 16-KiB alignment cases. Real AARs are absent, so real ARM64/ARM32 ELF checks remain blocked; do not enable packaging by weakening the verifier.
4. **Multi-source lifecycle:** reviewed `ParseJob`, `ParseWebView`, `CancellationRegistry`, and `PlaybackGeneration`. The queued WebView creation and cleanup both run through the main-thread post queue; the completion gate is checked before creation, and child creation checks stopped/load-failed/callback state. The cancellation registry closes the register-after-cancel gap. `CancellationRegistryTest` already exercises the registration/cancel race for 200 iterations; `ParseCompletionGateTest` covers single-winner success/timeout. Remaining gap is Android integration coverage for WebView creation-vs-stop, renderer-gone cleanup, and nested-child completion; no reproducible race was established in this review.
5. **Subtitle/audio + APK delivery:** MPV engine call sites confirm that subtitle transcript/bitmap/live-output and timestamped PCM capture are actively consumed, not dead imports. Preserve buffer timing, track selection, generation and backpressure semantics. The APK remains blocked at Java compilation, before native packaging or device tests.

### Change boundary

- This pass is an audit/checkpoint only. No production Java/Kotlin, Gradle, AAR, JNI or FFmpeg payload was changed.
- The tested code SHA above is distinct from later Markdown-only branch-head commits; do not attribute Run #70 to a documentation-only commit.
- PR #1 remains open and Draft. The original `fongmi` branch remains untouched. No APK or installable artifact is claimed.


## 2026-12-13 second continuation: dependency ownership and build provenance

### 1. Media3 compile-classpath is present, but required API bytecode is absent

- Re-read Run #70 dependency output. The classpath does resolve the pinned `androidx.media3:media3-common`, `media3-exoplayer`, decoder, datasource, UI and related artifacts at `1.11.0-alpha01-fongmi`; the rule explicitly selects the pinned FongMi build. This rules out the earlier theory that the standard Media3 coordinates are simply missing.
- The same dependency report shows `media3-transformer` and `media3-muxer` still resolve to upstream `1.11.0-alpha01`, not the FongMi suffix.
- The workflow's own cached-AAR inspection (`jar tf classes.jar`) prints the AAR inventory but finds none of its expected custom API signatures: `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `TrackSelectionRestorer`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `SubtitleTrackInfo`, `AudioClipReader`, or `MpvPlayer`. The javac failure is therefore an API-ownership/artifact-content gap, not a coordinate-resolution gap.
- Consequence: do not keep adding more ordinary Media3 modules or blindly pin every artifact to one version. Build an API ownership matrix first: (a) types expected from a patched Media3 module, (b) app-owned FongMi integration types that must be reimplemented independently, and (c) MPV-only types requiring a dedicated bridge. The upstream transformer artifact is a specific mismatch to resolve for `AudioClipReader`, but changing its version alone is not proven to provide that class.

### 2. MPV Java bridge and standalone runtime are separate deliverables

- Root `settings.gradle` intentionally does not include `:runtime`; `runtime/settings.gradle` is a separate standalone Gradle build with its own module profile selection. This is not itself a defect, but CI must explicitly build it with `-p runtime` when testing the runtime APK.
- The main app consumes local AARs from `app/libs/*.aar`. Run #70 reports both `lib-mpvplayer-release.aar` and `lib-decoder-ffmpeg-release.aar` absent, and the expected app-side `MpvPlayer.java`, `MpvPlayerConfig.java`, and `MPVLib.java` entry points absent.
- The separate MPV runtime profile uses compatibility ID `mpv-jni-ffmpeg-shared-v1` and packages `libmpv.so` plus `libplayer.so`; this runtime APK does not automatically supply the main app's missing Java player bridge. Keep these as two explicit build/test outputs.

### 3. Native toolchain split must be preserved

- The upstream MPV native lock at the pinned WebHTV revision specifies Android NDK `29.0.14206865` (r29).
- The upstream Media3/nextlib lock specifies NDK `28.2.13676358` for the FFmpeg/nextlib build. These are distinct native build pipelines. Do not globally change the app or nextlib NDK to r29 just to satisfy MPV; pin the NDK per native build and record which AAR was produced by which toolchain.
- The upstream MPV builder lock also pins FongMi mpv-android, FFmpeg 9.0.1-fongmi and libplacebo, which gives a reproducible source route. It does not mean those native binaries have already been built or validated in this repository.

### 4. Multi-source test evidence, with a CI caveat

- Run #70 did execute `:catvod:testDebugUnitTest` and the task ended successfully. The CI log does not print individual test names or counts, and the test XML report is not uploaded, so it is not possible to independently confirm from that run that every race test was executed. The test source `CancellationRegistryTest` is present on the tested code SHA and contains a 200-iteration registration-vs-cancel race.
- Keep the Android WebView lifecycle integration tests as the next gap: queued creation vs stop, renderer process gone, nested-child stop, and single callback after timeout/success.

### 5. APK gate

- CI currently validates build logic, CatVod unit-test task, dependency graph, duplicate classes and AAR inventory before javac. The actual app Java compile still fails; the separate MPV runtime APK has not yet been built, and no installable artifact exists.

### Updated next-step order

1. Generate the Media3/API ownership matrix from every javac symbol and map each to its source repository/module and license.
2. Prototype the LG-owned MPV Java/JNI contract independently of the runtime APK packaging; do not import WebHTV-specific bridge implementation wholesale.
3. Build separate reproducible NDK r28.2 and r29 pipelines, then feed real ARM archives through the existing ELF/SONAME/DT_NEEDED/16-KiB verifier.
4. Add a CI artifact upload for CatVod JUnit XML and Android WebView integration test reports, so test execution is auditable.
5. Only after API and bridge inputs are present, rebuild Leanback and Mobile APKs and run device playback/remote-control acceptance tests.

### Change boundary

- This follow-up is still a source/dependency audit and documentation checkpoint. No production source, dependency version, native binary, or runtime package was changed.
- The upstream lock files are used as reproducibility references, not as permission to copy closed implementation code or ship their binary artifacts without license and provenance review.
- PR #1 currently targets the research base `repair/media3-baseline`, remains Draft and unmerged. The `fongmi` baseline remains untouched.

## 2026-12-14 continuation: independent player contract, AVBox, and TV shell audit

### Exact CI state — Run #99
- Re-fetched Android APK workflow run 49197995561 and job 151348625961. The run tested commit b7517b57f96592fb768e41ce7685b0d3e4166c0e on repair/rtmp-classpath-fix and completed failure at 2026-12-14 02:30:03 UTC.
- BuildSrc, cancellation-gate tests, MPV input diagnostics, Media3 classpath checks and duplicate-class checks passed before :app:compileLeanbackDebugJavaWithJavac failed.
- The current log still reports absent FongMi/LG contracts: DecoderMode, DolbyVisionOutputPolicy, DiscMenuController/State, PlaybackSettings, SubtitleContent/Offsets/SelectionState, TrackSelectionRestorer/Util, HlsPlaybackTimeline, IsoDiscPreparation, SubtitleTrackInfo.LiveOutput, MpvPlayer, FFmpeg decoder package, AudioClipReader, TimeshiftTimeline, and timestamped PCM capture types including AudioPcmSource, PlaybackPcmCapture, TimedPcmBuffer and Pcm16MonoConverter.
- APK upload did not run and no artifacts were created. PR #1 is open, targets repair/media3-baseline, and remains unmerged. The fongmi branch head remains 629ab68c2343457d1e323a2e786a9f0767a3b0ca; no changes were made to it.

### 1. Independent player architecture: OwnTV_Core
- Located the separate public repository ahXN00/OwnTV_Core, GPL-3.0, last pushed 2026-12-13. It contains a real PlaybackEngine interface and separate MPV / ExoPlayer implementations; this is a stronger source-level reference than relying on OwnTV's app README alone.
- Its interface publishes playback state as Kotlin StateFlow, includes structured failure information, buffering/stall state, stream metadata, audio/subtitle/video track selection, quality, audio delay, seek and VOD controls. VOD-only operations have explicit no-op defaults for a live engine. PlaybackEngines centralizes app lifecycle, memory-pressure handling and TV background/foreground behavior across player instances.
- Useful LG pattern: define a narrow LG-owned engine-neutral contract and keep MPV/Exo-specific implementation behind adapters. OwnTV's interface is substantially different from LG's existing Java PlayerEngine and FongMi-specific Media3 contract; it does not supply missing LG APIs or MPV native AARs. Treat it as design reference, not a drop-in dependency.
- OwnTV_Core is GPL-3.0. No code was copied. Any later port requires a deliberate license decision and line-by-line provenance review.
- Reference: https://github.com/ahXN00/OwnTV_Core/blob/main/player-core/src/main/java/tv/own/owntv/player/PlaybackEngine.kt

### 2. AVBox: source and license confirmation
- Re-fetched AVBox README, root LICENSE and app/build.gradle.kts. README explicitly identifies AGPL-3.0 and the upstream TVBoxOS relationship. The app build has shared modules, QuickJS, Pyramid, Compose/Material 3, Media3 ExoPlayer/HLS/RTSP, RTMP, FFmpeg decoder and JNI libraries.
- AVBox is useful for parser/runtime module boundaries, Compose UI, URL resolver/retry state machine, local source management and test organization. It is not a permissive-licensed component to transplant into LG: the project is AGPL-3.0 and its upstream attribution/license obligations must be respected.
- Keep AVBox as behavior/architecture reference only unless a project-level license review explicitly approves compatible reuse. No AVBox code or binaries were copied.
- Reference: https://github.com/XiaochangXu/AVBox

### 3. Multi-source compatibility: independent engine comparison
- OwnTV documents M3U, Xtream and Stalker/Ministra sources, line-streamed M3U parsing and streaming JSON parsing; its engine layer chooses MPV for compatibility and Media3/ExoPlayer for fast-start Live TV, with per-content/per-channel preference and fallback.
- LG should keep source parsing independent from playback-engine selection: resolve source metadata and candidate URLs first, then pass a typed play request into the existing LG engine boundary.
- LG already has CatVod and source/extractor infrastructure. Do not replace it with an OwnTV-style IPTV-only parser; add M3U/Xtream/Stalker as optional source adapters only after mapping them to LG's existing channel/VOD models and cancellation generation.
- Reference: https://github.com/ahXN00/OwnTV

### 4. TV shell and the exact 流浪壳子 lead
- Search results identify the product called 流浪壳 as TvMovies, distributed as arm32/arm64 Leanback APKs through third-party download indexes. The surfaced pages describe a TV-first large-screen shell and preconfigured TMDB artwork, but no matching public GitHub source repository or verifiable source license was located in this pass.
- TvMovies/流浪壳 is therefore a visual/interaction reference only. Do not decompile, copy, or use its APK as source code. A user-provided screenshot can guide an independently designed LG layout.
- AVBox is the better source-auditable reference for multi-platform UI and source configuration; Lounge remains the stronger MIT-licensed TV shell architecture reference. LTvLauncher is GPL-3.0 and Flutter/Dart, so its D-pad behavior may be studied but not directly transplanted without license review.
- A separate directory listing mentions CatTV as an AVBox-derived TV shell; because it is a derivative, it requires AVBox/AGPL provenance review and is not a clean independent source candidate.
- References: https://github.com/Gingerbreadfork/lounge ; https://github.com/leanbitlab-org/LtvLauncher ; https://github.com/XiaochangXu/AVBox

### 5. LG implementation boundary and next concrete slice
- The strongest transferable design is a small LG-owned engine facade with explicit capabilities, typed playback failures and state streams; do not adopt OwnTV's full Kotlin interface or rewrite the current Java player manager in one pass.
- First build a symbol ownership matrix from Run #99: (a) ordinary public Media3 classes, (b) FongMi-private Media3 extensions, (c) app-owned subtitle/PCM/HLS/ISO contracts, and (d) MPV Java/JNI/native bridge. Map every call site and expected behavior before creating adapters.
- Prioritize an independently testable ExoPlayer/Media3 path for common formats while keeping unavailable features explicitly gated; preserve transcript/bitmap subtitles, PCM timestamps, disc navigation, ISO/HLS timeline semantics and runtime compatibility checks. No silent no-op stubs.
- Multi-source work should add adapter tests and cancellation/race coverage around existing Source / ParseJob boundaries, not a second retry/resolver layer.
- UI work should remain an LG-owned Compose/Leanback direction; use Lounge for layout architecture and TvMovies screenshots only as visual inspiration. Do not pull AGPL/GPL implementation code into the existing repository without an explicit licensing decision.

### Change boundary for this continuation
- This update is a documentation-only research checkpoint on repair/rtmp-classpath-fix. No production Java/Kotlin, Gradle dependency, runtime AAR, JNI, FFmpeg payload, or APK was changed or produced.
- PR #1 remains open/unmerged and must not be merged until the app compiles and the real native/runtime and both device variants are verified. The fongmi branch remains untouched.
## 2026-12-14 second continuation: exact call-site ownership, MPV test seam, and TV UI migration gate

### Current repository and CI identity
- Re-checked repository branches and PR state. repair/rtmp-classpath-fix now points to 9b85080393979219158c95b06f48f273e9e20240; fongmi remains 629ab68c2343457d1e323a2e786a9f0767a3b0ca; repair/media3-baseline remains 37642f1a97411f6add00e9ce0b1ce81bb6dc1f4f.
- Latest workflow remains Run #99 (49197995561), tested source SHA b7517b57f96592fb768e41ce7685b0d3e4166c0e. It failed at :app:compileLeanbackDebugJavaWithJavac. The docs-only commit 9b85080 is newer than the tested SHA and is ignored by the workflow's Markdown path filter; it has not been built.
- PR #1 remains open and Draft, from repair/rtmp-classpath-fix to repair/media3-baseline. No artifact exists for Run #99. No newer workflow run was present at this check.

### 1. Compile/API ownership matrix refined from real Java call sites
- Re-read app/src/main/java/com/fongmi/android/tv/player/engine/PlayerEngine.java, PlayerManager.java, ExoCommand.java, MpvPlayerEngine.java, SubtitleTranslation.java and AudioSubtitleTranslation.java, then compared them with Run #99's javac diagnostics.
- The missing imports are not dead imports. PlayerEngine itself exposes decoder-mode controls, disc-menu access, subtitle selection/content/offsets, secondary subtitle selection, text and bitmap subtitle observers, translated subtitle insertion, and error classification. Its default SubtitleContent.UNSUPPORTED is only a fallback; the real MPV adapter delegates to getSubtitleContentForSelection and implements retry, visibility, offsets and track-selection behavior.
- Provisional ownership classes for the 50-symbol error set: (A) FongMi-patched Media3 API surface: DecoderMode, DolbyVisionOutputPolicy, DiscMenuController/State, PlayerTransferState.PlaybackSettings, SubtitleContent, SubtitleOffsets, SubtitleSelectionState, VideoTransform and custom TrackSelectionRestorer/TrackSelectionUtil; (B) patched or extra Media3 modules: androidx.media3.decoder.ffmpeg, exoplayer.iso, HlsPlaybackTimeline, SubtitleTrackInfo.LiveOutput, MatroskaSubtitleFileReader and MatroskaExtractor.CueIndex; (C) app/player integration and audio/subtitle contracts: TimeshiftTimeline, PCM source/capture/timestamp types, subtitle transcript sessions and audio extraction orchestration; (D) MPV bridge: MpvPlayer, MpvPlayerConfig, MPVLib, MpvDecoderMode and associated MPV options/events.
- This is a working ownership map, not a claim that every type has been assigned to its original upstream module. Before implementation, capture each full import, method signature and call-site behavior in a checked-in table. In particular, AudioClipReader is imported from androidx.media3.transformer but is not the public standard Transformer API identified in the prior source audit.
- Key consequence: do not attempt to solve the compile failure by creating one generic Compat.java or empty Media3 package stubs. The same Java interface crosses into live subtitles, bitmap cues, translation, decoder controls, ISO navigation and PCM timing.

### 2. OwnTV_Core MPV design: a testable native boundary
- Inspected OwnTV_Core MpvCore.kt, OwnTVPlayer.kt and MpvEngineTest.kt. The app's player does not call dev.jdtech.mpv.MPVLib everywhere directly; it wraps the native library behind an internal MpvCore interface (init/shutdown/destroy, Surface attach/detach, command, typed properties, event/log observers). LibMpvCore is a thin production adapter.
- Unit tests supply a fake MpvCore and drive MPV event sequences without loading JNI. The tests exercise reconnect counts, END_FILE behavior, core destruction/recreation, surface reset and audio-only transitions. This is a valuable test seam for LG's eventual bridge, even though OwnTV_Core is GPL-3.0 and its code must not be copied into LG without a deliberate license decision.
- LG currently has a different packaging boundary: runtime/build.gradle expects app/libs/lib-mpvplayer-release.aar and app/libs/lib-decoder-ffmpeg-release.aar; runtime's MPV profile expects a libplayer.so bridge and the compatibility ID mpv-jni-ffmpeg-shared-v1. The root settings.gradle does not include :runtime in the app build. Keep the standalone Runtime APK and the app-side MPV Player bridge as two separate deliverables/tests.
- Safe LG design candidate: define an LG-owned Java interface around the minimum MPV native operations (surface lifecycle, commands/properties, event callbacks, shutdown), inject a fake implementation into bridge-level unit tests, and only then connect the real implementation to the existing Runtime loader. Do not add the bridge until ABI, FFmpeg topology, host libc++ digest and compatibility ID can be verified.

### 3. Fallback and multi-source: make every retry finite and testable
- OwnTV_Core LiveLadder.kt makes a live tune a finite set of engine/format rungs: Exo HLS, Exo TS, MPV HLS, MPV TS (or the reverse according to user preference). A spent set prevents any rung from being attempted twice; a whole-tune deadline bounds the total black-screen time. ExoLiveWatchdog.kt separately detects no rendered video, rejected signed segments and a stream that never reaches a terminal state even when ExoPlayer itself never raises an error.
- StartFailureLadder.kt separates pure retry decisions (alternate format, catch-up URL form, bounded retry, tolerant demux) from side effects. Tests cover the ladder and prevent an Exo-to-MPV-to-Exo infinite bounce. These are strong behavior references, not code to transplant (GPL-3.0).
- LG already has Source playback-generation checks, ParseJob cancellation and a PlayerManager one-shot MPV-to-Exo fallback path. Therefore the next LG improvement should be a pure, deterministic decision table plus tests around the existing PlayerManager/Source boundaries, not another resolver or an unbounded retry loop.
- OwnTV's README also confirms line-streamed M3U parsing, JsonReader-based Xtream parsing, chunked cancellable refresh and XMLTV streaming. LG should preserve its existing CatVod model and only add source adapters after mapping to LG's current channel/VOD models.

### 4. TV shell/UI: do not start a whole-app Compose migration yet
- Checked LG app/build.gradle and settings.gradle on repair/rtmp-classpath-fix: the app uses the Android application plugin and Leanback variant, but has no Compose plugin/dependencies in the app module; root settings include app and supporting modules, not a Compose TV module. A full Compose conversion would introduce another build/toolchain dimension while the player does not yet compile.
- Better immediate UI reference: Google's android/tv-samples (Apache-2.0), especially JetStreamCompose for catalogue/detail/player screen composition and the Leanback sample for the existing View-based route. The official Compose for TV docs recommend TV Material components and D-pad focus management; focusRestorer preserves the last focused child when moving between rows and sections.
- If LG later chooses Compose, start with one isolated screen/module and test D-pad focus restore on a real TV/emulator before replacing Leanback navigation. Do not mix mobile Material 3 with TV Material 3; do not migrate the player surface before its Media3 contract is stable.
- Lounge remains a MIT-licensed launcher reference, not a video-player dependency. The exact 流浪壳/TvMovies lead still has no verified public source repository/license, so keep it as screenshot/interaction inspiration only.

### 5. Next implementation order and change boundary
- First: write the full 50-symbol ownership table with source import, call sites, required semantics, candidate source/module, license and test needed. This is the highest-leverage blocker because it determines which source files can be restored and which need an LG-owned implementation.
- Second: create an isolated LG MPV bridge contract and fake-core tests without native binaries; keep Runtime packaging and unified FFmpeg verifier unchanged.
- Third: add finite fallback-decision tests around existing source and player code; do not rewrite Source/ParseJob or duplicate CatVod.
- Fourth: keep current Leanback shell stable until the app compiles; prototype one Compose TV screen only after a dependency/toolchain compatibility check.
- Fifth: after real Media3 APIs and MPV runtime inputs exist, build Leanback APK, Mobile APK, and the separate MPV Runtime APK; inspect artifact contents and run device playback tests.
- This continuation changed no production Java/Kotlin, Gradle dependency, native binary or APK. The only repository write is this Markdown research checkpoint on repair/rtmp-classpath-fix. The fongmi branch remains untouched and PR #1 remains unmerged.
## 2026-12-14 third continuation: MPV AAR candidate audit, source compatibility inventory, and UI migration scope

### 1. New MPV AAR lead: TVboxOSC has the missing filenames, but is not a drop-in runtime
- Audited `kukuqi666/TVboxOSC` at tree commit `793e60e6b4f1fb607f728909e8c410eccfdeb736`. Its `engine/core/libs/` contains `lib-mpvplayer-release.aar` (14,669,818 bytes), `lib-decoder-ffmpeg-release.aar` (23,417,470 bytes), and a full set of `lib-*-release.aar` Media3 modules. This is the first verified public repository in this continuation with both exact missing MPV AAR filenames.
- TVboxOSC root license is AGPL-3.0 and its core engine separately includes a GPL-3.0 license file. Do not copy its engine source or redistribute its AARs into LG until component provenance, licenses, and obligations are reviewed.
- Its root build computes `MPV_RUNTIME_ID` as SHA-256 of the two AAR byte streams. Its runtime manifest declares contract `tvbox-mpv-split-ffmpeg-v1`, package namespace `com.kukuqi.tvbox.runtime.mpv`, and `arm64-v8a` only. Its own `RuntimeModule` uses that contract; this does not match LG's package `com.fongmi.runtime.mpv`, contract `mpv-jni-ffmpeg-shared-v1`, or LG's arm64 + arm32 runtime profiles.
- TVboxOSC's checked-in `MpvPlayerEngine` uses a narrower adapter surface (`setDecode`, subtitle add/style, audio-output callback, track changes and bounded HLS retry). LG's current `MpvPlayerEngine` additionally calls transcript content/offset/visibility/retry APIs, decoder modes, video-output options and other custom player hooks. The AAR method-level compatibility has not been proven; source call-site similarity is not proof of binary API compatibility.
- Therefore: this is a high-value lead for provenance and interface comparison, not a safe binary drop-in. Do not copy its AARs into `app/libs`, do not use its runtime APK, and do not alter LG's compatibility ID to make installation appear successful. Next safe check is to compare AAR class signatures and native ELF dependency/SONAME topology against LG's expected bridge before considering any licensed reuse.
- Public reference: https://github.com/kukuqi666/TVboxOSC ; AAR directory: https://github.com/kukuqi666/TVboxOSC/tree/main/engine/core/libs ; root license: https://github.com/kukuqi666/TVboxOSC/blob/main/LICENSE ; root build pins the AAR pair by SHA-256.

### 2. LG's current MPV packaging gap is now exact
- Re-read the current `repair/rtmp-classpath-fix` tree. `app/libs` contains only `hook-release.aar` and `tvbus-release.aar`; there is no `lib-mpvplayer-release.aar`, no `lib-decoder-ffmpeg-release.aar`, and no other Media3 AARs committed in this branch.
- `runtime/build.gradle` expects those two missing files when building the separate MPV runtime APK. `AbiApkPackaging.RUNTIME_PROFILES.mpv` declares `libplayer.so` and compatibility ID `mpv-jni-ffmpeg-shared-v1`; the host excludes `libplayer.so`/`libmpv.so` from its own APK. `VerifyMpvNativeTask` expects both AARs and checks their host-library pair for each ABI, but the main native packaging verifier is explicitly commented as temporarily disabled because the AARs are unavailable.
- The root `settings.gradle` already has a pinned WebHomeTV Maven repository for `1.11.0-alpha01-fongmi`; this is why blindly adding a second Media3 dependency is not a solution. The app resolves standard Media3 classes, while the javac failure includes FongMi-private/app integration APIs and a separate MPV bridge. Keep the Media3 fork artifact problem separate from the missing MPV AAR problem.

### 3. Multi-source inventory: important features already exist; do not duplicate them
- `VodConfig` supports JSON TVBox-style config, `urls` depot lists, live/wall/site/parser sections, Spider JAR loading via `BaseLoader.parseJar`, and Node runtime config loading. `LiveConfig` supports text and JSON live config, depot lists and Spider JAR loading.
- `LiveParser` recognizes M3U (`#EXTM3U`, `#EXTINF`) and JSON live lists, and parses extended line options including `#EXTHTTP`, `#EXTVLCOPT`, headers, user-agent, referer, format and parse hints. This is already a real compatibility layer, not a blank shell.
- `ParseJob` already has a one-shot completion gate, cancellation registry for OkHttp calls, scheduled parse timeout, bounded executors, `shutdownNow`, and main-thread WebView cleanup. `Source` separately uses playback-generation invalidation and a 30-second bound for concurrent episode URL extraction, and cancels Thunder/extractor work when stopped.
- Next multi-source work should be targeted compatibility tests for M3U edge cases, depot/config normalization, Spider JAR and Node load failure, and cancellation races. Do not add another generic parser or resolver/retry layer until a failing fixture proves a missing format.

### 4. TV UI architecture: retain separate device entry points and modernize one leaf screen
- `app/src/leanback/.../HomeActivity.java` is a dedicated Leanback home activity using `ArrayObjectAdapter`, `HorizontalGridView`, `ItemBridgeAdapter`, and presenter-based rows. `app/src/mobile/.../HomeActivity.java` is a separate mobile activity using fragments and a bottom navigation bar. The shared player/source logic already sits in `app/src/main`.
- Current Leanback home layout uses horizontal content rows and TV focus boundaries; there is no Compose plugin or TV Material dependency in the app module. Do not replace the home activity or player screen while the player API cannot compile.
- Current official Android guidance recommends migrating individual screens gradually, and specifically recommends TV-specific `androidx.tv` components rather than mobile Material 3. The JetStream sample demonstrates TV carousels, immersive lists and TV Material cards. A first LG prototype should be a standalone settings/about/empty-state screen with explicit initial focus and row focus restoration, not a full home/player rewrite.
- References: Android migration guide https://developer.android.com/training/tv/playback/leanback/migrate-to-compose ; JetStream sample https://github.com/android/tv-samples/tree/main/JetStreamCompose ; TV playback docs https://developer.android.com/media/media3/ui/androidtv .

### 5. Updated five-track order and change boundary
- Build: do not rerun the same failed source commit. First recover a verified, licensed Media3/FongMi API source and a compatible MPV bridge/AAR pair; then rerun the Leanback compile gate.
- Player: compare the TVboxOSC AAR API and native payload as a candidate only; prefer reproducing the correct FongMi bridge from auditable source and matching LG's exact runtime contract.
- Multi-source: add tests to existing TVBox/Depot, M3U and ParseJob paths; only add new parser support for a demonstrated unsupported fixture.
- TV shell: preserve Leanback and the mobile variant; prototype one isolated TV Material screen after the player build stabilizes.
- Release: build the host TV APK and mobile APK for both supported ABIs, then build the separate MPV Runtime APKs; validate package name, signature, contract, payload digest, ABI, SONAME/DT_NEEDED and real playback before calling the build complete.
- This continuation changed only this Markdown research log on `repair/rtmp-classpath-fix`. No AARs were copied, no production Java/Kotlin or Gradle dependencies were changed, no runtime APK or host APK was produced, `fongmi` remains untouched, and PR #1 remains unmerged.
## 2026-12-14 fourth continuation: official MPV runtime availability, signer gate, and Media3 artifact split

### 1. Official FongMi MPV runtime APKs are available for both ABIs
- Queried the official `FongMi/Release` module release (`module`, updated 2026-12-06). It publishes `runtime-mpv-1.1.6-arm64-v8a.apk` (18,422,230 bytes; SHA-256 `ddf409fe596845341d41a7717d453275ba9c09bf93d3fc61e7b79d19eb8399b2`) and `runtime-mpv-1.1.6-armeabi-v7a.apk` (15,194,687 bytes; SHA-256 `134d3a6f1819d477a57d6ec13abbc07677bcda321ce7cd32ddb88d4fb84ad061`). Official module release page: https://github.com/FongMi/Release/releases/tag/module .
- LG's RuntimeModule confirms the official family uses package `com.fongmi.runtime.mpv` and compatibility ID `mpv-jni-ffmpeg-shared-v1`, matching LG's declared module identity. This is a stronger reference than the unrelated TVboxOSC module.
- However, LG's RuntimeModule.verifyPackage() compares the installed runtime APK signer set with the host app signer set and rejects mismatch (`Invalid runtime signer`). LG debug builds use Gradle's default debug signing key. The official FongMi runtime is signed by FongMi's release key, not LG's debug key; therefore it cannot be assumed installable/usable with LG debug APKs. Even if signatures were aligned, LG additionally verifies the runtime's embedded `libc++_shared.so` SHA-256 against the host APK and checks the ABI, module/package/version, compatibility ID, library path, payload size, payload SHA-256 and ELF ABI.
- Result: do not simply download/install the official MPV runtime into LG. Use its public APKs as a version/ABI/payload reference; build LG's own runtime APKs with LG's own signing identity and the exact host libc++ pair, or deliberately design and security-review a trusted signer allow-list before any signer policy change. Never weaken the current signer or payload checks just to make the module load.

### 2. The Media3 dependency graph has an intentional but consequential split
- LG's `gradle/libs.versions.toml` pins the main Media3 bundle to `1.11.0-alpha01-fongmi`, but sets `media3Published = 1.11.0-alpha01` for `media3-transformer` and `media3-muxer`.
- `app/build.gradle` resolutionStrategy explicitly forces every `androidx.media3` module to the FongMi version except `media3-transformer` and `media3-muxer`. The pinned WebHomeTV Maven repository snapshot contains FongMi-version common, exoplayer, extractor and UI artifacts, but no `media3-transformer` or `media3-muxer` artifacts at that FongMi version.
- Run #99's javac output specifically reports missing `androidx.media3.transformer.AudioClipReader`, alongside missing app/player-owned `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer` and `Pcm16MonoConverter`. The version split is a strong lead for `AudioClipReader`, but it is not yet proof that changing transformer coordinates is valid: the pinned Maven repo has no matching FongMi transformer artifact. Do not force the unavailable version and create a new resolution failure.
- Other missing types (`DecoderMode`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `DiscMenuController`, `SubtitleTrackInfo`, `HlsPlaybackTimeline`, `CueIndex`, `TimeshiftTimeline`, `MpvPlayer`) span different artifacts and app modules; one transformer fix will not solve the compile failure.
- Next Media3 action: build a type-to-artifact table from each import and method use, then either restore the exact matching patched artifacts/source modules from an auditable compatible upstream snapshot or implement clearly app-owned adapters where the contract is genuinely LG-owned. Keep standard Transformer/Muxer upstream artifacts until a complete compatible fork build exists.

### 3. Build state rechecked against the actual run and PR
- Latest run remains #99 (`49197995561`) on source SHA `b7517b57f96592fb768e41ce7685b0d3e4166c0e`, failed at `:app:compileLeanbackDebugJavaWithJavac`. Run #98 was cancelled and #97 failed. No newer run was present.
- PR #1 remains open and Draft, not merged. `fongmi` remains at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`; `repair/rtmp-classpath-fix` at the start of this continuation was `8247bd02c924d629664940e71dd876f8f1cf6780`.

### 4. Multi-source tests: current implementation is present, fixture coverage is thin
- The repo tree currently has cancellation-focused JVM tests (`CancellationRegistryTest`, `ParseCompletionGateTest`, `PlaybackGenerationTest`) and MPV ELF validation tests (`MpvNativeLibrariesTest`). No dedicated `LiveParserTest`, M3U fixture suite, JSON live config fixture suite, or Spider/Node compatibility test suite was found in the current tree.
- The LiveParser implementation already parses M3U `#EXTM3U`/`#EXTINF`, JSON, and extended header/options such as `#EXTHTTP` and `#EXTVLCOPT`. Add small fixture-based regression tests for quoted attributes, channel groups, URL headers, blank lines, malformed entries, and JSON shape variations before adding new parser code.
- Existing cancellation tests are a good base; add one end-to-end test proving cancellation of a live parse cannot publish stale channels after a newer source has become active. Keep existing bounded cancellation and generation invalidation behavior.

### 5. TV shell and change safety
- Rechecked the Leanback HomeActivity and layout. The current home is presenter-based with RecyclerView/HorizontalGridView rows, header, history and VOD presenters, and selection listeners that change toolbar visibility based on the focused row. This is a suitable stable TV shell; the immediate visual prototype can be one presenter/card style adjustment after compile is restored, not a new framework migration.
- FongMi Release 5.9.3 is the latest listed release in the current query; release notes include ongoing subtitle/audio translation and module updates. This confirms the upstream feature line is active, but it does not make its binaries interchangeable with LG's signing/runtime setup.
- This continuation only updates this Markdown research checkpoint. No AAR or APK was copied, no signing/compatibility validation was weakened, no production source or dependency was changed, no build was launched, `fongmi` remains untouched and PR #1 remains unmerged.
## 2026-12-14 fifth continuation: exact compiler inventory, upstream source parity, and fallback assessment

### 1. Re-read the full Run #99 javac diagnostics (not only the first errors)
- The latest available CI job log (job `151348625961`, run #99) contains a broad compile-time API gap. Missing classes include `DecoderMode`, `DiscMenuController`, `DolbyVisionOutputPolicy`, `DiscMenuState`, `PlaybackSettings`, `MediaChapter`, `MediaEdition`, `TrackSelectionRestorer`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo` and its `LiveOutput`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `CueIndex`, `AudioClipReader`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`, `MpvPlayer`, `MpvPlayerConfig`, and `MpvPlayer.AudioPassthroughChange`.
- The same missing imports appear in current upstream `FongMi/TV` branch `fongmi` at commit `e31a664b0fe55dcce2a60de711247c4599d6168d` (2026-12-10). LG's `PlayerEngine`, `MpvPlayerEngine`, and `AudioSubtitleTranslation` are using the same general upstream API family; the issue is not just arbitrary LG-only imports.
- Important correction: `AudioPcmSource`, `PlaybackPcmCapture`, and `TimedPcmBuffer` are also imported by upstream FongMi `AudioSubtitleTranslation.java`; they are not merely LG's invented types. The current upstream MPV engine wraps its capture tap with `BufferedPlaybackPcmCapture`.

### 2. Pinned WebHomeTV Media3 fork is not a complete proof of the API set required by current FongMi TV
- LG `settings.gradle` points to immutable WebHomeTV commit `0eedf2f806dd569c95c82269945bb8ce30a5d495`, whose `third_party/media-lock.json` pins Media3 source commit `e3e922d5c01bc0b564849940fe589daf37360d15` and lists a finite set of patched artifacts/patches.
- Inspected the exact upstream `FongMi/media` release branch at commit `2bc207851df311340767e913931ca7b28cab1794` and the WebHomeTV fork branch `media/release-1.11.0-alpha01-fongmi` at commit `e3e922d5c01bc0b564849940fe589daf37360d15`. The expected source paths for `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `DecoderMode`, `DiscMenuController`, `SubtitleTrackInfo`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, and `AudioClipReader` were not present in either Media3 source tree.
- This means merely changing the Media3 version to the pinned `1.11.0-alpha01-fongmi` cannot restore every missing type. The current TV source imports APIs that are not found in the inspected public Media3 release source trees. We must locate the actual published companion artifacts or the exact source/module commit that supplies these classes before altering dependencies.
- `media3-transformer` and `media3-muxer` are on the standard published version in LG's catalog; `AudioClipReader` is a FongMi-specific import in current TV source, not a standard class established by this audit. A version-only change is therefore not a justified fix.
- `androidx.media3.mpvplayer.MpvPlayer` and `MpvPlayerConfig` belong to the companion MPV player library, not the standard Media3 modules. The official FongMi runtime APK is a separate installable runtime and does not by itself supply these Java compile-time class signatures.

### 3. NewTV2 provides a deliberate fallback, but with feature loss
- Inspected `ctowl2018/NewTV2` commit `350d6301e18c5a695d6bcc134859635b60882e2c`. It moved `DecoderMode`, `SubtitleContent`, `SubtitleOffsets`, and `SubtitleSelectionState` into app-owned `com.fongmi.android.tv.player.compat` classes instead of depending on Media3-private packages.
- Its `SubtitleContent` explicitly returns `UNSUPPORTED`/`LOADING` with no transcript entries; its source comment explains that the subtitle transcript panel remains visible only to show an unsupported message after dropping the private transcript implementation.
- This is a possible compatibility fallback for a deliberately reduced Exo-only build, not a drop-in fix for LG: it does not restore the full subtitle transcript implementation, and it does not supply the missing MPV player API, ISO disc, HLS timeline, transformer audio reader, or PCM capture contracts. Do not transplant this fallback wholesale while claiming feature parity.

### 4. Build / multi-source / TV shell status
- Run #99 remains the latest completed workflow and fails in Java compilation. The full log confirms the compile problem is a multi-artifact API gap, not one missing import or the previously suspected transformer version split alone.
- Multi-source code remains present and cancellation-focused unit tests exist, but dedicated M3U/JSON fixture tests are still absent. No parser code changes are justified without a failing fixture.
- Leanback HomeActivity remains a stable presenter/RecyclerView TV shell; do not migrate the whole shell while the player cannot compile.

### 5. Next action and safety decision
- Highest-priority task is to find the exact companion artifact publication/provenance that current FongMi TV expects for `androidx.media3.*` extensions and `androidx.media3.mpvplayer.*`, including AAR/POM/module/checksum and ABI/runtime mapping. Compare artifact class signatures against every missing type before adding it.
- Search results and public source do not yet establish a complete compatible artifact set. Therefore this checkpoint intentionally makes no dependency or source-code edit, does not add compatibility stubs, does not copy GPL/AGPL code, does not alter signer checks, and does not trigger a speculative CI build.
- This section is documentation-only. `fongmi` remains untouched; PR #1 remains Draft/unmerged; no APK exists.
## 2026-12-14 sixth continuation: MPV Java API compatibility, upstream dependency visibility, and test reference audit

### 1. FongMi's missing Media3 extension is a known public build blocker
- FongMi/TV issue #703 (opened 2026-07-07) reports the same missing `MediaChapter`, `MediaEdition`, `androidx.media3.ui.danmaku.DanmakuConfig`, ExoPlayer classes, and resource-link errors seen in downstream builds. FongMi's only comment on the issue was `沒開源了哦` (not open-sourced anymore). This is direct evidence that the missing dependency set is not available as a complete public drop-in package from that upstream issue thread.
- Current public `FongMi/TV` branch `fongmi` at `e31a664b0fe55dcce2a60de711247c4599d6168d` has an optional `if (file('test.gradle').isFile()) apply from: 'test.gradle'` hook, but no committed `test.gradle`. Its `app/libs` tree contains only `hook-release.aar` and `tvbus-release.aar`; its public app dependency block has the legacy `androidx.media:media` entry and no declared Media3 module bundle. Therefore the public branch alone does not expose a reproducible dependency manifest for the current private Media3/MPV extensions.
- `FongMi/media` release is a separate Apache-2.0 Media3 source fork, but its inspected public tree does not contain the exact extension types required by the current TV source. Do not confuse the public Media3 source fork with the missing private/companion extension layer.

### 2. MPV Java implementation candidates are real, but not drop-in compatible
- WebHomeTV commit `0eedf2f806dd569c95c82269945bb8ce30a5d495` contains a substantial `androidx.media3.mpvplayer.MpvPlayer` source file and `MpvPlayerConfig` source. This is useful as a reviewable implementation reference, but it is app-owned source under the WebHomeTV GPL-3.0 project, not an AAR that can be assumed to match LG's API.
- API comparison shows the WebHomeTV `MpvPlayerConfig` builder uses `builder(Context)`, `configDir`, `cacheDir`, `userAgent`, `referer`, `hwdec`, and related settings. LG's FongMi-derived `MpvUtil` expects `new MpvPlayerConfig.Builder()` plus `setDataSourceFactory`, `setDefaultFontDirectories`, `addConfigDirectory`, `setProxyUrl`, `addTlsCaFileFromAsset`, and `addAndroidSubtitleOptions`. These contracts do not match; direct source import would require a deliberate adapter and full API audit.
- The `bkhq/tvbox` backup Media3 MPV module at commit `d54e38183fae27c8abbe8128903865b92cd54652` is another source candidate, but its `MpvPlayerConfig.Builder` and `MpvPlayer.Builder` use older APIs (`setDefaultUserAgent`, `setDecode`, etc.) and do not expose the LG-required playback PCM capture, motion interpolation, subtitle transcript/live-output, and current Dolby Vision control surface. Its license was not established in the inspected tree. Not a drop-in candidate.
- TVboxOSC still has the two AAR filenames LG needs, but its runtime identity/package/ABI profile differs from LG's, and no class/API compatibility has been established. Treat as an artifact investigation lead only.

### 3. Alternative engine and test research
- AVBox is AGPL-3.0. Its current tree contains 154 app unit-test files, including a substantial ISO/BDMV test suite (64 ISO-related engine source files) and tested HLS retry / source-policy logic. Good reference for finite retry policies, bounded source fallback, and fixture-based ISO testing; do not transplant code without an explicit AGPL compatibility decision.
- NewTV2's app-owned `DecoderMode` and `SubtitleOffsets` are small value types that can be reimplemented independently if LG deliberately decouples these settings from Media3-private types. Its `SubtitleContent` fallback explicitly drops transcript parsing and returns `UNSUPPORTED`; it is not feature-equivalent and does not address MPV PCM/transformer/ISO interfaces.

### 4. Multi-source and TV UI status
- LG `LiveParser` already handles `#EXTM3U`, `#EXTINF`, `group-title`, `#EXTHTTP`, `#EXTVLCOPT` cookie/origin/user-agent/referrer, and `#KODIPROP`; the current tree still has no dedicated `LiveParser` or M3U fixture tests. Keep parser code unchanged until fixtures establish a reproducible gap.
- The LG app tree has JVM tests for cancellation and MPV native-library validation but no `app/src/test` suite for parser/config normalization. The next safe parser task is to establish an app unit-test source set and build fixtures for M3U/JSON edge cases before changing parsing behavior.
- The Leanback TV shell remains separate from the player-engine issue. AVBox and Lounge are design/architecture references only; no production UI rewrite is justified before host compilation is restored.

### 5. Decision
- Do not add the WebHomeTV or bkhq MPV Java source as a quick fix. Their public APIs differ materially from LG's current FongMi-derived call sites, and their license/provenance obligations must be respected.
- The most realistic paths are now: (A) find an explicitly distributable, exact-version companion artifact set with documented signatures; or (B) deliberately reduce the player feature surface and implement LG-owned interfaces/adapters, accepting and documenting lost features. Do not claim feature parity if choosing B.
- No production code, dependencies, AARs, native binaries, or signer rules were changed in this checkpoint. Documentation only; `fongmi` remains untouched, PR #1 remains Draft/unmerged, and the latest CI run remains #99 failure.