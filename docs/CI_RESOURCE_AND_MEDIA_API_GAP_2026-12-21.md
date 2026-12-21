# CI Resource and Media API Gap Audit — 2026-12-21

## Scope
This note records the latest GitHub Actions result for PR #5 head `d72f6878d0d50bcd5cf0d4762389698bc18075e6` on branch `repair/app-owned-decoder-mode-20261219`. It does not modify application source or claim a successful build.

## CI result
- Workflow run: https://github.com/luo1762531/LG-TV-Player/actions/runs/50708639714
- Result: failed.
- Gradle reached both Android resource processing and Java compilation.
- Resource task: `:app:processLeanbackDebugResources`.
- Java task: `:app:compileLeanbackDebugJavaWithJavac`.

## Resource finding
The earlier missing PlayerView attributes (`resize_mode`, `use_artwork`, `use_controller`, `keep_content_on_player_reset`) no longer appear in the PR #5 failure log after `media3-ui` was declared in the app dependencies. The remaining resource error shown is:
- `drawable/media3_icon_heart_filled` not found.

The official AndroidX Media3 documentation identifies `media3-ui` as the View-based UI artifact and documents the PlayerView attributes. This supports treating the old PlayerView attribute failures as addressed in this branch, but does not establish the origin of the remaining heart drawable.

## Java API finding
The same CI run reports 100 Java compilation errors. Examples include missing symbols:
- `DolbyVisionOutputPolicy`
- `DiscMenuController`, `DiscMenuState`
- `MediaChapter`, `MediaEdition`
- `PlayerTransferState.PlaybackSettings`
- `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`
- MPV integration interfaces including `MpvSubtitleContentLoader`
- timeshift types such as `TimeshiftTimeline`

These are not supplied by the ordinary upstream AndroidX Media3 1.11.1 dependency set. The codebase is still coupled to FongMi-specific Media3 extensions and MPV integration contracts. Adding more stock Media3 modules alone will not recreate these APIs.

## Architecture implications
Two coherent recovery routes remain:
1. Pin and build the exact compatible FongMi Media3 fork/extensions and matching MPV/FFmpeg runtime artifacts, with reproducible source commits, ABI checks and checksums.
2. Complete a genuine Exo-only migration: remove MPV-specific code paths and replace each FongMi-only API with app-owned abstractions or supported upstream Media3 APIs, then test behavior feature by feature.

Do not mix stock Media3 dependencies with assumed FongMi-only classes, and do not substitute arbitrary AARs or placeholder native binaries.

## Safety of repository changes
- Main branch `fongmi` remains at `629ab68c2343457d1e323a2e786a9f0767a3b0ca` in this audit snapshot.
- No source code, dependency declaration, or runtime binary was changed by this note.
- No APK artifact was produced by this failed run.
