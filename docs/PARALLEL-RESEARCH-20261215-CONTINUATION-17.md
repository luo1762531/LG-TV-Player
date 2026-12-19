# LG-TV-Player Parallel Research Continuation 17 — Private Media3 API Provenance and Open-Source Adapter Gate

Date: 2026-12-15

Repository: `luo1762531/LG-TV-Player`
Branch: `repair/rtmp-classpath-fix`
Scope: read-only provenance and compatibility audit. No production source, dependency, AAR, native asset, or workflow was modified.

## Executive conclusion

The current build blocker is not simply a missing Media3 Maven repository or wrong Media3 version.

LG already resolves the pinned `androidx.media3:1.11.0-alpha01-fongmi` artifacts from a pinned WebHomeTV Maven repository. The exact `media3-common` AAR SHA-256 in WebHomeTV's media lock matches the artifact previously audited for LG.

However, LG imports additional FongMi-private playback APIs that are not part of the public AndroidX Media3 source tree and are not present in the resolved public Media3 AAR inventory. FongMi's response to a public issue explicitly says those AARs are not open source and suggests referring to other forks. This confirms that simply finding another public Media3 version will not restore these APIs.

The independent WebHomeTV-derived fork provides a substantial open-source MPV adapter example, but its repository is GPL-3.0 and the adapter is deeply coupled to that app's settings, cache, ISO session, diagnostics, and policy classes. It is a reference implementation, not a drop-in AAR. Reusing its code requires a deliberate GPL compliance decision.

## Ten verified findings

### 1. LG already has the pinned Media3 repository configured

The current LG root `settings.gradle` declares:
- local `third_party/maven`;
- a pinned raw GitHub Maven URL at commit `0eedf2f806dd569c95c82269945bb8ce30a5d495`;
- Google Maven, Maven Central mirror, Maven Central, flatDir, and JitPack.

Therefore, adding a second generic Google/Maven repository is not the fix.

### 2. LG and WebHomeTV use the same Media3 Common AAR bytes

The pinned coordinate is:

```
androidx.media3:media3-common:1.11.0-alpha01-fongmi
```

SHA-256:

```
4826fe94891fb584951c813a8e67a63aafe0816d6adf836317ed895c7eee9cfd
```

WebHomeTV's `third_party/media-lock.json` records the same AAR hash. Its source archive SHA-256 is:

```
dc9aefdcf38b0b8a2a55a467476c67ac51094fe6a32995bd5e61bce079140bcc
```

This rules out a simple coordinate/version drift for this artifact. It does not prove that the AAR contains FongMi-private types.

### 3. Public FongMi Media source does not contain the private API classes

The public `FongMi/media` `release` and `main` recursive trees were checked. No source paths were found for the LG-required classes, including:
- `DiscMenuController`;
- `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `Pcm16MonoConverter`;
- `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`;
- `IsoDiscPreparation`;
- `SubtitleTrackInfo` extensions;
- the `androidx.media3.mpvplayer` package.

The public Media3 tree is not the source of these LG-specific APIs.

### 4. FongMi explicitly says the requested AARs are not open source

Public issue `FongMi/TV#817` asks for `lib-mpvplayer-release.aar`, `lib-decoder-ffmpeg-release.aar`, and the matching Media3 API source. The maintainer's reply is: “沒有開源哦 請參考其他 fork” (not open source; please refer to other forks).

Reference:
- https://github.com/FongMi/TV/issues/817

This is stronger evidence than assuming a public source branch was merely overlooked. Do not plan on reconstructing the proprietary implementation from guessed package names or on distributing extracted proprietary AARs.

### 5. WebHomeTV-derived public fork has a real MPV Player implementation

Repository:
- https://github.com/angel888k/webhtv-2026-silent1566-

