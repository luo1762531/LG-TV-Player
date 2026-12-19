# Parallel Research — 2026-12-18 Continuation 31

## Scope and safety
- Repository: `luo1762531/LG-TV-Player`
- Working branch: `repair/rtmp-classpath-fix`
- Protected working reference: `fongmi` remains at `629ab68c2343457d1e323a2e786a9f0767a3b0ca` (verified during this round).
- PR #1 remains Draft/open/unmerged. No production Java/Kotlin or dependency changes were made in this round.
- No APK is claimed or released.

## Run #117 snapshot
- Actions run: https://github.com/luo1762531/LG-TV-Player/actions/runs/50273536777
- Run ID: `50273536777`, head SHA `923059d09ac78521a955a9cb8b0777407d61a9e4`.
- Build job ID: `155061626841`; at inspection it had completed setup, BuildSrc tests, Google Maven endpoint check, cancellation tests, JVM report archive, and MPV input diagnosis.
- Media3 compile-classpath diagnosis was still running. TV APK and Mobile APK build steps had not started. Compile diagnostics and APK artifact upload had not run.
- Independent MPV audit job ID `155061627459` completed successfully and uploaded artifact `LG-MPV-AAR-Audit` (ID `17216186909`, ZIP SHA256 `2567ffd54db294f0cdcf6b18b40e5b716eb558bda6f0f6ee92bebc2be251b831`).
- JUnit artifact ID `17216333126`, SHA256 `ce7b95c3e41bd587a38d92334fe0273b1d54c21d145f45191d1745557990f3db`.

## MPV artifact audit evidence
Pinned release asset:
- `Riteshp2001/mpvlibAndroid v1.1.11.2`
- `mpvlib-fongmi-1.1.11.2.aar`
- SHA256 `ce4b63f08d156d4a1628f06d0b9694b9a20eb809d84a9acd3efb56c37b279a44`
- Size approximately 200 MiB.
- Archive integrity and SHA256 passed.
- Contains JNI payloads for `arm64-v8a`, `armeabi-v7a`, `x86`, and `x86_64`; each includes `libc++_shared.so`, `libffmpeg.so`, `libmpv.so`, and `libplayer.so`.
- The audit's ELF check reports 0x4000 PT_LOAD alignment passes for inspected 64-bit native libraries. 32-bit libraries were recorded separately and are not evidence of 16 KiB 64-bit compatibility.
- Its Java package is `is.xyz.mpv`, including `MPVLib`; it does **not** contain `androidx.media3.mpvplayer.MpvPlayer`. Therefore this artifact is a native/JNI and low-level MPV API candidate, not a drop-in Media3 Player adapter.
- MPVLib does expose surface attach/replace/detach, command/property APIs, bitmap subtitle frame access, and PCM capture/read methods. This is useful substrate for an independently implemented adapter, but not proof that LG's full contracts are satisfied.
- Renderer SDK ZIP also passed archive integrity and contains libplacebo and mpv-motion headers/static libraries for ABI-specific builds. This does not itself prove license compatibility or runtime integration.

## CI workflow review
- The workflow resolves the Leanback compile classpath once, then runs duplicate-class validation separately.
- MPV diagnostics explicitly check for missing `lib-mpvplayer-release.aar`, `lib-decoder-ffmpeg-release.aar`, and source entry points.
- Mobile build has `if: always()`; it will still be attempted after TV build failure, provided the job reaches that step.
- The Media3 diagnostic currently runs before both APK builds. It remains a potential bottleneck; the current snapshot showed it still in progress.
- The MPV audit is a separate job triggered by `[mpv-audit]` and completed independently of the build job.

## Ten-track status
1. Run #117 state — checked; in progress.
2. BuildSrc tests — passed.
3. Google Maven endpoint check — passed.
4. Playback/parse cancellation tests — passed.
5. MPV integration inputs — checked; expected bridge/runtime AARs absent in the repository at the inspected ref.
6. Media3 classpath diagnosis — in progress; no conclusion yet.
7. MPV AAR archive/hash/ABI inventory — passed.
8. MPV Java API compatibility — confirmed not a drop-in Media3 Player adapter.
9. ELF 16 KiB alignment — inspected 64-bit payloads passed the workflow's PT_LOAD alignment check; this is not a full device/runtime test.
10. Branch/PR/release safety — fongmi unchanged; PR Draft; no APK produced or released.

## Next gates
1. Wait for Run #117 Media3 diagnosis and then fetch the job logs.
2. If TV compilation starts, capture the exact first compiler errors; verify Mobile runs independently after the TV attempt.
3. Fetch and inspect `LG-TV-Player-Compile-Diagnostics` when uploaded.
4. Map LG's MPV adapter requirements against the actual `MPVLib` methods before writing any adapter.
5. Preserve subtitle transcript, PCM capture, disc navigation, decoder selection, HDR/Dolby Vision, HLS timeline, and ISO preparation behavior. No empty shims or silent feature downgrade.
6. Require a successful Leanback and Mobile build plus artifact inspection before claiming APK availability.
