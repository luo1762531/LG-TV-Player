# MPV Integration: Verified Porting Plan

This document records repository facts verified on branch `repair/rtmp-classpath-fix`.
It is a planning and compatibility contract, not a claim that MPV currently builds.

## 1. Current repository facts

- `app/libs` currently contains `hook-release.aar` and `tvbus-release.aar`; it does not contain `lib-mpvplayer-release.aar` or `lib-decoder-ffmpeg-release.aar`.
- `app/build.gradle` imports all local AARs from `app/libs`.
- `runtime/build.gradle` uses `app/libs/lib-mpvplayer-release.aar` as the MPV runtime input archive and `app/libs/lib-decoder-ffmpeg-release.aar` as the FFmpeg payload input.
- `App.java` configures `MpvLibrary.setLibraryLoader(MpvUtil::loadRuntime)`.
- `MpvUtil.loadRuntime()` delegates to the existing `RuntimeModule.MPV` installation, restart-check, and load flow.
- `RuntimeModule.MPV` expects the native payload `libmpv.so` and `libplayer.so`, and uses a compatibility ID plus host `libc++_shared.so` digest validation. Preserve these checks; do not weaken them to make a build pass.
- `MpvPlayerEngine` depends on a broad custom player surface: track and subtitle observation, subtitle loading and retry, PCM capture, audio output, decoder mode, video output toggles, disc menu, motion interpolation, and playback trimming.

## 2. Confirmed build blockers

The previous GitHub Actions compile log contains missing packages and symbols from more than one layer:

1. Custom Media3/FongMi API surface, including `DecoderMode`, `DiscMenuController`, `DolbyVisionOutputPolicy`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, `AudioPcmSource`, and `TimedPcmBuffer`.
2. MPV player API surface under `androidx.media3.mpvplayer`, including `MpvPlayer`, `MpvPlayerConfig`, and related options/loader classes.
3. Additional Media3 modules/packages referenced by the app, including decoder FFmpeg, ISO playback, transformer, and muxer.

Therefore, restoring only the two MPV AARs is not a complete solution. Likewise, switching to ordinary upstream Media3 artifacts alone does not provide the custom API surface.

## 2.0.1 CI compile evidence (run 49044308405)

