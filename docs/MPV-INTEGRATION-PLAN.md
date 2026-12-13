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

## 2.3 Compile API ownership map (source-callsite verified)

Inspection of the current `PlayerEngine`, `ExoPlayerEngine`, `MpvPlayerEngine`, `PlayerManager`, `AudioSubtitleTranslation`, and `SubtitleFileContent` sources shows that the missing APIs belong to different ownership layers. They must not be treated as one interchangeable "Media3 dependency" problem.

| API family | Representative missing types | Current consumers | Correct recovery boundary |
|---|---|---|---|
| Shared playback contract | `DecoderMode`, `DiscMenuController`, `DolbyVisionOutputPolicy`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `TrackSelectionRestorer`, `SubtitleTrackInfo` | `PlayerEngine`, both engine implementations, `PlayerManager`, subtitle UI/translation | Recover the exact compatible fork API or perform a deliberate LG-owned contract refactor across all consumers. Do not add same-package stubs. |
| Shared audio capture contract | `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `BufferedPlaybackPcmCapture` | `AudioSubtitleTranslation`, Exo audio processor path, MPV capture path | Recover the matching implementation and lifecycle semantics; a type-only substitute would not preserve capture/drain/status behavior. |
| MPV-specific bridge | `MpvPlayer`, `MpvPlayerConfig`, `MpvDecoderMode`, `MpvEdl`, `MpvSubtitleContentLoader`, `AudioPassthroughChange`, `VideoOutputOption` | `MpvPlayerEngine`, `PlayerManager`, subtitle loader, MPV script/settings code | Build or adapt a license-reviewed JNI/player bridge that obeys LG's separate RuntimeModule loader. The MPV API AAR and Java entry points are currently absent. |
| Exo/fork extensions | `FfmpegMotionInterpolationController`, `IsoDiscPreparation`, `IsoNavigationPlayerController`, `EndTrimMediaSource`, `SubtitleTrackInfo.LiveOutput` | `ExoPlayerEngine`, Exo subtitle/navigation/session code | Recover compatible fork modules or implement independently against the exact pinned ExoPlayer internals. These are not supplied by ordinary upstream Media3 artifacts. |
| Media processing | `AudioClipReader`, `androidx.media3.muxer` types, FFmpeg decoder package | Audio/subtitle processing and FFmpeg paths | Trace the exact call signatures and native requirements before selecting a replacement. Do not add guessed artifact coordinates. |

The shared playback and audio contracts cross both Exo and MPV engine implementations. In particular, the current MPV engine calls concrete methods on `MpvPlayer` for subtitle transcript retrieval/retry, live subtitle output, PCM capture, Dolby Vision policy, passthrough, video output, end trim, disc navigation, and motion interpolation. A compile-only stub would either fail at runtime or silently remove functionality.

### Implementation decision

1. Restore the exact shared fork API baseline (including source/revision and license) before trying to compile the existing two engines unchanged; or
2. If that source is unavailable, design a separately reviewed LG-owned contract migration with explicit adapters for both engines, preserving current subtitle/audio behavior and feature capability reporting.

Do not mix the two approaches by recreating `androidx.media3.*` classes locally while retaining binary calls into AARs compiled against the original definitions.

## 2.4 JNI source candidate and integration mismatch

The WebHTV repository documents a maintained `third_party/mpv-player-jni` bridge and a reproducible native build script. The bridge directory carries its own MIT license notice, and its README identifies the FongMi mpv-android source baseline and project-specific JNI changes. This makes the JNI bridge a reviewable candidate source, not an already compatible LG dependency.

Important integration difference: the inspected WebHTV build script stages `libplayer.so` into app asset paths under `app/src/<abi>/assets/mpv-libs/<abi>/`; LG's current runtime contract instead loads `libmpv.so` and `libplayer.so` from a separately installed runtime package after compatibility/hash checks. Reuse would therefore require an LG-specific build/package adapter and a JNI entry-point adapter that calls the existing RuntimeModule loader. Do not copy WebHTV's asset loading path into LG.

Source references:
- `webhtv/webhtv/third_party/mpv-player-jni/README.md`
- `webhtv/webhtv/third_party/mpv-player-jni/LICENSE`
- `webhtv/webhtv/scripts/build_mpv_player_jni.sh`

## 2.5 Follow-up source trace (2026-12-13)

A second source-level pass compared the exact FongMi consumer callsites with the pinned WebHTV source snapshot and LG's runtime loader.

### Shared API source status

GitHub code search in the public `FongMi/TV` repository finds usages of `SubtitleContent`, `SubtitleOffsets`, and `DecoderMode` in app code, but not their class definitions. The checked `FongMi/TV` tree therefore remains evidence of consumers, not a recoverable source distribution for these Media3 extensions. Do not treat a matching import or callsite as proof that the dependency source is available.

The current project has no vendored artifacts under `third_party/maven/`; `settings.gradle` declares that location as the first repository for restored artifacts, followed by the immutable WebHTV Maven snapshot. The immutable snapshot supplies the listed standard Media3 artifacts, but not the custom types found by CI's AAR class scan.

### Exact MPV Java/native boundary

The pinned WebHTV `MpvPlayer.java` is a 6,345-line app-integrated player implementation. Its imports include WebHTV application services (playback diagnostics/context/route/trace, preload and cache policies, ISO session management, LUT shader, direct-audio policy, MPV configuration/recovery/subtitle-style policies, app settings and utility classes). It is not a self-contained Media3 module that can be copied into LG without extracting and reimplementing a substantial dependency graph.

The paired `MPVLib.java` loads its native bundle from the app's `assets/mpv-libs` directory and loads multiple split FFmpeg libraries before MPV/JNI. This is incompatible with LG's current runtime packaging contract without a deliberate bridge.

LG's own `RuntimeModule.MPV.load()` instead:
- verifies runtime metadata and the host `libc++_shared.so` digest;
- obtains the installed APK's native library directory;
- loads the libraries declared by the MPV runtime profile through `System.load`;
- tracks loaded metadata and restart-required state.

The LG profile has no Java `entryClass`; the Java player implementation belongs in the host app, while the separately installed runtime supplies native libraries. Keep this boundary intact. Do not adopt WebHTV's asset extraction/loader or relax LG's host-library compatibility checks.

### Native validator: next safe code step

The current `readDynamic()` result can be extended with a SONAME offset without changing the existing dependency-list API, but the parser must reject duplicate SONAME tags and validate the SONAME against the packaged filename. Before enabling the verifier, add unit tests using synthetic ELF32/ELF64 fixtures. `buildSrc/build.gradle` already has a conditional `test.gradle` hook, so a focused test setup can be introduced without changing app dependencies. The verifier remains disabled until the tests and actual native artifacts are available.

## 4.2 Native verifier implementation readiness

The current `MpvNativeLibraries.readDynamic()` reads `DT_NEEDED`, `DT_STRTAB`, and `DT_STRSZ`, but not `DT_SONAME`. The dynamic string-table reader is already shared by the `DT_NEEDED` path, so the future implementation can add a single optional SONAME string offset and validate its resolved string. However, `buildSrc/build.gradle` currently has no test source set or test dependency, and no `buildSrc/src/test` files exist. The native verification call is also explicitly disabled in `AbiApkPackaging.configureNativeLibraries()`.

Decision: do not turn the validator on or add untested parser code in this pass. First establish a buildSrc test framework and synthetic ELF fixtures for both ELF32/ARMv7 and ELF64/AArch64, covering missing/duplicate/invalid SONAME, mismatched SONAME, absolute-path DT_NEEDED, unterminated string table, and correct dependency SONAME. Then validate actual licensed MPV/FFmpeg artifacts before enabling the packaging gate.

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
## 7. Follow-up validation work (2026-12-13)

The build logic now has a dedicated buildSrc/test.gradle with JUnit and a MpvNativeLibrariesTest suite. The Android workflow explicitly runs ./gradlew -p buildSrc test before the APK build, so these tests are no longer merely dormant source files.

The test suite now builds small synthetic ELF32/ARMv7 and ELF64/AArch64 images in memory. It exercises ABI/header rejection, DT_NEEDED extraction, DT_SONAME extraction, missing SONAME rejection, ABI pairing, and deterministic debug APK naming. These are parser/unit fixtures only; they do not replace validation against real native libraries.

The verifier now parses DT_SONAME and requires filename-matching SONAMEs for the MPV libraries, FFmpeg JNI libraries, unified libffmpeg.so, and host libc++_shared.so. It also rejects path-based DT_NEEDED entries in the MPV/FFmpeg JNI libraries. The native packaging gate remains disabled because the required licensed AAR inputs are still absent.

A separate upstream-source trace inspected WebHTV's pinned third_party/media-lock.json. Its FongMi Media3 overrides are explicitly limited to six standard modules (common, container, extractor, exoplayer, exoplayer-dash, datasource), with patches scoped to listed Media3 playback/extractor behavior. This does not identify a published artifact containing the missing SubtitleContent, DecoderMode, MpvPlayer, Transformer, Muxer, or FFmpeg decoder APIs. The pinned WebHTV tree's own MPV player implementation is application source, not proof of a reusable standalone AAR. Keep the missing API ownership unresolved until an authoritative source or licensed artifact can be verified.

**Validation status:** unit tests have been wired into CI, but the latest workflow run is still queued. No test pass, real-library validation, Android APK, or working playback build is claimed yet.
## 8. CI result and API ownership trace (2026-12-13)

Workflow run 49045926242 completed with failure at :app:compileLeanbackDebugJavaWithJavac. The buildSrc unit-test step completed successfully, and the Media3 classpath diagnostic completed successfully. The application compile still reports 300 compiler error lines (72 package-not-found and 228 cannot-find-symbol); no APK artifact was uploaded.

The compile diagnostic explicitly reports these absent inputs: app/libs/lib-mpvplayer-release.aar, app/libs/lib-decoder-ffmpeg-release.aar, and app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java. The public FongMi/TV fongmi tree (commit e31a664b0fe55dcce2a60de711247c4599d6168d) contains only hook-release.aar and tvbus-release.aar under app/libs; it does not contain the MPV player AAR or FFmpeg decoder AAR. Its app/build.gradle consumes app/libs/*.aar, which explains why the app source can reference APIs that are not present in the public checkout.

The same FongMi/TV source shows the concrete MPV consumer contract. MpvPlayerEngine uses lifecycle/media operations, subtitle content/transcript loading and observation, subtitle offsets and secondary selection, PCM capture, decoder mode, Dolby Vision/audio passthrough/video output controls, disc data-source integration, end trimming, and script/session hooks. MpvPlayerEffect adds video/audio effect and filter callbacks. MpvScriptSession requires startup-script loading, script execution, bindings, script data, and unload operations. These groups are the adapter acceptance surface; empty placeholder methods would silently break real product features.

Separately, the public FongMi/media release tree at commit 2bc207851df311340767e913931ca7b28cab1794 contains Apache-2.0 Media3 source modules for decoder_ffmpeg, muxer, and transformer. The muxer and transformer module build files apply the Media3 publish plugin; decoder_ffmpeg configures its native build only when its FFmpeg source directory exists. This is a legitimate source candidate for those standard namespaces, but it is the 1.11.0 release branch, not the app's exact 1.11.0-alpha01-fongmi artifact line. It is therefore not a drop-in dependency until source/API compatibility and native build inputs are verified. It does not provide the custom SubtitleContent/DecoderMode/MPV APIs missing from the app compile.

The ELF verifier was hardened to require a terminating DT_NULL entry, bound the dynamic string table to its PT_LOAD segment, reject path-based DT_NEEDED entries including those in libffmpeg.so, and centralize unified-FFmpeg dependency policy. New tests cover SONAME mismatch, unterminated SONAME strings, unterminated dynamic segments, path-based dependencies, and split-FFmpeg dependencies.

**Current status:** the previous CI run proves the buildSrc test task passes before the latest hardening/test additions. The latest additions require a fresh CI run. The app build remains blocked by absent custom player artifacts and APIs; no APK or playback success is claimed.
## 9. Alternative implementation paths (2026-12-13)

To avoid repeatedly blocking on unavailable FongMi AARs, three independent references were reviewed:

1. **mpv-android (MIT, architecture reference):** its own README explicitly says it is an Android application, not an importable AAR/module. It identifies MPVLib, BaseMPVView, and native build scripts as the reusable architectural reference points. This is compatible with an independently implemented LG host/JNI adapter, but not a Gradle dependency shortcut. Preserve MIT notices if any code is later adapted.

2. **OwnTV (GPL-3.0, product/architecture reference only):** the public Android TV app demonstrates a dual-engine design: libmpv as the full playback engine and Media3/ExoPlayer for fast live preview or image-subtitle handoff. Its SurfaceView lifecycle, frame-rate hints, and engine separation are useful design references. Because the project is GPL-3.0, do not copy its application code into this project unless the project's distribution/licensing strategy is deliberately changed and reviewed. Its app module also depends on separately packaged player-core artifacts; it is not a ready-made LG MPV SDK.

3. **matinee-ffmpeg (Apache-2.0 build scripts; FFmpeg LGPL 2.1+):** this is a practical independent build recipe for the official Media3 FFmpeg audio decoder AAR. It pins Media3 1.11.1, FFmpeg 6.0, NDK r26b, API 23 and a restricted audio-decoder set, and checks 16 KB alignment. It is not compatible by assumption with LG's 1.11.0-alpha01-fongmi fork, and the produced library only adds audio decoders (not video decoding, demuxing, muxing, or the missing MPV/custom subtitle APIs). Keep it as a candidate for a separate Exo audio extension after exact API compatibility and FFmpeg native-library collision checks.

**Route decision:** do not wait for a vendor MPV AAR. Continue two tracks independently: (A) keep the existing ExoPlayer baseline and recover the standard Media3 source modules at the exact pinned revision where possible; (B) implement an LG-owned MPV bridge using MIT mpv-android as a technical reference while retaining the existing Runtime APK loading and ABI/hash validation. Treat OwnTV as a design reference only, not a source-copy candidate. Evaluate the Matinee AAR recipe separately and do not add it to dependencies until its Media3 version and native symbols are proven compatible.

Useful public references: mpv-android README (MIT; not an AAR), OwnTV (GPL-3.0), matinee-ffmpeg README and pinned build recipe (Apache build scripts / LGPL FFmpeg), and AndroidX Media3's decoder_ffmpeg README (source build required).
## 10. Concrete MPV bridge contract from MIT reference (2026-12-13)

The current mpv-android master source (commit 2353421a51399e751780e90ef594dd72f781ef26; MIT) exposes a deliberately small native boundary that can guide an LG-owned adapter without importing the application:

- lifecycle: `create(Context)`, `init()`, `destroy()`;
- video output: `attachSurface(Surface)`, `detachSurface()`;
- command/property access: `command(String[])`, typed get/set for int, double, boolean and string, plus `setOptionString`;
- event integration: `observeProperty(name, format)`, property callbacks, event callbacks, and log callbacks;
- optional utility: thumbnail capture.

Its `BaseMPVView` demonstrates SurfaceHolder callbacks, deferred initial file loading, surface size propagation, and careful VO disable/enable around surface loss. It explicitly notes a potential race between disabling video output and detaching the Surface. LG must not copy its library loading unchanged: the reference statically loads `mpv` and `player` through `System.loadLibrary`, whereas LG must keep `RuntimeModule.MPV.load()` as the single owner of the Runtime APK, ABI, compatibility ID, host libc++ digest, load-order and restart checks.

**LG adapter acceptance checklist:** define a serialized native-call thread; expose typed properties and observed events; handle surface create/change/destroy without racing native teardown; map load/play/seek/pause/stop and track selection; bridge subtitle/OSD and log events; make create/init/destroy idempotent; and test both ARM ABIs. Do not declare the MPV engine complete until the actual JNI/native build and TV surface lifecycle are verified.

## 11. Media3 source-recovery feasibility

The public FongMi/media `release` tree at commit 2bc207851df311340767e913931ca7b28cab1794 contains full source for `decoder_ffmpeg`, `muxer`, and `transformer`. The FFmpeg module's build script only enables native CMake when `src/main/jni/ffmpeg` exists; transformer depends on ExoPlayer, Effect, and Muxer; Muxer depends on Common and Container. Therefore these are not three isolated Java files that can safely be copied into the app: they are a version-coupled module graph with build-logic plugins and native prerequisites.

LG's pinned artifact version is `1.11.0-alpha01-fongmi`, while the public FongMi/media `release` tree inspected here is a later `1.11.1` source line. Do not mix these versions in the same runtime. The practical next check is to locate the exact source tag/commit for the alpha fork and build only the required modules from that matching tree; if that exact source cannot be obtained, keep the standard Media3 baseline and isolate missing FongMi-only APIs behind a separately implemented adapter rather than silently swapping the whole dependency family.

The follow-up hardening also applies the no-path `DT_NEEDED` rule to MPV's host `libc++_shared.so`, not only the MPV/FFmpeg JNI objects, and adds a dedicated host-runtime regression test. The latest test count is 14; this code change requires the new CI run before it can be considered verified.

## 12. CI run 49047028049 and renderer/source integration findings (2026-12-13)

Run: https://github.com/luo1762531/LG-TV-Player/actions/runs/49047028049

- Build logic unit tests passed (14/14).
- `:app:compileLeanbackDebugJavaWithJavac` failed; javac reported 100 errors and 3 warnings. The APK upload step was skipped and the run produced no artifact.
- The first errors include missing `androidx.media3.common.DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `PlayerTransferState.PlaybackSettings`, `common.text.SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `TrackSelectionRestorer`, `decoder.ffmpeg.FfmpegMotionInterpolationController`, `exoplayer.hls.HlsPlaybackTimeline`, `exoplayer.iso.IsoDiscPreparation`, `exoplayer.text.SubtitleTrackInfo`, and the MPV package. The task-level failure is Java compilation, not native packaging or device playback.
- The dependency report confirms that the customized NextLib artifact resolves as `io.github.anilbeesetti:nextlib-media3ext:1.10.0-0.12.1-fongmi-softload-av3a-avs3-ffmpeg901-r5`; that fact alone does not prove the private Media3 API set is complete.

### 12.1 Existing Exo FFmpeg integration must be preserved

The current app does not construct a plain `ExoPlayer.Builder` with NextLib's upstream `NextRenderersFactory`. `ExoPlayerSession` obtains its renderer factory through `ExoUtil.buildRenderersFactory(...)`. LG's `ExoRenderersFactory` extends the customized `FfmpegMotionRenderersFactory` and configures the existing `DecoderManager`, decoder fallback, SurfaceControl frame retention, extension renderer priority, audio passthrough, Dolby Vision output policy, runtime updates, and MediaCodec video-renderer prewarming. It also adds the secondary subtitle output and libass clock renderer.

The upstream NextLib `NextRenderersFactory` extends ordinary `DefaultRenderersFactory`. Replacing LG's current factory wholesale would therefore discard or bypass several LG-specific behaviors. Keep the current factory path; use upstream NextLib only as a source of independently reviewable decoder/native implementation ideas. Any selective source reuse requires a GPL-3.0 compatibility review and exact Media3 API/native-symbol validation. The current upstream NextLib tag inspected for comparison targets Media3 1.11.0, not LG's `1.11.0-alpha01-fongmi` fork.

### 12.2 Alternative NextLib fork check

The separately published `Darkstar085/nextlib-extended` is another GPL-3.0 option, but its inspected build currently filters native ABIs to `armeabi-v7a` and `arm64-v8a` and targets Media3 1.11.1. It is not a drop-in for LG's current custom Media3 baseline or any x86 emulator package. Retain it as a comparison/reference only; do not replace the current artifact based on its README claims.

### 12.3 Existing multi-source extension seam

LG already has an application-owned source extractor registry in `app/src/main/java/com/fongmi/android/tv/player/extractor/Source.java`. The registry currently composes `Push`, `Video`, `WebView`, `Strm`, `Thunder`, `TVBus`, and `YouTube` extractors. Its `Source.Extractor` contract includes `fetch(String)`, `match(Uri)`, and optional `stop()`/`exit()` lifecycle methods. The parent `Source` coordinates playback generations, cancellation, and extractor shutdown.

This is the appropriate LG-owned seam for adding or replacing a source resolver. Prefer a narrowly scoped adapter implementing this interface and preserve the sequence/cancellation checks; do not import an entire third-party source framework or copy AGPL application code. New extractors must be tested for URI matching, headers/proxy behavior, cancellation, stale playback completion, and cleanup.

### 12.4 MPV bridge method inventory from current callers

The current `MpvPlayerEngine` calls the missing player surface for playback lifecycle, track and subtitle state, subtitle retry/live output/bitmap observation, PCM capture, decoder selection, Dolby Vision and audio passthrough, video output toggles, disc data source setup, end trimming, and motion interpolation. Representative calls include `getPlaybackPcmCapture`, `getSubtitleContentForSelection`, `retrySubtitleContent`, `observeSubtitleText`, `observeBitmapSubtitleOutput`, `getSubtitleLiveOutput`, `setDiscDataSourceFactory`, `setEndTrimDurationMs`, `setVideoOutput`, `setDolbyVisionOutputPolicy`, and `setAudioPassthroughEnabled`.

This confirms that the missing MPV API is not merely a thin play/pause JNI wrapper. The adapter must either implement these capabilities with verified behavior or the app must explicitly refactor each consumer and retain a documented feature matrix. No compile-only stub or no-op method is acceptable.

Decision for the next implementation pass: first recover/replace the shared Media3 API ownership layer; in parallel, keep the MPV bridge and source extractor contracts independently specified. Do not replace the renderer factory, native loader, or source registry while the build is blocked on missing APIs.


## 13. Exact Media3 source and compatibility-fork audit (2026-12-13)

### 13.1 Recoverable FongMi Media3 source commit

A public WebHTV lock identifies an exact source revision for the same Media3 coordinate used by LG:

- Repository: `https://github.com/webhtv/webhtv`
- Commit: `e3e922d5c01bc0b564849940fe589daf37360d15`
- Commit message: `Complete FongMi Media3 1.11 migration`
- Version: `1.11.0-alpha01-fongmi`
- The source tree includes the normal Media3 module graph, including `decoder_ffmpeg`, `muxer`, `transformer`, and the standard common/exoplayer/datasource/extractor modules.
- The corresponding WebHTV build recipe publishes the standard Media3 modules into a local Maven repository and locks 19 downstream patches/artifact overrides.

