# LG-TV-Player Parallel Research Continuation 16 — FongMi MPV PCM Source Audit

Date: 2026-12-15

Scope: read-only compatibility research on branch `repair/rtmp-classpath-fix`. No player source, Gradle dependency, AAR, native asset, workflow, or default-branch file was changed in this research pass.

## 1. Corrected source provenance

The audited release asset is `mpvlib-fongmi-1.1.11.2.aar`, SHA-256:

```
ce4b63f08d156d4a1628f06d0b9694b9a20eb809d84a9acd3efb56c37b279a44
```

The v1.1.11.2 release notes explicitly map the FongMi AAR to source commit:

```
70e5f5cf85b4e192d6ba3e0ce32fb84537be8e33
```

The ordinary `library` variant maps to a different commit (`2501848ab8581724d886118a79e4ae7a4b4666fd`). Earlier PCM source comparison against that ordinary variant was therefore not valid for the FongMi AAR. This report uses the FongMi source commit.

Sources:
- https://github.com/Riteshp2001/mpvlibAndroid/releases/tag/v1.1.11.2
- https://github.com/Riteshp2001/mpvlibAndroid/tree/70e5f5cf85b4e192d6ba3e0ce32fb84537be8e33
- https://github.com/Riteshp2001/mpvlibAndroid/blob/70e5f5cf85b4e192d6ba3e0ce32fb84537be8e33/app/src/main/java/is/xyz/mpv/MPVLib.kt

## 2. PCM capture is implemented in the matching source

The FongMi variant source contains these Kotlin JNI declarations in `MPVLib.kt`:

- `supportsAudioPcm(): Boolean`
- `setAudioPcmCapture(enabled: Boolean): Int`
- `readAudioPcm(buffer: ByteBuffer, frame: LongArray): Int`

The implementation is not merely a Java wrapper stub. `app/src/main/jni/audio_pcm.cpp`:
- dynamically resolves `mpv_set_audio_pcm_callback` with `dlsym(RTLD_DEFAULT, ...)`;
- reports support only when that symbol is present;
- enables/disables the callback against the current mpv context;
- copies callback frames into a bounded native queue;
- reads into a caller-provided direct `ByteBuffer`;
- returns frame metadata in an eight-element `LongArray`.

Source:
- https://github.com/Riteshp2001/mpvlibAndroid/blob/70e5f5cf85b4e192d6ba3e0ce32fb84537be8e33/app/src/main/jni/audio_pcm.cpp

## 3. Native PCM queue contract

The matching `audio_pcm_queue.h` implementation confirms:
- 32 fixed queue slots;
- each slot is capped at 64 KiB;
- a try-lock is used in the audio callback; lock contention drops frames rather than blocking the callback;
- queue generation changes invalidate stale queued frames;
- packed and planar PCM are both supported when the plane count is valid;
- accepted sample formats are U8, S16, S32, F32, S64, and F64;
- metadata contains start time (us), end time (us), sample rate, channel count, format enum, plane count, sample count, and generation;
- timestamps for split chunks are interpolated from the source frame interval.

Source:
- https://github.com/Riteshp2001/mpvlibAndroid/blob/70e5f5cf85b4e192d6ba3e0ce32fb84537be8e33/app/src/main/jni/audio_pcm_queue.h

The native queue is bounded and can drop frames. Any adapter must surface overflow/discontinuity rather than silently treating the stream as continuous.

## 4. Mapping to LG's existing audio-translation contract

LG's `AudioSubtitleTranslation` expects an `AudioPcmSource` that can:
- start/stop capture using a token;
- expose a stream and queue;
- distinguish stream generations;
- report overflow;
- preserve media timestamps.

LG's `RealtimeAudioTranslation` consumes timestamped chunks, converts them to the service's PCM16 mono frame format, and checks continuity within a 2 ms clock tolerance.

This is a promising lower-level match, but the FongMi MPV JNI API is not itself an implementation of LG's Media3 `AudioPcmSource` / `PlaybackPcmCapture` / `TimedPcmBuffer` classes. A dedicated adapter still has to own direct-buffer allocation/reuse, metadata decoding, planar-to-interleaved conversion, token/generation transitions, overflow signaling, and capture shutdown ordering.

Relevant LG sources:
- https://github.com/luo1762531/LG-TV-Player/blob/repair/rtmp-classpath-fix/app/src/main/java/com/fongmi/android/tv/player/audio/AudioSubtitleTranslation.java
- https://github.com/luo1762531/LG-TV-Player/blob/repair/rtmp-classpath-fix/app/src/main/java/com/fongmi/android/tv/player/audio/RealtimeAudioTranslation.java

## 5. What this AAR does not solve

The audited AAR contains the MPV JNI wrapper and native MPV stack, but the audit did not find `androidx.media3.mpvplayer.MpvPlayer`. LG's `PlayerEngineFactory` directly imports that class and calls its DRM capability method. LG also relies on custom Media3 APIs used by both Exo and MPV engines, including decoder mode, subtitle content/offset/selection state, disc menu, PCM capture, ISO navigation/preparation, and subtitle track metadata.

Therefore:
- MPVLib AAR is a plausible native/JNI input candidate, not a drop-in Media3 Player implementation.
- PCM JNI can be adapted without claiming that the Media3 PCM API has been restored.
- Exo's custom Media3 API gap remains independently blocking.
- The two Runtime AAR inputs expected by LG are not satisfied merely by adding this one MPV AAR.

## 6. Licensing boundary

The mpvlibAndroid repository's wrapper source has an MIT LICENSE and the release notes identify the FongMi source commit. This does not establish that every bundled native dependency or every separately supplied renderer SDK component is MIT-licensed. Before redistribution, record the licenses/notices for mpv, FFmpeg, libplacebo, libass, libbluray, and other bundled components independently.

## 7. Ten next actions

1. Build a small JVM/native contract test for the eight PCM metadata fields.
2. Verify the exact PCM enum numeric values against the pinned FongMi mpv headers.
3. Test packed and planar channel layouts, including mono/stereo and multichannel.
4. Test direct ByteBuffer capacity behavior for a frame larger than 64 KiB.
5. Test queue overflow and generation reset while playback changes media.
6. Design token-to-generation mapping for LG's AudioPcmSource lifecycle.
7. Confirm native callback disable and MPV destroy ordering under concurrent reads.
8. Determine whether the current LG Media3 source fork for PCM classes can be recovered from any public source; do not invent replacement API types.
9. Separately map every Exo-only custom Media3 class to its exact source module/patch.
10. Only after these contracts are testable, implement the adapter on a repair branch and run a full APK build.

## 8. Current repository safety state

- Target branch remains `repair/rtmp-classpath-fix`.
- Default branch `fongmi` is not modified.
- PR #1 remains Draft and unmerged.
- No app source, dependencies, AARs, or native assets were modified by this audit.
- No successful APK build is claimed.
