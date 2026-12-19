# MPV adapter compatibility audit — 2026-12-14

Branch: `repair/rtmp-classpath-fix`  
PR: #1 (open, Draft, base `repair/media3-baseline`)  
Verified branch head at audit start: `945011516c1da97f18f2f497516da0e2ed714fb4`  
Default branch `fongmi`: untouched.

## Executive finding

The current WebHomeTV main commit is `0eedf2f806dd569c95c82269945bb8ce30a5d495` (2026-12-06), the same immutable commit already referenced by LG's `settings.gradle`. It is a valuable, reproducible MPV/native implementation reference, but it is **not a drop-in replacement** for LG's missing MPV AARs or Java API.

This audit found three separate compatibility boundaries:
1. WebHomeTV's Media3 Maven repository contains Media3 artifacts, not LG's missing `androidx.media3.mpvplayer` / FFmpeg AARs.
2. WebHomeTV bundles MPV native assets inside its app, whereas LG's current architecture expects an external MPV Runtime APK assembled from two AAR inputs.
3. WebHomeTV's MPV Java player/config APIs differ substantially from the APIs called by LG's `MpvPlayerEngine` and `MpvUtil`.

## Ten workstreams and results

### 1. Repository / PR state

PR #1 is still open and Draft. Its head is `945011516c1da97f18f2f497516da0e2ed714fb4`; base is `repair/media3-baseline`. Do not merge yet. The default `fongmi` branch was not changed.

### 2. Current CI evidence

The latest verified Android build remains Actions run #99 (`49197995561`, build source SHA `b7517b57f96592fb768e41ce7685b0d3e4166c0e`). BuildSrc tests, cancellation-gate tests, Maven endpoint checks, MPV input diagnostics, Media3 classpath diagnostics and RTMP duplicate-class checks passed. `:app:assembleLeanbackDebug` failed during Java compilation; APK upload was skipped. The only artifact was `LG-TV-Player-JUnit-reports`. Documentation-only commits are ignored by the workflow Markdown path filter, so no later Android build has been produced.

### 3. Media3 Maven inventory

LG's `settings.gradle` already points to the pinned WebHomeTV Maven repository and local `third_party/maven`. The local Maven tree contains the standard FongMi Media3 artifacts and source JARs. It contains no MPV player AAR or FFmpeg decoder AAR. The earlier CI AAR/source inventory found that the resolved standard Media3 artifacts do not contain the private FongMi API families reported by javac. Therefore, changing Maven URLs or repeatedly refreshing the same artifacts will not restore those APIs.

### 4. WebHomeTV latest reference and native assets

WebHomeTV main currently resolves to `0eedf2f806dd569c95c82269945bb8ce30a5d495` (2026-12-06). Its repository contains a complete MPV asset set for both `arm64-v8a` and `armeabi-v7a`: `libc++_shared.so`, `libmpv.so`, renamed FFmpeg `libmv*`/`libmw*` libraries, and `libplayer.so`. LG's current tree contains no equivalent `app/src/*/assets/mpv-libs` payload.

### 5. Native build reproducibility

WebHomeTV's `third_party/mpv-native-lock.json` pins NDK `29.0.14206865` / API 24 and exact MPV, FongMi FFmpeg, libplacebo, curl, nghttp2 and other dependency revisions/checksums. Its native build script builds the full MPV/FFmpeg stack; its JNI script builds only `libplayer.so` and requires the already-built native prefix. The JNI link explicitly uses `-Wl,-z,max-page-size=16384`. This is a credible reproducibility reference, but not proof that its binary set has been validated in LG's Runtime APK.

### 6. JNI API and source coupling

WebHomeTV has an app-owned `is.xyz.mpv.MPVLib` and JNI bridge. The bridge exposes create/init/destroy, surface, command and property operations, including Blu-ray-related stream hooks. LG's current branch does not contain `MPVLib.java` or an equivalent native asset tree. The JNI source is in a separately MIT-licensed subdirectory; that license does not cover the whole WebHomeTV app, native dependency stack, or build scripts.