The tree contains:
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java` (about 325 KB);
- `MpvPlayerConfig.java`;
- MPV native build scripts and pinned native lock files.

The class extends Media3 `SimpleBasePlayer` and implements the MPVLib event/log observer interfaces. This proves a public MPV-to-Media3 adapter can be built without the proprietary `lib-mpvplayer-release.aar`.

### 6. The WebHomeTV MPV adapter is not a generic reusable AAR

The first part of its `MpvPlayer.java` imports many WebHomeTV-owned classes, including:
- app diagnostics and playback trace;
- playback route/resource classification;
- cache and disk buffer store;
- ISO session manager;
- LUT shader and MPV policy classes;
- app settings and file/audio utilities.

The 325 KB source is a mature app integration layer, not a small standalone wrapper around MPVLib. Copying it wholesale into LG would import extensive hidden coupling and require a large adaptation effort.

### 7. WebHomeTV's repository is GPL-3.0

GitHub repository metadata identifies the fork as `GPL-3.0`. The LG project must not copy this implementation under an assumed MIT license. If code is reused or adapted, first decide whether LG can satisfy GPL-3.0 distribution/source obligations and preserve notices. Otherwise use it as behavioral/architectural reference and implement an independent adapter.

### 8. WebHomeTV does not supply LG's two runtime AAR files

Its `app/libs` inventory contains:
- `forcetech-release.aar`;
- `hook-release.aar`;
- `jianpian-release.aar`;
- `thunder-release.aar`;
- `tvbus-release.aar`;
- a Sherpa ONNX JAR.

It does not contain `lib-mpvplayer-release.aar` or `lib-decoder-ffmpeg-release.aar`. Its MPV assets are packaged in ABI-specific app assets and built through its own native scripts. It therefore does not satisfy LG's separate runtime module archive contract.

### 9. LG's two runtime AAR inputs are a separate blocker

Current LG `runtime/build.gradle` expects:
- `app/libs/lib-mpvplayer-release.aar`;
- `app/libs/lib-decoder-ffmpeg-release.aar`.

The runtime build is a separate Gradle root. Its `runtime/settings.gradle` includes Python, NodeJS, QuickJS, and Thunder modules, but no MPV source module. The runtime MPV AAR is therefore an external input in the current design, not something the present runtime project can generate by simply invoking its normal bundle task.

This runtime packaging problem must be handled separately from the app compile classpath problem.

### 10. Recommended independent implementation boundary

Do not recreate FongMi's private `androidx.media3.*` package names. Define LG-owned contracts in an LG namespace and adapt the current app call sites in controlled stages:

1. Keep public Media3 `Player` and `SimpleBasePlayer` as the Exo/MPV common boundary.
2. Move LG-required decoder mode, Dolby Vision output policy, subtitle content/offset/selection state, disc menu, PCM capture, and ISO navigation types into LG-owned packages.
3. Implement the MPV player as an LG-owned `SimpleBasePlayer` adapter over the audited MPVLib/JNI API.
4. Implement PCM capture as an LG-owned adapter over the verified FongMi MPVLib PCM queue; preserve generation, timestamps, overflow, packed/planar formats, and capture teardown semantics.
5. Keep ISO/BD/DVD navigation behind an LG-owned capability interface; do not remove the feature just because the proprietary `IsoDiscPreparation` type is unavailable.
6. Keep Exo-specific Media3 internals isolated behind the Exo engine; do not force MPV-only behavior into Exo.
7. Decide GPL-3.0 reuse vs clean-room implementation before copying any WebHomeTV source.
8. Resolve the two runtime AAR inputs through an explicitly owned, reproducible build/package path.
9. Add compile-only contract tests and focused PCM/track/ISO lifecycle tests before broad call-site migration.
10. Build both Leanback and Mobile APKs, inspect native ABI/16 KB alignment, and run device playback before declaring success.

## Current repository and CI state

- Repair branch: `repair/rtmp-classpath-fix`.
- PR #1: open, Draft, unmerged.
- Protected `fongmi` branch: unchanged.
- Latest known repair-branch commit at start of this report: `26fa218e18c828971fa76bf69551ce43f458e5df`.
- The preceding research commit is docs-only and the Android workflow ignores Markdown paths; no build run is associated with that commit.
- No production code changed in this audit.
- No successful APK build is claimed.

## References

- FongMi public AAR issue: https://github.com/FongMi/TV/issues/817
- Public Media3 source: https://github.com/FongMi/media/tree/release
- WebHomeTV-derived fork: https://github.com/angel888k/webhtv-2026-silent1566-
- WebHomeTV MPV adapter: https://github.com/angel888k/webhtv-2026-silent1566-/blob/main/app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java
- WebHomeTV pinned media lock: https://github.com/angel888k/webhtv-2026-silent1566-/blob/main/third_party/media-lock.json
- LG runtime Gradle contract: `runtime/build.gradle`
