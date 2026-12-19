# Player dependency recovery audit (2026-12-19)

## Scope

This document records a source-backed recovery path for the missing Media3 classes in LG-TV-Player. It is an audit note, not a claim that the player currently builds. All experiments belong on repair branches; the `fongmi` branch must remain unchanged.

## Findings

1. The current app declares legacy `androidx.media:media:1.8.0` but does not declare the AndroidX Media3 artifacts required by its imports.
2. The player source imports far more than stock Media3 APIs. Examples include custom common types (`DiscMenuController`, `DolbyVisionOutputPolicy`, subtitle state/content/offset models), Exo extensions (ISO navigation, HLS timeline, preload/decoder helpers, libass/transcript support), MPV APIs, and FFmpeg interpolation/audio utilities.
3. Adding only `androidx.media3:media3-common` can restore stock common symbols, but cannot supply FongMi-only classes. Adding the full official Media3 artifact set alone is therefore not a complete recovery.
4. The public WebHTV project documents a reproducible dependency strategy: a pinned FongMi Media3 source fork, a commit/version lock, patch files, a build script, and a local Maven repository containing the generated Media3 artifacts. Its documented pinned version is `1.11.0-alpha01-fongmi`, not the official `1.11.1`.
5. The WebHTV build script publishes a coordinated module set: common, container, database, datasource, datasource-okhttp, datasource-rtmp, decoder, effect, exoplayer, exoplayer-dash, exoplayer-hls, exoplayer-rtsp, exoplayer-smoothstreaming, extractor, session, ui, and ui-danmaku.
6. WebHTV separately builds/publishes NextLib FFmpeg extensions. This is distinct from the Media3 source build and verifies the produced AAR contains native libraries for both ARM ABIs.
7. WebHTV's repository-level LICENSE file is GPL-3.0. Do not copy its application code, build script, patches, or bundled binaries into LG without a file-by-file license/provenance review. A dependency's upstream license does not automatically settle the license of downstream modifications or packaging.
8. Official Android documentation confirms that stock Media3 artifacts are published through Google Maven and require the Google Maven repository. These artifacts are useful as a baseline/reference, not as a substitute for the custom fork.
9. The current LG source tree has not yet been matched to a precise FongMi/media commit. The exact upstream dependency revision and required patch set must be established before pinning an artifact version.
10. CI must validate in stages: dependency resolution; main Java compilation; contract unit tests; TV APK assembly; mobile APK assembly; artifact inspection. A successful dependency download is not a successful APK build.

## Audited references

- WebHTV pinned Media3 lock: `https://upd.dev/dong/webhtv/raw/commit/ef30377f410cebfdecf0c112500d86fa72eb4f14/third_party/media-lock.json`
- WebHTV Media3 build script: `https://upd.dev/dong/webhtv/raw/commit/ef30377f410cebfdecf0c112500d86fa72eb4f14/scripts/build_media_deps.sh`
- WebHTV FongMi repository lock: `https://upd.dev/dong/webhtv/raw/commit/ef30377f410cebfdecf0c112500d86fa72eb4f14/third_party/fongmi-repositories-lock.json`
- AndroidX Media3 dependency guide: `https://developer.android.com/jetpack/androidx/releases/media3`
- WebHTV repository license: `https://upd.dev/dong/webhtv/src/commit/ef30377f410cebfdecf0c112500d86fa72eb4f14/LICENSE.md`

## Next engineering gates

1. Identify the exact FongMi/media commit whose public APIs match LG's current source imports.
2. Produce a symbol-to-module inventory from all `androidx.media3.*` imports and compare it with the pinned source tree.
3. Audit source and binary licenses before reusing any patches, generated AARs, or scripts.
4. Prefer a clean LG-owned fork/patch set and reproducible local Maven publication over downloading opaque AARs.
5. Add only verified dependency coordinates and then run compile/test/assemble in CI.
6. Keep MPV, FFmpeg, ISO/DVD/BD, subtitle transcript, and PCM capabilities explicitly optional until their implementations and native assets are verified.

## Status

- No dependency migration is claimed by this audit.
- No APK is claimed as generated.
- Main branch `fongmi` remains out of scope and must not be modified by this work.
