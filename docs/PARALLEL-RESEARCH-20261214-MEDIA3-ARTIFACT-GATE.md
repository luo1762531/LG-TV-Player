# LG-TV-Player 十项推进记录：Media3 实际产物与 APK 构建门槛（2026-12-14）

- Repository: `luo1762531/LG-TV-Player`
- Branch: `repair/rtmp-classpath-fix`
- Reviewed head before this document: `9b021c9028767b881339ceb3a35890fc2998753d`
- PR #1: Open / Draft / unmerged; base `repair/media3-baseline`
- Protected branch `fongmi`: not modified.
- This commit adds documentation only. No production Java, Gradle, native library, runtime packaging or app UI code was changed.

## Ten workstreams and verified findings

### 1. Rechecked current PR and workflow state
PR #1 is still Open and Draft. The repair branch is 231 commits ahead and 0 behind `fongmi`. There are no push or pull_request workflow runs associated with reviewed head `9b021c9...`; the latest commits in this sequence are Markdown-only and the Android workflow ignores Markdown paths. Do not treat the old Run #113 result as a build of current HEAD.

### 2. Corrected the Media3 dependency diagnosis
LG already declares:
- Media3 version `1.11.0-alpha01-fongmi` in `gradle/libs.versions.toml`;
- the Media3 modules in `app/build.gradle`;
- a pinned WebHTV Maven repository in `settings.gradle`.

Run #113's dependencyInsight steps successfully resolved `media3-common` and `media3-exoplayer` at `1.11.0-alpha01-fongmi`, and resolved the separately pinned official `media3-transformer` / `media3-muxer` at `1.11.0-alpha01`. Therefore “Media3 dependency absent” is not the root cause.

### 3. Verified one pinned artifact against WebHTV's lock
The `media3-common` AAR served by the exact WebHTV commit used in LG's `settings.gradle` has SHA-256:
`4826fe94891fb584951c813a8e67a63aafe0816d6adf836317ed895c7eee9cfd`.
This exactly matches the `media3-common` AAR hash in WebHTV's `third_party/media-lock.json`. This confirms that at least this resolved artifact is the locked artifact, not a random version mismatch.

However, Run #113's AAR class inventory scan did not find the LG-required fork classes in the resolved `androidx.media3` AARs. The missing imports include `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, subtitle value types, `TrackSelectionRestorer`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `SubtitleTrackInfo`, `AudioClipReader`, and the MPV package. The class audit did not scan every non-AndroidX dependency (notably nextlib), so the FFmpeg controller still needs a separate artifact-level check.

### 4. Recounted Run #113 accurately
The historical Java compile step produced 300 Java compiler error diagnostics. An earlier rough count of 301 included one shell-script `::error::` line and should not be described as 301 Java errors. The compile errors span at least 13 app source files. `PlayerManager.java` alone had 64 error entries and `PlayerEngine.java` had 32 in that compiler output.

The build stopped at `:app:compileLeanbackDebugJavaWithJavac`; APK upload was skipped. This is historical evidence from Run #113, not a current-head run.

### 5. Separated passing tests from the failing app compile
In Run #113:
- `:buildSrc:test` passed;
- `:catvod:testDebugUnitTest` passed;
- Media3 dependency resolution and duplicate-class check passed;
- app Java compilation failed.

The source tree has JVM tests under `buildSrc` and `catvod`, but no `app/src/test` or `app/src/androidTest` test tree was present at reviewed HEAD. Thus current passing tests cover build logic and CatVod cancellation/concurrency, not player engine/subtitle/PCM behavior.

### 6. Confirmed phone and TV build variants are both declared
`app/build.gradle` declares `leanback` and `mobile` flavors and splits APKs for `arm64-v8a` and `armeabi-v7a`. The current Android workflow only invokes `:app:assembleLeanbackDebug`. Once compilation is repaired, add a separate `:app:assembleMobileDebug` gate and verify all expected ABI outputs; do not assume a successful Leanback build proves the phone APK.

### 7. MPV is still a compile-time dependency, not only a runtime option
`PlayerEngineFactory` imports `androidx.media3.mpvplayer.MpvPlayer`, directly constructs `MpvPlayerEngine`, and calls `MpvPlayer.supportsDrm(...)`. Removing only the DRM check or hiding the settings toggle will not make MPV optional at compile time. A real separation requires an LG-owned provider/capability boundary plus Gradle source/module boundaries.

### 8. PlayerManager remains the main migration hub
The inspected `PlayerManager.java` contains direct MPV dependencies for script management, video output, audio passthrough, external audio tracks and engine switching, alongside Exo-specific decoder, disc, subtitle, timeshift and playback calls. The MPV-related methods cannot be fixed by changing the factory alone. First introduce engine-neutral capability interfaces; then migrate call-site groups with tests.

### 9. Kept runtime packaging separate from app compile classpath
`runtime/build.gradle` is a separate runtime-build root and still expects:
- `app/libs/lib-mpvplayer-release.aar`;
- `app/libs/lib-decoder-ffmpeg-release.aar`.

The root `settings.gradle` does not include the runtime project, and the regular Android app workflow does not invoke the runtime build. These missing runtime inputs are a separate packaging blocker; they do not explain every missing symbol in the app compile classpath.

### 10. Defined the next safe implementation gate
WebHTV's `MpvPlayer.java` at the pinned source commit is about 307 KB and imports many WebHTV app-owned policies, cache, ISO, diagnostics and settings classes. It is not a drop-in reusable generic AAR. Do not copy the file wholesale into LG.

Recommended order:
1. Produce a class-by-class source/artifact provenance matrix for every missing symbol.
2. Verify the nextlib FFmpeg AAR separately from the AndroidX Media3 AARs.
3. Decide whether to restore the matching Media3 fork source/build outputs or replace selected features with LG-owned implementations.
4. Define LG-owned engine capability/value types before removing fork types from `PlayerEngine`.
5. Add player contract tests before moving call sites.
6. Separate MPV provider and native runtime packaging.
7. Build Leanback and Mobile variants.
8. Inspect APK contents, native ABI coverage and 16 KB ELF alignment.
9. Run device playback tests for HLS/VOD/live, subtitles, PCM translation and MPV.
10. Only then consider PR readiness; keep PR #1 Draft until these gates pass.

## Useful references

- [LG repository workflow](../.github/workflows/android.yml)
- [WebHTV Media3 build lock](https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/third_party/media-lock.json)
- [WebHTV pinned MPV Player source](https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java)
- [Media3 custom Player / SimpleBasePlayer documentation](https://developer.android.com/media/media3/session/player)

Media3's `SimpleBasePlayer` is a viable base for an LG-owned MPV adapter, but its state/available-command contract and async command handling must be implemented correctly. It does not recreate the missing FongMi subtitle, decoder, ISO, timeshift or PCM extensions by itself.
