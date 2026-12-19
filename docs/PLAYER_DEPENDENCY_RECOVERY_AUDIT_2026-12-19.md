# Player dependency recovery audit (2026-12-19)

## Scope

This document records a source-backed recovery path for the missing Media3 classes in LG-TV-Player. It is an audit note, not a claim that the player currently builds. All experiments belong on repair branches; the `fongmi` branch must remain unchanged.

## Findings

1. The current app declares legacy `androidx.media:media:1.8.0` but does not declare the AndroidX Media3 artifacts required by its imports.
2. The player source imports far more than stock Media3 APIs. Examples include custom common types (`DiscMenuController`, `DolbyVisionOutputPolicy`, subtitle state/content/offset models), Exo extensions (ISO navigation, HLS timeline, preload/decoder helpers, libass/transcript support), MPV APIs, and FFmpeg interpolation/audio utilities.
3. Adding only `androidx.media3:media3-common` can restore stock common symbols, but cannot supply FongMi-only classes. Adding the full official Media3 artifact set alone is therefore not a complete recovery.
4. The public WebHTV project documents a reproducible dependency strategy: a pinned FongMi Media3 source fork, a commit/version lock, patch files, a build script, and a local Maven repository containing the generated Media3 artifacts. Its documented pinned version is `1.11.0-alpha01-fongmi`, not the official `1.11.1`.
5. The WebHTV build script publishes a coordinated module set: common, container, database, datasource, datasource-okhttp, datasource-rtmp, decoder, effect, exoplayer, exoplayer-dash, exoplayer-hls, exoplayer-rtsp, exoplayer-smoothstreaming, extractor, session, ui, and ui-danmaku.
6. WebHTV separately builds/publishes NextLib FFmpeg extensions. This is distinct from the Media3 source build and verifies the produced AAR contains native libraries for both ARM ABIs.
7. WebHTV's repository-level LICENSE file is GPL-3.0. Do not copy its application code, build script, patches, or bundled binaries into LG without a file-by-file license/provenance review. A dependency's upstream license does not automatically settle the license of downstream modifications or packaging.
8. Official Android documentation confirms that stock Media3 artifacts are published through Google Maven and require the Google Maven repository. These artifacts are useful as a baseline/reference, not as a substitute for the custom fork.
9. A prior LG audit on PR #1 already matched the WebHTV fork to Media3 source commit `e3e922d5c01bc0b564849940fe589daf37360d15` (`1.11.0-alpha01-fongmi`) and checked the relevant source/AAR inventory. That audit found the required FongMi app/private contracts absent from the public Media3 fork and its Maven artifacts. The current `fongmi` branch does not contain the PR #1 dependency wiring, while the PR #1 repair branch's remote Maven setup still cannot supply the missing private API layer.
10. CI must validate in stages: dependency resolution; main Java compilation; contract unit tests; TV APK assembly; mobile APK assembly; artifact inspection. A successful dependency download is not a successful APK build.

## Audited references

- WebHTV pinned Media3 lock: `https://upd.dev/dong/webhtv/raw/commit/ef30377f410cebfdecf0c112500d86fa72eb4f14/third_party/media-lock.json`
- WebHTV Media3 build script: `https://upd.dev/dong/webhtv/raw/commit/ef30377f410cebfdecf0c112500d86fa72eb4f14/scripts/build_media_deps.sh`
- WebHTV FongMi repository lock: `https://upd.dev/dong/webhtv/raw/commit/ef30377f410cebfdecf0c112500d86fa72eb4f14/third_party/fongmi-repositories-lock.json`
- AndroidX Media3 dependency guide: `https://developer.android.com/jetpack/androidx/releases/media3`
- WebHTV repository license: `https://upd.dev/dong/webhtv/src/commit/ef30377f410cebfdecf0c112500d86fa72eb4f14/LICENSE.md`

## Next engineering gates

1. Build a complete symbol-to-source inventory for the private APIs still missing after the pinned public Media3 artifact set is resolved: player contracts, subtitle transcript/track info, PCM capture, HLS timeline, ISO navigation, AudioClipReader, and MPV bridge.
2. For each symbol, decide whether its exact implementation can be recovered from a license-compatible source or must become an LG-owned implementation.
3. Keep the LG MPV Runtime APK boundary and its compatibility-ID / native ABI checks separate from Media3 Maven dependencies.
4. Audit source and binary licenses before reusing any patches, generated AARs, scripts, or bridge implementations.
5. Add only verified dependency coordinates and run compile/test/assemble in CI; do not add stock dependencies again as a purported complete fix.
6. Keep ISO/DVD/BD, subtitle transcript, and PCM capabilities explicitly gated until their real implementations and native assets are verified.

