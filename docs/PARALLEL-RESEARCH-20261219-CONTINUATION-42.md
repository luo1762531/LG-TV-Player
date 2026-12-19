# LG-TV-Player 并行推进续报 42（2026-12-19）

## 本轮边界

- 目标仓库：`luo1762531/LG-TV-Player`
- 工作分支：`repair/rtmp-classpath-fix`
- 主分支 `fongmi` 保持不动。
- 本轮完成 10 项审计与接口比对；没有找到可安全直接合入的完整 MPV 适配补丁，因此没有修改生产代码、Gradle 依赖或工作流，也没有声称构建成功。

## 十项并行推进结果

1. **刷新 LG Actions**：最新仍可见 Run #117，ID `50273536777`，commit `923059d09ac78521a955a9cb8b0777407d61a9e4`，2026-12-18 10:11 UTC。TV APK job 失败；MPV AAR audit job 成功。其后没有更新的 Actions run。
2. **核对工作分支**：当前 `repair/rtmp-classpath-fix` HEAD 为上一轮报告提交 `b465c3ba7f79d4ce88cd4f4dad7e4b4f437e8d5a`；`fongmi` 仍为 `629ab68c2343457d1e323a2e786a9f0767a3b0ca`。没有碰主分支。
3. **刷新上游 WebHTV 状态**：`Silent1566/webhtv` main HEAD `3f469e2fe51716c2068a13b9d48f61de34a89e0d`，仓库最近推送时间为 2026-12-18 18:20 UTC；许可证为 GPL-3.0。上游有近期 MPV 播放器与字幕更新。
4. **检查 MPV Bridge 源码**：读取 `androidx.media3.mpvplayer.MpvPlayer`、`MpvPlayerConfig`、`is.xyz.mpv.MPVLib` 与 `MpvPlayerEngine`。它确实提供 MPV Java/JNI 播放基础设施，但不是 LG 当前 API 的同签名实现。
5. **比对 LG MPV API 调用**：LG 的 `MpvPlayerEngine`、`MpvUtil`、`MpvScriptSession` 调用集合包括 `getPlaybackPcmCapture`、`setSubtitleContentLoader`、`getSubtitleSelectionState`、`getSubtitleTrackInfo`、`setDiscDataSourceFactory`、`setStartupScripts`、`runScriptBinding`、`setAudioOutputListener`、`setDolbyVisionOutputPolicy` 等。对上游 `MpvPlayer.java` 做逐名称检索，这些 LG 专用方法没有找到同名实现；不能按文件替换。
6. **检查上游 Bridge 耦合**：上游 MPV Bridge 源码直接依赖大量 WebHTV 自己的类，例如 PlaybackTrace、PlaybackResourceClassifier、PlaybackSystemConditionMonitor、PlaybackDiskBufferStore、IsoSessionManager、MpvLutShader、MpvNetworkRecoveryPolicy、MpvSubtitleStylePolicy 等。这些类在 LG 当前分支树中未找到同名实现。整体移植会变成一个较大的依赖迁移，不是单文件复制。
7. **检查上游 Media3 本地仓库**：它提供 `third_party/maven/androidx/media3` 下的 17 个 Media3 模块，版本为 `1.11.0-alpha01-fongmi`，包括 common、exoplayer、hls、ui、danmaku 等 AAR、sources JAR、POM 与 module 元数据。这个本地 Maven 仓库是有价值的可审计候选，但当前尚未验证其 AAR 内部类签名与 LG 所需全部扩展 API 完全匹配。
8. **重新确认许可证边界**：WebHTV 仓库为 GPL-3.0。它可以作为技术参考；如果直接复制或派生其代码，需要先完成 GPL-3.0 兼容性与分发义务评估。当前不直接拷贝代码。
9. **重新解析 Run #117 Java 编译日志**：失败集中在 PlayerManager、PlayerEngine、MpvPlayerEngine、MpvUtil、SubtitleFileContent、AudioSubtitleTranslation、RealtimeAudioTranslation、PrefetchedAudioSubtitleTranslation、TimeshiftPlayback、ExoCommand 等文件；缺失类别包括 Media3 扩展类、MPV Java bridge、ISO/Timeshift API、字幕信息 API、PCM 捕获和音频缓冲类型。MPV native AAR audit 成功不代表这些 Java 类存在。
10. **确定集成路线**：不将上游整个应用合并进 LG。建议先做依赖模块清单与版本锁定，再从 MPV Bridge 中剥离最小独立适配层；Media3 扩展模块按源代码/API 契约单独验证；PCM 与字幕处理作为单独子系统；ISO/BD-J/Timeshift 保留完整能力并单独验收。GPL-3.0 源码只作架构参考，除非另行确认合规许可。

## 关键技术结论

- 当前构建失败不是单纯缺少 `media3-common` 坐标。日志明确显示 `androidx.media3.mpvplayer`、`androidx.media3.exoplayer.iso`、`androidx.media3.decoder.ffmpeg`、`SubtitleTrackInfo`、`BufferedPlaybackPcmCapture` 等类不可解析。
- 上游 WebHTV 的 MPV bridge 有可用的架构和实现线索，但接口和项目内部耦合与 LG 不同，不能直接替换。
- 上游仓库有完整的本地 Media3 Maven artifacts；下一步需要取得并核对 AAR/classes.jar 的类清单与方法签名，尤其是 common、exoplayer、hls、ui、danmaku、ISO 和字幕 API。
- 当前 MPV native AAR 的 ABI/16KB 检查仍是独立审计通过；Java Bridge 和定制 Media3 API 尚未接入 LG。
- 本轮没有 APK artifact；不能称 APK 已生成。

## 下一轮十项任务

1. 取得上游 `media3-common` AAR/classes.jar 与 sources JAR，核验 `DiscMenuController`、`SubtitleContent`、`SubtitleOffsets`、`DecoderMode`、`BufferedPlaybackPcmCapture` 等类。
2. 核验 `media3-exoplayer`、`media3-exoplayer-hls` 的 `SubtitleTrackInfo`、`HlsPlaybackTimeline`、`IsoDiscPreparation` 等类。
3. 核验 `media3-decoder`/FFmpeg 扩展的 `FfmpegMotionInterpolationController` 等 API。
4. 核验 `media3-ui` 的 PlayerView 自定义方法与 LG 调用点。
5. 核验 MPV Bridge 的 JNI/MPVLib 方法签名及 native assets 版本锁定。
6. 设计最小 MPV adapter 接口，逐项映射 LG 的调用，不移植 WebHTV UI、缓存、同步等无关模块。
7. 将 PCM capture 接口单独建模，验证缓冲时钟、采样格式、通道、线程和释放生命周期。
8. 将字幕内容加载、轨道信息、字幕选择状态、双字幕/OCR/翻译做接口契约测试。
9. 审计 ISO/BD-J/Timeshift 的来源与实现覆盖，不能用简单菜单弹窗冒充完整光盘菜单。
10. 在修复分支完成第一组独立、可测试适配实现后，运行 TV/Mobile 两套构建并核对 APK artifact；通过前不合并 PR、不改主分支。

## 证据链接

- LG Run #117：`https://github.com/luo1762531/LG-TV-Player/actions/runs/50273536777`
- LG PR #1：`https://github.com/luo1762531/LG-TV-Player/pull/1`
- 上游 WebHTV：`https://github.com/Silent1566/webhtv`
- 上游 MPV Bridge：`https://github.com/Silent1566/webhtv/blob/main/app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java`
- 上游 Media3 本地仓库：`https://github.com/Silent1566/webhtv/tree/main/third_party/maven/androidx/media3`
