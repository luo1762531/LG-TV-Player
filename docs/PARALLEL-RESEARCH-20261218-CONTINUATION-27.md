# LG-TV-Player parallel research — continuation 27 (2026-12-18)

## Ten-track checkpoint

1. **Run #116 fully closed:** workflow run `50271095111` completed with failure. Both TV and Mobile compile steps executed and failed. Mobile was not skipped; the workflow's independent `if: always()` behavior worked. APK upload was skipped because neither build produced an APK.
2. **Artifacts recovered:** `LG-TV-Player-Compile-Diagnostics` artifact #`17216205290` (22,169 bytes, SHA-256 `b71092603fa03ae8591925ccd838e926626b199c49875b4f1bb2f603198e42c4`) contains both `leanback-debug-build.log` and `mobile-debug-build.log`. JUnit report artifact #`17215041868` (21,861 bytes) also exists.
3. **Build environment is not the blocker:** Android setup, resources, Gradle configuration, dependency resolution and Java compilation start successfully. Both variants stop at `compileLeanbackDebugJavaWithJavac` / `compileMobileDebugJavaWithJavac`.
4. **Published Media3 modules are resolving:** the diagnostic log shows `androidx.media3:media3-common`, `media3-exoplayer`, HLS, extractor, UI, danmaku and related modules on `1.11.0-alpha01-fongmi`. Transformer/Muxer are intentionally `1.11.0-alpha01`, with core dependencies selected back to the FongMi version. Therefore this is not simply “no Media3 dependencies on the classpath.”
5. **Actual missing compile API surface:** errors include `DecoderMode`, `DolbyVisionOutputPolicy`, `DiscMenuController`, `DiscMenuState`, `PlayerTransferState.PlaybackSettings`, `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`, `TrackSelectionRestorer`, `HlsPlaybackTimeline`, `IsoDiscPreparation`, `SubtitleTrackInfo`, `AudioClipReader`, `TimeshiftTimeline`, `MatroskaSubtitleFileReader`, Matroska `CueIndex`, and FFmpeg motion-interpolation controller types.
6. **MPV payload still absent:** the workflow confirms `app/libs/lib-mpvplayer-release.aar`, `lib-decoder-ffmpeg-release.aar`, `androidx/media3/mpvplayer/MpvPlayer.java`, `MpvPlayerConfig.java`, and `is/xyz/mpv/MPVLib.java` are missing. The current `PlayerManager`/engine code imports and calls these contracts. Native MPV or a differently shaped adapter is not enough.
7. **NewTV2 audited as a candidate, rejected as a drop-in:** it has a substantial local Media3 AAR set and a polished TV UI, but its README explicitly removes Live TV, the second playback engine, dual subtitles and mobile build support. Its `SubtitleContent` compatibility type returns `UNSUPPORTED`; `DecoderMode`, `SubtitleOffsets`, and `SubtitleSelectionState` are app-side value types. Its app Gradle excludes `lib-decoder-ffmpeg-release.aar` because the Java class and native library JNI signatures do not match and would fail `JNI_OnLoad`. These are precisely the sorts of feature regressions and binary hazards LG must not inherit.
8. **DIY_TvBox shim audited, rejected:** its `FfmpegMotionInterpolationController` explicitly reports `UNSUPPORTED`, has empty listener methods, and no-op release. This is a compile-only compatibility shim, not a working implementation; do not import it into LG.
9. **AVBox research retained as a later ISO reference:** AVBox's public ISO playback chronicle discusses custom ISO navigation, Range reads, cache and connection reuse. It does not provide the missing Media3 API artifacts or MPV bridge, so it is a separate playback research track, not a build fix.
10. **UI direction strengthened:** NewTV2 documents a remote-first layout with shared top navigation, site switcher, category capsules, responsive poster grid, white focus outline, focus restoration and layered Back behavior. These interaction patterns can inform an independent LG design; do not copy its GPL-3.0 source/assets without handling the license. Keep CatTV as visual inspiration and preserve LG's own brand.

## Root-cause conclusion

The current compile classpath contains a public/patched Media3 module family, but the app source expects a wider private FongMi contract plus separate MPV and FFmpeg payloads. The build is therefore blocked by a **source/artifact contract mismatch**, not an Android SDK problem and not merely an absent top-level Media3 dependency.

## Next actions
- Use a single pinned source lineage for Media3, ExoPlayer, MPV adapter, FFmpeg JNI and native assets; record exact source commits, AAR hashes, ABI inventory and licenses.
- Compare every LG API call against the candidate adapter's actual public methods before adopting it.
- Restore only artifacts whose classes, JNI signatures, ABIs and runtime behavior are verified. Add compile-time API inventory checks and playback regression tests.
- Do not copy NewTV2's feature-reduced compat types or DIY_TvBox no-op shims.
- Keep PR #1 Draft/unmerged and protected `fongmi` unchanged. No APK is available from Run #116.
