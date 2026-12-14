# LG-TV-Player Media3 API recovery matrix — 2026-12-14

## Executive finding

The current compile failure is primarily a **missing / mismatched compile-time dependency bundle**, not evidence that LG's player implementation is independently broken.

At Run #107 (source commit `01738cf6a3c9c037b04659d45725a6b0d8f5e0b5`), javac emitted 300 `error:` diagnostics across 12 source files. The error families map to custom Media3/FongMi contracts, Exo extensions, subtitle/audio processing, and the separate MPV Java player API.

A direct comparison against the current public upstream `FongMi/TV@ebb3b5b01325cd16da93e07646368e6df3a055c9` found that 16 of 17 inspected player-related files are byte-for-byte identical to LG's repair branch. The one difference is `PlayerManager.java` (LG file is 99,952 bytes; upstream is 99,526 bytes), which still imports the same private API families. Therefore, do not rewrite the matching player files to work around missing artifacts until the dependency provenance is resolved.

## Ten workstreams completed

### 1. Exact compiler failure inventory

Run #107: https://github.com/luo1762531/LG-TV-Player/actions/runs/49297338138

- Run conclusion: `failure`.
- The Android TV Leanback Java compile failed; APK upload was skipped.
- Total javac error diagnostics: **300** across **12** source files.
- Error counts by file:

| Source file | Diagnostics |
|---|---:|
| PlayerManager.java | 96 |
| PlayerEngine.java | 48 |
| AudioSubtitleTranslation.java | 33 |
| PrefetchedAudioSubtitleTranslation.java | 30 |
| RealtimeAudioTranslation.java | 27 |
| SubtitleFileContent.java | 21 |
| ExoCommand.java | 9 |
| MpvScriptSession.java | 9 |
| SubtitleTranslation.java | 9 |
| ExternalFont.java | 6 |
| SubtitleTranslationCache.java | 6 |
| TimeshiftPlayback.java | 6 |
| **Total** | **300** |

Tests and setup before javac succeeded: BuildSrc tests, playback/parse cancellation tests, Google Maven endpoint checks, MPV input diagnostics and Media3 compile-classpath diagnostics. Only the JUnit report artifact exists; no APK artifact exists.

### 2. Upstream source parity check

Compared these LG files against the current public FongMi branch. They are byte-for-byte identical:

- `PlayerEngine.java`
- `PlayerEngineFactory.java`
- `ExoPlayerEngine.java`
- `MpvPlayerEngine.java`
- `PlayerSetting.java`
- `AudioSettingPanel.java`
- `VideoSettingPanel.java`
- `TimeshiftPlayback.java`
- `SubtitleTranslation.java`
- `PrefetchedAudioSubtitleTranslation.java`
- `AudioSubtitleTranslation.java`
- `RealtimeAudioTranslation.java`
- `SubtitleFileContent.java`
- `SubtitleTranslationCache.java`
- `ExternalFont.java`
- `ExoCommand.java`

`PlayerManager.java` differs, but both versions import the missing private Media3 contracts. This is evidence that the main source pattern is inherited from upstream; it is not a guarantee that upstream's public repository is independently buildable.

Upstream reference: https://github.com/FongMi/TV/tree/ebb3b5b01325cd16da93e07646368e6df3a055c9

### 3. Current app/libs inventory

The current LG repair branch and current FongMi upstream branch both contain only:

- `app/libs/hook-release.aar`
- `app/libs/tvbus-release.aar`

Neither tree contains the Media3 AARs or MPV player Java archive required by the source imports. The application Gradle file does include `fileTree(dir: "libs", include: ["*.aar"])`, but that only picks up files that are actually present.

### 4. Ignore/build-input check

The upstream `.gitignore` ignores `lib-*.aar`, but that pattern does **not** explain the absence of `media3-common.aar`, `media3-exoplayer.aar`, etc. Those filenames do not match `lib-*.aar`. The current tree itself confirms the AARs are absent; do not assume they are merely hidden by this ignore rule.

### 5. Official FongMi Media3 base repository

Repository: https://github.com/FongMi/media

- Branch: `release`
- Inspected commit: `2bc207851df311340767e913931ca7b28cab1794`
- Repository license metadata: Apache-2.0
- Its 8,613-entry source tree contains the standard Media3 modules, but no source files for the queried private app contracts: `DecoderMode`, `DiscMenuController`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `TimeshiftTimeline`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, PCM capture types, or the MPV player bridge.

Conclusion: this repository is a Media3 base/fork, not the complete source owner for every FongMi app-private type referenced by the current TV app.

### 6. Historical AAR snapshot located — not safe as a drop-in

Repository snapshot: https://github.com/tongxunlu/2026-07-09-fongmi-with-media3/tree/fongmi

- Snapshot commit: `3f3f7dfa3def514d66b75526044f9377a64eb597`
- Commit date: 2026-07-07
- App version in the snapshot: 5.5.6
- It contains 13 Media3 AARs, including `media3-common.aar`, `media3-exoplayer.aar`, `media3-exoplayer-hls.aar`, `media3-mpvplayer.aar`, `media3-ui.aar`, and supporting artifacts.
- The 13 Media3 AARs total approximately **21.49 MiB**, plus a separate `mpv-android.jar`.

Why not import them now: the snapshot's `PlayerEngine.java` is only 928 characters and exposes a much smaller interface. Current LG's corresponding interface is 5,459 characters and uses the newer subtitle, decoder, disc-menu, PCM and player contracts. The old snapshot is useful evidence of an earlier bundled build arrangement, but it is not a verified binary match for the current 5.9.3-era source. No AAR from this snapshot was copied into LG.

### 7. MPV JNI source route

Repository: https://github.com/FongMi/mpv-android

- Branch: `fongmi`
- Inspected commit: `1f97d5feb73394badb6adb9840fec23cd9e45d89`
- License metadata: MIT for the Java/JNI wrapper source; native dependencies retain their own licenses.
- `MPVLib.kt` exposes native create/init/destroy, surface lifecycle, command/property access, observer events, and PCM capture methods (`supportsAudioPcm`, `setAudioPcmCapture`, `readAudioPcm`).
- Its README explicitly says the project is **not** an importable AAR/library. It points integrators to `MPVLib`, `BaseMPVView` and native source as implementation references.

This can support an LG-owned JNI adapter, but it does not supply `androidx.media3.mpvplayer.MpvPlayer`, `MpvPlayerConfig`, `MpvDecoderMode`, `MpvEdl`, or the Media3 adapter layer currently imported by LG.

