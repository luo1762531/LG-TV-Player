# MPV feature-parity and build-gate audit — 2026-12-14

Branch audited: `repair/rtmp-classpath-fix`  
Audited branch head: `87a5076207dc650a359168feecd3bd4acb792663`  
PR #1: Draft, base `repair/media3-baseline`  
Default branch `fongmi`: untouched.

## Executive result

The latest WebHomeTV revision is a much stronger technical reference than a standalone JNI example: it contains a full app-owned `MpvPlayer`, an app-owned `MpvPlayerEngine`, a pinned native build system, both ARM native asset sets, a native asset verifier, and a large JVM test suite. Its README documents that its C0-M native stack has passed its own dual-ABI ELF/APK checks and arm64 device playback/lifecycle validation.

However, WebHomeTV is not a drop-in base for LG. Its MPV engine contract is materially different from LG's current `PlayerEngine` / `MpvPlayerEngine`; it does not provide LG's PCM audio-capture and subtitle-transcript APIs. Some capabilities do exist under different method names and implementation boundaries (notably secondary subtitle selection, Dolby Vision handling, ISO/disc navigation, and HLS buffering). Therefore, compare behavior and tests, not just Java method names.

## Ten workstreams

### 1. Fresh CI failure-log verification

Re-read the failed job log for Actions run #99 (`49197995561`, job `151348625961`). The failure is in `compileLeanbackDebugJavaWithJavac`; no APK upload occurred. Missing symbols span:
- shared player contract and track/subtitle state;
- audio PCM capture types (`AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`);
- MPV player package and its Java classes;
- FFmpeg decoder and ISO playback packages;
- subtitle-track information and related Exo extension packages.

This confirms a source/API classpath blocker, not a native ABI/device runtime failure. Do not spend the next change on native packaging until the Java API source boundary is restored.

### 2. WebHomeTV native asset status

At pinned revision `0eedf2f806dd569c95c82269945bb8ce30a5d495`, WebHomeTV contains 20 MPV native shared-library assets across `arm64-v8a` and `armeabi-v7a`. Its README documents the expected set: `libc++_shared.so`, `libmpv.so`, renamed FFmpeg libraries (`libmv*`/`libmw*`), and `libplayer.so`. The README claims C0-M dual-ABI, ELF and APK validation, plus arm64 playback/lifecycle validation. This is project-reported evidence, not an independent binary verification by this audit.

### 3. Reproducible native build

The current `third_party/mpv-native-lock.json` pins NDK r29 / API 24 and the exact MPV, FongMi FFmpeg 9.0.1, libplacebo, curl, nghttp2, font/subtitle, disc and archive dependencies. The build scripts separate:
- full MPV/FFmpeg/libplacebo native stack build; and
- `libplayer.so` JNI bridge build against that already-built native prefix.

The JNI script explicitly links with `-Wl,-z,max-page-size=16384`. The README says ordinary Gradle packaging consumes committed assets and does not rebuild MPV. This is a strong build reference, but its generated binaries must not be copied into LG until ABI, SONAME, DT_NEEDED, C++ runtime and license compatibility are independently checked.

### 4. Full app-owned MPV engine source exists

WebHomeTV includes:
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java`;
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayerConfig.java`;
- `app/src/main/java/is/xyz/mpv/MPVLib.java`;
- `app/src/main/java/com/fongmi/android/tv/player/engine/MpvPlayerEngine.java`;
- `third_party/mpv-player-jni/src/**` and headers;
- MPV native assets for both ARM ABIs.

This is materially more complete than a JNI-only reference. The app-owned engine can be studied as an implementation reference for surface lifecycle, track snapshots, HLS buffering, ISO navigation, decoder policy and native error handling.

### 5. Engine contract mismatch

WebHomeTV's `PlayerEngine` is not LG's current interface. Its engine contract focuses on player rebuild, decode mode, metadata, tracks, playback route and diagnostics. LG's current contract additionally includes subtitle transcript content, subtitle offsets, secondary subtitle restoration, PCM translation hooks, preload/trim semantics, and other custom Media3 types.

WebHomeTV's MPV engine is therefore a reference implementation to adapt selectively, not a class that can be copied into LG and compiled unchanged.

### 6. Audio PCM capture and translation

LG's `AudioSubtitleTranslation` consumes `AudioPcmSource`, `PlaybackPcmCapture` and `TimedPcmBuffer`; its realtime path depends on timestamped chunks, stream identity, discontinuity detection, overflow handling, retry-after handling, drain completion and transcript timing. WebHomeTV code search did not find these PCM-capture APIs or a matching MPV capture implementation.

