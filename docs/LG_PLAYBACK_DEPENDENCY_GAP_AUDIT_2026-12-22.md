# LG playback dependency gap — source and CI audit (2026-12-22)

## Executive result

The repair branch is not yet ready for an APK build. The blocker is not a single missing Gradle coordinate: the app source expects a customized Media3/MPV playback API family, while the branch currently resolves official Media3 1.11.1 modules and has no checked-in dependency lock/build layout comparable to the inspected WebHomeTV reference.

This audit is based on the current repair branch and the exact Run #153 job log. It is documentation only; no playback features were removed or stubbed.

## Verified LG branch facts

Branch: `repair/app-owned-decoder-mode-20261219`

- `gradle/libs.versions.toml` declares Media3 `1.11.1`.
- `app/build.gradle` adds official Media3 common, datasource, exoplayer, exoplayer-hls, extractor, muxer, session, transformer, and UI modules.
- `settings.gradle` currently configures Maven Central, Google, `app/libs` flatDir, and JitPack. It does not configure a repository at `third_party/maven`.
- `app/build.gradle` includes any `app/libs/*.aar` files, but the expected FongMi fork AAR coordinates are not declared there.
- Fetches of `third_party/media-lock.json`, `third_party/mpv-native-lock.json`, `app/src/arm64_v8a/assets/mpv-libs/arm64-v8a/libplayer.so`, `libmpv.so`, and `app/src/main/jniLibs/arm64-v8a/libijkplayer.so` returned GitHub 404 on this branch. These exact expected paths are therefore not present.
- The `app/libs` directory fetch did not return a definitive directory listing; do not infer that the folder is empty from that failed directory request.

## Exact compile failure evidence from Run #153

Run: `50932825365`; job: `157229249250`.

The job completed with failure at the player-contract test/build step. The Gradle task failed during main-source Java compilation, before unit test methods could run. The TV APK build and artifact upload were skipped.

The job log contains unresolved custom API symbols including:

- `androidx.media3.common.text.SubtitleContent`
- `androidx.media3.exoplayer.text.DefaultSubtitleContentLoader`
- `androidx.media3.mpvplayer.MpvSubtitleContentLoader`
- `androidx.media3.exoplayer.text.SubtitleTrackInfo` and its `LiveOutput`
- `androidx.media3.common.TimeshiftTimeline`
- `androidx.media3.exoplayer.hls.HlsPlaybackTimeline`
- `androidx.media3.transformer.AudioClipReader`
- `CueIndex`

The current source also imports/uses `MpvPlayer`, `MpvPlayerConfig`, `MpvEdl`, `MpvDecoderMode`, Dolby Vision output policy, disc-menu control, PCM capture, ISO navigation, and other custom extension APIs. Official Media3 1.11.1 artifacts do not satisfy this full API surface.

## Upstream comparison: what is reusable as architecture, not as copied code

The public WebHomeTV README documents:
- A pinned FongMi Media3 fork version `1.11.0-alpha01-fongmi`.
- A local Maven repository under `third_party/maven`, with generated AAR/POM/module metadata.
- A separate `third_party/media-lock.json` and build script for the Media3/nextlib dependency family.
- A separate MPV native lock, MPV JNI source tree, and coordinated native assets.
- MPV/FFmpeg/libplacebo/JNI built from pinned revisions and checked as a coordinated ABI set.

Its MPV lock uses NDK r29 for MPV/FFmpeg/libplacebo/JNI, while its documentation retains NDK r28c for IJK/DVD. Its ordinary Gradle packaging reuses committed native outputs rather than rebuilding the entire native stack in the APK workflow.

This demonstrates a workable dependency architecture. It does not establish that every WebHomeTV extension is API-compatible with LG's current player implementation, and the upstream project is GPL-3.0. No source, patch, or binary was copied into LG in this audit.

## CI trigger observation

The current `.github/workflows/android.yml` runs on `workflow_dispatch` and pushes to `fongmi` / `repair/**`, but ignores all Markdown-only pushes via `paths-ignore: '**/*.md'`.

Therefore this audit document commit is intentionally not expected to trigger an Android build. A code or workflow change, or a manual workflow dispatch, is needed to run CI again.

## Next implementation sequence

1. Inventory every unresolved import and call site by package and owning source revision.
2. Decide the exact FongMi Media3 fork commit and check its license/provenance before adoption.
3. Restore a coherent local Maven dependency family (or a legally acceptable LG-owned implementation) rather than mixing official 1.11.1 and fork artifacts.
4. Map MPV Java API calls to the pinned MPV JNI API and verify both ABI native asset sets.
5. Map subtitle loading/content/transcript APIs and PCM capture against actual implementation source.
6. Map timeshift, HLS/CMG, ISO navigation, disc menu, and Dolby Vision APIs independently.
7. Add source-backed dependency lock files and checksums.
8. Add build-time checks that fail clearly when required AARs or native assets are absent.
9. Re-run Java compilation and unit tests after dependency restoration.
10. Only then run TV APK assembly and confirm the uploaded artifact.

## Guardrails

- Keep `fongmi` unchanged.
- Do not create fake classes inside `androidx.media3.*`.
- Do not remove subtitle, PCM, MPV, HLS, ISO, timeshift, or Dolby Vision behavior merely to make compilation pass.
- Do not claim tests passed if javac failed before test execution.
- Do not claim an APK exists unless the successful Actions run includes the artifact.
