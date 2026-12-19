# LG-TV-Player parallel research — continuation 26 (2026-12-18)

## Ten-track update

1. **CI Run #116:** the Media3 classpath diagnostic has now completed. TV APK compilation ran and failed. Mobile APK compilation is currently running under the independent `if: always()` step. Compile diagnostics and APK upload have not completed yet. Current run: https://github.com/luo1762531/LG-TV-Player/actions/runs/50271095111
2. **Build evidence:** JUnit report artifact exists (21,861 bytes; SHA-256 `9840fcbc62906ef4c3a5cbd7cb09ac7662ffa7d3500db57faf6cc180bf5c852b`). No APK artifact exists at this checkpoint.
3. **CI log access:** the GitHub job-log download endpoint currently returns a transient BlobNotFound/404 while the job is still active. Do not infer compiler diagnostics without the archived build log.
4. **New upstream candidate:** WebHomeTV repository `webhtv/webhtv` is GPL-3.0 and has a reproducible Media3 dependency workflow. Its current main commit is `0eedf2f806dd569c95c82269945bb8ce30a5d495`; it commits a complete local Maven tree for Media3 `1.11.0-alpha01-fongmi` including 17 AAR modules, POM/module metadata and checksums.
5. **Pinned source provenance:** WebHomeTV `third_party/media-lock.json` pins Media3 source repository `fish2018/webhtv`, branch `media/release-1.11.0-alpha01-fongmi`, commit `e3e922d5c01bc0b564849940fe589daf37360d15`. It also records patch hashes and per-artifact SHA-256 overrides. This is a much stronger reproducibility lead than the LG repo's currently empty local Maven directory.
6. **Important compatibility warning:** searching WebHomeTV's tracked source and pinned Media3 tree did not find LG-specific classes such as `DiscMenuController`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `SubtitleTrackInfo`, `AudioClipReader`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `BufferedPlaybackPcmCapture`, or `DolbyVisionOutputPolicy`. Therefore the 17 AARs are not proven drop-in replacements for every LG dependency.
7. **MPV adapter warning:** WebHomeTV tracks a large `androidx.media3.mpvplayer.MpvPlayer.java` source file (6,345 lines) and a separate `MpvPlayerEngine`, but LG's current engine calls a broader/different API surface (subtitle-content selection/retry, PCM capture, decoder mode, Dolby Vision policy, ISO datasource, motion interpolation, OSD/secondary subtitles, etc.). A simple AAR copy or class-name shim is not acceptable. Need method-by-method API mapping and behavioral tests before adapting.
8. **MPV native layer:** WebHomeTV's repo has MPV JNI source/build scripts and pinned dependency locks; its source tree is useful to study native packaging, ABI, and reproducible build process. It is not automatically a compatible replacement for LG's expected `lib-mpvplayer-release.aar` and `lib-decoder-ffmpeg-release.aar`.
9. **UI reference:** JetStream official TV sample provides documented focus outline, carousel, 2:3 content cards, TvLazyRow and ImmersiveList patterns. XtreamlyTV demonstrates a more recent remote-first IPTV navigation with category-scoped search, guide-first Live TV, large-catalog rails and exact focus restoration. Use patterns as inspiration; retain LG identity. Sources: Android JetStream design docs and sample repository; XtreamlyTV repository.
10. **Release gate:** keep PR #1 Draft/unmerged and protected `fongmi` unchanged. No APK can be called ready until the TV/Mobile job and artifact contents are verified.

## Next actions
- Poll Run #116 until Mobile build and compile-log archive finish; inspect exact first compiler error groups for both flavors.
- Audit WebHomeTV's Media3 fork and MPV source contracts against LG source at method and type level.
- If compatible Media3 artifacts are selected, vendor only a pinned, license-reviewed set with full Maven metadata and checksum validation; do not bulk-copy the entire upstream tree without need.
- Treat GPL-3.0 obligations carefully before reusing WebHomeTV code or binary artifacts. Prefer independent implementation where licensing/compatibility is uncertain.
- Keep playback feature preservation as a release criterion; no stubs, no disabled features, no guessed binaries.
