# Player API Call-Site Recovery Matrix — 2026-12-14

Branch: `repair/rtmp-classpath-fix`  
Reviewed head: `fb12938562e2f4ad021eebc8f6bf15fba808cebd`  
PR: [#1](https://github.com/luo1762531/LG-TV-Player/pull/1) — Draft, base `repair/media3-baseline`.  
Build evidence: [Run #113](https://github.com/luo1762531/LG-TV-Player/actions/runs/49301536405).

## Executive decision

The pinned Media3 Maven repository resolves the standard modules; the failing build is a Java API/source contract problem. Run #113's build logic tests, parse/playback cancellation tests, compile-classpath diagnostics and duplicate-class gate passed. The MPV AAR audit job passed. The APK Java compilation failed, and APK upload was skipped.

Do not add more Maven URLs, bump stock Media3 versions, import the audited mpvlib AAR as a drop-in, or replace unsupported features with empty stubs. The next recovery unit must be a behavior-preserving LG-owned boundary with focused tests.

## Ten parallel workstreams

### 1. Repository and CI state
- Confirmed repair branch head `fb129385`; PR #1 remains open/Draft.
- `fongmi` remains the protected upstream-derived branch; no edits made there.
- Run #113 build job failed at Java compilation; its MPV AAR audit job succeeded.
- BuildSrc and ParseJob/cancellation unit-test steps passed. No APK artifact exists.

### 2. Shared player-engine contract
Primary files: `PlayerEngine.java`, `PlayerManager.java`, `ExoPlayerEngine.java`, `MpvPlayerEngine.java`.
- The shared engine interface exposes decoder mode, disc menu controller, subtitle selection/content/offsets, subtitle track metadata/live output, text/bitmap observation and subtitle insertion.
- These are not merely compile aliases: PlayerManager and UI call them to preserve state and playback behavior.
- Recovery boundary: LG-owned `player/contract` interfaces/value types; Exo and MPV adapters implement the same contract. Do not declare new application code in `androidx.*`.

### 3. Track selection matching and restoration
Primary files: `TrackUtil.java`, `PlayerManager.java`.
- `TrackSelectionMatcher.find(...)` is used to restore by track type, ordinal, label, language, MIME type and a format-signature predicate.
- `TrackSelectionRestorer.Selection` carries type, secondary/primary role, selected state and a resolver. PlayerManager calls `restore`, `onTracksChanged`, `cancel(type, secondary)` and `clear`.
- It restores primary selection through Player parameters and secondary selection through the engine callback; the two paths must remain distinct.
- Exact upstream source was not found in the pinned public Media3 source tree. An app-owned matcher/restorer is feasible, but should be introduced only with tests for delayed track discovery, reordered tracks, missing tracks, deselection, secondary subtitle restoration, cancellation and media transitions.
- AsukaPlayer's Apache-2.0 stable-ID restoration controller is an architecture reference, not a drop-in implementation: [controller](https://github.com/qianmokano/Asukaplayer/blob/08c4a3971669e396507bbf867336fcb2fa405a46/player-renderer/src/main/java/com/asuka/player/renderer/controller/TrackSelectionRestoreController.kt), [tests](https://github.com/qianmokano/Asukaplayer/blob/08c4a3971669e396507bbf867336fcb2fa405a46/player-renderer/src/test/java/com/asuka/player/renderer/controller/TrackSelectionRestoreControllerTest.kt).

### 4. Subtitle transcript/content and live output
Primary files: `PlayerEngine.java`, `ExoSubtitleController.java`, `SubtitleFileContent.java`, `SubtitleTranslationCache.java`, `SubtitleTranslation.java`, playback content UI.
- `SubtitleContent` is consumed by the playback content panel and translation cache/writer; `DefaultSubtitleContentLoader` loads external subtitle files through the configured DataSource.
- `SubtitleTrackInfo`, `SubtitleSelectionState`, `SubtitleOffsets`, live text output, bitmap cue observation and external subtitle URI are separate capabilities.
- The loader must preserve cancellation, URI schemes (file/content/http/https), format parsing and source headers. A null/empty content shim would silently remove transcript and translation behavior.
- NewTV2's GPL-3.0 compatibility implementation explicitly reports transcript playback unsupported; it is not acceptable as a feature-preserving replacement.

### 5. MPV Java bridge and configuration
Primary files: `MpvUtil.java`, `MpvPlayerEngine.java`, `MpvScriptSession.java`, `PlayerEngineFactory.java`.
- LG compile-time usage requires `MpvPlayer`, `MpvPlayerConfig`, `MpvAndroidOptions`, `MpvDecoderMode`, `MpvSubtitleOptions`, `MpvEdl`, `MpvSubtitleContentLoader`, plus nested `AudioPassthroughChange` and `VideoOutputOption`.
- Builder/config behavior includes data source factory, font/config directories, proxy URL, TLS CA, subtitle style, Android GPU/Vulkan/audio options, decoder mode, scripts and runtime availability.
- WebHomeTV has source for an MPV bridge, but its bridge/config API differs from LG's call sites and its repository is GPL-3.0. Use only for behavioral study unless a GPL compliance decision is made.
- The audited mpvlib AAR is not a drop-in: it exposes `is.xyz.mpv.*`, bundles its own FFmpeg, and does not contain `androidx.media3.mpvplayer.MpvPlayer`. Do not rename it to FongMi's expected AAR.

### 6. PCM capture and real-time audio translation
Primary files: `AudioSubtitleTranslation.java`, `RealtimeAudioTranslation.java`, `ExoPlayerEngine.java`, `MpvPlayerEngine.java`.
- Missing contracts include `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`, `BufferedPlaybackPcmCapture` and Exo's `CapturingAudioProcessor`.
- The application consumes timestamped PCM chunks, stream generations, output status and conversion to mono PCM16 for live speech services. Queue loss/discontinuity and lifecycle semantics affect subtitle timing.
- The audited mpvlib exposes a native PCM callback with bounded queue and metadata, but it has a different Java API and does not satisfy the common Exo/MPV contract by itself.
- Implement a common LG PCM interface only after defining format, timestamps, channel layout, overflow, discontinuity, status and teardown semantics; test both fake and real adapter paths.

### 7. HLS timeline and Matroska cue indexing
Primary file: `PrefetchedAudioSubtitleTranslation.java`.
- `HlsPlaybackTimeline` supplies the live/VOD timeline mapping used by prefetch windows.
- `MatroskaExtractor.CueIndex` is cached by HTTP(S) URI and used to resolve clip windows for Matroska audio.
- These are source-timing contracts, not optional import fixes. Replacements need tests for sliding HLS windows, discontinuities, seek/position mapping, HTTP range behavior, missing/invalid cues and URI changes.

### 8. Audio clip extraction and speech-window scanning
Primary file: `PrefetchedAudioSubtitleTranslation.java`.
- `AudioClipReader` is used to create bounded audio clips for speech scanning/transcription windows; it is closed with the detector and each job/window.
- It participates in cache, cancellation, clip bounds, speech segment ownership and retry/failure behavior.
- The standard published Transformer/Muxer artifacts do not expose this custom reader. A replacement needs a dedicated extraction interface and tests for exact start/end, sample rate, selected audio track, cancellation, resource close and malformed media.
- Do not substitute a generic export API until latency and range-seek semantics are demonstrated.

### 9. ISO navigation, disc menu and decoder/motion policy
Primary files: `ExoPlayerEngine.java`, `PlayerManager.java`, `PlayerEngine.java`.
- `IsoDiscPreparation` decides ISO media handling and is used to bypass ordinary end-trim/preload behavior.
- `DiscMenuController/DiscMenuState` power menu state and UI; `DecoderMode` controls per-track decoder mode; `DolbyVisionOutputPolicy` and `FfmpegMotionInterpolationController` control output capabilities.
- These must be split into capability interfaces. ISO/disc-menu support can be unavailable only when explicitly detected; decoder and motion controls must report actual support rather than pretend success.
- MPV and Exo need separate implementations behind the same app-facing capability boundary.

### 10. Timeshift, parser and race-condition regression
Primary files: `TimeshiftPlayback.java`, `LiveParser.java`, `ParseJob.java`.
- `TimeshiftTimeline` owns wall-clock window mapping, replay state and seek-time calculation; it is updated every second and resolves timeshift URLs asynchronously.
- `ParseJob` already has a completion gate, registered-call cancellation, timeout, executor shutdown and main-thread WebView cleanup. Run #113's cancellation test step passed; avoid adding another resolver/retry loop.
- Live M3U parsing already recognizes group/EPG metadata, per-channel UA, TVG fields, catch-up, HTTP headers/cookies/origin/referrer and Kodi DRM metadata. This is a separate feature-validation line, not the current Java compile blocker.
- Next tests: stale timeshift callback after clear/source change, overlapping seek cancellation, sliding-window boundary and parser fixtures for EXTHTTP/EXTVLCOPT/KODIPROP.

## Implementation order

1. Restore shared LG-owned player contracts and track matching/restoration with focused unit tests.
2. Restore subtitle content/metadata/live-output behavior and cancellation.
3. Define the PCM contract, then implement Exo capture and an MPV adapter independently.
4. Restore HLS/Matroska timing and bounded AudioClipReader extraction for prefetched translation.
5. Implement MPV Java bridge/runtime packaging only after source/API and component-license review.
6. Add ISO/disc, decoder/motion and timeshift capability adapters.
7. Run unit tests, Leanback and mobile APK builds, inspect APK contents/ABI alignment, then upload artifacts. Keep PR Draft until all gates pass.

## Guardrails
- Do not change `fongmi`.
- Do not add fake empty stubs, silent `UNSUPPORTED` downgrades or empty PCM buffers.
- Do not import GPL/AGPL source without an explicit license decision.
- Do not treat a successful dependency resolution or AAR audit as a successful APK build.
- This document is a source/API recovery plan; no production Java/Kotlin code or native payload was changed in this pass.
