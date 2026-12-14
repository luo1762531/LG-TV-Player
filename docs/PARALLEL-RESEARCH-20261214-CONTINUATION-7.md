# LG-TV-Player parallel research checkpoint — 2026-12-14 (continuation 7)

Branch: `repair/rtmp-classpath-fix`
PR: #1 remains open and Draft (base `repair/media3-baseline`)
Protected branch: `fongmi` was not changed.

## Ten-track tranche

### 1. Read the actual failing Java compile log
Fetched the full job log for workflow run #99 (job `151348625961`) and extracted the compiler diagnostics. The compile failure is not a single missing import. The log names missing contracts across PCM capture (`PlaybackPcmCapture`, `TimedPcmBuffer`, `AudioPcmSource`, `Pcm16MonoConverter`), subtitle state/content (`SubtitleSelectionState`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleTrackInfo`, `DefaultSubtitleContentLoader`, `MpvSubtitleContentLoader`), MPV bridge (`MpvPlayer`, `androidx.media3.mpvplayer`), playback/decoder (`DiscMenuController`, `DecoderMode`), HLS/ISO (`CueIndex`, `HlsPlaybackTimeline`, `AudioClipReader`, `TimeshiftTimeline`, `androidx.media3.exoplayer.iso`). This confirms multiple independent source/API families remain absent.

### 2. Confirm the current LG Media3 resolution strategy
LG `settings.gradle` resolves the pinned local Maven repository under `third_party/maven`, the immutable WebHTV Maven snapshot, Maven Central, Google and flatDir. It does not configure a `MEDIA3_SOURCE_DIR` composite build. Therefore, simply copying JetStream's composite settings file would be incomplete: the actual source checkout, its matching commit, its parent-level stubs and the exact substitution set would all be required.

### 3. JetStream's source-based Media3 build method
JetStream's `LOCAL_BUILD_ENV.md` documents a pinned Media3 source checkout at `wobuhui666/media@342f6590e02ac390e0bd6b4488b8a1bff55747c1`, then applies its own composite settings and fixed patch script. Its composite settings substitute selected Media3 artifacts with source projects. This is a useful reproducible source-build pattern, but it is not proof that the pinned source provides LG's missing private APIs. The LG branch's Maven lock/source inventory and PR audit still show that its currently pinned published artifacts do not supply the missing contracts. No dependency switch was made.

### 4. Do not confuse three different Media3 snapshots
The JetStream source checkout (`wobuhui666/media@342f...`), the FongMi `release-1.11.0-fongmi` branch cited by other projects, and LG's immutable WebHTV Maven snapshot are distinct provenance points. They must not be treated as interchangeable just because their artifact coordinates resemble Media3 1.11.0. Before any adoption, compare exact commit, patch set, module list, generated AAR/Sources hashes and local overlay APIs.

### 5. Compare the real JetStream MPV engine
Fetched JetStream's actual `MpvPlayerEngine.java`. It explicitly owns an app-local `com.fongmi.android.tv.player.mpv.MpvPlayer` and states its runtime type is not `androidx.media3.mpvplayer.MpvPlayer`. Its player uses a `SimpleBasePlayer` implementation and MPVLib observers. LG's `MpvUtil` instead imports the AndroidX-style `androidx.media3.mpvplayer.MpvPlayer`, `MpvPlayerConfig`, `MpvAndroidOptions`, `MpvDecoderMode` and `MpvSubtitleOptions`. This is a hard API/ownership mismatch, not a package rename.

### 6. JetStream's MPV build inputs
Fetched JetStream `mpv/build.gradle`. It builds an app-owned MPV module from three inputs: `app/libs/mpv-android-lib-v0.0.3.aar` for Java classes/assets, a versioned FFmpeg 9 native archive, and a separate rebuilt FFmpeg 9 JNI bridge archive. It excludes the original JNI bridge from the base AAR and overlays the rebuilt bridge. This is a concrete architecture reference, but it differs from LG's separately installed Runtime APK and its compatibility-ID/host-runtime checks.

### 7. Native bridge provenance and ABI verification
Fetched JetStream `third_party/mpv/README.md` and `native-hisi-provenance.json`. The reference records MPV/FFmpeg source revisions, NDK r29, Android API 24, both `arm64-v8a` and `armeabi-v7a`, source archive hashes, FFmpeg library hashes and a separate JNI bridge hash. It explains why the original FFmpeg 8 bridge cannot be mixed with FFmpeg 9 symbols. Use this as a reproducibility checklist only; do not copy its AAR/ZIP binaries into LG without source, license and Runtime contract review.

### 8. Test strategy comparison
JetStream documents variant-specific unit tests, lint, APK compilation and instrumentation/ARM smoke tests as separate gates. Code search did not find a dedicated `LiveParserTest` in JetStream either. Its existence therefore does not supply a ready-made parser fixture suite for LG. The correct next step remains an Android-free parsing seam or a deliberate Android-aware test harness, followed by fixtures for M3U/TXT/JSON, CRLF, group/channel metadata, per-channel headers and catch-up inheritance.

### 9. Confirm LG's test harness gap
The LG app build applies `app/test.gradle` only if that file exists; fetching that path returned not found. No root `test.gradle` or dedicated `LiveParserTest` was found in the inspected branch. Existing `catvod:testDebugUnitTest` cancellation tests are not a substitute for parser-model behavior tests. No fragile test was added against Android stub methods.

### 10. Workflow and release gate
Run #99's actual compile log ends in `BUILD FAILED`; APK upload was skipped. The workflow's `paths-ignore: '**/*.md'` means this documentation checkpoint will not trigger another Android build. Keep the gates distinct: Java compile, app unit tests, Android instrumentation, native ELF verification for both ABIs, Runtime APK packaging/install, and final Leanback/Mobile APK artifact verification.

## Implementation decision

- Do not switch LG to JetStream's Media3 source checkout as a speculative fix.
- Do not transplant JetStream's MPV engine or binaries; its API and packaging contract differ from LG.
- Preserve LG's external MPV Runtime module contract and recover/build a compatible bridge plus FFmpeg payload as a matched set.
- Prioritize a source/API provenance map for the missing compile symbols; if unavailable, scope an LG-owned compatibility layer by feature group and test behavior rather than adding empty stubs.
- Add LiveParser fixture coverage only after defining the test seam.
- Keep PR #1 Draft and keep `fongmi` untouched.

## Change classification

This tranche is a source/log/build-architecture audit and a documentation checkpoint. No production source, Gradle dependency, native binary, signing rule, workflow behavior, UI or runtime compatibility rule changed. No APK was produced.
