# Media3 UI resource mismatch investigation — 2026-12-21

## New verified finding

The latest audit workflow run #147 (`50709054354`) completed with failure. Its only job failed in `Test player contracts` at:

```
:app:processLeanbackDebugResources
```

AAPT2 reports missing:
- `drawable/media3_icon_heart_filled`
- `drawable/exo_ic_play_circle_filled`
- `attr/resize_mode`
- `attr/use_artwork`
- `attr/use_controller`
- `attr/keep_content_on_player_reset`

No APK build or upload step ran; the workflow run has no artifacts.

## Dependency coordinate mismatch is now a leading cause

LG's inspected `app/build.gradle` declares official aliases such as `libs.media3.ui`, and `gradle/libs.versions.toml` maps that alias to:

```
androidx.media3:media3-ui:1.11.1
```

The WebHTV build script for the FongMi fork, however, publishes a different module naming family. Its module list contains `lib-ui`, `lib-common`, `lib-exoplayer`, etc.; it does not publish a module named `media3-ui` in that list. The lock version is `1.11.0-alpha01-fongmi`.

The public FongMi/media `release` source file `libraries/ui/src/main/res/values/attrs.xml` was fetched and inspected. It explicitly defines the exact missing PlayerView attributes:
- `resize_mode`
- `use_artwork`
- `use_controller`
- `keep_content_on_player_reset`

This proves those attributes exist in the FongMi UI source. It does not yet prove that LG's current resolved `media3-ui:1.11.1` AAR is the artifact that should supply them, nor does it prove which forked resource module contains the two missing drawable names.

## Implication

The missing attributes are consistent with LG depending on the public Media3 UI artifact while the app's layouts/styles were authored against the FongMi fork's UI module. The likely repair is to align the full Media3 module set and versions to the exact FongMi fork publication coordinates, not to add fake attrs or placeholder drawables.

Do not make that dependency switch until the exact publication POMs, module coordinates, source commit, and all class imports are checked. The fork's custom Java API surface may require several matching modules, not just UI.

## PR and branch safety

- PR #5 remains open and unmerged.
- Main branch `fongmi` remains at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`.
- No app dependency or production source file was changed by this investigation.
- No APK is available.