This is a genuine feature gap, not merely a renamed setter. Do not report MPV audio translation as supported until an equivalent PCM tap is implemented and tested. Keep Exo's current translation path working. If MPV is selected before an MPV PCM tap exists, expose an explicit unsupported/unavailable state rather than silently returning empty audio.

### 7. Subtitle and track feature parity

WebHomeTV does implement track refresh and secondary subtitle selection under its own API (for example, `setSecondarySubtitleTrackSelection` and `isSecondarySubtitleSelected`). It also has track-selection tests. So secondary subtitles are not categorically absent; the method and state model differ from LG's.

The inspected WebHomeTV tree did not expose LG's `SubtitleContent` / transcript-session / subtitle-content retry API. LG's subtitle transcript and audio-derived translation pipeline therefore remain unproven on MPV. Preserve the existing Exo/libass transcript behavior and require a parity test before claiming MPV support.

### 8. Dolby Vision, ISO and HLS capabilities

WebHomeTV's MPV engine and player source include Dolby Vision 7/8 handling, ISO/disc navigation, HLS cache/preload and live-buffer policy. These are useful implementation references. They do not imply that LG's current FongMi-specific types (`DolbyVisionOutputPolicy`, `DiscMenuController`, `IsoDiscPreparation`, `HlsPlaybackTimeline`, etc.) are supplied by WebHomeTV as compatible Media3 classes. Reuse the behavior conceptually and map each feature to LG's public contract; do not assume binary API compatibility.

### 9. Test coverage gap

The audited LG branch has no `app/src/test/**` files. It does have BuildSrc and CatVod test suites, including the MPV native ELF validator tests. By contrast, the inspected WebHomeTV revision contains 308 files under `app/src/test/**`, including MPV track-selection, hardware-decode, Dolby Vision, HLS cache/preload, seek, surface teardown, audio codec and output-policy tests.

This is a major quality gap. Add tests incrementally around pure policy/state classes and the parser before porting large engine code. Tests should not depend on an Android device where a pure JVM test is sufficient.

### 10. TV/mobile CI and cancellation

LG's current workflow runs only `:app:assembleLeanbackDebug`; the app module has both `leanback` and `mobile` device flavors. It does not yet build the mobile variant or explicitly build each ABI variant. The workflow's concurrency group uses `cancel-in-progress: true`, so repeated pushes to the same ref can cancel earlier builds; the recent canceled runs are not additional compile failures. Keep one deliberate build per meaningful code checkpoint and add mobile/ABI jobs only after the shared Java compile gate passes.

## Recommended implementation route

1. Treat WebHomeTV's full MPV engine + JNI + native asset pipeline as the main technical reference, not as a drop-in dependency.
2. First restore or deliberately refactor the missing Media3/FongMi API families. Separate pure app-owned contracts from APIs that cross a compiled Media3/AAR boundary.
3. Port/adapt the WebHomeTV MPV adapter only after the common compile baseline is stable.
4. Implement LG-specific PCM capture and subtitle transcript parity as separately testable workstreams; do not fake them with empty stubs.
5. Retain LG's Runtime APK compatibility ID, host C++ digest, ABI/SONAME/DT_NEEDED and ELF 16-KiB checks unless a new packaging contract is designed and fully tested.
6. Add unit tests for live parser fixtures, MPV track selection, audio capture lifecycle, subtitle transcript state, HLS/ISO and error recovery.
7. Only after shared compile passes, add Leanback + Mobile builds for ARM64 and ARMv7, publish artifacts, and then perform real TV/phone playback validation.

## Scope of this audit

No production Java/Kotlin source, Media3 dependency, native binary, signing configuration, runtime compatibility ID, or workflow was changed. This commit records research only. No APK was produced.

## Primary references

- WebHomeTV pinned source: `https://github.com/webhtv/webhtv/tree/0eedf2f806dd569c95c82269945bb8ce30a5d495`
- WebHomeTV build and native baseline: `README.md`, `third_party/mpv-native-lock.json`, `scripts/build_mpv_native.sh`, `scripts/build_mpv_player_jni.sh`, `scripts/verify_mpv_native_assets.sh`
- WebHomeTV MPV engine: `app/src/main/java/com/fongmi/android/tv/player/engine/MpvPlayerEngine.java`
- LG failed build: `https://github.com/luo1762531/LG-TV-Player/actions/runs/49197995561`
