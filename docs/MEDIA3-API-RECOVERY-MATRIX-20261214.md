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
