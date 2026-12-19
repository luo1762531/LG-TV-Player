# Parallel Research — 2026-12-18 Continuation 32

## Ten-track update

1. Run #117 — still running at final poll.
2. BuildSrc unit tests — passed.
3. Google Maven endpoint check — passed.
4. Playback/parse cancellation tests — passed.
5. MPV runtime input diagnostic — completed; expected app-local bridge/FFmpeg AARs and source entry points are absent.
6. Media3 compile-classpath diagnostic — completed successfully; this means the configured public/custom dependencies resolved and duplicate-class check ran, not that all app-private symbols exist.
7. TV APK compilation — started, still running; no conclusion yet.
8. Mobile APK compilation — pending; workflow has `if: always()` and should attempt after TV step.
9. MPV AAR API audit — completed successfully as an audit job.
10. Branch/PR safety — fongmi unchanged at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`; PR #1 remains Draft/open/unmerged.

## New MPV API surface evidence
Fetched and inspected the actual `LG-MPV-AAR-Audit` artifact (artifact ID `17216186909`; artifact ZIP SHA256 `2567ffd54db294f0cdcf6b18b40e5b716eb558bda6f0f6ee92bebc2be251b831`).

The pinned AAR's `javap` output for `is.xyz.mpv.MPVLib` confirms:
- Lifecycle: `create(Context)`, `init()`, `destroy()`.
- Surface lifecycle: `attachSurface`, `replaceSurface`, `detachSurface`, and matching OSD surface methods.
- Commands/properties: `command`, `commandResult`, `commandNode`, `enqueueCommand`, typed get/set property methods, `observeProperty`.
- Events: event observers, event/property flows, command replies, end-file events.
- Subtitles: `getBitmapSubtitleFrame(boolean)`.
- PCM: `supportsAudioPcm()`, `setAudioPcmCapture(boolean)`, `readAudioPcm(ByteBuffer,long[])`.
- Streams: register/unregister/open stream.

This is meaningful evidence that the low-level bridge exposes several primitives LG could adapt. It does not establish a complete Media3 Player implementation: there is no `androidx.media3.mpvplayer.MpvPlayer`, nor proof of LG-specific subtitle transcript/content loaders, decoder mode contract, disc menu, ISO preparation, HLS timeline, AudioClipReader, Dolby Vision policy, or track-selection restoration. A future adapter must implement lifecycle/state/event/threading/surface/track semantics and preserve those features; do not add empty shims.

## Run #117 state at last poll
- Run URL: https://github.com/luo1762531/LG-TV-Player/actions/runs/50273536777
- Run ID: `50273536777`, code SHA: `923059d09ac78521a955a9cb8b0777407d61a9e4`.
- Main build job `155061626841`: Media3 classpath diagnosis completed; `Build Android TV Debug APK` was in progress; Mobile build and compile-diagnostics archive were pending.
- Separate MPV audit job `155061627459`: completed success.
- Artifacts available: JUnit report ID `17216333126`; MPV audit ID `17216186909`. No APK artifact or compile-diagnostics artifact was present at this poll.
- GitHub job-log retrieval returned a 404 BlobNotFound while the TV build job was still running. Retry after job completion; do not infer compiler outcome from the missing log endpoint.

## Next actions
1. Poll Run #117 until TV and Mobile build steps finish.
2. Retrieve compile diagnostic artifact and inspect the first compiler errors for each variant.
3. Build a method-by-method mapping between LG's `MpvPlayerEngine` calls and the actual MPVLib API; keep this as a design artifact before source edits.
4. Verify whether an LGPL/GPL-compatible FFmpeg Media3 decoder and native packaging path exists; audit each component license independently.
5. Do not merge PR #1, modify `fongmi`, or claim an APK until the actual APK artifact is uploaded and inspected.
