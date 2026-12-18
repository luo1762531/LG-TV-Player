# Parallel Research — 2026-12-18 Continuation 34

## Scope
This round searched public GitHub code for the missing FongMi Media3 contracts, inspected a public MPV bridge implementation, compared its exported surface with LG's real call sites, and rechecked the PR/build state. No production source or dependency declaration was changed.

## 1. Public MPV bridge source located
- Public source: https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java
- Pinned revision: `0eedf2f806dd569c95c82269945bb8ce30a5d495`.
- File length at that revision: 6,345 lines.
- It extends Media3 `SimpleBasePlayer` and implements `MPVLib.EventObserver` / `MPVLib.LogObserver`, so it is a real Java-to-MPV player bridge, not merely a wrapper around ExoPlayer.
- It contains surface lifecycle handling, native MPV event/property handling, media state, tracks, and disc-navigation-related code.
- This is a useful architecture and API research reference, not a drop-in library.

## 2. Compatibility mismatch verified
The inspected WebHomeTV `MpvPlayer.java` does not expose the FongMi calls LG currently requires:
- LG calls `new MpvPlayer.Builder(...).setVideoDecoderMode(...).setConfig(...).build()`; the inspected public class has a Context/config constructor and no matching public Builder.
- LG calls `setSubtitleContentLoader`, `setDiscDataSourceFactoryProvider`, `setTrackSourceProvider`, `getPlaybackPcmCapture`, `getSubtitleContentForSelection`, `getSubtitleTrackInfo`, `getSubtitleLiveOutput`, and related subtitle/PCM contracts. These names were not found in the inspected public source file.
- The WebHomeTV source imports numerous app-owned `com.fongmi.android.tv.*` types and policies (cache, diagnostics, ISO, settings, shader, recovery, routing, etc.). It is tightly coupled to its host app.
- Conclusion: do not copy this file into LG or treat its presence as proof that the FongMi private API contract has been recovered. It is a valuable reference for event/state/surface architecture only, after license review.

## 3. MPV API search results
- Multiple public repositories contain variants of the same `androidx.media3.mpvplayer.MpvPlayer` source based on `is.xyz.mpv.MPVLib`.
- Some results are copied forks or modified variants. Search result presence does not establish upstream provenance or license compatibility.
- `MpvPlayerConfig` source also exists in public mirrors, but its builder/configuration API varies by revision.
- LG should pin one verified source revision and compare it to its own FongMi call-site contract before any implementation.

## 4. FongMi call-site contract recovered from public app sources
At FongMi/TV commit `3eaf8c6a35558c797c7ac03dd5ca3d9275871de8`:
- `MpvUtil.buildPlayer` constructs the player using `MpvPlayer.Builder`, sets decoder mode/config, installs subtitle content loader, and sets track-selection parameters.
- `MpvPlayerEngine` uses custom providers for media URI resolution, disc data sources, and track sources; it wraps playback PCM capture for audio subtitle translation.
- The engine exposes disc menu control, Dolby Vision policy, audio passthrough, subtitle transcript/content and live-output observers, bitmap subtitle output, subtitle offsets, decoder switching/retry, media trimming, and prefetch.
- Source references:
  - https://github.com/FongMi/TV/blob/3eaf8c6a35558c797c7ac03dd5ca3d9275871de8/app/src/main/java/com/fongmi/android/tv/player/mpv/MpvUtil.java
  - https://github.com/FongMi/TV/blob/3eaf8c6a35558c797c7ac03dd5ca3d9275871de8/app/src/main/java/com/fongmi/android/tv/player/mpv/MpvPlayerEngine.java
  - https://github.com/FongMi/TV/blob/3eaf8c6a35558c797c7ac03dd5ca3d9275871de8/app/src/main/java/com/fongmi/android/tv/player/engine/PlayerEngine.java

## 5. Private Media3 contracts: public source search
GitHub code searches for declarations of:
- `DiscMenuController`
- `BufferedPlaybackPcmCapture`
- `AudioPcmSource`
- `AudioClipReader`
- `HlsPlaybackTimeline`
- `TimeshiftTimeline`
did not locate matching FongMi Media3 implementation sources. Search results mostly found app call sites, unrelated same-name classes, or unrelated timeline code.
- A public `SubtitleContent` compatibility class exists in NewTV2, but its own documentation says the transcript feature was removed and engine returns `UNSUPPORTED`.
- A public `DefaultSubtitleContentLoader` / `SubtitleTranscriptSession` implementation exists in DIY_TvBox, but this is not proof of a complete FongMi implementation. Prior audit found its transcript session inactive and several other required contracts absent.
- Therefore the exact private Media3 implementation set remains unrecovered.

## 6. No-go on feature downgrade
NewTV2's compatibility implementation explicitly describes removing subtitle transcript functionality and returning `UNSUPPORTED`. That is not acceptable as a fix for LG because the existing app calls subtitle-content, live-output, PCM capture, and translation functionality. No stubs, null placeholders, or silent feature removals were introduced.

## 7. Native bridge and runtime
- The previously audited MPV AAR exposes `is.xyz.mpv.MPVLib`, not the FongMi `MpvPlayer` API.
- The public WebHomeTV source demonstrates how an MPVLib event observer can underpin a Media3 `SimpleBasePlayer`, but its host-app coupling and API mismatch mean it cannot simply be imported.
- Runtime packaging still separately requires the MPV player AAR and FFmpeg decoder AAR expected by FongMi's runtime module. ABI, ELF, SONAME, DT_NEEDED, and per-component license checks remain mandatory.

## 8. Dependency provenance
- WebHomeTV uses the same `1.11.0-alpha01-fongmi` Media3 version line in its version catalog, but its app build and local repository setup do not establish that all missing FongMi private APIs are available as ordinary Maven dependencies.
- FongMi's runtime build script explicitly expects local `app/libs/lib-mpvplayer-release.aar` and `app/libs/lib-decoder-ffmpeg-release.aar`.
- Do not infer that the public Media3 coordinate supplies the private extension classes. Require artifact inspection and class/API verification.

## 9. Build and artifact status
- Latest completed Android workflow remains Run #117, ID `50273536777`, conclusion failure.
- TV and Mobile Java compilation both failed; no APK artifact was uploaded.
- The Continuation 33 docs-only commit is not an Android source fix and should not be described as a new successful build.
- No new build was started because no verified production dependency/source fix was ready.

## 10. PR and branch safety
- PR #1 remains Draft/Open/unmerged: https://github.com/luo1762531/LG-TV-Player/pull/1
- Working branch remains `repair/rtmp-classpath-fix`.
- Protected reference branch `fongmi` was not modified.
- No merge, release, or APK publication occurred.

## Next implementation sequence
1. Build a symbol-by-symbol API matrix from LG call sites and the exact FongMi public source revision.
2. Audit the WebHomeTV MPV bridge's license and isolate only general architectural patterns; do not copy its app-specific source wholesale.
3. Decide whether to recover compatible licensed source/artifacts or write an LG-owned MPV adapter.
4. Implement and test the MPV player lifecycle/event/surface layer separately from the private subtitle/PCM/timeline extensions.
5. Preserve subtitle transcript/live output, PCM timestamp/buffering semantics, decoder switching, disc navigation, HLS/timeshift and ISO behavior.
6. Re-run both Leanback and Mobile builds only after a complete dependency/API implementation is available.
