# LG-TV-Player parallel research — continuation 28 (2026-12-18)

## Ten-track continuation

1. **Run #116 is final:** #116 failed on both flavors; TV and Mobile reached Java compilation. Mobile's always-run step is confirmed effective. No APK upload.
2. **Media3 resolution confirmed:** compile classpath lists 17 FongMi Media3 modules at `1.11.0-alpha01-fongmi`; transformer/muxer are published `1.11.0-alpha01`. The missing classes are beyond the resolved public Media3 module family.
3. **Missing API inventory consolidated:** the blocker includes private common/text APIs, custom HLS/ISO/extractor APIs, Transformer helper APIs, FFmpeg interpolation APIs, and the MPV adapter. Fix must restore one consistent API lineage.
4. **NewTV2 compatibility strategy rejected for production:** it carries many FongMi AARs, but deliberately replaces some API types with app-owned value types, returns `SubtitleContent.UNSUPPORTED`, removes Live and the second player engine, removes dual subtitles, and no longer builds mobile. It also excludes its FFmpeg AAR due a Java/JNI signature mismatch. UI patterns only; no code/binary transplant.
5. **DIY_TvBox compatibility shim rejected:** its FFmpeg motion interpolation controller reports unsupported and uses empty/no-op methods. This violates LG's feature-preservation rule.
6. **WebHomeTV dependency pipeline remains a strong build-provenance reference:** pinned source commits, patch hashes, local Maven metadata, and native build locks are useful. Its MPV adapter still needs a full LG API comparison before adoption.
7. **OwnTV / OwnTV_Core architecture studied:** the project separates a headless `player-core` from screens, defines a stable `PlaybackEngine` interface, and places MPV + Media3 handoff behind it. `PlaybackSession` owns MediaSession/audio-focus policy and accepts TV-vs-phone behavior as a constructor choice. This is a useful architecture reference for keeping phone and TV behavior aligned without making the UI engine-aware. It targets minSdk 26 and is GPL-3.0, so it is not a drop-in and must not be copied without a license decision.
8. **OwnTV memory/lifecycle policy noted:** its engine registry centralizes memory-pressure callbacks; TV backgrounding stops streams, while phone background playback follows a different policy. LG should define these policies explicitly for each flavor.
9. **AVBox ISO research remains separate:** its chronicle contains useful Range/cache/connection reuse measurements and custom ISO navigation notes, but does not resolve this Media3/MPV classpath contract.
10. **UI direction:** NewTV2's shared top bar, source switcher, category capsules, responsive poster grid, focus restoration and layered Back stack are good design requirements; combine them with CatTV's visual polish and keep an independent LG brand.

## Architecture recommendation

For the longer-term independent LG player, define a small app-owned playback boundary (engine state, prepare/play/pause/seek, track lists, surface attach/detach, errors, live/VOD capability). Keep MPV and Media3 adapters behind it, and keep TV/phone policy outside the engines. Do not attempt this refactor as a compile workaround: first restore and test the current engine contracts, then migrate in small steps with behavior parity tests.

## Source references
- WebHomeTV: https://github.com/webhtv/webhtv
- NewTV2: https://github.com/ctowl2018/NewTV2
- DIY_TvBox: https://github.com/zhoujck/DIY_TvBox
- OwnTV: https://github.com/ahXN00/OwnTV
- OwnTV_Core: https://github.com/ahXN00/OwnTV_Core
- AVBox: https://github.com/dong/AVBox

## Guardrails
- Do not import no-op shims, unsupported subtitle placeholders, or mismatched JNI binaries.
- Do not disable Live, MPV, dual subtitles, ISO, timeshift, or mobile behavior to obtain a green build.
- Keep PR #1 Draft/unmerged and protected `fongmi` unchanged.
- No APK is available from Run #116.
