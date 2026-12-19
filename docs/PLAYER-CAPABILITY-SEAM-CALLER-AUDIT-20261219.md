# Player capability seam caller audit — 2026-12-19

## Scope

Follow-up to `PLAYER-BOUNDARY-EXO-BASELINE-PLAN-20261219.md`. Audited on `research/player-boundary-plan`. This pass inspected the actual shared Java panels, TV/mobile settings entry points and XML layouts, player engine interface/factory/implementations, app Gradle source layout, and existing test tree. No production Java, XML, Gradle dependency, workflow, or `fongmi` branch was changed.

## Ten work items and verified results

1. **Audio panel seam.** `app/src/main/java/com/fongmi/android/tv/ui/dialog/AudioSettingPanel.java` imports `androidx.media3.mpvplayer.MpvPlayer.AudioPassthroughChange`, while also using standard `Player`, `Tracks`, `Format` and `ExoPlayer` types. Pass-through is an optional audio-output capability; basic audio-track selection should remain in the baseline panel. Do not make the baseline panel import the MPV nested type.

2. **Video and motion are distinct capabilities.** `VideoSettingPanel.java` imports MPV `MpvPlayer` / `VideoOutputOption` and fork-only `DolbyVisionOutputPolicy`; `MotionSettingPanel.java` imports MPV and FFmpeg motion-controller types and branches on the event-source implementation. Split general video effects, output policy, and motion interpolation into separately queryable capabilities. A missing motion controller must produce an unavailable state, not a fake successful toggle.

3. **Decoder UI depends on fork-owned enum.** `DecoderSettingPanel.java` imports `androidx.media3.common.DecoderMode` and queries `PlayerManager`. Define an app-owned decoder-mode DTO/enum and map it in engine adapters; the settings view must not import a fork class. MPV and Exo may expose different supported options.

4. **Subtitle offset is advanced, not baseline.** `SubtitleOffsetPanel.java` imports `SubtitleOffsets` and uses secondary-track state. Keep ordinary subtitle rendering/selection in baseline; make offset and linked dual-subtitle offsets optional. The app-owned model should represent primary and optional secondary offsets without exposing Media3 fork types.

5. **Subtitle settings contain mixed capability levels.** `SubtitleSettingPanel.java` imports `SubtitleSelectionState` in addition to ordinary Media3 track and subtitle UI types. Separate ordinary external subtitle selection/style from secondary-track state and advanced subtitle features. Gate advanced controls by an explicit capability.

6. **Track selection and translation must be separated.** `TrackDialog.java` uses `SubtitleSelectionState` alongside ordinary audio/video/text track selection. `TrackTranslationDialog.java` imports `PlayerManager.SubtitleTranslationScope`, `SubtitleTranslationTarget`, and `SubtitleTranslationTrack`, plus audio/subtitle translation services. Basic track selection belongs to baseline; subtitle/audio translation belongs to optional translation services and must not be a prerequisite for starting playback.

7. **TV and mobile settings are duplicated Java entry points.** TV: `app/src/leanback/java/.../SettingOutputActivity.java`, `SettingPlayerActivity.java`; mobile: `app/src/mobile/java/.../SettingOutputFragment.java`, `SettingPlayerFragment.java`. Both output implementations independently compute Exo/MPV visibility and call `MpvUtil`; both player settings implementations expose MPV config UI. A future capability gate must feed both presentations from one app-owned availability source to avoid divergent rules.

8. **The layout XML also contains engine-specific controls.** `app/src/leanback/res/layout/activity_setting_output.xml` and `app/src/mobile/res/layout/fragment_setting_output.xml` both declare MPV GPU/Vulkan controls and shared output rows. Hiding only Java handlers is insufficient: keep view binding IDs intact while setting visibility/enabled state consistently, or move optional controls into dedicated included layouts. Preserve TV focus order and mobile touch accessibility.

9. **Manager/factory remain hard boundaries.** `PlayerManager.java` imports MPV, decoder, Dolby Vision, disc/ISO, HLS timeline, FFmpeg motion, subtitle, and transformer/audio-clip APIs. `PlayerEngineFactory.java` imports `MpvPlayer` directly for DRM capability checks. The factory's DRM predicate must move behind an MPV adapter or optional DRM capability before MPV can be absent at compile time. A UI-only patch will not make Exo independently buildable.

10. **Source-set and test placement.** Shared contracts belong under `app/src/main/java/com/fongmi/android/tv/player/` (or a dedicated app-owned subpackage there), not TV-only `leanback` or mobile-only `mobile` trees. Existing app tree has no `app/src/test` player contract tests; current app-adjacent tests are BuildSrc tests, while the three `catvod/src/test` tests cover cancellation/parse/playback-generation utilities. Add pure app-owned model/capability tests under `app/src/test/java` before migrating consumers.

## First safe implementation slice

Do not replace `PlayerEngine` wholesale. Its current contract itself exposes fork-only decoder, disc, subtitle-content/offset/selection and subtitle-track types. The first production patch should be a behavior-neutral, app-owned capability model plus default-unavailable capability interfaces, with tests and no call-site migration in the same commit. Then add adapters that report current Exo/MPV support. Only after that should the TV/mobile panels switch from direct engine/fork inspection to capability queries.

Proposed first model groups:

- `BasicPlaybackCapability`: player, playback state, seek, speed, metadata, ordinary tracks.
- `AudioOutputCapability`: pass-through availability/state and supported modes.
- `VideoOutputCapability`: output mode and Dolby Vision policy (optional).
- `MotionInterpolationCapability`: supported frame-rate modes and current state.
- `DecoderCapability`: app-owned mode identifiers and supported track types.
- `AdvancedSubtitleCapability`: primary/secondary offsets and secondary-track state.
- `TranslationCapability`: subtitle/audio translation operations and supported targets.
- `DiscNavigationCapability`: disc-menu state and navigation.

These are boundaries, not permission to report unsupported functionality as successful. Keep existing facade methods as compatibility shims until all callers are inventoried. Before changing public methods, complete repository-wide call-site counts for each method and run both TV and mobile compile tasks on the exact commit.

## Verification status

- Source and resource inspection: complete for the paths listed above.
- Repository-wide call-site count for every public `PlayerManager` method: not yet complete; do not claim it is complete.
- Production patch: not made; intentionally blocked pending the method-level caller inventory and model tests.
- `fongmi` main branch: remains untouched (last verified HEAD `629ab68c2343457d1e323a2e786a9f0767a3b0ca`).
- APK: not produced by this documentation-only pass.