The run completed with failure in `Build Android TV Debug APK`; the APK upload step was skipped and no artifact was produced. The compiler output confirms that the blocker is broader than the MPV JNI package alone. It includes missing custom Media3 symbols (`DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, subtitle-content/offset/selection APIs, and `TrackSelectionRestorer`) as well as missing package namespaces for FFmpeg decoder, ISO playback, MPV player, Transformer, and Muxer.

This is a source/API compatibility failure, not evidence of a Native ABI or device runtime failure. The next useful build milestone is a clean app compile classpath with a documented source for every required custom API, before treating MPV native packaging as the next blocker.

## 2.0.2 CI compile evidence (run 49044774135)

The latest completed run inspected in this pass finished with `compileLeanbackDebugJavaWithJavac` failure and skipped APK upload. The diagnostics establish that the standard pinned Media3 dependency resolution itself succeeds: Gradle's dependency insight resolved `media3-common` and `media3-exoplayer` at `1.11.0-alpha01-fongmi`, and the runner downloaded and scanned the 17 standard Media3 AARs from its Gradle cache.

The AAR class scan produced no matches for the requested private FongMi types (decoder mode, Dolby Vision policy, disc menu controller/state, subtitle content/offset/selection state, track-selection restorer, MPV player, transformer audio clip reader, and related namespaces). The compile task then reported 300 error lines: 72 missing-package errors and 228 cannot-find-symbol errors. Missing package groups include `androidx.media3.mpvplayer`, `androidx.media3.transformer`, `androidx.media3.muxer`, `androidx.media3.decoder.ffmpeg`, `androidx.media3.exoplayer.iso`, and subtitle-track-info APIs, as well as `AudioPcmSource`, `TimedPcmBuffer`, and `PlaybackPcmCapture`.

This is stronger evidence than a repository-tree inventory alone: the pinned standard AARs actually resolve and are downloaded, but their compiled classes do not satisfy the app's private API imports. The remaining blocker is missing API implementation/artifacts, not a Maven network or standard Media3 coordinate resolution failure. The CI diagnostics do not yet prove every absent module's artifact coordinate or source repository; those still need provenance checks.

Run: https://github.com/luo1762531/LG-TV-Player/actions/runs/49044774135

## 2.1 Upstream integration caveat

The upstream `mpv-android` project explicitly states that it is an Android application, not an importable AAR/library module. Its `MPVLib`, view, and native code are reference material for an app-owned integration; adding an assumed Maven/AAR dependency is not a valid shortcut. Any source reuse must be checked against the exact upstream license and file-level notices.

## 2.2 Compatibility-layer fork evidence (reviewed, not adopted)

A separate GPL-3.0 fork, `ctowl2018/NewTV2`, contains app-owned compatibility value types under `com.fongmi.android.tv.player.compat` for `DecoderMode`, `SubtitleOffsets`, `SubtitleSelectionState`, and `SubtitleContent`. Its own comments explain that these replace selected Media3-private-branch types when the application no longer relies on those types being consumed by the AAR.

This is useful architectural evidence, but it is **not a drop-in fix for this branch**:

- Its `SubtitleContent` implementation intentionally returns/retains an `UNSUPPORTED` state because transcript extraction depended on private Media3/libass functionality that was removed in that fork.
- Its `PlayerEngine` compatibility surface defaults subtitle transcript support to false and its player engine enum is Exo-only; the inspected tree does not provide the MPV engine required by this project.
- The fork is GPL-3.0, so any source reuse requires a deliberate license-compatibility review and preservation of notices.

Decision: use this fork only as evidence that a narrow app-owned compatibility layer may be possible for pure value types whose behavior is not consumed by AAR APIs. Do not copy its implementation wholesale, do not downgrade LG's subtitle/transcript capabilities silently, and do not use app-local replacement types for classes that cross Media3/AAR binary boundaries. Each candidate type must be traced through callers and compiled signatures first.

References inspected:
- `ctowl2018/NewTV2` compatibility types: `app/src/main/java/com/fongmi/android/tv/player/compat/`.
- `ctowl2018/NewTV2` engine contract: `app/src/main/java/com/fongmi/android/tv/player/engine/PlayerEngine.java`.
- The current `FongMi/TV` source also imports the private Media3 types, but its inspected source tree does not include definitions for those types or the MPV player AARs; it is not sufficient by itself to restore this branch's missing dependency artifacts.

## 3. Porting boundaries

### Keep LG-owned integration

- Keep `PlayerEngine` as the engine abstraction.
- Keep `RuntimeModule.MPV` as the separately installed native runtime manager.
- Keep the runtime compatibility ID, ABI checks, payload hashes, and host C++ runtime verification.
- The current runtime loader calls `System.load` in this order: `libmpv.so`, then `libplayer.so`; preserve that dependency order.
- Keep LG's player settings, data-source/cache wiring, subtitle preferences, scripts, and user-facing controls.

### Rebuild as an independently maintained adapter

Create an LG-owned MPV adapter around a license-compatible MPV JNI implementation. It must load the runtime libraries through the existing LG runtime loader rather than assuming that native libraries are packaged in the main APK assets.

Do not copy WebHTV app-level player classes wholesale: their constructor/configuration model differs from LG's builder/configuration calls, and their app-side dependencies need to be audited individually. Preserve the relevant upstream license and copyright notices for every reused source file.

## 3.1 Runtime loading contract (source-verified)

The runtime APK is not extracted into an arbitrary app cache directory for MPV loading. `RuntimeModule.MPV` resolves the installed runtime package metadata, verifies the package and declared payload hashes, verifies the host `libc++_shared.so` digest from the app APK, and loads each native library by absolute path from the installed runtime APK's `lib/<abi>` entry path. The payload validator requires native library ZIP entries to be stored uncompressed.

The generic runtime loader calls `System.load` sequentially using the MPV library list `[libmpv.so, libplayer.so]`. A `LinkageError` is retained as a runtime load failure, and the runtime then requires an app restart rather than pretending that a partially loaded process can safely retry. The MPV JNI adapter must therefore invoke the existing loader once, preserve this order, and treat a load failure as terminal for the current process.

This also means that an app-bundled `System.loadLibrary("mpv")` path or a second independent JNI loader would conflict with the current runtime ownership model and must not be introduced.

## 3.2 Pinned Media3 Maven repository inventory (source-tree verified)

The repository's `settings.gradle` pins the WebHTV Maven repository to commit `0eedf2f806dd569c95c82269945bb8ce30a5d495`, and `libs.versions.toml` requests Media3 `1.11.0-alpha01-fongmi`. Inspecting that exact upstream Git tree confirms published AAR and source-JAR entries for the 17 standard modules used by this app: common, container, database, datasource, datasource-okhttp, datasource-rtmp, decoder, effect, exoplayer, exoplayer-dash, exoplayer-hls, exoplayer-rtsp, exoplayer-smoothstreaming, extractor, session, ui, and ui-danmaku.

The same pinned Maven tree does not contain module paths for `media3-transformer`, `media3-muxer`, or `media3-decoder-ffmpeg`. It also does not expose the missing custom Java types through direct source-tree code search. This narrows the dependency investigation: the pinned Maven repo can provide the listed standard Media3 artifacts, but it cannot by itself satisfy every missing namespace reported by javac. Do not add speculative coordinates for absent modules; identify the authoritative source/artifact for each remaining package first.

This is an inventory of the pinned Git tree, not proof that the CI runner successfully downloaded or resolved every artifact. Confirm actual resolution from the Gradle dependency report and AAR class contents before changing versions or repositories.

## 4. Recommended implementation order

1. **Native loading spike:** implement and test only the Java/JNI loading boundary. Verify both supported ABIs and all ELF dependencies before wiring a player UI.
2. **Minimal player adapter:** expose create, prepare, play/pause, seek, track listing, and release through LG's `PlayerEngine` boundary.
3. **Network/data-source integration:** adapt LG's existing OkHttp/cache/proxy pipeline and verify HLS, DASH, direct HTTP, and RTMP independently.
4. **Subtitle and audio capabilities:** add text/bitmap subtitles, external subtitle loading, audio track selection, PCM capture, and translation hooks in separate testable increments.
5. **Advanced output features:** add decoder policy, Dolby Vision policy, Vulkan/GPU-next, motion interpolation, disc menus, and end trimming only after baseline playback is stable.

## 4.1 Current native verifier coverage and known gap

The `MpvNativeLibraries` helper contains ELF parsing and validation logic for ARM32/ARM64 machine types, `DT_NEEDED`, split FFmpeg rejection, the `libplayer.so` → `libmpv.so` dependency, unified `libffmpeg.so` dependencies, and the host `libc++_shared.so` SHA-256 digest.

**Important activation status:** `AbiApkPackaging.configureNativeLibraries()` currently contains an explicit comment that MPV native AAR verification is temporarily disabled because the AAR inputs are unavailable. Therefore, the helper's checks are present in source but are **not currently wired into the build and have not validated real MPV artifacts**. Do not describe them as a passing CI gate.

The helper does **not currently parse or assert `DT_SONAME`**. SONAME validation remains an explicit acceptance gap. Android's Bionic linker documentation states that a shared object missing `DT_SONAME` can fail to load for apps targeting API 23 and later; `DT_NEEDED` entries should identify dependencies by the dependency library's SONAME, not by build-host paths. The generic ELF ABI specification marks `DT_SONAME` optional, but Android's runtime requirements are stricter for supported app targets. Therefore, the eventual verifier should require a valid, filename-matching SONAME for each packaged shared object and verify that each MPV/FFmpeg `DT_NEEDED` name matches the intended packaged library SONAME. Before enabling the verifier, implement and test these checks against the actual licensed native artifacts, then verify both ABIs.

## 5. CI acceptance gates

- Report whether both MPV AAR inputs exist and list the expected classes if present.
- Build the app's ordinary Media3 classpath independently from MPV native packaging.
- For each ABI, inspect ELF machine type, SONAME, and DT_NEEDED for `libmpv.so`, `libplayer.so`, FFmpeg dependencies, and `libc++_shared.so`.
- Run a minimal playback smoke test before enabling advanced MPV features.
- Do not publish an APK as a working MPV build until the runtime installation, native load, playback, and release paths have all passed.

## 6. Current status

The current branch has CI diagnostics for missing MPV artifacts and Media3 classpath inspection. The MPV player adapter itself has not yet been replaced or implemented. This is intentional: the current code relies on absent APIs, and a partial stub would conceal compile/runtime failures rather than solve them.