### 8. Runtime APK is separate from compile-time player API

The official FongMi Release module tag currently publishes MPV Runtime APKs for both ARM ABIs:

- `runtime-mpv-1.1.6-arm64-v8a.apk`
- `runtime-mpv-1.1.6-armeabi-v7a.apk`

Release page: https://github.com/FongMi/Release/releases/tag/module

This confirms the upstream product distributes MPV runtime separately. It does not satisfy host-app javac imports. LG still needs compile-time Java wrapper classes in its app/module, plus a separately verified runtime payload and JNI ABI contract.

### 9. Native ELF audit cross-check

The workflow's shell audit extracts PT_LOAD alignments with:

`readelf -lW "$so" | awk '$1 == "LOAD" { print $NF }'`

It fails alignments below 0x4000, but an ELF with **zero** LOAD lines leaves the inner loop empty and can pass this particular shell check.

The stronger BuildSrc implementation already rejects an empty PT_LOAD list with `Missing ELF PT_LOAD segment` and validates each segment's alignment and mapping. The workflow shell check should be hardened to fail if no LOAD segment was seen, but this pass intentionally did not change the workflow because a push would trigger another known-failing Android compile and the audit job is gated to manual dispatch.

### 10. Branch, PR and artifact safety

- Repair branch: `repair/rtmp-classpath-fix`.
- Main `fongmi` branch remains at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`.
- PR #1 remains open and Draft, unmerged: https://github.com/luo1762531/LG-TV-Player/pull/1
- Run #107 has only `LG-TV-Player-JUnit-reports`; there is no APK artifact.
- No production Java/Kotlin, Gradle dependency, AAR, native payload, signing rule or workflow file was changed in this pass.

## Missing API ownership matrix

| API family | Confirmed LG call sites | Likely owner/boundary | Recovery direction |
|---|---|---|---|
| `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `PlaybackSettings`, `VideoTransform`, `TrackSelectionRestorer` | PlayerEngine, PlayerManager, PlayerSetting, ExoCommand, ExoPlayerEngine, MpvPlayerEngine | Shared player contract plus Exo-specific adapter | Recover exact API source/artifact or introduce LG-owned value/adapter types with parity tests |
| `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, `DefaultSubtitleContentLoader`, `MpvSubtitleContentLoader`, `SubtitleFontFile`, `AndroidFontConfig` | PlayerEngine, PlayerManager, SubtitleTranslation, SubtitleFileContent, SubtitleTranslationCache, ExternalFont | Shared subtitle contract; Exo and MPV loaders are separate adapters | Preserve text/bitmap/transcript content, offsets, selection and font metadata; do not replace with strings or empty states |
| `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`, `BufferedPlaybackPcmCapture`, `CapturingAudioProcessor` | AudioSubtitleTranslation, RealtimeAudioTranslation, ExoPlayerEngine, MpvPlayerEngine | Shared PCM contract with separate Exo processor and MPV capture adapters | Preserve sample format, channels, plane/sample counts and timestamps; test real PCM flow |
| `HlsPlaybackTimeline`, `TimeshiftTimeline`, `CueIndex`, `AudioClipReader`, `MatroskaSubtitleFileReader` | PlayerManager, TimeshiftPlayback, PrefetchedAudioSubtitleTranslation, SubtitleTranslation | Exo/HLS/Matroska/Transformer extensions | Restore time-window and cue semantics; test seek/window changes and subtitle/audio clip alignment |
| `IsoDiscPreparation`, `IsoNavigationPlayerController` | ExoPlayerEngine, PlayerManager | Exo ISO navigation adapter | Keep chapter/edition/menu state and navigation behavior |
| `FfmpegMotionInterpolationController`, FFmpeg decoder package | ExoPlayerEngine, PlayerManager, video settings | Exo FFmpeg extension | Match renderer/decoder version and native runtime; do not infer support from base Media3 |
| `MpvPlayer`, `MpvPlayerConfig`, `MpvDecoderMode`, `MpvEdl`, nested audio/video output options | PlayerEngineFactory, MpvPlayerEngine, PlayerManager, MpvScriptSession, AudioSettingPanel, VideoSettingPanel | Separate MPV Java player wrapper over MPVLib/JNI | Build/port an LG-owned wrapper; keep native Runtime verification separate |

## Recommended next sequence

1. Obtain a verifiable source or build provenance for the exact current Media3 app extensions used by the upstream 5.9.3-era code. Do not treat the July 5.5.6 AARs as compatible.
2. In parallel, map the exact current MPV Java wrapper API to the pinned `FongMi/mpv-android` JNI source. The native MPV Runtime APK alone is insufficient.
3. Build a compile-only API compatibility test for the exact AAR/JAR set before changing any production player source.
4. If exact source cannot be recovered, create LG-owned interfaces in a dedicated module and port one capability group at a time, preserving current semantics.
5. Only after the dependency graph compiles should app-level parser/player tests and full Leanback/Mobile APK builds be expanded.
6. Keep `fongmi` untouched and PR #1 Draft until both compile and runtime validation pass.



## LG-specific PlayerManager delta retained

The only difference among the 17 compared player-related files is `PlayerManager.java`. LG's version adds a guarded MPV-to-Exo fallback for `PlaybackException.ERROR_CODE_DECODING_FAILED` as well as the existing DRM-license fallback. The guard prevents repeated fallback for the same media item and resets for a new item. The upstream version only handles the DRM-license case.

This is an LG-specific behavior improvement, not the source of the 300 missing-symbol diagnostics. Preserve it during dependency recovery and add focused tests for: (a) MPV decoder failure triggers one Exo fallback; (b) Exo initialization/query errors do not trigger that fallback; (c) the same item cannot repeatedly fall back; and (d) a new media item resets the guard.


## 2026-12-14 seventh continuation: Run #107 truth, workflow audit gating, and reproducible native build route

### 1. Repository and PR state refreshed
- Repository default branch is still `fongmi`; its observed tip is `629ab68c2343457d1e323a2e786a9f0767a3b0ca`.
- PR #1 remains open and Draft, with head `repair/rtmp-classpath-fix` and base `repair/media3-baseline`. The PR head advanced to `f8c42da76b2aad296c9c9994294218a31207c6e2` after Run #107; therefore Run #107 does not validate the current PR head.
- Run #107 (ID `49297338138`) was triggered by push on `01738cf6a3c9c037b04659d45725a6b0d8f5e0b5`, failed in `:app:assembleLeanbackDebug`, and uploaded no APK. The preceding runs #106 failed and #105/#104 were cancelled.

### 2. Run #107 test gates passed, but the app still does not compile
- BuildSrc unit tests, Google Maven endpoint check, CatVod playback/parse cancellation tests, MPV integration-input diagnostic, and Media3 compile-classpath diagnostic all passed.
- The Android TV Debug APK step failed. The optional MPV AAR audit job was **skipped**, because its job condition is `github.event_name == 'workflow_dispatch'` and Run #107 was a push event. Thus the candidate AAR has not been validated by this workflow.
- The javac log reports 300 diagnostic lines. The distinct missing API families include:
  - Media3 common/player: `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `PlayerTransferState.PlaybackSettings`, `TrackSelectionRestorer`.
  - Subtitle: `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo.LiveOutput`, `DefaultSubtitleContentLoader`, `SubtitleFontFile`, `AndroidFontConfig`, `MatroskaSubtitleFileReader`, `MpvSubtitleContentLoader`.
  - Playback/source: `HlsPlaybackTimeline`, `IsoDiscPreparation`, `TimeshiftTimeline`, `CueIndex`, `VideoTransform`, `TrackSelectionUtil`.
  - MPV/FFmpeg: `androidx.media3.mpvplayer.MpvPlayer`, `AudioPassthroughChange`, `FfmpegMotionInterpolationController`.
  - Transformer/audio: `AudioClipReader`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`.
- This is not a one-module dependency omission. The next compile recovery must map each API to its actual source/artifact owner and binary contract; no empty stubs or version-only changes.

### 3. Workflow audit gating issue
- `.github/workflows/android.yml` has an `mpv-aar-audit` job guarded by `if: github.event_name == 'workflow_dispatch'`. Normal push runs never execute it, so CI green diagnostics do not prove AAR compatibility.
- The audit script also requires all four ABIs (`arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`) and fails if any is absent. Before relying on that gate, verify the release asset's documented ABI support and decide whether LG's shipping target requires only ARM ABIs or all four. Do not weaken the gate without recording the target ABI policy.
- There is no discovered GitHub dispatch action available through the connected GitHub tool set in this session. Do not claim the manual audit was run.

### 4. Stronger native build reference: WebHomeTV
- Current public WebHomeTV build documentation provides a much more reproducible route than the standalone candidate AAR: immutable Media3/NextLib Maven artifacts, a Media3 lock and patch series, a separate MPV native lock, scripts to rebuild FFmpeg/MPV/libplacebo and the MPV JNI bridge, per-ABI packaging, and ELF/SONAME/DT_NEEDED checks.
- Its documented baseline uses MPV 0.41.0, FFmpeg 9.0.1-FongMi, libplacebo 7.375.0 and separate arm64-v8a/armeabi-v7a builds. It explicitly warns that MPV's renamed FFmpeg shared libraries must not collide with NextLib's FFmpeg libraries, and that ordinary APK builds consume pinned native assets rather than rebuilding them.
- This is a useful architecture/build-reproducibility reference. It is not a drop-in dependency: its project is GPL-3.0 and its app-owned MPV JNI/Media3 bridge differs from LG's external Runtime loader. Reproduce only independently designed build contracts or port source after file-level license review and API comparison.
- Reference: https://github.com/webhtv/webhtv and https://github.com/webhtv/webhtv/blob/main/README.md

### 5. Ten-track continuation plan
1. Freeze the current Run #107 missing-symbol inventory and map each class to module/source owner.
2. Compare the exact WebHomeTV MPV Java/JNI public API with LG's Runtime loader and adapter expectations.
3. Audit the Riteshp2001 MPV AAR's checksum, ABI inventory, Java signatures, native SONAME/DT_NEEDED and 16-KB alignment before deciding whether it is useful.
4. Inspect WebHomeTV native build lock/scripts and record the reproducible FFmpeg/MPV/libplacebo inputs.
5. Keep NextLib FFmpeg and MPV FFmpeg isolated; verify both ABI payloads independently.
6. Trace subtitle content/transcript/font/bitmap contracts and preserve LG's translation behavior.
7. Trace PCM capture and AudioClipReader call sites; design an LG-owned adapter only if semantics can be preserved.
8. Trace HLS time-shift, ISO navigation, Matroska cue index and disc menu contracts independently of the standard Media3 artifacts.
9. Add M3U/JSON fixture tests and playback fallback state tests without changing parser behavior absent a failing test.
10. Re-run Leanback and Mobile builds only after dependency/API closure; inspect APK contents and device playback before claiming success.

### 6. Safety decision
- No production Java/Kotlin, Gradle dependency, AAR, native binary, signing, or Runtime-loader change was made in this continuation.
- `fongmi` remains untouched. PR #1 remains Draft and unmerged. Run #107 produced no APK.
- Documentation only: this checkpoint records a verified CI state and a stronger reproducible native-build reference; it is not an implementation-complete milestone.


## 2026-12-14 eighth continuation: pinned MPV release metadata and audit execution gate

### 1. Exact release metadata verified from GitHub's release API
- Candidate release: `Riteshp2001/mpvlibAndroid v1.1.11.2`, published 2026-12-14 09:46:32 UTC.
- The FongMi AAR asset is `mpvlib-fongmi-1.1.11.2.aar`, 209,238,566 bytes, GitHub-reported SHA-256 `ce4b63f08d156d4a1628f06d0b9694b9a20eb809d84a9acd3efb56c37b279a44`. This exactly matches the digest already pinned in LG's audit workflow.
- The matching FongMi renderer SDK ZIP is 14,090,179 bytes, SHA-256 `f5d1f104cc9ac839324f7b1cacc96c69350aed93521633fdb8442727c726f091`, also matching the workflow pin.
- The standard non-FongMi AAR is 194,432,357 bytes with a different digest. Do not accidentally substitute it for the FongMi asset.
- The upstream Gradle metadata declares namespace `is.xyz.mpv`, minSdk 24, compileSdk 36 and Java/Kotlin target 17. This is compatible with LG's minSdk 24 at the declared Android API floor, but does not establish the native ABI/ELF or Java adapter compatibility.
- The public `library` source tree exposes `is.xyz.mpv.MPVLib`, `MPVNode`, `BaseMPVView`, `FastThumbnails`, and utility classes. It does not expose an app-owned `androidx.media3.mpvplayer.MpvPlayer` source file in that branch tree. The FongMi-specific binary must still be inspected directly by the pinned AAR audit; source-tree absence alone is not conclusive proof about the release binary.

### 2. Native dependency mismatch remains a stop condition
- The candidate project's README reports FFmpeg n8.1.2, whereas WebHomeTV/LG's intended NextLib FFmpeg line is 9.0.1-FongMi.
- The FongMi AAR is not accepted as a drop-in solely because its checksum is correct or it includes four ABIs. Its native SONAME/DT_NEEDED graph, 16-KiB PT_LOAD alignment, C++ runtime and exact Java classes must all be inspected.
- LG's Runtime APK build expects two distinct inputs: `lib-mpvplayer-release.aar` and `lib-decoder-ffmpeg-release.aar`. The release exposes one large MPV AAR plus a separate renderer SDK ZIP; whether that ZIP contains a compatible standalone FFmpeg decoder archive is not established by the release metadata. The audit report must identify the actual archive contents before any file is mapped to LG's runtime inputs.

### 3. CI audit gate was made selectively runnable
- Updated `.github/workflows/android.yml` so `mpv-aar-audit` runs either on manual dispatch or on a push whose commit message contains `[mpv-audit]`. This avoids downloading roughly 200 MB on every normal development push.
- The change was committed on `repair/rtmp-classpath-fix` as `8d34a9b9f274aa27a55b2ad638c52a3256d02f6b`.
- A follow-up query for workflow runs associated with that exact commit returned no run at the time of this checkpoint. Therefore the audit has **not** yet been executed and no AAR compatibility result is claimed. Keep the gate in place and verify an actual Actions run/artifact before using the AAR.
- The normal workflow's Android compile remains independently blocked by the Run #107 missing-symbol families. Running the AAR audit does not imply the APK will build.

### 4. Ten-track next actions
1. Obtain a real run/artifact for the marked MPV audit; if GitHub suppresses the API-created push event, use an authorized UI/manual dispatch rather than claiming it ran.
2. Read the resulting AAR class inventory and verify whether the FongMi variant contains `MpvPlayer`, `MpvPlayerConfig`, option classes and loaders.
3. Inspect the renderer SDK ZIP for nested AAR/JAR/native payloads and map them to LG's two Runtime inputs only if their contents match.
4. Compare the actual AAR `MPVLib` method signatures to LG Runtime loader assumptions.
5. Verify every packaged ABI and the ELF machine/SONAME/DT_NEEDED/16-KiB alignment data.
6. Confirm FFmpeg ABI isolation against the NextLib 9.0.1-FongMi graph.
7. Compare JNI load names and host `libc++_shared.so` requirements with LG's compatibility-ID/digest checks.
8. Continue tracing missing subtitle transcript and PCM capture contracts; the MPV bridge release metadata does not supply proof of these APIs.
9. Keep the HLS/ISO/Matroska and parser test work independent of the MPV binary decision.
10. Only attach the audited AARs and start a full APK build after all previous compatibility gates pass.

### 5. Scope and safety
- The only code/config change in this continuation is the opt-in CI audit condition. No production Java/Kotlin, Gradle dependencies, AAR/native binaries, Runtime payload, signing configuration, or main branch was changed.
- `fongmi` remains untouched; PR #1 remains Draft/unmerged. No new APK or successful AAR audit is claimed.


## 2026-12-14 ninth continuation: first real MPV AAR audit results

### 1. Run #108 executed the pinned AAR audit
- Workflow run #108 is `49300463930`, triggered by the explicitly marked push `8d34a9b9f274aa27a55b2ad638c52a3256d02f6b`.
- Audit job `151691117291` downloaded both pinned release assets and verified their SHA-256 digests successfully.
- AAR archive integrity passed; all four declared ABIs were present; the Java class inventory and `MPVLib` javap dump were generated.
- The audit job failed only at the strict 16-KiB ELF load-alignment gate. It uploaded artifact `LG-MPV-AAR-Audit` (artifact ID `16759131655`), which was downloaded and inspected directly.

### 2. Confirmed Java/API result — important positive discovery
- The AAR does **not** contain `androidx.media3.mpvplayer.MpvPlayer`, `MpvPlayerConfig`, or the FongMi Media3 player wrapper expected by LG. It therefore cannot be dropped into LG as the missing player AAR.
- It does contain a substantive lower-level JNI API in `is.xyz.mpv.MPVLib`, including create/init/destroy, Surface and OSD Surface attach/replace/detach, commands, property get/set/observe, event/log observers, stream registration, bitmap subtitle frame retrieval, and asynchronous command result methods.
- Crucially, the actual compiled AAR API exposes `supportsAudioPcm()`, `setAudioPcmCapture(boolean)`, and `readAudioPcm(ByteBuffer, long[])`. This means a PCM capture primitive exists at the native bridge boundary. Earlier statements that the candidate supplied no PCM capture should be narrowed: it supplies a low-level PCM API, but it does not supply LG's `AudioPcmSource` / `PlaybackPcmCapture` / `TimedPcmBuffer` contracts or a tested adapter that maps timestamps, discontinuities, stream identity, buffering and lifecycle into LG's translation pipeline.
- This creates a plausible LG-owned MPV adapter research path, but does not restore the full Media3/MPV compile API. Before implementation, trace the native PCM buffer's exact sample format, channel count, sample rate, timestamp units, return codes, overflow behavior and thread/lifecycle contract from the matching JNI source and tests.

### 3. ABI and ELF result
- All four ABI folders are present: `arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`.
- ARM64: all inspected `libc++_shared.so`, `libffmpeg.so`, `libmpv.so`, and `libplayer.so` PT_LOAD segments passed with `0x4000` alignment.
- armeabi-v7a: `libc++_shared.so` and `libplayer.so` failed; each had PT_LOAD segments aligned at `0x1000`. `libffmpeg.so` and `libmpv.so` passed at `0x4000`.
- x86: `libc++_shared.so` and `libplayer.so` failed at `0x1000`; `libffmpeg.so` and `libmpv.so` passed at `0x4000`.
- x86_64: all four libraries passed at `0x4000`.
- Do not weaken the 16-KiB check. If LG ships ARM32 or x86 variants, those native payloads must be rebuilt or replaced with compliant binaries; the ARM64 variant alone is not evidence of ARM32 compliance.

### 4. Native dependency shape
- Each ABI's AAR contains four libraries: `libc++_shared.so`, `libffmpeg.so`, `libmpv.so`, `libplayer.so`.
- `libmpv.so` declares `DT_NEEDED: libffmpeg.so`; `libplayer.so` declares both `libffmpeg.so` and `libmpv.so`. The candidate is a coupled MPV + FFmpeg + JNI stack, not an MPV-only bridge.
- Its SONAME/dependency naming is materially different from WebHomeTV's MPV stack, which renames its FFmpeg shared libraries to `libmv*`/`libmw*` to isolate them from NextLib. Do not combine or extract only selected files without a process-level linker/ABI analysis.
- The candidate's own `libc++_shared.so` must be checked against LG's host C++ runtime digest and compatibility metadata before it can be loaded through the existing Runtime APK flow.

### 5. Audit workflow correction
- The first audit stopped at the ELF gate, so the renderer SDK ZIP inspection step was skipped. Updated the workflow step to use `if: always()`, check that the archive exists, and list nested AAR/JAR/SO/license/version candidates even when ELF validation fails.
- This correction was committed as `00cec019ef53346abca5ea775234ae6954e0cd77` with the same opt-in marker. A later run is required to verify that the renderer SDK report is now produced; do not treat the first run as having inspected the ZIP.

### 6. Ten-track next actions
1. Inspect renderer SDK ZIP contents and determine whether it contains the separate FFmpeg AAR required by LG's Runtime task.
2. Inspect the exact JNI source behind the AAR's PCM methods and document PCM sample format, timestamp, buffer and lifecycle semantics.
3. Compare the AAR's `MPVLib` load names and JNI symbol contracts with LG's Runtime loader and host C++ digest checks.
4. Determine whether the MPV + `libffmpeg.so` pair can be loaded safely alongside NextLib FFmpeg in the host process.
5. Keep ARM64 as the only presently 16-KiB-clean ABI candidate; rebuild or reject ARM32/x86 for 16-KiB shipping requirements.
6. Compare the AAR's stream callbacks, OSD Surface, bitmap subtitle and track/property API to the minimum LG-owned `MpvPlayer` adapter contract.
7. Trace transcript subtitle APIs separately; bitmap subtitle frame retrieval is not equivalent to LG's transcript loader/live-output interfaces.
8. Map low-level PCM capture to LG's timestamped PCM abstractions only after source-level semantics and JVM tests exist.
9. Keep missing Media3 common, HLS, ISO, Transformer and Matroska types as independent compile blockers.
10. Do not add this AAR to `app/libs` or modify Runtime packaging until the renderer ZIP, C++ runtime and ABI gates are complete.

### 7. Scope and safety
- No candidate AAR or native binary was added to LG. No production playback behavior was replaced.
- The workflow audit gate remains strict. `fongmi` remains untouched; PR #1 remains Draft/unmerged.
- Run #108's Android TV APK build job was still running when this checkpoint was prepared; no APK result is claimed here.


## 2026-12-14 tenth continuation: renderer package scope and PCM JNI contract traced

### 1. Renderer SDK package is not the missing FFmpeg AAR
- Inspected the upstream release workflow at commit `2501848ab8581724d886118a79e4ae7a4b4666fd`.
- Its release notes explicitly describe `mpvlib-fongmi-renderer-sdk-<version>.zip` as containing ARMv7/ARM64 libplacebo and mpv GPU motion-core headers, static libraries and provenance.
- The same workflow stages a separate `libbluray-bdj-<version>.zip`; neither support package is a standalone FFmpeg decoder AAR.
- LG's Runtime module currently requires two distinct files: `app/libs/lib-mpvplayer-release.aar` as the MPV runtime input and `app/libs/lib-decoder-ffmpeg-release.aar` as the FFmpeg payload input. The candidate release's single MPV AAR plus renderer SDK ZIP therefore does not satisfy LG's current two-input contract by filename or documented package role.
- The renderer SDK may still be useful for a future renderer/native rebuild, but it must not be relabeled as the missing FFmpeg AAR.

### 2. Exact PCM bridge behavior is now source-backed
- Resolved the upstream `mpv-fongmi` branch to commit `70e5f5cf85b4e192d6ba3e0ce32fb84537be8e33` and inspected `MPVLib.kt`, `audio_pcm.cpp`, and `audio_pcm_queue.h`.
- The Kotlin API declares `supportsAudioPcm(): Boolean`, `setAudioPcmCapture(enabled): Int`, and `readAudioPcm(directByteBuffer, longArray): Int`.
- `supportsAudioPcm` dynamically resolves `mpv_set_audio_pcm_callback` with `dlsym(RTLD_DEFAULT,...)`; PCM support is optional at runtime. Enabling/disabling is protected by the MPV lifecycle mutex, rejects an uninitialized/shutting-down player, and resets the queue.
- The callback copies decoded PCM into a bounded native queue rather than blocking the decoder callback. The queue has 32 slots, each up to 64 KiB; callback lock contention and queue overflow drop data and increment a dropped-frame counter. Larger source frames are split into queue chunks.
- Accepted sample formats and byte widths are U8 (1), S16 (2), S32 (4), F32 (4), S64 (8), and F64 (8). The queue validates channel count 1..64, positive sample rate/sample count, valid timestamp range, and either one interleaved plane or one plane per channel.
- The 8-element metadata array written by the JNI reader is, in order: start timestamp in microseconds, end timestamp in microseconds, sample rate, channel count, MPV PCM format enum, plane count, sample count in the returned chunk, and queue generation.
- `readAudioPcm` requires a direct ByteBuffer and a LongArray of exactly eight elements. It returns zero when no chunk is available, a positive byte count when data is copied, or an MPV error for invalid parameters/unsupported lifecycle state. The caller must be prepared for dropped chunks and generation changes; it cannot assume lossless continuous PCM.
- This is sufficient to design an adapter contract and tests, but not sufficient to claim an LG adapter exists. LG still needs explicit handling for interleaved/planar conversion, PCM format normalization, timestamp discontinuities, generation changes, dropped frames, bounded polling/backpressure and shutdown races.

### 3. Native source/version caveats
- The inspected FongMi branch's dependency metadata declares FFmpeg `release-9.1-fongmi`, FongMi libplacebo, and an NDK r30 toolchain. This is not proof that the already-published AAR's embedded runtime matches LG's FFmpeg 9.0.1-FongMi host.
- The public Kotlin API and JNI source provide PCM semantics, but the exact `mpv_audio_pcm_frame` ABI definition and matching MPV source commit still need to be pinned from the release's resolved build inputs before any native integration.
- No evidence yet establishes safe co-loading of generic `libffmpeg.so` alongside LG's NextLib FFmpeg. The candidate remains a coupled MPV/FFmpeg/JNI stack and must not be partially extracted.

### 4. Updated ten-track decision
1. Renderer ZIP is categorized as renderer SDK input, not an FFmpeg decoder AAR.
2. PCM data format, timestamp units, metadata layout, queue bounds and drop behavior are now documented from source.
3. AAR Java API remains a lower-level JNI API; LG still needs its own adapter.
4. Generic `libffmpeg.so` co-loading remains unproven; no binary extraction or rename is approved.
5. ARM64 and x86_64 pass the observed 16-KiB ELF gate; ARM32 and x86 fail because `libc++_shared.so` and `libplayer.so` contain 4-KiB PT_LOAD segments.
6. C++ runtime identity/digest comparison against LG is still outstanding.
7. Bitmap subtitle retrieval is not a transcript/live-output subtitle API; keep those blockers separate.
8. PCM adapter tests should cover all six formats, planar/interleaved layout, queue overflow, callback contention, reset/generation, and teardown.
9. Media3 common, HLS, ISO, Transformer and Matroska missing API families remain independent compile blockers.
10. Keep the AAR out of `app/libs` and do not start Runtime repackaging until all native/linker/API gates pass.

### 5. Current CI status at this checkpoint
- Run #108 (`49300463930`) remains in progress. Its build job has passed the JVM test gates and is still on `Diagnose Media3 compile classpath`; APK compile/upload steps have not started.
- Run #112 (`49300969932`, head `f131f2d67323852500515ae042312196bb4f4ac8`) remains pending with no jobs yet, queued behind the active workflow.
- No APK has been produced. No production playback code, dependencies, AARs, native libraries or main branch were changed.


## 2026-12-14 eleventh continuation: align 16-KiB CI gate with Android's documented ABI scope
- Rechecked the native-library gate against Android's official 16-KiB page-size guidance. The documented compatibility checks specifically identify `arm64-v8a` and `x86_64` ELF shared libraries; Google Play's requirement is for apps targeting Android 15+ on 64-bit devices.
- The previous audit treated 4-KiB PT_LOAD alignment in `armeabi-v7a` and `x86` as a blocking 16-KiB failure even though both 64-bit ABIs in this candidate passed. This made the audit status misleadingly red for the question it was intended to answer.
- Updated `.github/workflows/android.yml`: below-16-KiB PT_LOAD alignment remains a hard failure for `arm64-v8a` and `x86_64`; 32-bit ABI alignment remains visible as informational audit output and does not fail the 64-bit 16-KiB gate. No alignment check was removed from either 64-bit ABI.
- The new workflow change was committed on `repair/rtmp-classpath-fix` with an explicit `[mpv-audit]` marker so a fresh audit run is queued after the existing workflow jobs.
- This does not establish full device compatibility: APK ZIP alignment, RELRO layout, runtime assumptions, and an actual 16-KiB emulator/device playback test still remain required.


## 2026-12-14 twelfth continuation: upstream FongMi runtime packaging contract verified
- Inspected the public FongMi/TV source at commit `ebb3b5b01325cd16da93e07646368e6df3a055c9`: `runtime/build.gradle`, `buildSrc/.../AbiApkPackaging.groovy`, `buildSrc/.../MpvNativeLibraries.groovy`, and `buildSrc/.../PrepareRuntimeTask.groovy`.
- FongMi's MPV runtime is deliberately split into two separately versioned input archives: `app/libs/lib-mpvplayer-release.aar` and `app/libs/lib-decoder-ffmpeg-release.aar`. The MPV AAR contributes exactly `libmpv.so` and `libplayer.so` to the runtime payload; the FFmpeg AAR contributes the unified `libffmpeg.so` and JNI bridge `libffmpegJNI.so` (plus optional Dolby Vision JNI).
- The host app excludes `libmpv.so` and `libplayer.so` from its own APK JNI merge and ships them in a separate MPV runtime module. The runtime task validates both AARs before packaging. It rejects split FFmpeg libraries, requires both MPV libraries to depend on unified `libffmpeg.so`, requires `libplayer.so` to depend on `libmpv.so`, and records the MPV AAR's `libc++_shared.so` SHA-256 as a host-library identity.
- This is a stronger incompatibility finding for the candidate `mpvlib-fongmi-1.1.11.2.aar`: its audited AAR bundles `libffmpeg.so` inside the same archive and exposes a different Java/JNI API. It is not a drop-in replacement for FongMi's two-AAR runtime contract. Do not rename it to `lib-mpvplayer-release.aar`; that would not create the missing FFmpeg decoder AAR or expected JNI bridge.
- The upstream FongMi/TV repository tree at the inspected commit contains no `lib-mpvplayer-release.aar` or `lib-decoder-ffmpeg-release.aar` binary; the files are expected local build inputs. The public app source therefore does not by itself provide those proprietary/private binary artifacts.
- The public app source also shows the missing API families are used as a coordinated Media3 fork surface across ExoPlayer and MPV engines (for example, `PlayerManager.java`, `MpvPlayerEngine.java`, subtitle translation, track restoration, ISO/HLS and Transformer integrations). This is not safely replaced by adding a single stock Media3 Maven dependency.
- Decision: keep candidate AAR as a source of adapter design ideas only; seek the exact matching open source or independently implement a smaller LG-owned player contract rather than trying to reconstruct the whole private FongMi extension layer.

### Updated build status
- Run #108's `Diagnose Media3 compile classpath` step completed successfully and the workflow advanced into `Build Android TV Debug APK`. This is the first observed run to reach the actual APK build step after the dependency diagnosis; it is still in progress and no APK upload has completed.
- Run #113 (`49301536405`) remains pending behind the active run; it contains the updated 64-bit-only 16-KiB ELF gate.
- No production dependency or native runtime file has been changed; this checkpoint is research/documentation only.


## 2026-12-14 thirteenth continuation: first full APK compile attempt and missing-API inventory
- Run #108 (`49300463930`) completed with failure at `Build Android TV Debug APK`; artifact upload was skipped. No APK was produced.
- The compile step reached javac and reported exactly `100 errors` (plus 3 warnings), across 13 affected Java source files. The unique missing-type inventory extracted from the full job log contains 28 symbols:
  - Media3 common/player: `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `PlaybackSettings`, `VideoTransform`, `TimeshiftTimeline`, `TrackSelectionRestorer`, `TrackSelectionUtil`.
  - Subtitle/transcript: `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, `LiveOutput`, `DefaultSubtitleContentLoader`, `MatroskaSubtitleFileReader`, `MpvSubtitleContentLoader`.
  - MPV/FFmpeg/PCM: `MpvPlayer`, `AudioPassthroughChange`, `VideoOutputOption`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`, `FfmpegMotionInterpolationController`.
  - HLS/ISO/Transformer/Matroska: `HlsPlaybackTimeline`, `IsoDiscPreparation`, `AudioClipReader`, `CueIndex`.
