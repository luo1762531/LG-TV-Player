# LG-TV-Player 并行推进记录（2026-12-14：上游接口追踪）

本轮目标：核实当前编译阻塞、追踪 FongMi 私有 Media3/MPV API 来源、判断是否存在可安全恢复的公开源码或 AAR。只做证据核查，不以空类、伪接口或关闭功能来换取表面编译通过。

## 十项并行任务结果

1. **分支与 PR 状态**：`repair/rtmp-classpath-fix` 当前 HEAD 为 `749133648e9252223d832f96fe3417296a21fad5`；相对 `fongmi` ahead 237、behind 0。PR #1 仍为 Open / Draft，未合并。保护分支 `fongmi` 未修改。
2. **CI 状态**：最新可见 Actions Run #113（run id `49301536405`）失败；它构建的 head SHA `8c4764e7...` 不是当前分支 HEAD。构建 job 的步骤显示 Java/SDK、BuildSrc 测试、取消/解析测试、MPV 输入诊断和 Media3 classpath 诊断通过；Leanback APK 构建失败，APK 上传跳过。
3. **真实编译错误数量**：重新下载并解析 Run #113 的 Build Android TV APK job 日志，确认 javac 有 **300 条 error 行，涉及 13 个 Java 文件**。错误最多的是 `PlayerManager.java`（96）、`PlayerEngine.java`（48）、`AudioSubtitleTranslation.java`（33）、`PrefetchedAudioSubtitleTranslation.java`（30）、`RealtimeAudioTranslation.java`（27）。
4. **缺失符号清单**：日志去重得到 28 个主要符号：`DecoderMode`、`DolbyVisionOutputPolicy`、`DiscMenuController`、`DiscMenuState`、`PlaybackSettings`、`SubtitleContent`、`SubtitleOffsets`、`SubtitleSelectionState`、`TrackSelectionRestorer`、`HlsPlaybackTimeline`、`SubtitleTrackInfo`、`AudioClipReader`、`TimeshiftTimeline`、`MatroskaSubtitleFileReader`、`CueIndex`、`LiveOutput`、`FfmpegMotionInterpolationController`、`VideoTransform`、`TrackSelectionUtil`、`VideoOutputOption`、`AudioPassthroughChange`、`AudioPcmSource`、`PlaybackPcmCapture`、`TimedPcmBuffer`、`Pcm16MonoConverter`、`MpvPlayer`、`DefaultSubtitleContentLoader`、`MpvSubtitleContentLoader`。
5. **追溯 FongMi 应用提交**：检查 FongMi/TV 的 `ef631d5933bf47637ebfdd3a9f0063547fbfdfb4`。提交说明明确写明该次直播字幕输出迁移需要 Media3 API commit `ebcf908066be52083d3fc302c04773bded66f232`；代码将字幕信息切换到 `SubtitleTrackInfo` / `LiveOutput`，并使用 `MpvPlayer`、`FfmpegMotionInterpolationController` 等接口。检查 `55d0083...` 和 `681794f...` 也能看到轨道恢复、字幕内容、PCM/字幕路径的迁移痕迹。
6. **上游依赖装配方式**：FongMi/TV 的 `app/build.gradle` 使用 `implementation fileTree(dir: "libs", include: ["*.aar"])`。公开的 `app/libs` 目录只列出 `hook-release.aar` 和 `tvbus-release.aar`；并没有公开列出 Media3/MPV 相关 AAR。不能把上游应用源码引用这些 API，误读成这些 API 已经包含在公开 Maven Media3 中。
7. **MPV 运行时边界**：上游 `runtime/build.gradle` 对 `mpv` 模块指定 `app/libs/lib-mpvplayer-release.aar`，并把 `app/libs/lib-decoder-ffmpeg-release.aar` 作为 FFmpeg AAR 输入。这是独立的 Runtime APK 组装路径，不等于普通 app 依赖。LG 当前缺失这些输入时，不能用另一个 JNI AAR 冒充 `androidx.media3.mpvplayer.MpvPlayer`。
8. **公开 Media3 源码候选复核**：检查了公开 `FongMi/media` 的 release 树（8,613 个路径）和 WebHTV 锁定的 Media3 源树（8,955 个路径）；没有发现以这些私有 API 名称命名的源文件。针对 `ebcf908...` 的公开仓库提交定位仍未成功。因此目前只能确认 FongMi 应用依赖这些 API，不能确认该 commit 的可公开源码位置或许可证。
9. **WebHTV 构建锁的适用范围**：WebHTV 的 `media-lock.json` 锁定的是 Media3 `1.11.0-alpha01-fongmi` 的可复现分支和 19 个补丁，覆盖 AVS3/AV3A、ISO/HLS、安全性和字幕等模块；它不是上游 FongMi 应用私有 API 的完整源码包。不能仅因版本号相同，就认定它能补齐 `DiscMenuController`、MPV bridge、PCM capture 等缺失接口。
10. **是否修改生产代码**：本轮没有修改 Java/Kotlin、Gradle、Workflow、Native 或二进制依赖；也没有重新触发构建。原因是尚未找到可核验的 API 源码/二进制及许可链。避免空壳类、删掉功能调用或替换成不兼容 MPV AAR。

## 当前结论

- 目前的首要阻塞不是单纯的 Maven 解析失败，而是 **LG app 源码与其所需的 FongMi 私有 Media3/MPV 接口及构建输入不匹配**。
- 公开 FongMi 应用源码能证明 API 的调用契约和迁移历史；公开 Media3 候选源树却没有给出这些私有接口的完整可复用来源。
- 不能把 WebHTV 的公开 Media3 AAR、NextLib AAR 或其他 MPV JNI 包直接拼装成 LG 的替代依赖。
- 下一轮优先对比 FongMi/TV 的应用源码提交与 LG 当前源码差异，按接口列出方法签名、行为责任、所有调用点和许可状态；先选可由 LG 自主实现的应用层契约（例如轨道恢复/字幕元数据）做设计与测试，再评估独立 MPV Runtime。涉及 Media3 fork 私有实现的功能，在来源未解决前保持明确阻塞。

## 验证入口

- LG 分支：`https://github.com/luo1762531/LG-TV-Player/tree/repair/rtmp-classpath-fix`
- PR #1：`https://github.com/luo1762531/LG-TV-Player/pull/1`
- Actions：`https://github.com/luo1762531/LG-TV-Player/actions`
- 上游 FongMi 应用提交：`https://github.com/FongMi/TV/commit/ef631d5933bf47637ebfdd3a9f0063547fbfdfb4`
- 上游 app 构建文件：`https://github.com/FongMi/TV/blob/fongmi/app/build.gradle`
- 上游 Runtime 构建文件：`https://github.com/FongMi/TV/blob/fongmi/runtime/build.gradle`
- WebHTV Media3 锁文件：`https://github.com/webhtv/webhtv/blob/main/third_party/media-lock.json`

**本轮状态：研究与核查有进展；生产代码未改；CI 未新增；APK 未生成或验证；PR 未合并；`fongmi` 分支未动。**
