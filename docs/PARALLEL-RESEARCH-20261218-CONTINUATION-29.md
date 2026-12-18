# LG-TV-Player parallel research — continuation 29 (2026-12-18)

## Ten-track checkpoint

1. **Run #116 compiler diagnosis:** both TV and Mobile builds failed at javac with the same 300 diagnostics in each log. This is a shared source/artifact contract issue, not a flavor-specific failure. The compile classpath already resolves 17 FongMi Media3 modules; the missing surface is beyond those modules.
2. **CI diagnostics optimized:** commit `923059d09ac78521a955a9cb8b0777407d61a9e4` reduces the Media3 classpath diagnostic from five Gradle invocations to two and sets a 20-minute timeout. The existing class inventory and duplicate-class check remain.
3. **Run #117 standard build:** run `50273536777` is in progress. BuildSrc tests and Google Maven endpoint checks passed; cancellation gate unit tests were running at the last poll.
4. **MPV audit job passed:** job `155061627459` completed successfully and uploaded artifact `17216186909` (`LG-MPV-AAR-Audit`, 8,677 bytes). The 200 MB MPV AAR and 14 MB renderer SDK ZIP passed pinned SHA-256 checks.
5. **Native ABI inventory passed:** AAR contains `libmpv.so`, `libffmpeg.so`, `libplayer.so`, and `libc++_shared.so` for arm64-v8a, armeabi-v7a, x86 and x86_64. Archive integrity checks passed.
6. **64-bit page alignment passed:** all inspected 64-bit ELF PT_LOAD segments report 0x4000 alignment. 32-bit libraries report 0x1000; the workflow records these as informational and only gates 64-bit 16 KB alignment.
7. **Critical MPV API finding:** the AAR contains the native `is.xyz.mpv.MPVLib` Kotlin/JNI bridge and 59 JVM class entries, but does **not** contain `androidx.media3.mpvplayer.MpvPlayer`. It is therefore not the missing `lib-mpvplayer-release.aar` adapter and cannot make LG compile when simply copied or renamed. LG would need a real Media3 Player adapter that implements the expected engine contracts.
8. **Useful PCM capability:** the inspected MPVLib binary exposes `supportsAudioPcm()`, `setAudioPcmCapture(boolean)`, and `readAudioPcm(ByteBuffer, long[])`, plus Surface attach/detach, commands, property observation and event flows. This is a useful low-level building block for an independently implemented adapter, but does not itself implement Media3 `Player`, tracks, timeline, lifecycle or subtitle contracts.
9. **Renderer SDK lead and licensing caution:** the renderer SDK ZIP includes libplacebo headers/static libraries and `libmpv-motion.a` for arm64 and armeabi-v7a, plus `LICENSE` and `LICENSE.mpv-motion`. The upstream repository declares MIT, but its FFmpeg build script enables `--enable-gpl --enable-version3`; the complete bundled dependency license/notice obligations must be reviewed individually before redistribution. The audit did not establish an Android Media3 FFmpeg decoder adapter.
10. **Repository protection:** all edits remain on `repair/rtmp-classpath-fix`; `fongmi` remains at `629ab68c2343457d1e323a2e786a9f0767a3b0ca`; PR #1 remains Draft/unmerged. No APK has yet been produced.

## Immediate next actions
- Poll Run #117 until the new two-invocation dependency diagnostic and both APK builds finish.
- Map the low-level MPVLib API to LG's required Media3 adapter methods and lifecycle, then estimate the adapter implementation/test scope.
- Review licenses for bundled FFmpeg/mpv/libplacebo and every redistributed binary component; MIT at the wrapper-repository level does not override third-party licenses.
- Find or build the separate Media3 FFmpeg decoder extension and verify JNI compatibility before any integration.
- Keep all player features intact; no empty stubs, no disabling subtitle/PCM/ISO/time-shift functionality.
