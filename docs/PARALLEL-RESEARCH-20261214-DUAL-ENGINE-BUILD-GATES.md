# Parallel Research — Dual Engine and Build Gate Audit (2026-12-14)

Branch: `repair/rtmp-classpath-fix`

This is a source audit and migration plan. It is not a successful compile, APK, or playback certification.

## Ten workstreams

### 1. Preserve the existing LG engine abstraction
Verified source: `app/src/main/java/com/fongmi/android/tv/player/engine/PlayerEngine.java`.
The app already has an LG-owned interface shared by Exo and MPV. It covers playback lifecycle, preload, audio translation, subtitle state/content/offsets, secondary subtitle selection, text/bitmap observation, translated subtitles, errors and disc menu access. Preserve this abstraction rather than replacing it wholesale with Media3 Player.

### 2. Remove private Media3 types from the shared contract in stages
The current interface directly imports:
- `androidx.media3.common.DecoderMode`
- `DiscMenuController`
- `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`
- `androidx.media3.exoplayer.text.SubtitleTrackInfo`
- Media3 `CueGroup`, `TrackSelectionOverride`, `Format`, `MediaItem`

These types make both engine implementations depend on the fork API even when one engine is not selected. Migration must preserve semantic behavior, and should be split into LG-owned decoder, subtitle and disc-navigation contracts rather than one giant replacement type.

### 3. MPV DRM capability leaks into the engine factory
Verified source: `player/engine/PlayerEngineFactory.java`.
`requiresExo` calls `MpvPlayer.supportsDrm(MediaItemFactory.from(spec))`. This means the shared engine-selection factory has a compile-time dependency on the MPV Media3 bridge. A later refactor can place this behind an LG-owned capability provider, with a defined unavailable/unknown policy. Do not assume DRM support when MPV is absent; Exo fallback must remain deterministic.

### 4. MPV engine behavior is much larger than a simple Player wrapper
Verified source: `player/mpv/MpvPlayerEngine.java`.
The current adapter owns MPV configuration, GPU-next/Vulkan output toggles, Dolby Vision policy, audio passthrough, motion interpolation listeners, MPV scripts, subtitle styling and selection, PCM capture, audio translation, log listeners and release cleanup. A replacement JNI adapter must account for these behaviors and their asynchronous futures. A low-level MPV JNI library alone is not a drop-in implementation.

### 5. MPV PCM and Exo PCM are separate capture adapters
- Exo: `CapturingAudioProcessor` -> `BufferedPlaybackPcmCapture` -> `AudioSubtitleTranslation`.
- MPV: `MpvPlayer.getPlaybackPcmCapture()` -> `BufferedPlaybackPcmCapture` -> `AudioSubtitleTranslation`.

Both feed the same translation consumer, but their source and lifecycle differ. An LG-owned PCM contract should define format, channels, sample count, timestamp domain, overflow, capture token lifecycle, output-change and close behavior. Replacing these with an un-timed byte array would break synchronization.

### 6. Real-time audio translation is timing-sensitive
Verified source: `player/audio/RealtimeAudioTranslation.java`.
It uses `TimedPcmBuffer`, `Pcm16MonoConverter`, playback-position updates, bounded send queues, overflow handling, discontinuity detection, reconnect scheduling and finish/drain timeouts. Any replacement must preserve timing and backpressure, not merely compile the imports.

### 7. Track restoration is another private fork dependency
Verified source: `player/track/TrackUtil.java`.
LG uses `TrackSelectionMatcher` to find tracks and `TrackSelectionRestorer.Selection` to restore primary/secondary selection across media changes. The restoration contract includes track type, secondary status, selected state and a resolver over current tracks. A simplistic ordinal-only restore can select the wrong language/codec after a stream changes.

### 8. NextLib upgrade is not a safe one-line fix
Current version catalog pin:
`nextlib = "1.10.0-0.12.1-fongmi-softload-av3a-avs3-ffmpeg901-r5"`.
Public upstream releases include `1.11.1-0.16.0`, whose release notes include FFmpeg renderer and decoder-mode fixes and an update to Media3 1.11.1. LG's pin includes explicit FongMi soft-load, AV3A/AVS3 and FFmpeg 9.0.1 customizations. Upgrading could change Media3 baseline and discard custom patches. Keep the pin until the exact fork source, patch series, transitive dependency graph and native ABI payload are compared.
Reference: https://github.com/anilbeesetti/nextlib/releases

### 9. MPV Java bridge should be isolated from MPV native/runtime packaging
The workflow currently diagnoses missing `app/libs/lib-mpvplayer-release.aar` and `lib-decoder-ffmpeg-release.aar`, and separately searches for MPV Java entry points. These are distinct requirements:
- compile-time MPV bridge API and signatures;
- JNI wrapper and native libraries;
- separately delivered Runtime APK/payload and ABI compatibility.

A runtime APK cannot satisfy Java compiler imports. Keep these as separate gates and verify native SONAME/DT_NEEDED, ABI coverage and 16 KB ELF alignment.

### 10. Add Mobile build gate after the API closure
Verified `app/build.gradle` declares `leanback` and `mobile` flavors and ABI splits for `arm64-v8a` and `armeabi-v7a`. Current `.github/workflows/android.yml` builds only `:app:assembleLeanbackDebug`. After the shared player API and dependency set compile, add:
- `:app:assembleLeanbackDebug`
- `:app:assembleMobileDebug`
- artifact inventory for all four flavor/ABI outputs expected by the packaging configuration;
- APK contents check for JNI libraries and package IDs;
- real TV and phone smoke tests.

Do not add the mobile build step before the common compile failure is resolved; it would currently duplicate the same known blocker without producing new evidence.

## SimpleBasePlayer decision
Media3's `SimpleBasePlayer` can reduce boilerplate for a future LG-owned MPV adapter, but it is not an automatic MPV bridge. Its implementation must expose accurate state and available commands, implement asynchronous command handlers with futures, and invalidate state when native MPV events change playback state.
References:
- https://developer.android.com/reference/androidx/media3/common/SimpleBasePlayer
- https://developer.android.com/media/media3/session/player

## Implementation sequence
1. Define LG-owned `DecoderCapability` / `DecoderSelection` values and an adapter lifecycle contract.
2. Add tests for audio/video mode selection, unavailable modes, attach/detach and player recreation.
3. Define subtitle content/state/offset/track contracts separately; test text, bitmap, font and secondary-track restoration.
4. Define a timed PCM source contract; test timestamps, overflow, discontinuity, output changes and close.
5. Put MPV DRM probing behind a provider; test MPV unavailable, DRM supported and DRM unsupported paths.
6. Keep ISO navigation, HLS timeline, timeshift and motion interpolation as distinct capabilities.
7. Implement one adapter at a time while retaining Exo/MPV feature parity.
8. Run Leanback and Mobile builds and inspect ABI packaging.
9. Test on physical TV and phone.
10. Merge PR #1 only after compile, tests and playback evidence.

## Validation status at this checkpoint
- Source files and version catalog were fetched from `repair/rtmp-classpath-fix`.
- Branch comparison against `fongmi`: 235 commits ahead, 0 behind at audit time.
- PR #1 remains open and Draft.
- No production code, dependency pin, workflow, AAR or native payload was changed in this pass.
- This Markdown-only commit does not trigger Android build because workflow push paths ignore Markdown.
- No new APK is claimed.
