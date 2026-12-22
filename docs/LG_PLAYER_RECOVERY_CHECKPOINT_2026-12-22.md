# LG player recovery checkpoint — 2026-12-22

## Scope

This checkpoint records a fresh comparison of LG-TV-Player's repair branch against the current public WebHomeTV repository metadata and the latest LG CI failure. It is a research/documentation commit only. It does not claim a successful build, does not import upstream code or binaries, and does not change the `fongmi` base branch.

## 1. Current LG build gate

- Repository default branch: `fongmi`.
- Repair branch: `repair/app-owned-decoder-mode-20261219`.
- PR #5 remains open, draft, and unmerged.
- Repair branch is 32 commits ahead of `fongmi`, 0 behind at the last compare.
- Run #153 (`50932825365`) completed with failure.
- Java 21 and Android SDK setup passed.
- The `:app:testLeanbackDebugUnitTest` step failed during main-source compilation; JUnit test methods were not reached.
- APK assembly and artifact upload were skipped. The run artifact list is empty.

The log confirms missing custom API families in the current app compile classpath, including MPV bridge classes, PCM capture/buffer APIs, subtitle extension types, and custom HLS/ISO helpers. The stock Media3 artifacts added to the repair branch do not provide these private/application-specific APIs.

## 2. Fresh upstream dependency evidence

The current public WebHomeTV README and lock files describe a reproducible dependency strategy:

- Media3 is pinned as `1.11.0-alpha01-fongmi`, sourced from a specific FongMi-derived commit and patched by a hash-locked patch list.
- The generated Media3 AAR/POM/module metadata is committed under `third_party/maven`; ordinary app builds consume these local Maven artifacts instead of attempting to rebuild the fork on every CI run.
- NextLib/FFmpeg extensions are a separate dependency family.
- MPV is separately pinned through `mpv-native-lock.json`, including MPV, FFmpeg, libplacebo, NDK r29, and native build dependencies.
- The documented JNI bridge is built separately as `libplayer.so`.
- Both `arm64-v8a` and `armeabi-v7a` assets are maintained and validated as coordinated native sets.

This is strong evidence for the build architecture and lock strategy, not proof that WebHomeTV's current AARs match LG's exact Java API calls.

## 3. Version and compatibility decision

LG's repair branch currently declares official AndroidX Media3 `1.11.1`. WebHomeTV's current lock pins a different fork/version: `1.11.0-alpha01-fongmi`.

These are not interchangeable. A future integration must choose one coherent dependency family and verify all transitive artifacts together. Do not mix official `1.11.1` and FongMi fork artifacts merely to make individual imports resolve.

The current LG app also refers to app/private APIs such as `MpvPlayer`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, subtitle content/track models, HLS/CMG configuration, and ISO navigation. Public stock Media3 modules alone cannot satisfy these calls.

## 4. License and provenance gate

The inspected WebHomeTV repository's root license is GPL-3.0. Its source files, build scripts, patches, and prebuilt binaries must not be copied into LG without a deliberate license decision and file-level provenance/dependency review. This checkpoint imports none of them.

Before adopting any upstream source or binary:
1. Identify the exact file/module and its copyright/license headers.
2. Record its source commit and cryptographic hashes.
3. Audit transitive native dependencies and their licenses.
4. Decide whether LG's distribution model can meet the applicable source-offer, notices, and corresponding-source obligations.
5. Preserve the origin and modifications in an SBOM/provenance record.

## 5. Next ten work items

1. Generate a complete import-to-artifact inventory from the LG repair branch.
2. Compare every LG custom Media3 symbol against the exact pinned FongMi source revision, not merely the WebHomeTV app's public class names.
3. Identify which symbols are app-owned value models and can move into LG packages without behavior loss.
4. Identify which Exo APIs require a custom Media3 fork or independent LG implementation.
5. Trace the MPV Java API calls in `MpvPlayerEngine` and `MpvScriptSession` against the candidate bridge source.
6. Verify the native MPV/FFmpeg/libplacebo/JNI set per ABI, including SONAME and DT_NEEDED consistency.
7. Map PCM capture and timed-buffer APIs to a real implementation; do not substitute empty callbacks.
8. Map subtitle content, live output, transcript, and secondary-track behavior to source-backed implementations.
9. Map HLS/CMG and ISO/disc navigation separately from ordinary stock HLS playback.
10. Once the dependency graph is coherent, run dependency resolution, main-source compilation, unit tests, TV APK assembly, mobile APK assembly, and artifact inspection in that order.

## 6. Guardrails

- Keep `fongmi` unchanged; work only on the repair branch unless explicitly agreed otherwise.
- Do not add placeholder classes under `androidx.media3.*`.
- Do not silently disable MPV, PCM, subtitle, HLS, or ISO features to obtain a green build.
- Do not claim tests ran if compilation failed before test execution.
- Do not claim an APK exists until GitHub Actions reports a successful upload and the artifact is present.
