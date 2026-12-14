# Parallel Research — NextLib Boundary and Build Gate (2026-12-14)

## Scope
This note records a source-level boundary check for the existing NextLib dependency. It does not claim that an APK was built or that any playback path was validated.

## Current LG dependency facts
- `app/build.gradle` already includes `libs.nextlib.media3ext`.
- `gradle/libs.versions.toml` pins `nextlib = "1.10.0-0.12.1-fongmi-softload-av3a-avs3-ffmpeg901-r5"`.
- The same catalog pins LG's Media3 fork at `1.11.0-alpha01-fongmi`; standard transformer/muxer remain at `1.11.0-alpha01`.
- The fetched Android workflow uses AGP 9.5.1 in its Google Maven endpoint check, matching the current version catalog. Do not carry forward older notes that say AGP 9.5.3 without rechecking the current branch.

## What upstream NextLib actually offers
The upstream `anilbeesetti/nextlib` README describes:
- FFmpeg audio/video decoders and software renderer integration.
- FFmpeg-backed subtitle extraction/rendering for ASS/SSA, PGS, VobSub and DVB, alongside Media3 parsing for other text subtitle formats.
- Runtime decoder selection through `DecoderManager` (AUTO/HARDWARE/SOFTWARE/FFMPEG modes), attached to an ExoPlayer.
- An FFmpeg media-source path for supported clear progressive media, with documented I/O and format boundaries.

The upstream README and decoder-switching guide do **not** establish that NextLib provides LG's app-specific APIs such as:
- `FfmpegMotionInterpolationController`
- `DiscMenuController` / disc-menu state
- LG's `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`
- `HlsPlaybackTimeline`, `IsoDiscPreparation`, `AudioClipReader`
- LG's PCM capture/buffer lifecycle or timeshift timeline.

Do not replace those types with similarly named NextLib decoder modes or subtitle extractors. Their contracts and runtime ownership differ.

## Compatibility gate before any NextLib upgrade
1. Resolve the exact current artifact POM and AAR for the pinned FongMi coordinate.
2. Inventory Java/Kotlin classes and JNI libraries for all four ABIs.
3. Compare its embedded Media3 dependency constraints with LG's FongMi Media3 fork.
4. Verify FongMi-specific soft-load, AV3A/AVS3 and FFmpeg 9.0.1 patches; upstream tags are not presumed equivalent.
5. Run native packaging checks (ELF dependencies, 16 KB page alignment, duplicate classes).
6. Run decoder-selection, audio passthrough, subtitle, seek, release/recreate and fallback tests on an emulator and physical TV.
7. Keep the existing pin until all gates pass; no blind upgrade or exclusion.

## Current CI/build facts rechecked
- `.github/workflows/android.yml` builds only `:app:assembleLeanbackDebug`; it does not yet build the mobile flavor.
- The workflow runs buildSrc and catvod JVM tests and performs dependency/classpath and MPV input diagnostics before the TV APK task.
- Workflow trigger ignores Markdown-only pushes. A docs commit therefore does not constitute a new Android build.
- The current branch comparison against `fongmi` reports 233 commits ahead and 0 behind.
- No push workflow run was returned for the previously recorded docs commit SHA `af97786467b8f7985ec6a298aff0d53f792b8254`. This is not evidence of a successful build; check the actual branch head's Actions run before claiming build status.

## Safe next implementation order
1. Define LG-owned engine capability/value contracts outside `androidx.*`.
2. Separate decoder choice from motion interpolation and from app playback policy.
3. Add contract tests for unavailable capabilities and state restoration.
4. Adapt NextLib behind an LG-owned adapter only after artifact/API verification.
5. Keep MPV as a separate adapter and do not couple Exo-only builds to proprietary MPV APIs.
6. Add a mobile assemble gate after Leanback compiles.
7. Validate generated APK ABI outputs and native libraries.
8. Run playback smoke tests on a real TV and phone.
9. Keep PR #1 draft until compile, tests and device validation pass.
10. Do not claim an APK exists until the artifact is uploaded and independently inspected.

## References
- NextLib upstream README: https://github.com/anilbeesetti/nextlib
- NextLib decoder switching contract: https://github.com/anilbeesetti/nextlib/blob/main/media3ext/DECODER_SWITCHING.md
- NextLib releases: https://github.com/anilbeesetti/nextlib/releases
- AndroidX Media3 SimpleBasePlayer contract: https://developer.android.com/reference/androidx/media3/common/SimpleBasePlayer