## Status

- No dependency migration is claimed by this audit.
- No APK is claimed as generated.
- Main branch `fongmi` remains out of scope and must not be modified by this work.


## Cross-check against the existing LG dependency audit

The earlier LG audit in PR #1 already established several important points, so this pass does not treat the WebHTV Maven repository as a new complete solution:

- PR #1's audit pins the WebHTV Media3 source fork at `e3e922d5c01bc0b564849940fe589daf37360d15` and reports that the generated AAR class inventory does not contain the private FongMi player contracts required by current LG sources.
- The prior inventory specifically includes missing `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, `AudioPcmSource`, `PlaybackPcmCapture`, `TimedPcmBuffer`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `AudioClipReader`, and `MpvPlayer` families.
- The prior audit also records that the current upstream FongMi app imports those types while the public Media3 fork does not define them. This is a separate app/runtime API boundary, not a simple missing Maven coordinate.
- Therefore the immediate next task is not to copy the WebHTV Maven repository or repeat its build. It is to map each missing contract to a real implementation/provenance and preserve LG's external MPV Runtime design.
- PR #1 remains Draft and is a separate repair line. This audit branch is based on the decoder-contract repair line; do not merge the two lines automatically.


## Contract migration safety review (2026-12-19)

The latest source review confirms that the three subtitle models cannot be migrated as a simple package rename:

### Subtitle selection state
- The engine contract returns `SubtitleSelectionState` and callers read `primarySelection`, `activeSecondarySelection`, and `requestedSecondarySelection`.
- Callers also depend on `isPrimary(...)` and `isActiveSecondary(...)`.
- `PlayerManager` uses these values when restoring translated tracks and deciding whether the primary or secondary track is active.
- Any LG-owned replacement must preserve all three selection references and these comparison semantics; a two-field primary/secondary model is insufficient.

### Subtitle offsets
- Offsets are read by the player engine, settings snapshot/restore, subtitle offset dialog, playback content context, and audio/video subtitle synchronization.
- The values are independently stored as `primaryMs` and `secondaryMs`; the UI supports linked adjustment but still preserves independent values.
- The current Media3 fork also exposes offsets through the custom Player API and playback transfer settings. A package-only move would leave those public methods coupled to the old type.
- Safe migration requires an explicit adapter at the Player/transfer-state boundary, not a blind import replacement.

### Subtitle content
- Playback content UI consumes `state`, `entries`, and each entry's `startTimeUs`, `endTimeUs`, `text`, and `image` fields.
- Status handling distinguishes LOADING, COMPLETE, PARTIAL, TRUNCATED, ERROR, and UNSUPPORTED. Retry behavior is selection-specific and must remain separate for primary and secondary tracks.
- `PlayerManager` uses completed subtitle entries to determine active cue text for synchronization. A UI-only model or a model that always reports UNSUPPORTED would break real behavior.

### Decision
Do not perform a mechanical package rename for these models in the current patch. First define LG-owned immutable contract types and conversion adapters, then migrate the engine interface and each consumer in a separately testable change. Keep the existing Media3 bridge in place until the adapters compile against the exact pinned fork. This avoids a partially migrated state that cannot compile or silently drops subtitle behavior.


## CI Run #139 resource-linking diagnosis and staged fix

- Run #139 (`50480947806`) completed with failure. The configured `:app:testLeanbackDebugUnitTest` task did not reach the test execution phase: Android resource linking failed first.
- The concrete missing resources were `drawable/media3_icon_heart_filled`, `drawable/exo_ic_play_circle_filled`, and PlayerView attributes `resize_mode`, `use_artwork`, `use_controller`, and `keep_content_on_player_reset`.
- Repository inventory shows `app/libs` contains only `hook-release.aar` and `tvbus-release.aar`; the version catalog declares legacy `androidx.media:media:1.8.0` but no Media3 UI artifact.
- The app uses `androidx.media3.ui.PlayerView` and PlayerView XML style attributes. Android's official Media3 Views UI guide explicitly instructs adding `androidx.media3:media3-ui`; the documented current stable version is 1.11.1.
- A staged experiment on this repair branch adds the version-catalog alias `media3-ui` at 1.11.1 and includes it in the app dependencies. This is intended to supply PlayerView classes/resources and advance the build to the next independently visible blocker.
- This is not a claim that stock Media3 1.11.1 supplies the custom FongMi contracts. If the next build exposes API incompatibility or duplicate classes with a future pinned FongMi fork, this isolated UI dependency must be aligned with the full fork rather than kept as a mixed-version workaround.
- Run #139 produced no artifacts; APK build and upload steps were skipped because the test task failed during resource linking.


## Player factory and decoder-test boundary review (2026-12-19)

- `PlayerEngineFactory` still imports `androidx.media3.mpvplayer.MpvPlayer` directly and calls `MpvPlayer.supportsDrm(...)` in `requiresExo(...)`. Its `isMpvReady()` runtime availability check does not remove this compile-time dependency. A build without the MPV bridge still cannot compile this factory, even if runtime selection would fall back to Exo.
- The factory also imports the non-standard `androidx.media3.exoplayer.hls.CmgConfiguration`; adding official `media3-exoplayer-hls` does not establish that this custom configuration class exists.
- `DecoderModeTest` currently verifies only enum names and `valueOf(name)` persistence round-tripping. It does not test Exo/MPV enum adapters, supported-mode lists, or settings-to-engine behavior. Treat it as a persistence-contract test, not proof that decoder switching works.
- The safe next boundary is an LG-owned optional MPV capability/provider interface, with DRM capability queried through that interface only when an MPV provider is actually loaded. Keep the MPV engine implementation and native runtime as a separately verified optional module; do not replace missing APIs with reflection-only success or empty stubs.
- The next test increment should cover adapter mappings against the exact bundled engine APIs, including unsupported values and null/unknown enum handling. Until the MPV bridge and native runtime are available, MPV behavior remains unverified.
- This is documentation-only and is excluded by the workflow's `paths-ignore: '**/*.md'`; it does not alter the in-flight Android build or production player source.


## CI Run #143 compiler result (2026-12-19)

- Run #143 (`50481547048`), commit `9ff850f96d26a6e0a973dea9934a9f28014f0630`, completed with failure. Java 21, Android SDK setup, and Gradle launcher setup passed.
- The player-contract test task failed during main-source compilation; the JUnit test methods were not reached. The log contains 304 Java compiler diagnostic lines, including 54 missing-package diagnostics.
- The compiler still cannot resolve custom FongMi/MPV symbols across `PlayerManager`, `PlayerEngine`, `ExoPlayerEngine`, `MpvScriptSession`, subtitle translation/content, and PCM audio translation. Explicit examples include `androidx.media3.mpvplayer`, `androidx.media3.decoder.ffmpeg`, `androidx.media3.exoplayer.iso`, `androidx.media3.ui.danmaku`, `AudioPcmSource`, `PlaybackPcmCapture`, and `TimedPcmBuffer`.
- The APK build and upload steps were skipped; the run has no artifacts. This confirms that adding official Media3 1.11.1 modules did not supply the custom runtime/API surface.
- Next implementation work must be source-backed: recover compatible MPV/Media3 extension sources and AARs with license/provenance checks, or isolate those capabilities behind LG-owned contracts while retaining real subtitle/PCM behavior. Do not add placeholder classes or claim the APK is near completion.


## External recovery route comparison: upstream private APIs vs NewTV2 lite (2026-12-19)

### Upstream availability
- FongMi/TV issue #817 records a request for `lib-mpvplayer-release.aar` and `lib-decoder-ffmpeg-release.aar`; the author of FongMi/TV replied that the Media3 fork is not open-sourced and suggested other forks. This is direct evidence that the missing current-generation player bridge cannot be assumed obtainable from the public `FongMi/media` repository.
- A separate issue #778 also records the same missing AAR pair and community members point users toward related forks. This is not evidence of a stable, official binary distribution channel.
- Do not download random AARs from unrelated forks: verify source commit, Media3 API compatibility, native ABI contents, JNI method signatures, hashes, and license/provenance before considering any artifact.

### NewTV2 lite reference assessment
- At the inspected NewTV2 commit `350d6301e18c5a695d6bcc134859635b60882e2c`, its `PlayerEngineFactory` always creates `ExoPlayerEngine`; the branch uses stock ExoPlayer-facing APIs and app-owned compatibility models such as `DecoderMode`, `SubtitleSelectionState`, `SubtitleOffsets`, and `SubtitleContent`.
- Its own source comments explicitly describe a reduced/lite player: MPV engine functionality is removed; `MpvUtil` retains module-management helpers but says the build does not contain the MPV engine; `MpvScriptSession` retains only UI state types and returns no runtime status. Its Exo implementation removes ISO/BD navigation, end-trim source, decoder orchestration, subtitle transcript/secondary subtitle features, and uses stock `ClippingMediaSource` for preload positioning.
- This is a useful architectural reference for how to move app-facing value objects out of private `androidx.media3.*` namespaces and how to get a stock-Exo baseline. It is not a feature-preserving drop-in solution for LG: adopting the lite route as-is would remove or disable material playback capabilities.
- The inspected NewTV2 repository has a GPL-3.0 LICENSE.md. Any direct adaptation must preserve GPL-3.0 obligations and file-level provenance; no source was copied in this audit update.
- Decision: retain the full-feature LG target. Treat a stock-Exo-only build as a separately named fallback milestone only if the user explicitly accepts the listed capability reductions. Do not silently replace MPV/ISO/PCM/subtitle features with no-op implementations.

### Next evidence-backed sequence
1. Inventory all compile-time references to private Media3 APIs across the app, not only the player package.
2. Separate pure value models (safe to own in LG) from APIs consumed by the engine implementation.
3. Preserve working subtitle track selection and style; do not equate that with transcript/secondary subtitle support.
4. Keep PCM capture/translation disabled only behind an explicit capability state until a real capture implementation is integrated.
5. Keep MPV as a true optional engine only after the matching Java AAR and native libraries pass ABI/JNI verification; otherwise expose it as unavailable, not as a fake engine.
6. Re-evaluate whether ISO/BD navigation and FFmpeg motion interpolation have independent public implementations before cutting them from the product.


## WebHTV public MPV source discovery and integration assessment (2026-12-19)

### New source evidence
- At `webhtv/webhtv@0eedf2f806dd569c95c82269945bb8ce30a5d495`, the repository contains a large app-source implementation at `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java` (blob `09f1c3a66bdbb4fafe65683f1ba77e258b58b708`, approximately 307 KB), plus `MpvPlayerConfig.java` and multiple policy/state helpers. This is a meaningful public source candidate for an MPV Player API; it corrects the earlier assumption that no public MPV player implementation could be found.
- The class is not a standalone AAR or a small reusable library. Its imports directly reference at least 24 WebHTV app-owned classes across playback diagnostics, routes, cache, ISO session management, LUT, MPV settings, preload and file utilities. It also uses the MPV-Android Java binding and app-specific resource/configuration behavior. A direct file copy into LG would not compile and would create substantial integration and maintenance work.
- In the inspected revision, the exact legacy methods previously seen in LG compile errors (`setDataSourceFactory`, `setStartupScripts`, `loadScript`, `getScriptData`, `supportsDrm`, `setLogListener`) are not present in this `MpvPlayer.java` source. Therefore this implementation is not API-compatible with LG's current call sites without an explicit adapter/refactor.
- WebHTV pins Media3 source to `fish2018/webhtv@e3e922d5c01bc0b564849940fe589daf37360d15`, version `1.11.0-alpha01-fongmi`, applies a hash-locked patch set, and publishes local Maven artifacts. Its build script distinguishes ordinary app builds (consume committed local Maven artifacts) from dependency regeneration (clone exact source commit, apply patches, publish AAR/POM/module metadata). This is a reproducibility pattern worth adopting, not a drop-in LG dependency set.
- WebHTV's native lock separately pins MPV, FFmpeg, libplacebo, MPV-Android/JNI, NDK r29/API 24, and transitive native libraries. It explicitly treats Exo FFmpeg renderer binaries and MPV native libraries as separate builds; do not reuse one ABI's or engine's native libraries for the other.
- The inspected WebHTV repository contains `LICENSE.md` with GNU GPL version 3. No WebHTV source or binary was copied into LG in this audit. Before any adaptation, review file-level copyright headers and dependency licenses and decide whether LG is willing to comply with GPL-3.0 source-distribution and corresponding-source obligations. The LICENSE file alone does not establish that every bundled third-party component is GPL-3.0.

### Integration decision
- Candidate A: use WebHTV's exact Media3 build/lock methodology as an architectural reference, but independently rebuild only the public modules and patches required by LG. Do not import its complete Maven directory or scripts wholesale.
- Candidate B: evaluate the WebHTV `MpvPlayer` source as a separate GPL-3.0 integration candidate. First map every app-owned dependency and compare the exposed public methods against LG's current factory, engine and MPV script call sites. Do not wire it into the production branch yet.
- Candidate C: continue the LG-owned contract route for decoder and subtitle value models; keep MPV-specific capabilities behind an optional engine adapter. Do not add placeholder implementations for missing MPV APIs.
- Current recommendation: Candidate C remains the safe immediate architecture; Candidate B is the first credible public source lead for the MPV bridge, pending license decision and dependency/API compatibility audit. Candidate A is a later Exo dependency reproducibility task.


## Exact LG-to-WebHTV MPV/API and dependency alignment (2026-12-19, follow-up)

### Ten-point verification
1. Re-read LG `PlayerEngineFactory.java`: it has compile-time imports of `androidx.media3.exoplayer.hls.CmgConfiguration` and `androidx.media3.mpvplayer.MpvPlayer`; its DRM routing calls `MpvPlayer.supportsDrm(...)`.
2. Re-read LG `MpvPlayerEngine.java`: it requires `MpvPlayer`, `MpvPlayerConfig`, `MpvDecoderMode`, `MpvEdl`, `VideoOutputOption`, `getPlaybackPcmCapture`, motion interpolation, Dolby Vision policy and audio passthrough APIs.
3. Re-read LG `MpvScriptSession.java`: it requires `setLogListener(...)` and `setStartupScripts(...)` callback APIs, plus application script lifecycle behavior.
4. Re-read LG `PlayerEngine.java`: its shared contract imports private/custom Media3 models for disc menus, subtitle content, offsets, selection state, track info and live output.
5. Compared WebHTV's public `MpvPlayer.java` at `0eedf2f806dd569c95c82269945bb8ce30a5d495`: the class is a large integrated application player, not a standalone drop-in library.
6. Exact API check: the inspected WebHTV class does not expose the LG-required names `supportsDrm`, `setLogListener` or `setStartupScripts`; those missing calls are not solved by merely copying the class.
7. Dependency alignment check: LG currently pins official Media3 `1.11.1`, while WebHTV's documented fork is `1.11.0-alpha01-fongmi`. These are not interchangeable coordinates/API baselines; a mixed graph risks duplicate classes, binary incompatibility and unresolved custom symbols.
8. Native check: WebHTV's documented MPV and FFmpeg native assets are built as a matched set per ABI, with a separate JNI bridge. No native `.so` or AAR was imported into LG.
9. Feature-preservation check: MPV source integration alone does not supply LG's Exo-side PCM, HLS/CMG, subtitle and ISO custom APIs; those need independent source/API mapping.
10. Change-safety check: no player source or dependency version was changed in this follow-up. The evidence is recorded before any integration decision.

### Build graph decision
- Do not keep adding official Media3 1.11.1 modules as a presumed solution to private FongMi symbols. They supply the public API but not the custom extension classes.
- Before changing the graph, create a reproducible dependency lock and choose exactly one coherent Media3 family: either official Media3 plus LG-owned adapters/implementations for every required extension, or a legally acceptable and verified FongMi-derived fork build whose exact artifacts contain the required classes. Never mix the two families without an explicit compatibility proof.
- The WebHTV README documents a complete lock-based build approach, including local Maven artifacts, MPV/FFmpeg native locks, per-ABI builds and ELF validation. It is a valuable reproducibility reference; it is not permission to import its GPL-3.0 code or binaries wholesale.
- Immediate next implementation unit should be an isolated LG-owned capability boundary: remove MPV-only checks from shared factory routing behind an optional capability interface, while preserving real MPV engine construction only when a verified implementation is present. Do not claim MPV available based solely on a library-presence flag.
