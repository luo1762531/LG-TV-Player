# LG-TV-Player 并行推进续报 44（2026-12-19）

## 本轮最重要的新结论

本轮重新读取了 LG Run #117 的完整 Actions job logs，并核对 Gradle 实际解析结果：

**LG 的 FongMi Media3 Maven 仓库已经接入并成功解析；这次失败不是“完全找不到 Media3 依赖”。**

LG `settings.gradle` 已指向固定 commit 的 WebHTV 本地 Maven 仓库镜像，`app/build.gradle` 已依赖 Media3 bundle、Transformer/Muxer、Nextlib。Run #117 的依赖诊断显示 `media3-common`、`media3-exoplayer`、HLS、DASH、UI、danmaku 等标准模块均解析成功，版本为 `1.11.0-alpha01-fongmi`。

真正的阻断是：**这些已解析 AAR 中并没有 LG 当前 Java 源码所引用的那批定制类；MPV Java Bridge 也不是这个 Media3 Maven bundle 的一部分。** 所以继续盲目增加同版本 Media3 依赖或换 Maven 镜像，不能解决当前编译错误。

## 十项并行任务

1. **重新核对 LG Gradle repositories**：`settings.gradle` 已有 `third_party/maven` 本地仓库和固定 commit `0eedf2f806dd569c95c82269945bb8ce30a5d495` 的 WebHTV Maven 仓库 URL；Google Maven mirror、Maven Central、Google、flatDir、JitPack 也已配置。无需再盲目重复添加仓库。
2. **重新核对依赖声明**：`app/build.gradle` 已声明 `fileTree(app/libs/*.aar)`、`libs.bundles.media3`、`media3-transformer`、`media3-muxer`、`nextlib-media3ext`、RTMP datasource 等。Version catalog bundle 包含 common/container/database/datasource/decoder/effect/exoplayer/DASH/HLS/RTSP/smoothstreaming/extractor/session/UI/danmaku。
3. **确认 Gradle classpath 解析成功**：Run #117 的 `leanbackDebugCompileClasspath` 日志确实列出 common、container、database、datasource、decoder、effect、exoplayer、DASH、HLS、RTSP、smoothstreaming、extractor、session、UI、danmaku、transformer、muxer 和 RTMP datasource；这些标准依赖已被解析。
4. **读取 AAR class inventory 诊断**：CI 遍历实际缓存的 Media3 AAR 并 grep 预期定制类，但没有输出这些目标类；缓存 AAR 只列出 common、exoplayer、HLS、DASH、RTSP、smoothstreaming 等标准模块。没有 `media3-mpvplayer` artifact，也没有 MPV Bridge 类。
5. **精确归类 common 缺失 API**：编译日志中 `DecoderMode`、`DolbyVisionOutputPolicy`、`DiscMenuController`、`DiscMenuState`、`PlayerTransferState.PlaybackSettings`、`SubtitleContent`、`SubtitleOffsets`、`SubtitleSelectionState`、`TrackSelectionRestorer`、`TimeshiftTimeline`、`VideoTransform` 均无法从当前 Media3 common AAR 解析。
6. **精确归类 Exo/Transformer/FFmpeg 缺失 API**：`HlsPlaybackTimeline`、`IsoDiscPreparation`、`SubtitleTrackInfo`、`DefaultSubtitleContentLoader`、`MatroskaSubtitleFileReader`、`CueIndex`、`AudioClipReader`、`FfmpegMotionInterpolationController` 等在当前依赖 classpath 中不存在；标准 `media3-transformer` 与 `media3-muxer` 成功解析不等于包含私有 `AudioClipReader`。
7. **精确归类 PCM 音频接口**：`AudioPcmSource`、`PlaybackPcmCapture`、`TimedPcmBuffer`、`Pcm16MonoConverter` 全部未解析；`RealtimeAudioTranslation` 与 `AudioSubtitleTranslation` 依赖它们。WebHTV 可见的 `PcmDiagnosticProbe` 只是限量采样 PCM 的诊断工具，最多每 checkpoint/capture 三个 4096-frame 窗口，不保存原始样本；不能替代实时 PCM stream/capture API。
8. **核对 MPV Java Bridge 归属**：WebHTV 仓库确有 `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java`、`MpvPlayerConfig.java`、`is/xyz/mpv/MPVLib.java`，但这些是 WebHTV app 源码，不是已解析 Media3 Maven artifact。其 `MpvPlayer.java` 直接依赖 WebHTV 自己的 PlaybackTrace、PlaybackRoute、PlaybackResourceClassifier、PlaybackSystemConditionMonitor、PlaybackDiskBufferStore、IsoSessionManager、MpvLutShader、MpvConfigStore 等多个 App 类，不能仅复制一个文件。
9. **核对 ISO/BD-J 与 AVBox 替代方向**：WebHTV 有 `MpvDiscMenuPolicy` 和 `DiscMenuDialog`，用于 MPV/libbluray disc navigation；不是 Exo `IsoDiscPreparation` 类的替代。AVBox 有自己的 ISO/Blu-ray 数据源与 extractor 目录、独立播放控制/host API、播放器复用策略；但项目为 AGPL-3.0，且它的架构不是 LG 现有 Media3/MPV bridge 的 drop-in dependency。
10. **复核 CI 与交付状态**：Run #117 的 build logic tests、播放/取消门禁、依赖 classpath 诊断和 MPV native AAR audit 成功；TV 与 Mobile Java 编译失败，APK 上传步骤 skipped。当前 artifact 列表只有 JUnit reports、MPV AAR audit、compile diagnostics，没有 APK。PR #1 仍 Open/Draft；`fongmi` 仍为 `629ab68c2343457d1e323a2e786a9f0767a3b0ca`，没有改主分支。

