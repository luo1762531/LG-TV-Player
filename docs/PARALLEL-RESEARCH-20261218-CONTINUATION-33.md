# Parallel Research — 2026-12-18 Continuation 33

## Scope
Ten parallel workstreams were advanced for LG-TV-Player. This round focused on closing the Run #117 evidence loop, classifying both build variants, and preserving the branch/PR safety boundary. No production code was changed.

## 1. Run #117 final status
- Workflow: Android APK Build
- Run: https://github.com/luo1762531/LG-TV-Player/actions/runs/50273536777
- Run ID: 50273536777; run number: 117
- Built source SHA: `923059d09ac78521a955a9cb8b0777407d61a9e4`
- Final conclusion: failure.
- TV job ID: `155061626841`; conclusion: failure.
- MPV AAR audit job ID: `155061627459`; conclusion: success.

## 2. TV build
- `:app:assembleLeanbackDebug` failed during Java compilation.
- Captured diagnostics: `leanback-debug-build.log`.
- 300 compiler error entries: 246 unresolved-symbol errors and 54 missing-package errors.
- This is a broad missing API/runtime dependency failure, not a single syntax or Gradle configuration defect.

## 3. Mobile build
- `:app:assembleMobileDebug` also ran and failed during Java compilation.
- Captured diagnostics: `mobile-debug-build.log`.
- It reports the same 300 error entries (246 unresolved-symbol, 54 missing-package).
- The workflow's always-run mobile step therefore did execute; it did not produce a mobile APK.

## 4. Missing API families confirmed
Unique unresolved symbols include:
- Player/MPV: `MpvPlayer`, `VideoOutputOption`, `MpvScriptSession` dependencies.
- Media3 extensions: `DiscMenuController`, `DiscMenuState`, `DecoderMode`, `DolbyVisionOutputPolicy`, `FfmpegMotionInterpolationController`.
- Subtitle contracts: `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, `DefaultSubtitleContentLoader`, `CueIndex`, `MatroskaSubtitleFileReader`.
- Audio/PCM: `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`, `AudioClipReader`.
- Timeline/ISO: `HlsPlaybackTimeline`, `TimeshiftTimeline`, `BdjRuntime`.
- Additional playback contracts: `TrackSelectionRestorer`, `TrackSelectionUtil`, `PlaybackSettings`, `AudioPassthroughChange`, `VideoTransform`.

Missing package families include `androidx.media3.mpvplayer`, `androidx.media3.decoder.ffmpeg`, `androidx.media3.exoplayer.iso`, and `androidx.media3.exoplayer.text.SubtitleTrackInfo`.

## 5. Dependency diagnosis
- The configured Media3 classpath diagnostic completed, but that check does not prove the private FongMi extension symbols exist.
- The pinned MPV AAR audit succeeded, but the AAR exports the lower-level `is.xyz.mpv.MPVLib` bridge and native MPV/FFmpeg libraries. It does not export `androidx.media3.mpvplayer.MpvPlayer` or the Media3 extension contracts listed above.
- Therefore, adding that AAR alone cannot fix the compile.
- Do not substitute stock Media3 or unrelated AARs for these private interfaces without an audited, feature-preserving compatibility implementation.

## 6. Subtitle and PCM feature preservation
The missing types are referenced by existing player, subtitle translation, real-time audio translation, and playback code. Do not resolve compilation by deleting imports, returning null/unsupported, or disabling subtitle/PCM/timeshift/ISO paths. A replacement needs explicit contracts, lifecycle/threading behavior, and tests.

## 7. MPV integration route
- Continue treating the audited MPV JNI AAR as a possible native bridge foundation only.
- A LG-owned adapter would still need to implement player lifecycle, surface management, command/property mapping, event-to-player-state mapping, tracks, error handling, and shutdown.
- Separate work remains for private Media3 features such as disc menus, subtitle content loaders, PCM capture semantics, decoder modes, HLS/timeshift timelines, ISO/BD-J, and AudioClipReader.
- Verify component-level licenses and native ABI/SONAME/DT_NEEDED compatibility before packaging any runtime.

## 8. CI artifacts
Run #117 produced:
- `LG-TV-Player-JUnit-reports` — artifact ID `17216333126`.
- `LG-MPV-AAR-Audit` — artifact ID `17216186909`.
- `LG-TV-Player-Compile-Diagnostics` — artifact ID `17216117983`.
- APK upload step was skipped; no TV or mobile APK artifact exists for this run.

## 9. UI/product workstream
- Preserve the independent LG UI direction.
- CatTV remains a visual/interaction reference only; focus on original remote-first navigation, hero/backdrop, poster rails, source/search entry points, focus restoration, and loading/empty/error/offline states.
- Do not let UI reference work distract from the currently blocking player dependency contract. No UI production code was changed in this round.

## 10. Branch and PR safety
- Working branch: `repair/rtmp-classpath-fix`.
- PR #1 remains Draft/Open and unmerged: https://github.com/luo1762531/LG-TV-Player/pull/1
- `fongmi` remains a protected branch and was not modified.
- No APK release or merge was made.

## Next actions
1. Recover the exact source/provenance for the private FongMi Media3 API set, or define a deliberate LG-owned compatibility layer from the actual call sites.
2. Audit each missing type against source usage and create a compile contract matrix before implementation.
3. Resolve MPV JNI/runtime AAR packaging separately from Media3 player API implementation.
4. Add focused tests for PCM timestamps/buffering, subtitle loading/track selection, player lifecycle/events, and timeline behavior.
5. Re-run TV and mobile builds; only claim APK completion after artifacts are uploaded and package contents are inspected.

