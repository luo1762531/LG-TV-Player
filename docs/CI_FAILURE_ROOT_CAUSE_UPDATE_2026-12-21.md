# CI failure root-cause update — 2026-12-21

## Verified GitHub Actions state

- PR #5 head: `d72f6878d0d50bcd5cf0d4762389698bc18075e6`.
- PR #5 remains open and draft; base is `fongmi` at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`.
- Workflow run #145 (`50708639714`) completed with failure.
- The only job failed during step 6, `Test player contracts`; the APK build and upload steps were skipped.
- Run #145 has no workflow artifacts. No APK was produced.
- The separate audit run #144 (`50708534390`) also failed and has no artifacts.

## Root cause clarified

The current LG branch declares official AndroidX Media3 `1.11.1` artifacts, including `media3-ui`, in `app/build.gradle` and `gradle/libs.versions.toml`. However, the same app source imports many non-upstream FongMi-specific APIs, including:

- `androidx.media3.common.DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `MediaChapter`, `MediaEdition`, `TimeshiftTimeline`
- `androidx.media3.common.text.SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`
- `androidx.media3.exoplayer.iso.IsoDiscPreparation`
- `androidx.media3.exoplayer.text.SubtitleTrackInfo`, `MatroskaSubtitleFileReader`
- `androidx.media3.decoder.ffmpeg.FfmpegMotionInterpolationController`
- `androidx.media3.mpvplayer.MpvPlayer`
- `androidx.media3.transformer.AudioClipReader`
- `androidx.media3.ui.danmaku.DanmakuConfig`

The CI log shows `:app:processLeanbackDebugResources FAILED`, then javac reports these missing custom symbols. Thus adding more copies of official Media3 dependencies is not a valid fix.

The upstream `FongMi/TV:fongmi` app build uses `implementation fileTree(dir: "libs", include: ["*.aar"])` and does not declare the official Media3 modules added in the LG branch. Its public `app/libs` directory exposes only `hook-release.aar` and `tvbus-release.aar`, not the custom player runtime AARs needed to satisfy the LG source imports.

WebHTV's checked-in `third_party/media-lock.json` points to a distinct FongMi media fork:
- repository: `https://github.com/fish2018/webhtv`
- branch: `media/release-1.11.0-alpha01-fongmi`
- commit: `e3e922d5c01bc0b564849940fe589daf37360d15`
- version: `1.11.0-alpha01-fongmi`

WebHTV's `settings.gradle` places `third_party/maven` ahead of Maven Central and Google, and its lock records pinned AAR/source hashes for forked Media3 coordinates. This is a useful reproducibility pattern, not proof that its artifacts can be copied into LG unchanged. LG has no equivalent local Maven repository configured in the inspected `settings.gradle`.

## Safe next steps

1. Identify the exact upstream commit and source revision from which LG's custom Media3 API imports were taken.
2. Verify the corresponding fork's source and build outputs, including license and provenance, before using any artifact.
3. Build a reproducible, hash-pinned dependency set in an isolated repair branch, with matching source artifacts and ABI/runtime compatibility checks.
4. Only then rerun player contract tests and the TV APK build.
5. Keep `fongmi` unchanged until the repair branch passes CI and review.

No production player implementation was changed by this audit. No APK is claimed.