Important negative result: searching this exact Media3 source commit/tree did not find the missing FongMi app-facing APIs reported by LG's CI, including `DecoderMode`, `SubtitleContent`, `SubtitleOffsets`, `DiscMenuController`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `SubtitleTrackInfo`, `DecoderManager`, and `FfmpegMotionRenderersFactory`. The source commit is therefore a reproducible source/build baseline, but rebuilding it alone will not resolve LG's current private-API compile errors. Do not spend another cycle rebuilding the same standard modules expecting those symbols to appear.

### 13.2 Exact NextLib r5 source/build lock is available

The same public lock records the exact customized NextLib version currently referenced by LG:

- Upstream: `anilbeesetti/nextlib`
- Branch: `release/1.10.0-0.12.1`
- Commit: `6ff6cf9d0820382b3c233d018c52e4163b09d345`
- Artifact: `1.10.0-0.12.1-fongmi-softload-av3a-avs3-ffmpeg901-r5`
- FFmpeg: FongMi FFmpeg 9.0.1, commit `177f090e0503b7e013922ca903bde14b1c375f18`
- Native build: NDK `28.2.13676358`, CMake `3.22.1`, `arm64-v8a` and `armeabi-v7a`.
- The locked build applies soft-load-shedding, AV3A, APE and AVS3 patches and verifies expected decoder markers in both ABI outputs before publishing the AAR.

