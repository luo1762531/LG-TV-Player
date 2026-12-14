# LG-TV-Player parallel research checkpoint — 2026-12-14 (continuation 6)

Branch: `repair/rtmp-classpath-fix`
PR: #1 (open, Draft; base `repair/media3-baseline`)
Protected working branch: `fongmi` (left untouched)

## Ten-track work completed

### 1. Current CI result, checked from job steps
Re-fetched workflow run #99 (ID `49197995561`). Setup, BuildSrc unit tests, Google Maven endpoint checks, CatVod playback/parse cancellation tests, MPV input diagnostics and Media3 classpath/duplicate-class diagnostics all completed successfully. The final `Build Android TV Debug APK` step failed; APK upload was skipped. This is still not an APK build.

### 2. Build configuration version correction
The current repair-branch `gradle/libs.versions.toml` pins AGP `9.5.1`, not `9.5.3`. It pins Media3 `1.11.0-alpha01-fongmi` for the FongMi bundle and `1.11.0-alpha01` for published Transformer/Muxer artifacts. Keep these as separate coordinates; do not globally replace the forked player artifacts with upstream Media3.

### 3. Media3 classpath versus private contracts
`app/build.gradle` already adds the standard Media3 bundle plus separate Transformer/Muxer and NextLib/HDR utility dependencies. The unresolved symbols include FongMi/private player contracts and app extensions, not just standard Media3 modules. A version bump or adding another copy of `media3-common` cannot recreate those contracts.

### 4. MPV adapter surface
Re-read `MpvPlayerEngine.java` and `MpvUtil.java`. LG's MPV path expects the fork-specific `androidx.media3.mpvplayer` player/config/options types, a custom cached `DataSource.Factory`, external subtitle-content loading, track-selection restoration, audio PCM capture, motion interpolation and app-specific subtitle settings. The external MPV bridge must satisfy the actual call sites; a smaller player facade from another project is not sufficient.

### 5. Runtime APK packaging contract
Re-read `runtime/build.gradle`. The MPV Runtime APK takes `app/libs/lib-mpvplayer-release.aar` as its primary archive and `app/libs/lib-decoder-ffmpeg-release.aar` as its FFmpeg payload. The MPV Runtime is separately built per ABI, with `arm64-v8a` and `armeabi-v7a` filters. Those two AAR inputs are still absent from the documented inventory. Do not bypass the external Runtime loader by bundling arbitrary native libraries into the host APK.

### 6. ABI and native compatibility gate
The current packaging excludes `libc++_shared.so` from Runtime APK JNI packaging because the host/runtime compatibility contract supplies and verifies the C++ runtime separately. A recovered bridge/runtime pair must be checked as a matched set: JNI exports, SONAME, DT_NEEDED, versioned FFmpeg symbols, both ARM ABIs, and 16-KiB alignment. Renaming a .so or copying an unrelated AAR is not a valid repair.

### 7. LiveParser test seam
The parser exposes `LiveParser.text(Live, String)`, but it mutates app model objects and calls `Group`, `Channel`, `Catchup`, `ClearKey`, and `MimeTypes`. There is no `app/test.gradle` or root `test.gradle` at the inspected paths, and repository code search did not identify a dedicated `LiveParserTest`. The existing CatVod cancellation tests are not parser behavior tests. First isolate a pure parsing result or establish Android-aware test dependencies; do not add a fragile JVM test that merely exercises Android stubs.

### 8. Test coverage and CI boundary
Run #99 demonstrates that the existing BuildSrc and CatVod test gates are useful and pass. It does not demonstrate parser fixtures, MPV runtime playback, subtitle/PCM parity, or a full app compile. Preserve these as separate acceptance gates instead of treating green unit-test steps as a successful Android build.

### 9. AVBox reference check
Read the current `XiaochangXu/AVBox` README and repository metadata. It is an AGPL-3.0 TVBox/FongMi-derived player shell with a Compose-oriented UI, user-supplied sources and no bundled media/live/EPG content. Useful as a mobile/shell information-architecture reference; it is not evidence for LG's missing FongMi Media3 contracts or MPV Runtime AARs. Do not copy code without a component-level license/provenance review.

### 10. JetStream / “流浪壳子” reference check
JetStream's current README confirms a broad TV + mobile player with Exo/Media3 and MPV, subtitle/audio/live/source-extension features. Its MPV native README records pinned MPV and FFmpeg revisions, per-ABI archives, a separately rebuilt JNI bridge, symbol-version mismatch checks and 16-KiB alignment. This is a strong reproducible-build reference, not a drop-in binary. The phrase “流浪壳子” did not resolve to a reliable, uniquely identifiable GitHub repository in this pass; do not substitute an unrelated project under that name.

## Decisions and next implementation boundary

- Keep PR #1 Draft and keep `fongmi` untouched.
- Do not change the Media3 version merely to chase missing private symbols.
- Recover the original private API source/provenance or implement a deliberately scoped LG-owned compatibility layer with real behavior tests.
- Recover/build the MPV Java bridge and FFmpeg payload as one version-locked set, preserving the separate Runtime APK contract.
- Add parser tests only after defining a deterministic Android-free seam or configuring an Android-aware test harness.
- Trigger the next Android build only after a coherent production-source/API change. Markdown-only checkpoints are excluded from the workflow by `paths-ignore`.

## Change classification

This checkpoint records verified source/configuration and CI findings only. No production Java/Kotlin, Gradle dependency, native binary, signing rule, UI, or workflow behavior was changed. No APK was produced.
