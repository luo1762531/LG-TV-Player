# Parallel Research — 2026-12-18 Continuation 36

## Executive result
A newer and more complete WebHomeTV audit changes the MPV recovery assessment: the pinned WebHomeTV revision `0eedf2f806dd569c95c82269945bb8ce30a5d495` contains a full App-side MPV Java player bridge, MPV JNI Java/C++ sources, dual-ABI native assets, native lock files, reproducible build scripts, and native asset verification. This is a substantial technical reference and possible source base for an LG-owned adapter.

However, it is NOT a drop-in dependency for current LG source:
- WebHomeTV's `MpvPlayer` constructor is `MpvPlayer(Context, MpvPlayerConfig)`, not LG's expected `new MpvPlayer.Builder(...).setVideoDecoderMode(...).setConfig(...).build()`.
- WebHomeTV's `MpvPlayerConfig` exposes `builder(Context)` and a different option API. LG `MpvUtil` expects `MpvPlayerConfig.Builder`, `MpvAndroidOptions`, `MpvSubtitleOptions`, custom data-source factories, subtitle loaders and other APIs not present in that class.
- WebHomeTV `MpvPlayer` has disc navigation and surface handling, but does not expose LG's exact `DiscMenuController`, subtitle transcript/content loader, PCM capture, `SubtitleTrackInfo`, decoder-mode and related extension APIs.
- WebHomeTV player source imports numerous host-app classes and policy helpers from `com.fongmi.android.tv.*`; copying only the player class would create additional unresolved dependencies.

No production code changed in this round. No APK was built.

## 1. Pinned WebHomeTV source is immutable and present
- Branch: `main`
- HEAD: `0eedf2f806dd569c95c82269945bb8ce30a5d495`
- Tree: 3,554 entries, not truncated.
- Repository license metadata: GPL-3.0.
- Source: https://github.com/webhtv/webhtv/tree/0eedf2f806dd569c95c82269945bb8ce30a5d495

## 2. MPV bridge sources found
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java`, blob `09f1c3a66bdbb4fafe65683f1ba77e258b58b708`, 6,345 lines.
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayerConfig.java`, blob `578ff0530390ea3199d770fe23a8473f4f65f9d6`, 380 lines.
- `app/src/main/java/is/xyz/mpv/MPVLib.java`, blob `6d8bb0fb8433f3242aaecd731af83895fc98e298`, 542 lines.
- `app/src/main/java/com/fongmi/android/tv/player/engine/MpvPlayerEngine.java`, blob `6a11162a30c9b0efe9d6da3898b63574414bf417`, 1,128 lines.
- MPV policy/support files under `app/src/main/java/androidx/media3/mpvplayer/` include cache, HLS proxy/timeline, disc menu, surface lifecycle, track refresh, diagnostics, startup buffering and request-header policy classes.

## 3. Native stack and reproducible build support
The pinned tree contains:
- Both ARM ABI asset directories: `app/src/arm64_v8a/assets/mpv-libs/arm64-v8a/` and `app/src/armeabi_v7a/assets/mpv-libs/armeabi-v7a/`.
- Each ABI includes `libmpv.so`, renamed FFmpeg `libmv*`/`libmw*`, `libplayer.so`, and `libc++_shared.so`.
- `third_party/mpv-player-jni/src/` C++ JNI bridge sources and matching headers/patches/tests.
- `scripts/build_mpv_native.sh`, `scripts/build_mpv_player_jni.sh`, `scripts/verify_mpv_native_assets.sh`.
- `third_party/mpv-native-lock.json` pins MPV, FFmpeg, libplacebo, NDK and related inputs.
- WebHomeTV README states normal Gradle builds use committed native assets; native rebuild is only needed when native sources or lock inputs change.
- `MPVLib.ensureLoaded(Context)` unpacks ABI-specific assets, loads the native libraries, and exposes explicit create/init/destroy, surface, command, property and event APIs.

This provides a stronger alternative to the previously audited standalone MPV JNI AAR. It still needs hash, ABI, ELF, license and runtime compatibility validation before any asset reuse.