- The most heavily affected source files include `PlayerManager.java`, `PlayerEngine.java`, `AudioSubtitleTranslation.java`, `PrefetchedAudioSubtitleTranslation.java`, `RealtimeAudioTranslation.java`, `SubtitleFileContent.java`, and related subtitle/track helpers; the 100-error compiler cap truncates the full downstream error surface. The log's 100-error cap means this is a first-error inventory, not proof that no additional errors exist after these are resolved.
- The Media3 classpath diagnosis step itself passed; it confirms the configured stock dependencies resolve, but it cannot provide FongMi-only extensions. The failure is at Java symbol resolution, not Maven/network resolution.
- Additional public-reference check: `zhoujck/DIY_TvBox` (Apache-2.0) contains a small set of compatibility shims, including a real external subtitle file loader and a transcript dialog cache. However its `SubtitleTranscriptSession.forMediaItem()` explicitly returns null and its own source comments state that the playable transcript parser path is still inactive because the real transcript design is private. It does not include the complete missing API surface (the tree only contains four Media3 shim source files), so it is not a safe full compile fix.
- Additional public-reference check: `ctowl2018/NewTV2` contains compatibility classes for `SubtitleContent` and `SubtitleOffsets`, but the inspected `SubtitleContent` implementation deliberately reports `UNSUPPORTED` for the actual transcript path. It is a UI-preserving fallback, not a functional replacement. Do not import these classes just to make javac green.
- Decision: split the remaining recovery into independently testable packages. Priority order: (1) stock Media3 + common/player extensions; (2) subtitle content and track info; (3) MPV player adapter/PCM; (4) HLS/ISO/Matroska/Transformer helpers. Only implement classes with a complete behavioral contract and tests; keep unsupported advanced features explicitly unavailable rather than faking them.