## 上游构建可复现性研究

WebHTV 提供了一个值得借鉴的构建流程：
- `third_party/media-lock.json` 固定 Media3 fork 仓库、分支、commit、版本与 19 个 patch 的 SHA256。
- `scripts/build_media_deps.sh` 从锁定源码检出 Media3、应用补丁、构建并发布到 `third_party/maven`；普通 App CI 只解析预生成 AAR，不在每次 CI 构建时重新编译 Media3。
- `third_party/mpv-native-lock.json` 固定 MPV Android builder、FFmpeg 9.0.1-fongmi 和 native build inputs。
- WebHTV 的 MPV Java Bridge 仍属于 App source layer；这点解释了为什么只接入 Media3 Maven repo 并不能让 LG 的 `androidx.media3.mpvplayer.MpvPlayer` 自动出现。

注意：WebHTV 为 GPL-3.0 项目；任何代码复制/派生需完成许可证合规评估。这里仅记录架构与构建方法，没有复制其代码。

## 当前诊断结论

把问题分成四个独立层，不再笼统称为“Media3 依赖没加好”：

| 层 | 当前状态 | 需要的工作 |
|---|---|---|
| 标准 Media3 Maven artifacts | 已解析 | 保持版本一致，不重复加仓库 |
| FongMi/Media3 私有扩展 API | 多个类缺失 | 逐个查锁定 Media3 fork 源码/patch；确认是否本来就在该 fork |
| MPV Java/JNI Bridge | Java 类不在依赖中 | 设计独立适配层并解决 WebHTV App 级依赖 |
| PCM/字幕/ISO/Timeshift | 缺少多个契约类型 | 明确 API 归属与行为后逐模块实现、测试 |

## 下一轮十项任务

1. 核对锁定 FongMi Media3 fork 是否确实包含 `DecoderMode`、`SubtitleContent`、`SubtitleOffsets`、`SubtitleSelectionState` 等类型；不能仅凭版本名推断。
2. 从锁定 Media3 fork 的 source JAR/POM/module metadata 验证构建产物与 LG Gradle classpath 使用的 AAR 是否同一组哈希。
3. 将缺失类型拆为标准 Media3 可补齐、FongMi fork 可补齐、WebHTV App 私有、LG 独有四类。
4. 评估把 LG 的 MPV Bridge 移植成 LG 自有包下的最小独立 module，而不是在 `androidx.media3` namespace 伪装上游库。
5. 对 MPV Java Bridge 的 JNI native version、ABI、16KB ELF、MPVLib API 和 native assets 做一致性锁定。
6. 明确 MPV/Exo 双引擎共享接口：播放状态、轨道信息、字幕选择、媒体章节/edition、错误与释放生命周期。
7. 设计 PCM capture 独立契约，验证采样格式、channels、sample rate、PTS/clock、buffer backpressure、取消和释放。
8. 设计字幕 content loader 契约：外置/内嵌/位图字幕、格式支持、时间偏移、live cue、取消/重试；不以 UNSUPPORTED 假实现替代。
9. 将 ISO/BD-J/Timeshift 的 Exo 与 MPV 实现分别建模，验证遥控器导航、菜单状态、章节/播放时间线和恢复行为。
10. 先建立最小 compile-only adapter test module，再单独跑 Leanback/Mobile Java 编译；只有真实 API 契约和两端编译通过才进入 APK 构建与 PR。

## 参考链接

- LG Run #117：`https://github.com/luo1762531/LG-TV-Player/actions/runs/50273536777`
- LG PR #1：`https://github.com/luo1762531/LG-TV-Player/pull/1`
- LG 当前依赖配置：`https://github.com/luo1762531/LG-TV-Player/blob/repair/rtmp-classpath-fix/settings.gradle`
- WebHTV 源码：`https://github.com/webhtv/webhtv`
- WebHTV Media3 lock：`https://github.com/webhtv/webhtv/blob/main/third_party/media-lock.json`
- WebHTV Media3 build script：`https://github.com/webhtv/webhtv/blob/main/scripts/build_media_deps.sh`
- WebHTV MPV Bridge：`https://github.com/webhtv/webhtv/blob/main/app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java`
- AVBox：`https://github.com/XiaochangXu/AVBox`
- AndroidX Media3 本地构建文档：`https://github.com/androidx/media`

