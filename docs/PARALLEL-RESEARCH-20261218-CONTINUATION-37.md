# LG-TV-Player Parallel Research — Continuation 37

Date: 2026-12-18
Branch: `repair/rtmp-classpath-fix`
Reference WebHomeTV revision: `0eedf2f806dd569c95c82269945bb8ce30a5d495`

## Executive result

WebHomeTV contains a substantial MPV app-side implementation, native JNI bridge and committed dual-ABI native assets. It is useful as an implementation and reproducible-build reference, but it is not a drop-in library for LG. The LG adapter depends on a different Builder/config contract and additional private contracts for subtitle transcript/live output, PCM capture, decoder policies and related playback features.

No production source was changed in this round. No APK was produced. Protected `fongmi` was not modified.

## Ten workstreams

1. **MpvPlayer API surface — audited.** WebHomeTV `androidx.media3.mpvplayer.MpvPlayer` extends `SimpleBasePlayer`, owns MPV event/log observers and implements Player state, media replacement, prepare/seek/stop/release, track selection, text/audio offset, render diagnostics, surface lifecycle, custom script messages and disc navigation. This is a complete app-side player, not merely a thin JNI wrapper.
2. **Configuration contract — audited.** WebHomeTV uses `MpvPlayerConfig.builder(Context)` and builder setters for config/cache directories, CA file, user-agent/referer, hwdec/vo/GPU/audio/SPDIF, multichannel PCM, TLS, cache/readahead/rebuffer and automatic HLS options. LG call sites expect `MpvPlayer.Builder(...)`, `setVideoDecoderMode`, `setConfig`, plus LG/FongMi-specific data-source and subtitle provider contracts. Constructor/config APIs do not match.
3. **LG engine call-site comparison — audited.** LG's engine requires `DiscMenuController`, subtitle content and offsets, subtitle track info/live output, observers for text and bitmap subtitles, external/translated subtitle addition, decoder mode switching, Dolby Vision policy, audio passthrough and motion interpolation. The WebHomeTV player method inventory does not expose the full set of those exact APIs.
4. **JNI surface and PCM — audited.** WebHomeTV JNI exposes context create/init/destroy, primary and OSD surfaces, MPV commands, typed properties, event/log observers, track list and end-file reporting. The inspected Java JNI surface has no `readAudioPcm`, `setAudioPcmCapture` or `supportsAudioPcm` methods. Therefore it cannot directly satisfy LG's `BufferedPlaybackPcmCapture` / `AudioClipReader` path. Any PCM path needs a separately verified native implementation, timestamp semantics and tests.
5. **Subtitle transcript/live output — audited.** WebHomeTV exposes ordinary MPV track selection and text/audio offset handling, but the inspected player/config/JNI surface does not provide LG's `SubtitleContent`, `SubtitleTrackInfo.LiveOutput`, subtitle retry/content loader or subtitle-text observation contract as LG expects. Ordinary subtitle rendering is not equivalent to transcript extraction or live text output.
6. **Disc/ISO/BD-J — partially audited.** WebHomeTV player has disc-menu state/listeners, navigation commands and pointer navigation, and its native README documents ISO/Range/Matroska-related patches. This supports disc navigation behavior as a reference. It does not prove a complete equivalent to LG's `DiscMenuController`, ISO session lifecycle and BD-J runtime; those need separate source and runtime validation.
7. **HLS/timeshift — partially audited.** WebHomeTV includes automatic HLS variant selection, HLS preload/runtime snapshots, cache policies and playback resource classification. The inspected public player surface does not establish an LG-equivalent `HlsPlaybackTimeline` or `TimeshiftTimeline`; do not map cache/preload controls to a seekable live timeline without verifying playlist window, discontinuity, program date-time and seek semantics.
8. **Native assets/build chain — documented, not yet imported.** WebHomeTV README documents committed MPV/FFmpeg/libplacebo/JNI assets for arm64-v8a and armeabi-v7a, pinned native locks, reproducible scripts, ELF SONAME/DT_NEEDED checks and ordinary Gradle builds that package committed assets. This is a useful build-pipeline reference. LG must independently verify asset hashes, ABI coverage, ELF dependencies, runtime compatibility and each component's license before reuse.
9. **License/provenance — risk identified.** WebHomeTV repository is GPL-3.0. The nested JNI directory has its own provenance/license context, but that does not license the whole application or bundled MPV/FFmpeg/libplacebo/native patches. No code or binary was copied. Before redistribution, perform component-by-component license and source-offer compliance review.
10. **Repository/CI/next-step control — verified.** Active branch head is `d62ef3be2bba8d21b72797acf868b64fea4b2403`; PR #1 remains open and unmerged. Latest known workflow run #117 is failed on source SHA `923059d09ac78521a955a9cb8b0777407d61a9e4`; its compile diagnostics reported 300 compiler errors across TV/Mobile. This docs-only continuation does not change source and is not a new build attempt. No APK artifact is confirmed.

## Recommended implementation boundary

Do not import WebHomeTV's full app-side `MpvPlayer` into LG as a direct replacement. Treat its JNI/native build pipeline and isolated behavior as reference material only. The safer route is:
- define LG-owned interfaces matching the exact current LG call sites;
- implement the adapter against a pinned, license-cleared JNI/native baseline;
- keep subtitle transcript/live output and PCM timestamped capture as explicit independent deliverables;
- implement and test disc navigation/ISO/BD-J and HLS/timeshift semantics separately;
- add compile-time API contract tests and focused runtime tests before triggering another full Android build.

## Sources

- WebHomeTV pinned source: https://github.com/webhtv/webhtv/tree/0eedf2f806dd569c95c82269945bb8ce30a5d495
- MPV player: https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java
- MPV config: https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/app/src/main/java/androidx/media3/mpvplayer/MpvPlayerConfig.java
- JNI bridge: https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/app/src/main/java/is/xyz/mpv/MPVLib.java
- Native build overview: https://github.com/webhtv/webhtv
- LG source branch: https://github.com/luo1762531/LG-TV-Player/tree/repair/rtmp-classpath-fix
- PR #1: https://github.com/luo1762531/LG-TV-Player/pull/1
- Last known failed run #117: https://github.com/luo1762531/LG-TV-Player/actions/runs/50273536777
