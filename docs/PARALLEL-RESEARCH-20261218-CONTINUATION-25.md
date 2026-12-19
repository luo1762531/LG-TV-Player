# LG-TV-Player parallel research — continuation 25 (2026-12-18)

## Ten-task checkpoint

1. **Run #116 live status:** workflow `50271095111` remains `in_progress`; TV job `155054230287` has completed setup, BuildSrc tests, Google Maven checks, cancellation tests, JUnit archive and MPV-input diagnostics. Step 11, `Diagnose Media3 compile classpath`, is still running; TV APK, Mobile APK, diagnostics archive and APK upload steps have not started. Only the JUnit artifact exists so far.
2. **Stall diagnosis:** step 11 currently performs a full `:app:dependencies` resolution, then four separate `:app:dependencyInsight` Gradle invocations, two additional optional dependencyInsight calls, duplicate-class checking and an AAR scan. Each Gradle invocation uses `--no-daemon`. This is a likely source of excessive CI time and redundant dependency resolution. No log endpoint was available while the job was still active, so this is a workflow-structure diagnosis, not a confirmed root cause.
3. **Future CI optimization:** after Run #116 finishes, consolidate dependency reporting into one Gradle invocation (or a single custom Gradle task), avoid repeating full configuration resolution, and add a bounded timeout to the diagnostic step. Do not commit this during the active run because a push to the same branch can cancel the run under concurrency.
4. **Media3 catalog:** work branch pins Media3 core family to `1.11.0-alpha01-fongmi`, while Transformer and Muxer deliberately use published `1.11.0-alpha01`. Do not flatten this version distinction.
5. **Repository configuration:** `settings.gradle` has Google Maven mirror, Maven Central, a local `third_party/maven` placeholder and a pinned WebHomeTV raw Maven URL. The local Media3 artifact tree is absent in LG. A remote pinned repo is not proof that all FongMi app-private API contracts exist in those artifacts.
6. **Missing class provenance:** global repository searches for exact `DiscMenuController`, `SubtitleContent`, `AudioClipReader`, and `HlsPlaybackTimeline` qualified names returned no matches in LG's tracked source. The current source references these APIs but does not implement them in tracked Java/Kotlin source.
7. **MPV integration boundary:** `runtime/build.gradle` explicitly expects `app/libs/lib-mpvplayer-release.aar` and `app/libs/lib-decoder-ffmpeg-release.aar`; neither is present. `app/libs` contains only `hook-release.aar` and `tvbus-release.aar`. The existing `MpvPlayerEngine` delegates to the missing Media3 MPV Player implementation; native `MPVLib` alone is insufficient.
8. **Mobile build guarantee:** workflow has `if: always()` on Mobile build step, so Mobile is intended to run after TV failure. This cannot be confirmed until Run #116 reaches steps 12–13.
9. **UI/product direction:** keep CatTV's visual quality as inspiration only; retain independent LG branding and UI. Continue prioritizing remote focus behavior, responsive poster rails, hero artwork, loading/error/empty states, source selection and playback continuity.
10. **Release safety:** no APK artifact exists at this checkpoint. Keep PR #1 Draft/unmerged and `fongmi` unchanged.

## Immediate next actions
- Wait for Run #116 to leave the Media3 diagnostic step and inspect the final job result/artifacts.
- If it fails in step 11, optimize CI diagnostics first; do not confuse diagnostic-step failure with Android compiler failure.
- If it reaches TV/Mobile compile, collect both full compiler logs and compare first-occurrence error groups.
- Establish provenance and hashes for every missing private API artifact/source before restoring dependencies.
- Preserve all playback contracts; no empty stubs or silent feature removal.
