# LG-TV-Player parallel research — continuation 24 (2026-12-18)

## Scope and safety
- Work branch: `repair/rtmp-classpath-fix`.
- Protected reference branch: `fongmi` (verified unchanged at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`).
- No production source changes in this continuation.
- PR #1 remains open and unmerged.
- Do not report an APK as produced until a downloadable APK artifact is inspected.

## Ten-track checkpoint
1. **Run #116 state:** workflow run `50271095111`, head `42af9145fe93fcefbb21f654df31cb60b0905564`, was in progress. The TV job had passed setup, BuildSrc tests, Google Maven endpoint checks, cancellation tests, JUnit report archival, and MPV input diagnostics. Media3 classpath diagnostics were still running; APK build steps had not started.
2. **JUnit evidence:** Run #116 uploaded `LG-TV-Player-JUnit-reports` (artifact `17215041868`). The prior inspected test classes cover cancellation registry, parse completion gate, playback generation and MPV native-library metadata; these are JVM tests, not Android UI or playback-device integration tests.
3. **Actual Gradle version:** `gradle/libs.versions.toml` on the work branch pins AGP `9.5.1` (not 9.5.3), compile/target SDK 37, min SDK 24, Java 21 and Media3 `1.11.0-alpha01-fongmi`. Keep this correction in subsequent status reports.
4. **Repository provenance:** `settings.gradle` includes a local `third_party/maven` directory with a comment that FongMi-patched artifacts are to be vendored once restored, plus the immutable WebHomeTV repository URL at commit `0eedf2f806dd569c95c82269945bb8ce30a5d495`. The local `third_party/maven/androidx/media3` path is absent in the current work tree; remote Maven provenance is pinned, but private app contracts are not supplied merely by that repository.
5. **MPV AAR inventory:** `app/libs` currently contains only `hook-release.aar` and `tvbus-release.aar`. It does not contain `lib-mpvplayer-release.aar` or `lib-decoder-ffmpeg-release.aar`, both expected by `runtime/build.gradle`.
6. **MPV adapter source:** `app/src/main/java/com/fongmi/android/tv/player/mpv/MpvPlayerEngine.java` imports FongMi-private `DecoderMode`, `DiscMenuController`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, `MpvPlayer`, `MpvDecoderMode`, `MpvEdl` and `MpvPlayerConfig`. It delegates subtitle-content retrieval/retry and decoder switching to that API. These are functional dependencies, not optional imports.
7. **Feature-preservation boundary:** do not add empty shims or silently disable disc menus, decoder selection, subtitle content/transcript/retry, live subtitle output, PCM capture, HLS timeline or ISO-disc preparation. A compatibility layer must implement behavior and pass focused tests.
8. **CI independence:** Mobile build step now uses `if: always()`, so it is attempted even if TV build fails. Run #116 had not yet reached either APK task at checkpoint.
9. **UI research:** CatTV remains visual inspiration only (AGPL-3.0). New external references worth studying independently: XtreamlyTV (MIT; remote-first focus, bounded category rails and multiple skins), MzDKPlayer (dual TV/phone variants, architecture-specific artifacts and local/network playback), and OMP (Android TV + phone and LG webOS variants, but GPL-3.0). Do not copy code/assets without file-level license review.
10. **Release gate:** verify TV and Mobile APK artifacts separately, inspect file sizes and SHA-256, verify APK manifest/application IDs and ABI split, then install/test on Android TV and phone. No artifact was available at this checkpoint.

## Next technical sequence
- Finish Run #116 and collect the exact Media3 classpath diagnostic output.
- Compare each missing class against pinned artifact contents and source-JAR inventory; record the exact provider/version/hash for every class.
- Recover MPV bridge and FFmpeg runtime provenance separately from the Media3 Maven repository.
- Only then choose between restoring license-compatible source/artifacts or implementing a LG-owned adapter with feature-complete tests.
- Keep `fongmi` unchanged and PR #1 unmerged.