## 4. LG API contract mismatch
LG current sources:
- `app/src/main/java/com/fongmi/android/tv/player/mpv/MpvPlayerEngine.java` blob `475718380ffe215a853dc436a1786fcf3a3cdd39`.
- `app/src/main/java/com/fongmi/android/tv/player/mpv/MpvUtil.java` blob `83101d11b6557f4a2802de66fd98072e3701016c`.
- `MpvPlayerEffect.java` blob `8e328a9f14755b265c768941a9c1c9239a36ca7e`.

LG expects:
- Builder-style MPV player construction with decoder mode and config.
- Android options, subtitle options, external subtitle content loader.
- Disc data-source factory and custom track/source providers.
- Subtitle transcript/content/offset/selection APIs and live/bitmap subtitle observation.
- Playback PCM capture for audio translation.
- Decoder switching and Dolby Vision output policy.
- Video equalizer/audio effect APIs and script session management.

WebHomeTV's current player API is based on direct `MpvPlayer(context, config)`, Media3 `SimpleBasePlayer`, MPV properties/events, track snapshots, surface callbacks, disc-menu navigation and app-owned HLS/cache helpers. It provides valuable implementation examples but not LG's entire public contract.

## 5. Missing features must be preserved explicitly
The following LG capabilities are not proven by the WebHomeTV player API inspected here:
- `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo` transcript/live-output contracts.
- `BufferedPlaybackPcmCapture` and timestamped PCM extraction contract.
- LG's `DiscMenuController` facade and data-source provider contract.
- `MpvScriptSession`, `MpvEdl`, `MpvAndroidOptions`, `MpvSubtitleOptions`, `MpvVideoEqualizer` exact compatibility.
- ISO/BD-J runtime integration and `AudioClipReader`.
- LG's HLS/timeshift timeline extensions and Exo interop.

Do not replace these with stubs, unsupported responses or feature removal.

## 6. Recommended implementation route
A. Treat WebHomeTV as a GPL-3.0 source reference, not a binary Maven dependency.
B. Build an LG-owned MPV adapter around the exact pinned `MPVLib` JNI contract, rather than transplanting the 6,345-line player wholesale.
C. Port only isolated, independently testable policies where the license and source dependencies are clear.
D. Define and implement LG's own interfaces for PCM capture, subtitle transcript/live output, disc menu, decoder selection and source providers; verify behavior against existing LG call sites and tests.
E. Reuse native assets only after checking per-ABI SHA-256, ELF SONAME/DT_NEEDED, runtime loading, MPV version/patch markers and native component licenses.
F. Add compile-time API contract tests before running the TV and Mobile Gradle builds.

## 7. Ten workstreams this round
1. Current WebHomeTV branch and pinned commit: verified.
2. MPV player Java bridge: located.
3. MPV config API: compared; incompatible constructor/builder contract.
4. MPV JNI Java bridge: located and reviewed.
5. Native ARM64/ARMv7 assets: located.
6. Native build and lock scripts: located.
7. Disc navigation/surface APIs: present, but different public contract.
8. Subtitle transcript and PCM APIs: not established; remain blockers.
9. License metadata: GPL-3.0; component-by-component native audit still required.
10. LG integration plan: adapter route documented; production code intentionally unchanged.

## Sources
- WebHomeTV pinned repository: https://github.com/webhtv/webhtv/tree/0eedf2f806dd569c95c82269945bb8ce30a5d495
- WebHomeTV MPV bridge: https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java
- WebHomeTV MPV config: https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/app/src/main/java/androidx/media3/mpvplayer/MpvPlayerConfig.java
- WebHomeTV MPV JNI Java API: https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/app/src/main/java/is/xyz/mpv/MPVLib.java
- WebHomeTV MPV engine: https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/app/src/main/java/com/fongmi/android/tv/player/engine/MpvPlayerEngine.java
- WebHomeTV native build: https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/scripts/build_mpv_native.sh
- WebHomeTV native verification: https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/scripts/verify_mpv_native_assets.sh
- WebHomeTV README: https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/README.md
