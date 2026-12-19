# LG-TV-Player parallel research — continuation 30 (2026-12-18)

## Ten-task checkpoint

1. **Run #116 failure analyzed:** both TV and Mobile compile logs contain 300 javac diagnostics with the same distribution. First blockers are missing custom Media3 common/text APIs, HLS/ISO/Transformer extensions, FFmpeg motion interpolation, and MPV adapter contracts. This is a common dependency/API mismatch, not an Android SDK setup problem.
2. **Classpath diagnosis corrected:** the compile classpath already resolves the FongMi Media3 core module family. The remaining missing classes are not supplied by those 17 modules. Adding more copies of standard Media3 common/exoplayer AARs will not restore all private APIs.
3. **CI diagnostic streamlined:** committed `923059d09ac78521a955a9cb8b0777407d61a9e4`; Gradle diagnostic calls reduced from five to two and bounded to 20 minutes.
4. **Run #117 underway:** `50273536777`, head `923059d09ac78521a955a9cb8b0777407d61a9e4`. BuildSrc tests and Maven endpoint checks passed; playback/parse cancellation tests were still running at the latest poll. Both flavors have not reached compile yet.
5. **MPV AAR audit passed:** job `155061627459` succeeded; artifact `17216186909` (`LG-MPV-AAR-Audit`) contains the report and API/ELF inventories.
6. **Pinned binary integrity and ABI coverage:** MPV AAR v1.1.11.2 matched SHA-256 `ce4b63f08d156d4a1628f06d0b9694b9a20eb809d84a9acd3efb56c37b279a44`; renderer SDK ZIP matched `f5d1f104cc9ac839324f7b1cacc96c69350aed93521633fdb8442727c726f091`. Four ABIs are present (arm64-v8a, armeabi-v7a, x86, x86_64). All inspected 64-bit PT_LOAD segments are 16 KB aligned.
7. **MPV AAR is native bridge, not Media3 adapter:** its classes.jar exposes `is.xyz.mpv.MPVLib` (59 class entries) but not `androidx.media3.mpvplayer.MpvPlayer`. It cannot replace the missing `lib-mpvplayer-release.aar` by copying or renaming. A real app-side Media3 `Player` adapter remains necessary.
8. **Useful low-level APIs confirmed:** MPVLib includes native surface attach/detach, commands, property/event observation and PCM capture/read APIs. These could underpin a future adapter, but they do not provide Media3 track groups, timeline, state machine, subtitle contract, lifecycle, or LG-specific ISO/HLS behavior.
9. **Renderer and license review:** renderer SDK has libplacebo headers/static libs and `libmpv-motion.a` for ARM ABIs, plus separate license files. The wrapper repo declares MIT, but its FFmpeg build script uses `--enable-gpl --enable-version3`; a redistribution review must cover FFmpeg and all bundled upstream components separately. No Media3 FFmpeg decoder AAR was proven by this audit.
10. **Repository safety:** `fongmi` remains `629ab68c2343457d1e323a2e786a9f0767a3b0ca`; PR #1 remains Open/Draft/unmerged. Latest documentation commit is `5d735bc4bce4edd3d5d7cf68fe9ca57018a56585`. No APK is confirmed yet.

## Next actions
- Poll Run #117 until the new dependency diagnostic and both builds finish.
- Inspect the audit artifact's complete native/API details and establish a license bill of materials.
- Design an LG-owned MPV-to-Media3 adapter around MPVLib only after mapping every Player contract and lifecycle edge.
- Find/build the correct Media3 FFmpeg extension and match JNI signatures; do not infer that bundled `libffmpeg.so` is the same thing.
- Preserve subtitle translation, PCM capture, time-shift, ISO/BD-J, Dolby Vision, motion interpolation and MPV scripts.