This gives us a precise reproducibility/verification reference for the already-declared r5 artifact. It does not justify replacing LG's current renderer factory or bypassing LG's own runtime/ELF checks. The reference project is GPL-3.0; do not copy its application code or patches into LG without a deliberate license review.

### 13.3 App-owned compatibility types are a viable *partial* fallback

A separate GPL-3.0 FongMi-derived fork, `ctowl2018/NewTV2`, demonstrates moving simple value contracts out of private `androidx.media3.*` packages into an app-owned `com.fongmi.android.tv.player.compat` package. Its inspected examples include:

- `DecoderMode`: a value enum with AUTO/HARDWARE/SOFTWARE/FFMPEG.
- `SubtitleOffsets`: an immutable primary/secondary millisecond value object.
- `SubtitleSelectionState`: a read-only projection of the selected subtitle track.
- `SubtitleContent`: explicitly degraded to UNSUPPORTED because its former transcript implementation depended on private Media3/libass code.

This confirms that some missing types are ordinary app-level contracts and can be independently reimplemented under an LG-owned package, then migrated through their callers. It does **not** solve the playback engines or preserve all functionality: the inspected fork intentionally drops subtitle transcript support and does not provide the missing ISO navigation, HLS timeline, custom FFmpeg motion renderer, or the full private MPV API. Do not import this GPL-3.0 implementation or replace the current player with it wholesale.