### Run queue
- Run #113 (`49301536405`) is queued with the corrected 64-bit-only 16-KiB gate; it has not yet started.
- PR #1 remains open and Draft; no main-branch changes and no production dependency or source edits were made in this checkpoint.


## 2026-12-14 fourteenth continuation: renderer SDK ZIP audited and corrected 16-KiB gate passes
- Run #113 (`49301536405`) completed the MPV AAR audit job successfully after the 64-bit-only PT_LOAD rule was applied. The job passed asset checksum, AAR archive/ABI inventory, Java API inspection, ELF inspection and renderer SDK ZIP inspection; the artifact is `LG-MPV-AAR-Audit` (artifact ID `16759088375`).
- The renderer SDK ZIP inventory is now conclusive: it contains only ARM64 and ARM32 headers, `libplacebo.a`, `libshaderc.a`, `libmpv-motion.a`, hash manifests, provenance metadata and two license files. It contains zero `.aar`, `.jar` or `.so` files, and has no x86/x86_64 payload. It is a native static-link development kit, not a decoder or runtime package.
- Useful future scope: this SDK can be considered if LG later builds its own renderer/motion native layer for ARM devices and first verifies its license/provenance/build compatibility. It cannot solve current Media3 Java compile errors or supply the missing FFmpeg JNI bridge.
- The corrected 16-KiB gate now passes the audited 64-bit ABI libraries: all four shared objects in `arm64-v8a` and `x86_64` have PT_LOAD alignment `0x4000`. The audit still records 4-KiB alignment in selected 32-bit libraries as informational; this does not imply 32-bit support on 16-KiB devices.
- Run #113's Android TV build job is still progressing through the test and dependency-diagnostic stages; its latest state is `Diagnose Media3 compile classpath`. It has not yet reached APK compilation, so the successful AAR audit must not be reported as a successful APK build.
- Run #108's actual APK compile failed with 100 javac errors and no APK artifact; see the preceding checkpoint for the grouped missing API inventory.


