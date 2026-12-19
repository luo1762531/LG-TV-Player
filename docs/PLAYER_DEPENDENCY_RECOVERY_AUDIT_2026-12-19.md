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
9. A prior LG audit on PR #1 already matched the WebHTV fork to Media3 source commit `e3e922d5c01bc0b564849940fe589daf37360d15` (`1.11.0-alpha01-fongmi`) and checked the relevant source/AAR inventory. That audit found the required FongMi app/private contracts absent from the public Media3 fork and its Maven artifacts. The current `fongmi` branch does not contain the PR #1 dependency wiring, while the PR #1 repair branch's remote Maven setup still cannot supply the missing private API layer.
10. CI must validate in stages: dependency resolution; main Java compilation; contract unit tests; TV APK assembly; mobile APK assembly; artifact inspection. A successful dependency download is not a successful APK build.

## Audited references

- WebHTV pinned Media3 lock: `https://upd.dev/dong/webhtv/raw/commit/ef30377f410cebfdecf0c112500d86fa72eb4f14/third_party/media-lock.json`
- WebHTV Media3 build script: `https://upd.dev/dong/webhtv/raw/commit/ef30377f410cebfdecf0c112500d86fa72eb4f14/scripts/build_media_deps.sh`
- WebHTV FongMi repository lock: `https://upd.dev/dong/webhtv/raw/commit/ef30377f410cebfdecf0c112500d86fa72eb4f14/third_party/fongmi-repositories-lock.json`
- AndroidX Media3 dependency guide: `https://developer.android.com/jetpack/androidx/releases/media3`
- WebHTV repository license: `https://upd.dev/dong/webhtv/src/commit/ef30377f410cebfdecf0c112500d86fa72eb4f14/LICENSE.md`

## Next engineering gates

1. Build a complete symbol-to-source inventory for the private APIs still missing after the pinned public Media3 artifact set is resolved: player contracts, subtitle transcript/track info, PCM capture, HLS timeline, ISO navigation, AudioClipReader, and MPV bridge.
2. For each symbol, decide whether its exact implementation can be recovered from a license-compatible source or must become an LG-owned implementation.
3. Keep the LG MPV Runtime APK boundary and its compatibility-ID / native ABI checks separate from Media3 Maven dependencies.
4. Audit source and binary licenses before reusing any patches, generated AARs, scripts, or bridge implementations.
5. Add only verified dependency coordinates and run compile/test/assemble in CI; do not add stock dependencies again as a purported complete fix.
6. Keep ISO/DVD/BD, subtitle transcript, and PCM capabilities explicitly gated until their real implementations and native assets are verified.

## Status

- No dependency migration is claimed by this audit.
- No APK is claimed as generated.
- Main branch `fongmi` remains out of scope and must not be modified by this work.


## Cross-check against the existing LG dependency audit

The earlier LG audit in PR #1 already established several important points, so this pass does not treat the WebHTV Maven repository as a new complete solution:

- PR #1's audit pins the WebHTV Media3 source fork at `e3e922d5c01bc0b564849940fe589daf37360d15` and reports that the generated AAR class inventory does not contain the private FongMi player contracts required by current LG sources.
- The prior inventory specifically includes missing `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `AudioClipReader`, and `MpvPlayer` families.
- The prior audit also records that the current upstream FongMi app imports those types while the public Media3 fork does not define them. This is a separate app/runtime API boundary, not a simple missing Maven coordinate.
- Therefore the immediate next task is not to copy the WebHTV Maven repository or repeat its build. It is to map each missing contract to a real implementation/provenance and preserve LG's external MPV Runtime design.
- PR #1 remains Draft and is a separate repair line. This audit branch is based on the decoder-contract repair line; do not merge the two lines automatically.