### 13.4 MPV Java/native package is not a drop-in

The inspected WebHTV MPV Java player is 6,684 lines and imports many WebHTV-specific services (cache, diagnostics, playback recovery, ISO session, settings, LUT, and policy classes). It is useful for identifying lifecycle and callback responsibilities, but not portable as a single class.

Its MPV loader extracts a ten-library bundle from app assets and loads `libc++_shared`, renamed FFmpeg components (`libmv*`/`libmw*`), `libmpv`, and `libplayer` in a fixed order. LG currently owns a separate Runtime APK loader with compatibility/hash checks and a different native validation contract. The candidate's README and validator also expose multiple native packaging generations; do not adopt its asset list or renamed-library scheme without reconciling every ELF `SONAME`, `DT_NEEDED`, ABI, and Runtime metadata entry.

The `third_party/mpv-player-jni` subdirectory carries an MIT license notice, which is a separately reviewable low-level JNI reference. Preserve its license if any implementation is ever independently adapted. The app-level MPV player remains GPL-3.0 project code and is not a copy candidate.

### 13.5 Revised implementation priority

1. Split missing symbols into (a) app-owned value contracts, (b) real player capabilities, and (c) native/renderer integrations.
2. Independently implement only value contracts whose semantics are fully understood, under an LG-owned package; do not replace transcript/PCM/ISO behavior with no-op or UNSUPPORTED placeholders.
3. For the real player capabilities, recover the exact contract and implement an LG adapter or explicitly scope a feature-preserving refactor.
4. Use the exact NextLib r5 lock to verify the current artifact's source/ABI/decoder content, while retaining LG's renderer and Native safety boundaries.
5. Keep the WebHTV/NewTV2 repositories as GPL-3.0 architecture references only; do not copy their app code into LG.


