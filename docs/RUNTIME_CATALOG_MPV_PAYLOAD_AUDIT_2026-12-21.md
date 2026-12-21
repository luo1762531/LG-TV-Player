# Runtime catalog and MPV payload boundary audit — 2026-12-21

## Scope

Read-only audit of the LG repair branch `repair/media3-source-lock-audit-20261219` at commit `7e82edda27e081da25668c214c1939164c3bd5c2`. No production source, dependency, or workflow file was modified.

## Verified runtime catalog contract

- `app/build.gradle` sets the default manifest placeholder `runtimeCatalog` to `https://github.com/FongMi/Release/releases/download/module/catalog.json`.
- `app/src/main/AndroidManifest.xml` exposes that URL through metadata key `com.fongmi.runtime.catalog`.
- `app/src/main/java/com/fongmi/android/tv/utils/RuntimeInstaller.java` reads that metadata, fetches JSON, requires `schema == 1`, then selects a module by ID, package name, compatibility ID, ABI and minSdk.
- `catvod/src/main/java/com/github/catvod/utils/RuntimeModule.java` defines the MPV compatibility ID as `mpv-jni-ffmpeg-shared-v1`.
- `scripts/runtime_catalog.py` independently declares the same MPV compatibility ID and expects MPV runtime payload libraries `libmpv.so` and `libplayer.so`.

## Verified MPV build input gap

- `runtime/build.gradle` sets the MPV runtime build input to `app/libs/lib-mpvplayer-release.aar`.
- The inspected branch's `app/libs` directory contains only `hook-release.aar` and `tvbus-release.aar`.
- Therefore the MPV runtime build cannot be considered reproducible from the currently checked-in `app/libs` directory: the exact `lib-mpvplayer-release.aar` input is absent.
- `buildSrc/.../PrepareRuntimeTask.groovy` extracts runtime payloads from that archive and the FFmpeg AAR; it is not a replacement for the missing Java bridge.
- The WebHTV locked Media3 publication list contains 17 Media3 modules, including `lib-ui` and `lib-ui-danmaku`, but it does not publish a module named `lib-mpvplayer`. Thus the WebHTV Media3 Maven build alone does not close the MPV bridge gap.

## Resource/dependency mismatch remains independently open

The last failed CI run #147 reports missing Media3 UI attrs and two drawables. FongMi/media's `libraries/ui/src/main/res/values/attrs.xml` defines the missing attrs. LG's current `app/build.gradle` does not declare Media3 coordinates directly, and its version catalog does not declare Media3 aliases; app local AARs are only the two files listed above. This means the resource-linker inputs must be traced through the actual dependency graph and any plugin/convention logic before changing coordinates. It would be premature to claim that simply replacing `media3-ui` version fixes the build.

## CI and branch state at audit time

- Run #148 (`50709198062`) for commit `7e82edda27e081da25668c214c1939164c3bd5c2` was still `in_progress` at the time of this audit; no artifacts were listed yet.
- Main branch `fongmi` remains at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`.
- PR #5 remains a draft and unmerged.
- No APK success is claimed.

## Safe next steps

1. Inspect the resolved `leanbackDebugRuntimeClasspath` and `leanbackDebugCompileClasspath` dependency reports from CI, including component selection reasons.
2. Trace the exact origin of the merged style attrs and missing drawables to the resolved AAR that contributes the related `values.xml`.
3. Identify a verifiable, licensed, immutable source/release for `lib-mpvplayer-release.aar`, and verify that its classes and JNI payload match the checked-in MPV Java imports and runtime catalog compatibility ID.
4. Keep Media3 fork artifacts, NextLib FFmpeg extension, and MPV bridge/runtime as three distinct dependency layers.
5. Do not fabricate placeholder AARs, attrs, drawables, or compatibility IDs.
