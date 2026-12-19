# LG-TV-Player parallel research continuation 4 — 2026-12-14

Branch: `repair/rtmp-classpath-fix`  
PR: #1 (Draft; do not merge yet)  
Default branch `fongmi`: unchanged.

## Current validation baseline

Actions run #99 (`49197995561`) is still the latest verified Android build run. The job passed BuildSrc tests, cancellation-gate tests, Maven endpoint checks, MPV input diagnostics, Media3 classpath diagnostics, and duplicate-class checks. The Leanback Android compile then failed with 300 Java diagnostic lines; APK upload was skipped. The only artifact was `LG-TV-Player-JUnit-reports`.

The compiler errors are concentrated in:
- `PlayerManager.java`: 96
- `PlayerEngine.java`: 48
- `AudioSubtitleTranslation.java`: 33
- `PrefetchedAudioSubtitleTranslation.java`: 30
- `RealtimeAudioTranslation.java`: 27
- `SubtitleFileContent.java`: 21
- remaining errors in subtitle translation, Exo command, MPV script, timeshift, and subtitle offset files.

The missing contracts are not a generic Media3 version problem. The error log names FongMi-specific APIs including `DecoderMode`, `DiscMenuController`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `TrackSelectionRestorer`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `SubtitleTrackInfo`, `AudioClipReader`, `TimeshiftTimeline`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `MpvSubtitleContentLoader`, and `BdjRuntime`. Public code search mostly finds FongMi app call sites, not definitions. NewTV2's app-owned `SubtitleContent` shim explicitly marks transcript support unsupported, so it is not a feature-preserving substitute.

## New candidate A: bkhq/tvbox embedded AndroidX Media source

Repository: https://github.com/bkhq/tvbox  
Relevant source tree: `backup/media/libraries/`

The repository contains a Media3 1.11.0 source tree, an `mpvplayer` module, a `decoder_ffmpeg` module, and prebuilt ARM64/ARMv7 native libraries:
- MPV: `libmpv.so`, `libplayer.so`, `libc++_shared.so`
- FFmpeg: `libavcodec.so`, `libavformat.so`, `libavutil.so`, `libavfilter.so`, `libavdevice.so`, `libswresample.so`, `libswscale.so`

Its Media3 tree contains only a small subset of the missing LG contracts (notably `DolbyVisionOutputPolicy`, `PlayerTransferState`, and `MpvPlayer`; `CueIndex` is in its Matroska extractor source). It does not contain most FongMi-only subtitle, PCM, HLS, ISO, timeshift, and disc-menu APIs.

Its `MpvPlayer` and `MpvPlayerConfig` are a distinct implementation. A method-surface comparison shows they do not expose many methods LG's current `MpvPlayerEngine` expects, such as playback PCM capture, motion-interpolation listeners, FongMi subtitle-content loaders, secondary-subtitle selection controls, decoder-mode controls, and the current audio-passthrough/video-output controls. Therefore this is a useful architecture/source candidate, not a drop-in AAR.

License boundary: the repository root has GPL-3.0; `backup/media/LICENSE` is Apache-2.0 and the Media3 Java source carries Apache-2.0 headers. Native binaries and their MPV/FFmpeg build provenance still require separate review. Do not copy the prebuilt binaries or assume their full licensing and ABI/page-alignment suitability without verification.

## New candidate B: WebHomeTV reproducible MPV/JNI source

Pinned reference: https://github.com/webhtv/webhtv/tree/0eedf2f806dd569c95c82269945bb8ce30a5d495

The repository contains `third_party/mpv-player-jni/`, with maintainable C++ JNI source, headers, tests, patches, and an explicit MIT license. Its README records the source baseline as FongMi/mpv-android commit `99a60ad2141d5ace94453590903c2c6b9a0a2443`, and the upstream mpv-android baseline it observed as `4c57302c655b2973c8112941e6a9d3ff571fab8e`.

Two build scripts are especially relevant:
- `scripts/build_mpv_native.sh`: reproducibly prepares/builds pinned MPV, FFmpeg, libplacebo and related dependencies for ARM64 and ARMv7 from a lock file.
- `scripts/build_mpv_player_jni.sh`: builds the matching `libplayer.so` JNI bridge for both ARM ABIs from source.

The native build script explicitly links with `-Wl,-z,max-page-size=16384`, which is useful for Android 16-KiB page-size compatibility. The lock pins NDK `29.0.14206865`, Android API 24, source commits, and archive SHA-256 values. The JNI README also documents the project-specific MPV end-file callback and Blu-ray ISO stream controls.

This is currently the strongest public reference for building a reproducible LG-owned MPV native runtime rather than searching indefinitely for the missing closed AARs. However, WebHomeTV's `MpvPlayer` is also a different Java API from the FongMi private wrapper LG currently calls. Its native source is MIT, but the overall WebHomeTV app is GPL-3.0 and MPV/FFmpeg/libplacebo and patches have separate licenses. Review each component and patch before reuse.

## Native bridge compatibility finding

The bkhq `MPVLib` native declarations are a subset of WebHomeTV's `MPVLib` JNI declarations. WebHomeTV's JNI bridge includes the required create/init/destroy, surface, queued-command and property entry points, plus additional methods. This suggests its JNI source can be a starting point for a compatible LG-owned `libplayer.so`, subject to exact JNI signature checks and the project's required MPV fork patches.

It does **not** by itself supply the missing FongMi Media3 wrapper methods. The Java player adapter remains a separate task.

## Decisions and guardrails

1. Keep the existing LG `PlayerEngine` abstraction and Exo fallback; do not create a second competing engine framework.
2. Do not add empty compatibility stubs or silently mark subtitles, PCM capture, timeshift, ISO navigation, disc menus, or motion interpolation unsupported.
3. Do not blindly copy bkhq's prebuilt native binaries.
4. Use WebHomeTV's MIT JNI source and locked build pipeline as the leading reproducibility reference, after file-level license/provenance review.
5. Build and validate both ARM ABIs, SONAME/DT_NEEDED, C++ runtime compatibility, 16-KiB ELF load alignment, and runtime compatibility metadata before packaging.
6. Keep `fongmi` untouched. Keep PR #1 Draft until real compile, native validation, Leanback/Mobile APK builds, and artifact checks all pass.

## Next ten workstreams

1. Diff the MIT JNI source against the pinned FongMi/mpv-android baseline and identify required patches.
2. Map every LG `MPVLib` call to the WebHomeTV JNI method signatures.
3. Audit the locked MPV/FFmpeg/libplacebo dependencies and patch licenses.
4. Determine how to generate a reproducible `libplayer.so` for both ABIs in LG CI.
5. Determine how to package native assets into LG's existing external Runtime APK without breaking compatibility IDs or host C++ digests.
6. Design an LG-owned Media3 MPV adapter around the current `PlayerEngine` interface.
7. Preserve audio passthrough, PCM capture and subtitle translation behavior with tests.
8. Preserve text/bitmap subtitle loading, secondary subtitles and transcript behavior with tests.
9. Preserve HLS timeshift, ISO/BDJ navigation, disc menus and motion controls or explicitly implement equivalent LG-owned APIs.
10. Add Mobile plus Leanback build jobs and publish APK artifacts only after the shared compile gate passes.

No production source, dependency, native binary, UI, signing, or workflow was changed in this checkpoint. This is documentation-only and is ignored by the workflow's Markdown path filter. No APK has been produced.