## 14. Parallel implementation pass: 16 KB ELF gate and compatibility candidate review (2026-12-13)

### 14.1 CI and Native ELF validation

A code change is now committed as `1d4cfe39e27a7065a101a54713a85a50e613b064`:

- `MpvNativeLibraries.readSegments` now reads `p_align` for each ELF `PT_LOAD`.
- It rejects load segments whose alignment is below 16 KB, is not a power of two, or whose `p_offset` and `p_vaddr` are not congruent modulo `p_align`.
- Synthetic ELF fixtures now declare 16 KB alignment for both ELF32/ARMv7 and ELF64/ARM64.
- Two negative unit tests cover a 4 KB load alignment and a virtual-address/file-offset mismatch.

GitHub Actions run #39 (`49055039711`) was queued for this code commit when inspected. The previous actual APK build, run #38 (`49047028049`), remains failed at Java compilation; no APK artifact was produced.

Important boundary: these tests validate the ELF parser against synthetic fixtures. `AbiApkPackaging.configureNativeLibraries` still explicitly disables the MPV native AAR verifier because the real licensed AAR inputs are absent. The new check is not evidence that a real MPV/FFmpeg binary has passed 16 KB validation.

### 14.2 Media3 value-contract migration is not yet safe

The GPL-3.0 `ctowl2018/NewTV2` fork has app-owned examples for `DecoderMode`, `SubtitleOffsets`, and `SubtitleSelectionState`. The examples are useful for identifying value semantics, but they are not drop-in compatible with LG:

- LG reads both `primarySelection` and `activeSecondarySelection`, and calls `isActiveSecondary`; the inspected NewTV2 state only models the primary selection.
- LG's `ExoPlayerEngine` passes decoder mode and subtitle offsets through customized Media3/ExoPlayer methods. Moving imports to an app package alone would leave those engine method signatures unresolved.
- LG uses `SubtitleContent` for file parsing, translation, subtitle timeline/highlight logic, and MPV loader integration. Returning `UNSUPPORTED` as the reference fork does would remove working product behavior rather than restore the missing implementation.

Decision: do not transplant the reference classes. First recover the engine boundary/API semantics, then introduce an LG-owned compatibility facade with explicit adapters and tests.

### 14.3 NextLib FFmpeg is useful, but its renderer is not a replacement

At the exact locked NextLib source commit `6ff6cf9d0820382b3c233d018c52e4163b09d345`, `NextRenderersFactory` extends stock `DefaultRenderersFactory` and adds FFmpeg audio/video renderers plus a text renderer. `DecoderManager` manages audio/video decoder selection.

LG's `ExoUtil.ExoRenderersFactory`, however, extends the customized `FfmpegMotionRenderersFactory` and retains LG-specific decoder fallback, SurfaceControl frame retention, audio passthrough, Dolby Vision output policy, runtime updates, and subtitle/libass wiring. The locked NextLib tree does not contain LG's `FfmpegMotionRenderersFactory`. Replacing LG's factory with `NextRenderersFactory` would not preserve these contracts.

There is also an unresolved ABI discrepancy to check against the actual published r5 AAR: the lock records ARM64 and ARMv7 outputs, while the inspected NextLib Gradle source lists four ABI filters. Do not claim x86/x86_64 support until the artifact itself is inspected.

### 14.4 MPV JNI and native packaging

The WebHTV MIT-licensed JNI subdirectory exposes a useful low-level API inventory: context create/destroy, surface attach/replace/detach, command/property access, track list, property observers, event callbacks, and log observers.

Its associated loader uses an asset bundle and the order `c++_shared`, renamed FFmpeg libraries (`mv*`/`mw*`), `mpv`, then `player`. LG's Runtime APK contract expects a unified `libffmpeg.so` dependency model and separately checks the host `libc++_shared.so` digest and compatibility ID. The asset loader and library naming are therefore not portable as-is. Keep LG's Runtime loader unchanged until a matching native bundle is built and every ELF dependency/SONAME is checked.

### 14.5 Multi-source extension seam remains application-owned

The existing `Source.Extractor` interface is still the lowest-risk integration point: `fetch(String)`, `match(Uri)`, and optional `stop()`/`exit()`. No new source provider was added in this pass because no candidate has yet passed source-license, URL/header, cancellation, proxy, and TV-focus/lifecycle review. Add a resolver only through this interface, with tests for stale playback generations and cleanup.

### 14.6 Rejected compatibility shortcut

The Apache-2.0 `zhoujck/DIY_TvBox` reference contains a patch that adds no-op runtime setters, and its `FfmpegMotionInterpolationController` always reports unsupported/inactive. Its subtitle loader can parse external subtitle files, but its transcript session explicitly returns null for the playable transcript path. These are useful diagnostic examples of partial compatibility shims, not acceptable substitutes for LG's advertised playback features. Do not adopt them as a way to make the build green.


## 15. CI #39 result and source-availability cross-check (2026-12-13)

### 15.1 CI #39

Run `49055039711` completed with failure at `compileLeanbackDebugJavaWithJavac`.