## 2026-12-14 fifteenth continuation: public FongMi Media3 fork checked against all missing types
- Inspected `FongMi/media` repository, Apache-2.0, `release` branch at commit `2bc207851df311340767e913931ca7b28cab1794` (8,613 tree entries).
- Its public tree contains the standard Media3 library modules (`common`, `exoplayer`, `exoplayer_hls`, `decoder_ffmpeg`, `transformer`, `extractor`, `ui`, etc.), but none of the missing FongMi TV extension source paths were present: no `DecoderMode`, `DiscMenuController`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleTrackInfo`, `TrackSelectionRestorer`, `MpvPlayer`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `AudioClipReader`, or `FfmpegMotionInterpolationController` source.
- This confirms the public `FongMi/media` fork is not the complete dependency needed by the current TV application. It may be a valid upstream base for rebuilding stock Media3 modules, but adding its normal modules alone will not resolve the private/custom API surface.
- Recovery strategy remains: identify a compatible public implementation per API family, or implement a smaller LG-owned equivalent with tests. Do not add stock Media3 dependencies again as a supposed fix; they are already present and resolve successfully in CI.


## 2026-12-14 sixteenth continuation: Run #113 completed; alternative MPV/subtitle sources screened
### CI and test results
- Run #113 (`49301536405`, commit `8c4764e7fb0acf31f590625cb3405b409a64c68c`) is now completed with overall failure: `Audit pinned FongMi MPV AAR` passed, while `Build Android TV APK` failed during javac; APK upload was skipped.
- The latest build again reaches `Build Android TV Debug APK` after all preflight checks, then stops on the same missing custom Media3/FongMi API families. It is not a Gradle download, SDK setup, workflow syntax or AAR-audit failure.
- Downloaded and inspected the CI JUnit report artifact: 39 tests total, all passing (30 MPV native ELF/parser tests + 3 cancellation registry + 3 parse completion gate + 3 playback generation). No failures, errors or skipped tests. This test artifact proves the listed unit tests only; it does not validate device playback.
### Public source/compatibility screening
- `zhoujck/DIY_TvBox` declares Apache-2.0. Its subtitle loader can fetch and parse supported external subtitle files with stock Media3 parsers, and its transcript session caches loaded sidecar content. However the source explicitly states `forMediaItem()` returns null, so transcript-as-playable-track remains inactive; embedded subtitle tracks are unsupported by that loader. It is useful as a behavioral reference for sidecar parsing/caching, not a complete replacement for LG's live transcript/MPV subtitle APIs.
- The same DIY_TvBox `FfmpegMotionInterpolationController` is a compile shim: listener methods are empty, format support always reports UNSUPPORTED, output is always INACTIVE, and target-FPS updates only store a value. Do not adopt it as a real motion-interpolation implementation.
- `webhtv/webhtv` has a full `androidx.media3.mpvplayer.MpvPlayer` implementation, but its root license is GPL-3.0. The class imports numerous WebHomeTV/FongMi application internals (playback diagnostics, disk cache, ISO session manager, settings, proxy and app BuildConfig), and its `MpvPlayerConfig` API differs from LG's expected `new MpvPlayer.Builder(...).setVideoDecoderMode(...).setConfig(...)` API and many builder setters. It is not a drop-in library. Treat as design research only unless a deliberate GPL compliance/relicensing decision is made.
- `kukuqi666/TVboxOSC` declares AGPL-3.0 and ships an MPV AAR in its engine module; its engine wrapper is comparatively small but tied to that app's source/runtime and AAR. License and binary/API provenance must be reviewed before any reuse; no binary was imported.
- `ssmhdssmhd/MXboxS` declares GPL-3.0; its `MpvPlayer` class explicitly says it is a stub wrapping ExoPlayer and `isAvailable()` always returns false. It is not a playback solution.
- `bkhq/tvbox` exposes a broad MPV module source tree, but its repository license is GPL-3.0 and its source is not a ready binary dependency for LG. No direct copy or dependency change was made.
### API recovery decision
- Current app code is deeply coupled to the full FongMi player extension surface: `MpvUtil` constructs `MpvPlayer.Builder` and configures subtitle loader, secondary subtitle selection, proxy, Android output defaults, motion interpolation and subtitle styling; `PlayerManager` integrates disc menus, decoder modes, track restoration, timeshift, ISO, subtitle live output and PCM translation.
- A standalone MPV engine replacement would require a deliberate adapter and compatibility boundary, not merely a class with the same name. Preserve the existing ExoPlayer engine and avoid swapping in an unavailable/stub MPV class.
- Recommended recovery order: establish a compiling ExoPlayer baseline using real implementations for shared common/player/subtitle contracts; isolate MPV-only features behind capability interfaces; then build an LG-owned MPV adapter from the audited MPVLib API only after native linker/runtime compatibility is proven.
### CI unit-test summary
- CI XML contains 39 test cases across four suites; all pass with zero failures, errors or skipped tests.


## 2026-12-14 seventeenth continuation: verified the actual pinned Maven classpath and extension ownership
### Ten checks completed
1. Re-read PR #1 and the repair branch head: PR remains open/Draft, base `repair/media3-baseline`, head `repair/rtmp-classpath-fix`; `fongmi` remains untouched.
2. Re-read Run #113 job logs and confirmed the build failed at `compileLeanbackDebugJavaWithJavac`, not during dependency resolution.
3. Confirmed the build's dependencyInsight output selected `androidx.media3:media3-common:1.11.0-alpha01-fongmi` and the related FongMi-pinned Media3 modules in `leanbackDebugCompileClasspath`.
4. Inspected the exact immutable WebHomeTV Maven repository commit already configured in LG's `settings.gradle`: `webhtv/webhtv@0eedf2f806dd569c95c82269945bb8ce30a5d495/third_party/maven`.
5. Counted 17 published Media3 artifacts in that repository: common, container, database, datasource, datasource-okhttp, datasource-rtmp, decoder, effect, exoplayer, exoplayer-dash, exoplayer-hls, exoplayer-rtsp, exoplayer-smoothstreaming, extractor, session, ui, and ui-danmaku. Each has the pinned `1.11.0-alpha01-fongmi` AAR and sources-JAR entry.
6. Verified the repository does not publish `media3-mpvplayer`, `media3-exoplayer-iso`, or any separate MPV/ISO adapter module. The WebHomeTV MPV implementation is app source under `app/src/main/java/androidx/media3/mpvplayer`, not an AAR in its Maven repository.
7. Verified the FongMi `media3-transformer` and `media3-muxer` artifacts are deliberately resolved as ordinary `1.11.0-alpha01` published artifacts, not the FongMi-pinned versions. The FongMi Maven repository does not contain a transformer artifact with the custom `AudioClipReader` API.
8. Queried the public `FongMi/media` source tree for 12 missing symbols (`AudioClipReader`, `MatroskaSubtitleFileReader`, `CueIndex`, `SubtitleContent`, `SubtitleOffsets`, `DecoderMode`, `IsoDiscPreparation`, `HlsPlaybackTimeline`, `DiscMenuController`, `AudioPcmSource`, `BufferedPlaybackPcmCapture`, `CapturingAudioProcessor`); no exact source matches were found.
9. Confirmed LG has no app-owned `app/src/main/java/androidx/media3/` compatibility package today. WebHomeTV's `androidx.media3.mpvplayer` app sources do not supply the missing `androidx.media3.common`, `common.text`, `common.audio`, `exoplayer.iso`, or `transformer.AudioClipReader` families.
10. Rechecked alternative compatibility references: NewTV2 is GPL-3.0 and its `SubtitleContent` explicitly downgrades transcript playback to UNSUPPORTED; do not copy/adopt it. AsukaPlayer is Apache-2.0 and has a tested stable-ID track-restore controller pattern; it is an architectural reference only, not a drop-in Media3 class.
### Root-cause correction
- The prior description "missing/mismatched compile-time dependency bundle" needs precision: **the standard/published Media3 dependency bundle is present and resolved**. The missing pieces are app/player-specific extensions not included in the 17-artifact public Media3 Maven set, plus absent MPV/ISO adapter modules.
- Run #113's dependency tree proves FongMi-pinned common/exoplayer/etc. are on the compile classpath. Its AAR inventory scan found normal Muxer classes but did not find the required custom symbols. Javac then fails on those imports.
- Do not keep changing Maven URLs or blindly add stock Media3 versions. That would not provide the missing APIs and risks binary/API skew.
### Recovery order refined
1. Split missing imports into (a) custom Media3 extension APIs, (b) app-specific MPV adapter APIs, and (c) optional advanced features (ISO, timeshift, motion interpolation, audio clip reader).
2. Recover the exact source/contract and license provenance for each family before implementing.
3. Implement small app-owned adapters/value types first only where semantics are fully understood and testable; do not place LG-owned code in `androidx.*` packages.
4. Keep MPV and advanced optional features behind capability interfaces so a verified ExoPlayer baseline can be built without pretending those features work.
5. Do not mark the APK ready until the Leanback build succeeds and the resulting APK is audited.
