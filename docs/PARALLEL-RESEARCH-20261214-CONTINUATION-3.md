# LG-TV-Player parallel progress checkpoint — 2026-12-14 (continuation 3)

This checkpoint is based on the current `repair/rtmp-classpath-fix` branch head `2ee9c7f822b80186960b4ace311f655f2262ba9a`, source inspection, and Actions run #99. It corrects an outdated assumption from the previous checkpoint: the repository ALREADY has an app-owned PlayerEngine abstraction and separate Exo/MPV engines. Do not create a second abstraction layer.

## Verified current state

- Repository: `luo1762531/LG-TV-Player`.
- Default branch `fongmi` remains untouched.
- PR #1 is open, Draft, head `repair/rtmp-classpath-fix`, base `repair/media3-baseline`; latest head SHA at inspection: `2ee9c7f822b80186960b4ace311f655f2262ba9a`.
- Latest Actions run #99 (run ID `49197995561`, source SHA `b7517b57f96592fb768e41ce7685b0d3e4166c0e`) failed only at step 12, `Build Android TV Debug APK`.
- Important: run #99 passed step 6 `Run build logic unit tests`, step 7 Google Maven endpoint checks, step 8 CatVod playback/parse cancellation tests, step 10 MPV integration-input diagnostics, and step 11 Media3 compile-classpath/duplicate-class diagnostics. JUnit reports were archived. Step 12 Java compilation/build failed; APK upload was skipped.
- `app/libs` contains only `hook-release.aar` and `tvbus-release.aar`. It does NOT contain `lib-mpvplayer-release.aar` or `lib-decoder-ffmpeg-release.aar`.
- No APK artifact was produced by run #99.

## Ten workstreams — current findings

### 1. CI and branch hygiene
Confirmed PR #1 is still Draft and the default branch remains separate. The current workflow already runs buildSrc unit tests, CatVod cancellation tests, Media3 classpath diagnostics and duplicate-class checks before compiling. Keep PR Draft and do not merge on the basis of unit-test success alone.

### 2. Media3 dependency graph
The current catalog uses AGP `9.5.1`, Media3 fork `1.11.0-alpha01-fongmi`, and published Transformer/Muxer `1.11.0-alpha01`. Run #99 confirms the required published modules `media3-common`, `media3-exoplayer`, `media3-transformer`, and `media3-muxer` are present on the Leanback compile classpath and duplicate-class check passed. Therefore the next compile investigation should target unresolved custom fork APIs and bridge classes, not repeat the generic missing-Media3-module fix.

### 3. PlayerEngine architecture — correction
The repository already contains `app/src/main/java/com/fongmi/android/tv/player/engine/PlayerEngine.java`, `PlayerEngineFactory.java`, `ExoPlayerEngine.java`, and `MpvPlayerEngine.java`. The Exo/MPV engine split and factory selection are implemented. Do NOT add another generic PlayerEngine or redo this refactor. The current interface itself still imports custom Media3 contracts (decoder mode, disc menu, subtitle content/state/offsets, subtitle track info, etc.), so the remaining problem is API provenance and implementation compatibility.

### 4. ExoPlayer subtitle integration
`ExoSubtitleController` already delegates to the Libass subtitle controller/session and PlayerView controller. ExoPlayer engine already owns the audio tap, subtitle controller, ISO navigation controller, preload and playback logging. Preserve this working architecture; do not replace it with a generic Exo subtitle widget.

### 5. MPV Java bridge
`PlayerEngineFactory` resolves MPV only when settings request MPV and `MpvPlayerEngine.isAvailable()` succeeds; DRM/SMB/CMG cases may require Exo. `MpvPlayerEngine` and `MpvUtil` depend on custom `androidx.media3.mpvplayer.*` and `is.xyz.mpv.MPVLib` APIs. The corresponding AAR/source entry points are absent. This is a concrete blocker independent of ordinary Media3 module presence.

### 6. MPV/FFmpeg runtime archive provenance
The runtime module expects `app/libs/lib-mpvplayer-release.aar` and `app/libs/lib-decoder-ffmpeg-release.aar`. Both are absent from the repository. Do not substitute similarly named AARs without checking package namespace, JNI symbols, ABI, dependencies, SONAME, and license/provenance.

### 7. Native ELF validator — useful work already exists
`MpvNativeLibraries.groovy` already parses ELF32/ELF64, validates ABI, program headers, PT_DYNAMIC mapping, DT_NEEDED, DT_SONAME, unified FFmpeg linkage, path-based dependencies, RELRO and 16-KiB PT_LOAD alignment; it also records SHA-256 for the host C++ runtime. `MpvNativeLibrariesTest.groovy` already contains extensive synthetic ELF tests, including ARM32/ARM64 and malformed ELF cases. The buildSrc test suite passed in run #99.

### 8. Runtime packaging integration
`PrepareRuntimeTask` calls `MpvNativeLibraries.hostLibraries(...)` for the MPV runtime payload and writes host library metadata. A `VerifyMpvNativeTask` class also exists. However, the host app packaging rules in `AbiApkPackaging.configureNativeLibraries` explicitly say MPV native verification is temporarily disabled because the AAR files are unavailable. This means validation logic is substantially implemented but cannot be exercised against real native archives until the exact AARs are obtained. Runtime task inputs also require both missing AARs.

### 9. Live parser and cancellation tests
`LiveParser.java` handles JSON arrays, M3U and TXT sources, group/channel metadata, catch-up and headers. CatVod already has tests for `CancellationRegistry`, `ParseCompletionGate`, and `PlaybackGeneration`; these passed in run #99. The app module still lacks direct `LiveParser` fixture tests. The next parser task should add deterministic fixture coverage for M3U/TXT/JSON, malformed lines, headers, catch-up inheritance, CRLF and cancellation without changing parser behavior prematurely.

### 10. TV/Mobile APK delivery
The app has Leanback and Mobile flavors and ABI splits, but current workflow only assembles `:app:assembleLeanbackDebug`. Add a Mobile build/artifact check only after the current Java compile gate passes. Runtime modules are separate APKs and must not be confused with the host player APK.

## Priority order for next changes

1. Capture the exact javac errors from run #99 and classify each unresolved symbol by source module, package and intended AAR.
2. Trace every `androidx.media3.*` custom symbol in PlayerEngine, ExoPlayerEngine, MpvPlayerEngine and related call sites to the original FongMi fork commit/module.
3. Obtain or build the exact MPV player and FFmpeg AARs from an auditable source; verify both ABIs and license/provenance before committing binaries.
4. Wire `VerifyMpvNativeTask` into an explicit verification task once real AARs are present; keep runtime payload validation as a second gate.
5. Add app-level LiveParser fixture tests; retain existing CatVod cancellation tests.
6. Add Mobile APK build and artifact checks after Leanback compile succeeds.

## Outcome

This pass found that CI unit tests and dependency-classpath checks pass; the remaining current failure is the host app Java compile/build step. It also confirmed that the repository already has a PlayerEngine abstraction, substantial ELF validation code, and a native test suite. No production source, dependency version, AAR, native binary, UI, or signing configuration was changed in this checkpoint. No APK or successful app build is claimed.