- All 16 `MpvNativeLibrariesTest` tests passed, including both new 16 KB PT_LOAD alignment rejection cases.
- Java compilation still reports 100 errors.
- The missing groups are unchanged: `androidx.media3.mpvplayer`, `androidx.media3.decoder.ffmpeg`, `androidx.media3.exoplayer.iso`, `androidx.media3.transformer`, `androidx.media3.muxer`, subtitle APIs, and PCM capture/queue APIs.
- No APK artifact was uploaded.

The alignment parser change is verified at unit-test level; it does not fix the independent missing Media3/MPV compile inputs.

### 15.2 Exact Media3 source fork check

The public Apache-2.0 `FongMi/Media` release branch currently resolves to commit `2bc207851df311340767e913931ca7b28cab1794` and declares Media3 `1.11.0`. It contains source modules for `decoder_ffmpeg`, `transformer`, and `muxer`, but the inspected source tree does not contain the LG-required custom classes such as `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `DiscMenuController`, `TimedPcmBuffer`, `AudioPcmSource`, `FfmpegMotionRenderersFactory`, or an `exoplayer_iso` module.

The LG dependency version is `1.11.0-alpha01-fongmi`, which is not the same version as that public release branch. Therefore, building the public Media fork's modules is a possible source for some standard Media3 artifacts, but it is not a full recovery path for the private/custom API surface and must not be substituted without compatibility work.

A global public-source search for the exact custom types did not locate their implementation in the inspected public Media3 source fork. The only app-owned replacement example found for the subtitle value objects was NewTV2's GPL-3.0 `compat` package; it lacks LG's secondary-selection behavior and is not a drop-in replacement.

### 15.3 NextLib ABI lock confirmed

The WebHTV media lock pins NextLib commit `6ff6cf9d0820382b3c233d018c52e4163b09d345` and the custom r5 coordinate, but the published build lock records only `arm64-v8a` and `armeabi-v7a`. The upstream source's four ABI filters must not be interpreted as proof that this exact custom artifact contains four ABIs. Inspect the actual AAR before claiming x86/x86_64 support.

### 15.4 MPV JNI/native integration boundary

The inspected WebHTV JNI reference has a clear native interface for context lifecycle, command/property access, Surface and OSD Surface lifecycle, observer registration, event delivery, logging, and asynchronous command replies. Its build script targets ARM64 and ARMv7 only and builds with a 16 KB maximum page size.

However, its native packaging renames FFmpeg shared libraries to `libmv*` and `libmw*` and preloads them before `libmpv.so` and `libplayer.so`. LG's current Runtime verifier expects its own unified `libffmpeg.so` dependency contract and the host `libc++_shared.so` digest. The reference loader and split-library bundle cannot be copied into LG Runtime as-is.

The WebHTV Java `MpvPlayer` also does not expose the complete LG `MpvPlayerEngine` contract. In particular, LG relies on app-facing subtitle retry/content, secondary subtitle selection, PCM capture, decoder mode, audio passthrough, Dolby Vision policy, and motion interpolation calls that need explicit implementations/adapters. The JNI reference is an interface guide, not a drop-in player.

### 15.5 Multi-source boundary reaffirmed

LG's existing `Source.Extractor` remains the intended extension point. It supports URL fetching, URI matching, and optional stop/exit lifecycle hooks. New source providers should implement that interface and be tested for cancellation, stale playback generations, headers/cookies, proxy routing, and TV focus/lifecycle behavior before registration.

## 2.3 Follow-up: dependency and call-site provenance (2026-12-13)

### Standard Media3 modules versus private player APIs

The app now explicitly declares public Media3 1.11.0-alpha01 Transformer and Muxer artifacts. This is intended to satisfy standard muxer imports used by SpeechAudioFile (WavMuxer, BufferInfo, FileOutputStreamSeekableMuxerOutput, and MuxerException). Media3 1.11 release documentation describes dedicated WAV muxer support.

This does not restore the private androidx.media3.transformer.AudioClipReader imported and instantiated by PrefetchedAudioSubtitleTranslation. Public artifact/API references reviewed in this pass do not establish that class. Keep its source implementation or a behavior-equivalent app-owned replacement as a separate blocker.

### Public FongMi source is not a complete dependency lock

Inspected FongMi/TV commit e31a664b0fe55dcce2a60de711247c4599d6168d:
- settings.gradle has Google/Maven Central/JitPack and no visible Media3 composite build.
- app/build.gradle does not declare the Media3/MPV custom module dependencies.
- gradle/libs.versions.toml has no Media3 version or aliases.
- app/libs contains only hook-release.aar and tvbus-release.aar.
- App Java imports the custom Media3, MPV, subtitle and PCM API surface.

Use this source tree for call-site behavior, not as proof of a self-contained reproducible build. Its custom API binary/source provenance still needs to be recovered.

### Five-track follow-up

1. Build: explicit public Transformer/Muxer aliases and app dependencies committed; CI 49057724763 is queued for the latest code commit. The workflow now asserts required modules are actually present instead of treating an empty dependencyInsight result as success.
2. Media3 API: AudioClipReader remains a separate missing private API; standard Transformer dependency is not sufficient evidence.
3. MPV: preserve Runtime APK architecture and existing payload/compatibility checks; do not replace with an arbitrary FFmpeg-version-mismatched AAR.
4. Resolver/retry: LG already has extractor dispatch, parse timeout/cancellation, playback sequence guards, and a single DRM MPV-to-Exo fallback. Extend these rather than duplicate them.
5. Subtitle/PCM: preserve live transcript, dual subtitle and PCM capture. Public subtitle parser references can help external files, but not replace private PCM capture or transcript extraction.
## 2.4 MPV decoder-failure fallback implementation (2026-12-13)

- PlayerManager now allows a one-time MPV-to-Exo fallback for DRM license acquisition failure and the MPV bridge's native decode-failure code, `ERROR_CODE_DECODING_FAILED`.
- The classifier was deliberately narrowed after inspecting an independent public MPV bridge: that bridge maps native decoder failures to `ERROR_CODE_DECODING_FAILED`, while DRM unsupported and source/load failures use separate codes. Do not assume decoder initialization/query/resource-reclamation codes are emitted by this MPV runtime until its actual binary/source is restored.
- The fallback reuses the existing PlaybackSnapshot capture/restore path and the existing per-media guard. The guard resets only when a new media item starts, preventing repeated engine-switch loops.
- Network, HTTP, manifest/container parsing, timeout, and general unspecified errors remain excluded and continue through existing error/refresh handling.
- Code commit: `d29c65e6ea429a8762154fa05750b76f83c52cee`. It is not compile-verified yet. Latest workflow run 49057724763 is queued; no APK artifact is available.

## 2.6 CI compile evidence (run 49104702638, 2026-12-13)

The latest CI run checked out head `51e0a20a3bb274f8ebc9617bcf6032778d05c11c`. BuildSrc unit tests, playback/parse cancellation-gate tests, MPV input diagnostics, and Media3 dependency/classpath diagnostics all completed successfully. The actual Android TV debug APK build then failed at `:app:compileLeanbackDebugJavaWithJavac`; APK upload was skipped and the run produced no artifact.

The MPV input diagnostic explicitly reported all five expected integration inputs missing:
- `app/libs/lib-mpvplayer-release.aar`
- `app/libs/lib-decoder-ffmpeg-release.aar`
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java`
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayerConfig.java`
- `app/src/main/java/is/xyz/mpv/MPVLib.java`

The Media3 dependency-insight checks for common, exoplayer, transformer, muxer, and decoder-ffmpeg configurations completed, but this did not provide the missing private/custom API implementations. The compiler stopped with 100 reported errors (Javac's configured display limit), including unresolved custom shared playback/subtitle/audio types and absent `androidx.media3.mpvplayer`, `androidx.media3.decoder.ffmpeg`, and `androidx.media3.exoplayer.iso` packages. The log also confirms standard `androidx.media3.muxer` classes are present, so that package should not be treated as wholly absent; remaining muxer-related failures must be checked by exact symbol.

This run confirms that Gradle configuration, dependency resolution, build-logic tests, and cancellation-gate tests are no longer the immediate blockers. The immediate APK blocker remains source/API compilation. Do not add empty compatibility stubs or claim a native ABI failure: the build did not reach native packaging or device execution.

Run: https://github.com/luo1762531/LG-TV-Player/actions/runs/49104702638


## 2.7 WebHomeTV pinned player stack: candidate assessment (2026-12-13)

Reviewed the WebHomeTV source at immutable commit `0eedf2f806dd569c95c82269945bb8ce30a5d495`, plus its `third_party/media-lock.json`, Media3 build script, MPV native build script, JNI build script, and Java MPV bridge.

### Reusable engineering evidence
- WebHomeTV records a pinned FongMi Media3 fork source commit `e3e922d5c01bc0b564849940fe589daf37360d15`, version `1.11.0-alpha01-fongmi`, and a checksum-locked patch list; its build script can produce local Maven artifacts. This is a stronger reproducibility model than copying opaque AARs.
- It records exact MPV/FFmpeg/libplacebo/mpv-android source revisions and builds the native stack and JNI bridge separately for both ARM ABIs. Its JNI script explicitly expects the native prefix to be built first.
- Its Java bridge has a Media3 `SimpleBasePlayer` adapter and `MpvPlayerConfig`; these are useful API/architecture references, not proof of binary compatibility with this app.

### Hard incompatibilities; do not drop in
- The inspected `MpvPlayer.java` is deeply coupled to WebHomeTV application classes (playback diagnostics, cache, ISO session, LUT, settings, file utilities, and other app-owned types). It is not a standalone reusable source file or AAR.
- The WebHomeTV bridge does not provide the LG-specific shared audio-capture types `AudioPcmSource`, `PlaybackPcmCapture`, and `TimedPcmBuffer` in the inspected repository search. It also does not establish the complete LG subtitle transcript/selection/live-output contract.
- Its native packaging and FFmpeg naming scheme differ from LG's runtime contract. WebHomeTV builds a coordinated renamed FFmpeg/MPV native set to avoid Media3 FFmpeg linker collisions; LG's runtime task currently expects its own AAR inputs and exact `libmpv.so` / `libplayer.so` payload contract. Copying only selected .so files or its AAR is unsafe.
- WebHomeTV's documented baseline uses a newer Android/Gradle/SDK/NDK toolchain than the current LG branch; any fork baseline adoption needs an explicit toolchain compatibility check.

### Decision
Treat WebHomeTV as the leading **reproducible build and MPV JNI architecture reference**, not a drop-in dependency. Next technical step is a source-level diff of the locked Media3 fork against LG's pinned Media3 baseline, then an API-by-API proof that each required LG symbol is present with matching signatures. Separately map the WebHomeTV JNI public surface against LG's `MpvPlayerEngine` callsites and list required LG adapters. No source or binary has been copied into LG in this assessment; no license compatibility conclusion is implied beyond requiring a file-level review before reuse.

References:
- WebHomeTV repository: https://github.com/webhtv/webhtv/tree/0eedf2f806dd569c95c82269945bb8ce30a5d495
- Locked Media3 source and patches: `third_party/media-lock.json`, `scripts/build_media_deps.sh`
- Native/JNI build: `scripts/build_mpv_native.sh`, `scripts/build_mpv_player_jni.sh`
- Bridge: `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java`, `MpvPlayerConfig.java`


## 2.8 Exact LG MPV bridge surface comparison (2026-12-13)

Compared LG's `MpvPlayerEngine.java` call sites with WebHomeTV's `MpvPlayer.java` at immutable commit `0eedf2f806dd569c95c82269945bb8ce30a5d495`.

- LG calls 43 distinct methods on its `MpvPlayer` field. Six are standard Media3 Player lifecycle/state methods inherited through `SimpleBasePlayer` (`addListener`, `removeListener`, `setMediaItem`, `stop`, `release`, `getPlaybackState`).
- The remaining **37 LG-specific methods have no exact public-method match** in the inspected WebHomeTV bridge. They include:
  - PCM/audio: `getPlaybackPcmCapture`, `getAudioChannelCount`, `setAudioOutputListener`, `setAudioPassthroughEnabled`.
  - Subtitle/transcript: `addSubtitle`, `addSubtitleUnselected`, `canAddSubtitle`, `canRetrySubtitleContent`, `getExternalSubtitleUri`, `getSubtitleContentForSelection`, `getSubtitleLiveOutput`, `getSubtitleOffsets`, `getSubtitleSelectionState`, `getSubtitleTrackInfo`, `observeBitmapSubtitleOutput`, `observeSubtitleText`, `retrySubtitleContent`, `resetSecondaryTextTrackSelection`, `setSubtitleContentEnabled`, `setSubtitleOffsets`, `setSubtitleOutputVisibility`, `setSecondaryTextTrackAutoSelectionEnabled`, `setSecondaryTextTrackSelectionOverride`.
  - Decoder/output/motion: `addMotionInterpolationListener`, `removeMotionInterpolationListener`, `getMotionInterpolationFps`, `isMotionInterpolationSupported`, `isMotionInterpolationUpdatePending`, `getVideoDecoderMode`, `setVideoDecoderMode`, `getPendingVideoOutput`, `setVideoOutput`, `setDolbyVisionOutputPolicy`.
  - Playback/ISO/runtime policy: `getUntrimmedDurationMs`, `isEndTrimManaged`, `setEndTrimDurationMs`, `setDiscDataSourceFactory`, `setVerboseLoggingEnabled`.
- WebHomeTV has related but differently shaped features (for example disc-menu listeners/navigation, secondary subtitle selection, subtitle style, audio diagnostics, and video-output handlers). These are not signature-compatible replacements for LG's transcript/PCM/live-output contracts. A method-name match alone would not prove semantic compatibility.
- The inspected WebHomeTV bridge is 6,345 lines and imports numerous WebHomeTV application classes for cache, ISO sessions, diagnostics, LUT, settings, and file utilities. It must not be copied as a standalone bridge.
- The separate `MPVLib.java` JNI API is also not equivalent to LG's missing app-level adapter. A viable port requires an LG-owned adapter and an explicit mapping for each required behavior, especially PCM buffer lifecycle, subtitle transcript delivery, selected/unselected subtitle state, end-trim semantics, motion interpolation, and ISO disc navigation.

This source-level comparison confirms the previous decision: WebHomeTV is a strong native/JNI build reference, not a drop-in MPV Java API. No WebHomeTV source or binary was copied.

## 2.9 Five-track checkpoint after source comparison (2026-12-13)

1. **Media3:** the pinned `fish2018/webhtv` Media3 source revision and its checksum-locked patches are a reproducible standard Media3 baseline. They do not replace the separate LG/FongMi private player, subtitle, PCM, HLS timeline, ISO and motion APIs. Continue symbol/signature recovery or implement deliberate LG-owned contracts.
2. **MPV:** the exact call-site comparison above identifies 37 LG-specific bridge methods without an exact public method-name match in WebHomeTV. Build an adapter plan before porting; preserve the independently installed Runtime APK and compatibility contract.
3. **FFmpeg/native:** `PrepareRuntimeTask` invokes `MpvNativeLibraries.hostLibraries()` when preparing the MPV Runtime, but `AbiApkPackaging.configureNativeLibraries()` still explicitly notes that main-app MPV AAR verification is temporarily disabled while inputs are unavailable. Thus the verifier code and synthetic ELF tests are not evidence of real AAR/ELF validation. Require real archives for both ABIs before enabling release packaging.
4. **Multi-source:** `ParseCompletionGate` uses an atomic single-winner gate; its three unit tests cover one-time completion, cancellation-before-late-callback, and success-versus-timeout. `ParseJob` also tracks OkHttp calls, timeout cancellation, executor shutdown, and main-thread WebView cleanup. No production race was reproduced in this pass. Remaining test gap: exercise ParseJob/ParseWebView integration boundaries (stop racing with queued WebView creation, timeout racing with callback, and cancellation while network calls are being registered) rather than changing the resolver flow speculatively.
5. **Subtitle/APK:** LG's MPV engine depends on the missing PCM capture and subtitle transcript/live-output contracts; WebHomeTV's differently shaped subtitle controls do not satisfy them. The last Android TV CI run still fails at Java compilation, APK upload is skipped, and there is no installable artifact or real-device result.

This is a documentation-only checkpoint. It does not trigger the Android workflow because Markdown files are ignored by the workflow path filter. Do not interpret this commit as a build/test result.


## 2.10 External MPV Runtime native load graph (2026-12-13)

A source-level read of `RuntimeModule`, `MpvUtil`, `PrepareRuntimeTask`, `AbiApkPackaging`, and `MpvNativeLibraries` confirms the intended split between the host APK and the external Runtime APK:

- The external MPV Runtime APK stages exactly `libmpv.so` and `libplayer.so` for its selected ABI. It does not stage FFmpeg or `libc++_shared.so`.
- The host LG APK is expected to provide the shared `libffmpeg.so` and `libc++_shared.so`. `RuntimeModule.createEntry()` constructs a native search path containing the Runtime APK's `lib/<abi>`, the host `nativeLibraryDir`, and the host APK's `!/lib/<abi>` path.
- The Runtime metadata stores the SHA-256 of the host `libc++_shared.so`. `RuntimeModule.readHostCppSha256()` requires exactly this metadata entry, and `verifyHostLibrary()` checks the installed host APK's matching ABI library before native loading.
- `RuntimeModule.loadLibraries()` loads the Runtime payload's declared library list in order: `libmpv.so`, then `libplayer.so`. The JNI bridge must therefore link against the same MPV runtime ABI, and the host FFmpeg/C++ libraries must be present and compatible in the host APK.
- `PrepareRuntimeTask` verifies the MPV AAR and FFmpeg AAR together via `MpvNativeLibraries.hostLibraries()`; this checks the native dependency graph and records the C++ host digest. The main APK packaging verifier remains explicitly disabled until the actual AAR inputs are available.

This means the required artifact relationship is not “copy every MPV/FFmpeg .so into the Runtime APK”. It is a coordinated host/runtime pair:

1. Host APK: `libffmpeg.so` and the exact `libc++_shared.so` whose digest is recorded in Runtime metadata.
2. Runtime APK: ABI-matched `libmpv.so` and `libplayer.so`, with the established compatibility ID `mpv-jni-ffmpeg-shared-v1`.
3. Both archives: same ABI, compatible FFmpeg SONAME/DT_NEEDED graph, and the same C++ runtime digest.

Do not enable release packaging by relaxing the disabled verifier. Re-enable it only after the real AARs are available and both ARM ABI archives pass the actual ELF checks.

## 2.11 ARM32 ELF mapping regression coverage (2026-12-13)

Added two synthetic ELF32 regression tests to complement the existing ELF64 PT_DYNAMIC mapping checks:

- `rejectsArm32DynamicSegmentNotMappedByLoadSegment` changes the ELF32 PT_DYNAMIC file offset so it no longer maps to the same PT_LOAD-relative offset as its virtual address.
- `rejectsArm32DynamicSegmentVirtualAddressNotMappedByLoadSegment` changes the ELF32 PT_DYNAMIC virtual address while retaining the file offset.

These are parser regression tests only. They are not evidence that any real MPV/FFmpeg AAR or native library has passed validation. Android CI Run #58 is the validation run for this test-only change.
