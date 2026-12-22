# LG exact player API and dependency mapping — 2026-12-22

## What was checked

LG repair branch: `repair/app-owned-decoder-mode-20261219`.
Upstream reference snapshot: `webhtv/webhtv@0eedf2f806dd569c95c82269945bb8ce30a5d495`.
This is an evidence/mapping document only. No source, patch, AAR, or native binary was copied into LG.

## 1. Exact upstream dependency pins discovered

The upstream `third_party/media-lock.json` pins:

- FongMi Media3 source repository: `https://github.com/fish2018/webhtv`
- Branch: `media/release-1.11.0-alpha01-fongmi`
- Commit: `e3e922d5c01bc0b564849940fe589daf37360d15`
- Version: `1.11.0-alpha01-fongmi`
- Local Maven artifacts include Media3 common, container, extractor, exoplayer, exoplayer-dash, datasource and related modules; each listed AAR and sources JAR has SHA-256.
- Patches are individually pinned by SHA-256, including subtitle cue/data safety, ISO reader/multi-extent, HLS precache safety, AVS3, Dolby Vision Matroska and playback diagnostics.

The upstream `third_party/mpv-native-lock.json` pins:

- mpv-android builder: `FongMi/mpv-android@99a60ad2141d5ace94453590903c2c6b9a0a2443`
- NDK: `29.0.14206865`, API 24
- MPV: `FongMi/mpv@cca559b41ceb0bb7731cf6ef2e1f33276cd30c42`
- FFmpeg: `FongMi/FFmpeg@177f090e0503b7e013922ca903bde14b1c375f18`, 9.0.1-fongmi
- libplacebo: `FongMi/libplacebo@b694a21bf2dc176c1e98b8a13c6421a0de5f3da5`
- nextlib uses NDK `28.2.13676358` and CMake `3.22.1`, for both `arm64-v8a` and `armeabi-v7a`.

Important: the upstream deliberately uses separate NDK generations for MPV and IJK/DVD/nextlib-related builds. Do not globally replace LG's NDK version based on this README alone. Determine the exact library being rebuilt and its own toolchain first.

## 2. Direct LG source evidence

The following LG files were fetched from the repair branch:

- `MpvPlayerEngine.java`: imports `androidx.media3.mpvplayer.MpvPlayer`, `MpvPlayerConfig`, `MpvDecoderMode`, `MpvEdl`; customized common APIs include `DiscMenuController`, `DolbyVisionOutputPolicy`, `BufferedPlaybackPcmCapture`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`; Exo text API `SubtitleTrackInfo`.
- `ExoPlayerEngine.java`: imports `FfmpegMotionInterpolationController`, `CapturingAudioProcessor`, `IsoDiscPreparation`, `IsoNavigationPlayerController`, `EndTrimMediaSource`, `PreloadedMediaItemQueue`, `SubtitleTrackInfo`; it constructs a `BufferedPlaybackPcmCapture` around the capture processor.
- `PlayerEngine.java`: its shared contract exposes disc menu, subtitle content/selection/live output/observers, subtitle offsets, translated subtitle insertion, and player lifecycle.
- `PlayerManager.java`: additionally imports `DiscMenuState`, `MediaChapter`, `MediaEdition`, `PlayerTransferState.PlaybackSettings`, `TrackSelectionRestorer`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `AudioClipReader`, `DanmakuConfig`, and the MPV player API.
- `app/build.gradle`: currently includes official Media3 modules at version `1.11.1` and loads any `app/libs/*.aar`.
- `settings.gradle`: repositories are Maven Central, Google, `app/libs` flatDir and JitPack; it does not include `third_party/maven`.

This confirms the problem is broader than a missing MPV shared library: the app source is written against a coordinated customized Media3 API surface and a custom MPV Java/JNI bridge.

## 3. API-to-source map: what is proven and what is not

| LG API family | Direct LG use | Upstream evidence located | Status |
|---|---|---|---|
| MPV Java player | `MpvPlayer`, `MpvPlayerConfig`, `MpvDecoderMode`, `MpvEdl` | Exact upstream Java path `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java` and config source were retrievable | Source exists in upstream snapshot; compatibility with LG call sites still needs method-by-method mapping |
| MPV JNI/native | `isAvailable`, player construction and MPV output/config APIs | Native lock and build scripts pin MPV, FFmpeg, libplacebo, JNI builder, NDK and dependencies | Build architecture verified; no binary or JNI source imported |
| Subtitle model | `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo.LiveOutput` | Media3 fork lock contains subtitle-related patch series and local artifacts | Need inspect exact fork source/classes and map all LG method signatures |
| PCM capture | `BufferedPlaybackPcmCapture`, `CapturingAudioProcessor` | MPV bridge source and Media3 dependency locks are available | LG's Exo and MPV capture routes differ; need lifecycle/format/channel/flush contract tests |
| ISO/disc | `DiscMenuController`, `IsoDiscPreparation`, `IsoNavigationPlayerController`, `MediaEdition`, `MediaChapter` | Media3 lock lists ISO reader safety and multi-extent patches; MPV lock lists Blu-ray/DVD dependencies | Distinct Exo ISO and MPV disc implementations; do not collapse into one placeholder |
| HLS/timeshift | `HlsPlaybackTimeline`, `TimeshiftTimeline` (previous compile evidence) | Media3 lock includes HLS precache safety and upstream playback fixes | Exact Java symbols and timeline behavior still need direct source confirmation |
| Transformer/audio clip | `AudioClipReader` | No direct matching source proof captured in this pass | Unresolved; don't fabricate class or stub |
| Dolby Vision/output | `DolbyVisionOutputPolicy`, MPV video output options | Media3 lock lists Dolby Vision Matroska patch; MPV build notes describe DV/HDR paths | Requires independent device/output tests and license/provenance review |

## 4. Immediate build decisions

1. Do not simply change `media3 = 1.11.1` to `1.11.0-alpha01-fongmi`: version text alone does not supply the private Java bridge, patch set, local artifacts, or transitive dependencies.
2. Do not add `third_party/maven` to LG until the selected artifacts, POM/module metadata, source JARs, licenses and SHA-256 have been audited and approved for this repository's distribution.
3. Do not add upstream MPV assets alone: `libplayer.so`, `libmpv.so`, FFmpeg, libplacebo, libc++, font/subtitle/network/optical-disc dependencies and both ABIs form a coordinated set.
4. Do not set a single global NDK to r29 or r28c without separating MPV native, JNI, IJK/DVD and nextlib build requirements.
5. Do not create placeholder classes in `androidx.media3.*`; that would hide compile errors while leaving runtime behavior missing.
6. Before any code migration, make a complete symbol inventory from all LG Java imports and method calls, then compare against exact source files and public APIs in the chosen dependency revision.

## 5. License/provenance gate

The inspected upstream repository's `LICENSE.md` is GNU GPL version 3. Its lock file also identifies component-specific licenses, including BSD-3-Clause, MIT and a custom `LicenseRef-AVS-HPM-standards-testing-and-promotion` for the high-profile AVS3 decoder.

The root GPL notice does not settle the licensing of every bundled third-party component. Any proposed AAR, patch, Java bridge or native asset needs file-level provenance and license review. In particular, the custom AVS-HPM license is a separate unresolved distribution gate. This pass copied none of these materials.

## 6. Next implementation gate

The next safe code task is to produce a complete LG symbol inventory (all imports plus invoked methods) and a source-backed compatibility matrix against one legally approved Media3 revision. Only then can we decide whether to:
- adopt a compatible, audited fork and its complete dependency set; or
- implement an LG-owned bridge against official Media3 and retain the existing app-owned contracts.

APK work remains blocked until this dependency/API gate is resolved. The latest confirmed Run #153 still failed main-source compilation; no APK artifact is claimed.