### 7. MpvPlayer Java API compatibility

LG's `MpvPlayerEngine` calls 44 distinct `MpvPlayer` methods. The WebHomeTV `MpvPlayer` public surface does not provide LG's specialized subtitle-content loader/retry/selection methods, playback PCM capture surface, motion-interpolation controls, decoder-mode controls, and related methods. After excluding ordinary inherited `SimpleBasePlayer` methods, at least 38 LG-specific calls remain unmatched by the inspected WebHomeTV public method surface. The 307-KB WebHomeTV player source is also tightly coupled to its own app packages; it is not a standalone AAR to copy into LG.

### 8. MpvPlayerConfig API compatibility

LG's `MpvUtil.buildConfig()` requires builder methods such as `setDataSourceFactory`, `setDefaultFontDirectories`, `addConfigDirectory`, `setSecondarySubtitleAutoSelectionExclusion`, `setSubtitleLayoutDefaults`, `setProxyUrl`, `addTlsCaFileFromAsset`, `addAndroidSubtitleOptions`, `addDiskCacheOptions`, and the FongMi Android/motion defaults. The WebHomeTV `MpvPlayerConfig.Builder` has a different, smaller configuration contract and does not expose those LG calls. Its factory is `MpvPlayerConfig.builder(Context)`, and its `Builder(Context)` constructor is private; LG currently calls `new MpvPlayerConfig.Builder()`, so the construction API itself is incompatible before any setter is considered. Its config class also does not supply LG's `MpvAndroidOptions`, `MpvDecoderMode`, or `MpvSubtitleOptions` companion API as separate source files.

### 9. Runtime packaging boundary

LG's current architecture intentionally uses `RuntimeModule.MPV` with compatibility ID `mpv-jni-ffmpeg-shared-v1`. The Runtime APK builder expects `app/libs/lib-mpvplayer-release.aar` plus `app/libs/lib-decoder-ffmpeg-release.aar`, extracts the MPV/FFmpeg payload, and records host `libc++_shared.so` compatibility metadata. Those two AARs are absent. The existing host-library digest and ABI validation must be preserved. Simply copying WebHomeTV's app assets into the host APK would bypass the existing Runtime APK contract and is not an acceptable unreviewed shortcut.

### 10. License and integration decision

LG's repository root and WebHomeTV's root are GPL-3.0; WebHomeTV's `third_party/mpv-player-jni` has a separate MIT notice. The full native stack has additional upstream licenses and patch provenance. Any source or binary reuse must preserve the applicable notices and source obligations. The best next path is to use WebHomeTV as a technical reference, then build an LG-owned MPV runtime adapter that deliberately satisfies LG's player/config contracts and existing Runtime APK packaging. Do not copy its entire app player class or claim its JNI source alone grants rights to the whole stack.

## Implementation boundary and next gate

Do not:
- replace the FongMi Media3 dependency with standard Media3 and expect private APIs to appear;
- treat WebHomeTV's `libplayer.so` JNI bridge as the whole MPV runtime;
- package the two ARM ABIs by copying one ABI's libraries to the other;
- remove host C++ digest, compatibility-ID, SONAME, DT_NEEDED, or ELF alignment checks;
- add empty stubs for PCM capture, transcript subtitles, secondary subtitles, timeshift, disc navigation, or motion interpolation.

Next implementation gate:
1. Freeze a full list of LG's required MPV Java/config methods and all custom Media3 type signatures.
2. Decide which contracts can be implemented app-owned and which must remain in a compiled Media3 library boundary.
3. Build the MPV runtime for both ABIs from pinned sources, then produce the two AAR inputs expected by the existing Runtime APK task (or explicitly design and test a new runtime packaging contract).
4. Preserve subtitle/PCM/track-selection behavior with JVM tests before enabling the MPV engine.
5. Re-enable full ELF validation, build Leanback and Mobile variants, publish APK artifacts, and perform device playback tests.

No production source, dependency, native binary, workflow, signing configuration, or runtime compatibility check was changed by this audit. No APK was produced.
