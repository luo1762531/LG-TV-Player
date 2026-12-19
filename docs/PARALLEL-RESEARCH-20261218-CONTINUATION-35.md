# Parallel Research — 2026-12-18 Continuation 35

## Executive finding
The current LG dependency setup has a concrete, verified gap: its pinned WebHomeTV Maven repository contains 17 FongMi Media3 AAR modules and matching source JARs, but the corresponding Media3 source tree does not define the custom API classes reported missing by LG's compiler. The MPV player bridge and runtime AARs are also not present in LG's source tree or app/libs. Therefore the configured Maven URL is real and resolves artifacts, but it does not supply the entire FongMi TV app-level player stack.

No production files were changed in this round.

## 1. Pinned Maven repository exists
LG `settings.gradle` points to WebHomeTV commit:
`0eedf2f806dd569c95c82269945bb8ce30a5d495`.

Recursive Git tree inspection at that exact immutable commit confirms:
- 3,554 tree entries.
- 17 Media3 Maven modules.
- 34 binary/source archives (one AAR and one sources JAR for each module).
- AARs have accompanying POM, Gradle module metadata and checksum files.
- Modules include common, container, database, datasource, decoder, effect, exoplayer, DASH, HLS, RTSP, smoothstreaming, extractor, session, UI and danmaku UI.
- This disproves the earlier possibility that the remote Maven repository directory itself was absent.

## 2. Maven artifacts do not define LG's missing private APIs
The pinned Media3 source commit used by the WebHomeTV lock is:
`e3e922d5c01bc0b564849940fe589daf37360d15`.

Recursive source-tree inspection of that exact Media3 commit found no declarations/files for:
- `DiscMenuController`
- `BufferedPlaybackPcmCapture`
- `SubtitleContent`
- `SubtitleOffsets`
- `SubtitleSelectionState`
- `AudioPcmSource`
- `AudioClipReader`
- `HlsPlaybackTimeline`
- `TimeshiftTimeline`
- `BdjRuntime`
- `TrackSelectionRestorer`
- `SubtitleTrackInfo`
- `DolbyVisionOutputPolicy`
- `DecoderMode`

The current `FongMi/media` release source commit `2bc207851df311340767e913931ca7b28cab1794` and default main commit `8612e60f73cf7c8e44fc8aa91cc7079d70516dd7` were also tree-inspected; these same class names are not present as source files there.

Interpretation: the pinned Maven artifacts provide a real FongMi-versioned Media3 base, but they do not provide the complete API surface that LG source imports. Do not keep retrying the same dependency resolution as though it were a transient Maven outage.

## 3. MPV player bridge gap is separate
- LG source imports `androidx.media3.mpvplayer.MpvPlayer`.
- The LG workflow's source-path check confirms expected source entry points are absent in the current branch.
- The MPV JNI AAR audited earlier exports `is.xyz.mpv.MPVLib`, not `androidx.media3.mpvplayer.MpvPlayer`.
- The WebHomeTV `MpvPlayer.java` is app-side bridge source and tightly coupled to its host app; it is not included in the 17 Media3 Maven modules.
- LG `runtime/build.gradle` expects `app/libs/lib-mpvplayer-release.aar` and `app/libs/lib-decoder-ffmpeg-release.aar`; these files are absent from the current branch.

## 4. Evidence from LG's current build configuration
At current `repair/rtmp-classpath-fix`:
- `app/build.gradle` includes `libs.bundles.media3`, separate Transformer/Muxer, RTMP, NextLib and HDR utility dependencies.
- `settings.gradle` includes both the local Maven path and the pinned WebHomeTV Maven URL.
- Therefore the remaining compile failures cannot be explained solely by missing ordinary Media3 module declarations or by the absence of a remote Maven repository.
- The workflow already checks AAR class contents for the missing class families. Its classpath presence check and class presence check must remain distinct.

## 5. Repository provenance and license
- WebHomeTV repository is GPL-3.0 according to GitHub repository metadata.
- The upstream FongMi TV repository is also GPL-3.0.
- This reduces license incompatibility concerns for a GPL-3.0 derivative, but does not eliminate obligations to preserve notices, provide corresponding source for distributed binaries, and audit bundled FFmpeg/MPV/libplacebo/decoder licenses individually.
- WebHomeTV README describes its local Maven repository, lock file, patch workflow, MPV JNI source and native build scripts. This is valuable reproducible-build reference material.
- The WebHomeTV README also documents native regression testing for MPV surface, subtitle, ISO and crash/lifecycle behavior; these are appropriate test categories for LG.

## 6. Ten workstreams status
1. Run #117 status: completed failure; no APK.
2. TV compile: failure, broad unresolved symbols.
3. Mobile compile: failure, same missing API families.
4. Pinned Maven URL: confirmed repository and artifacts exist.
5. Maven class API: confirmed missing private classes in pinned Media3 source.
6. MPV bridge: separate missing app-side adapter.
7. MPV runtime: expected AARs absent.
8. Subtitle/PCM: must retain contracts; no stubs or feature removal.
9. Native/runtime licensing: GPL-3.0 project basis noted; native components need separate audit.
10. Branch/PR: no merge; protected `fongmi` untouched.

## 7. Recommended next implementation sequence
1. Create a complete class-to-module ownership matrix for every unresolved compiler symbol.
2. Identify the exact source owner for each class: Media3 common, ExoPlayer, Transformer, MPV adapter, app runtime, BD-J or timeline/ISO extension.
3. Recover the correct compatible source/artifact set or implement an LG-owned GPL-compatible extension layer with complete behavior.
4. Build MPV player bridge and FFmpeg runtime AARs as distinct reproducible artifacts, with hashes and ABI checks.
5. Add compile-only API checks that fail early if required class names are absent from resolved AARs.
6. Add behavioral tests for PCM timestamps/buffering, subtitle loader/live output, track selection, decoder switching, disc navigation, HLS/timeshift and ISO.
7. Run both Leanback and Mobile builds only after the class ownership matrix is fully satisfied.

## Sources
- WebHomeTV pinned repository: https://github.com/webhtv/webhtv/tree/0eedf2f806dd569c95c82269945bb8ce30a5d495/third_party/maven
- WebHomeTV media lock: https://github.com/webhtv/webhtv/blob/main/third_party/media-lock.json
- WebHomeTV build script: https://github.com/webhtv/webhtv/blob/main/scripts/build_media_deps.sh
- FongMi Media source commit: https://github.com/FongMi/media/tree/2bc207851df311340767e913931ca7b28cab1794
- FongMi TV call sites: https://github.com/FongMi/TV/tree/3eaf8c6a35558c797c7ac03dd5ca3d9275871de8
