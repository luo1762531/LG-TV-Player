# LG ten-track recovery update — upstream playback baseline (2026-12-22)

## Scope and safety

Research and documentation only. No upstream application code, patches, scripts, or binaries were copied. No playback feature was stubbed or removed. Work remains on `repair/app-owned-decoder-mode-20261219`; `fongmi` remains the base branch.

## 1. LG current dependency state (rechecked)

- `gradle/libs.versions.toml` sets `media3 = 1.11.1`.
- `settings.gradle` resolves Maven Central, Google, `app/libs` flatDir, and JitPack. It does not currently include `third_party/maven`.
- `app/build.gradle` consumes official Media3 common/datasource/exoplayer/HLS/extractor/muxer/session/transformer/UI modules and `app/libs/*.aar`.
- LG build flavors are `leanback` and `mobile`, with ABI splits for `arm64-v8a` and `armeabi-v7a`.
- The expected upstream-style files `third_party/media-lock.json` and `third_party/mpv-native-lock.json` are absent at those exact paths on the LG repair branch.
- Exact probes for `app/src/arm64_v8a/assets/mpv-libs/arm64-v8a/libplayer.so`, `libmpv.so`, and `app/src/main/jniLibs/arm64-v8a/libijkplayer.so` returned 404. This does not prove there are no native assets elsewhere; a full tree inventory is still required.

## 2. More detailed upstream build baseline

The inspected WebHomeTV-2026-silent mirror README at commit `30bbfc3296481a50f487041c49ed467db24dcb1b` documents:

- A local Maven repository containing FongMi Media3 `1.11.0-alpha01-fongmi` and a customized nextlib-media3ext.
- `third_party/media-lock.json` and `scripts/build_media_deps.sh` to pin Media3, nextlib, FFmpeg, NDK, and CMake inputs.
- A dedicated patch series on the pinned Media3 fork.
- A dedicated `third_party/mpv-player-jni` source tree for `libplayer.so`.
- Prebuilt MPV native assets under `app/src/*/assets/mpv-libs/*`, consumed by ordinary Gradle packaging.
- A separate `third_party/mpv-native-lock.json` and native build/verification scripts.
- Coordinated MPV, FFmpeg, libplacebo, curl/nghttp2, MbedTLS and libc++ dependencies per ABI; no cross-ABI copying.
- NDK r29 for MPV/FFmpeg/libplacebo/JNI and NDK r28c retained for IJK/DVD.
- Native verification using ELF SONAME/DT_NEEDED checks and capability markers before release.

This is a concrete build pattern, not an API compatibility guarantee. The README is for a derivative/mirror and describes a specific revision; do not assume all files or versions apply to the original WebHomeTV repository or to LG.

## 3. License gate — verified

The inspected mirror's `LICENSE.md` begins with GNU General Public License version 3. The GPL text includes corresponding-source obligations for conveyed object code and conditions for modified source distributions.

Therefore:
- Do not copy the mirror's Java application source, Media3 patches, MPV JNI source, build scripts, or binaries into LG without a deliberate GPL-3.0 compliance and distribution decision.
- A file-level audit is still required for every dependency and binary; the repository license alone does not establish the license of all third-party components.
- Architectural observations (pin versions, local Maven, lock hashes, verify ELF, separate native build from APK packaging) can inform an independent LG implementation without copying protected code.
- Obtain legal review before redistributing a combined APK that includes GPL-covered components.

## 4. Ten workstreams and next actions

1. **Branch/PR:** PR #5 remains open, draft, unmerged; repair branch is 34 commits ahead and 0 behind `fongmi`.
2. **Main branch protection:** keep `fongmi` unchanged; no merge requested.
3. **Media3 coordinates:** stop adding more official 1.11.1 modules as a substitute for private fork APIs; decide whether to implement an LG-owned compatible layer or adopt a legally compliant fork.
4. **Local Maven:** inventory required Media3 artifacts, POM/module metadata, transitive dependencies, and hashes before adding a local repository to `settings.gradle`.
5. **MPV Java bridge:** inventory every `MpvPlayer`/config/script/session call and map to a source-backed JNI contract; do not add fake `androidx.media3.*` classes.
6. **Native libraries:** enumerate all existing `.so`/AAR assets and ABI directories; validate ELF architecture, SONAME and DT_NEEDED; do not infer absence from a few path probes.
7. **PCM:** locate real capture/buffer implementations and lifecycle semantics before changing interfaces.
8. **Subtitles:** map loader, content, track selection and live-output APIs independently; preserve existing behavior.
9. **HLS/ISO/timeshift:** treat HLS/CMG, disc navigation, timeshift and Dolby Vision as separate capabilities with independent tests.
10. **CI/APK:** after dependency restoration, compile main sources, run unit tests, assemble Leanback and Mobile debug variants for both supported ABIs, inspect APK contents and publish artifacts only after successful verification.

## 5. CI and current status

The last confirmed Android run is Run #153 (`50932825365`), failed before test methods ran because main-source compilation could not resolve customized Media3/MPV/subtitle/PCM/HLS/ISO symbols. APK assembly and upload were skipped. Markdown-only commits are ignored by the current workflow's `paths-ignore`, so this documentation commit is not expected to launch an Android build.

## 6. Decision

The next safe implementation step is not to copy WebHomeTV wholesale. First create an LG-owned dependency inventory and an exact symbol-to-source/API mapping, then select a consistent Media3 fork or independent implementation after the license gate. Native libraries must be treated as a version-locked ABI set. Only after those inputs exist should Gradle repositories/dependencies and CI be changed.
