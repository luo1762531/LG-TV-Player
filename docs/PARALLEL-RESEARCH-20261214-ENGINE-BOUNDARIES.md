# LG-TV-Player 并行推进记录：播放器引擎边界与下一步实施拆分（2026-12-14）

工作分支：`repair/rtmp-classpath-fix`。本轮只做代码审计和实施边界记录；没有改动生产 Java/Kotlin/C++/Gradle 文件，没有改动 `fongmi`，没有合并 Draft PR，也没有添加空实现。

## 本轮 10 项任务

### 1. 复核 PR 和工作分支
PR #1 仍为 Open + Draft、未合并。PR head 为 `4e8363c6c5ef899c9f6b19817c61f9a9416cd3d9`。工作分支继续作为唯一审计/修复目标，`fongmi` 不动。

### 2. 复核 Run #44 的真实验收结果
Run `49057724763` / job `150901763080`：Checkout、Java 21、Android SDK、BuildSrc tests、MPV input diagnostics、Media3 compile-classpath diagnostics 成功；`Build Android TV Debug APK` 失败；`Upload APK` skipped。Artifact API 返回空列表。当前没有可交付 APK。

### 3. 复核实际 Media3 版本组合
`gradle/libs.versions.toml` 当前使用 AGP 9.5.1、Media3 `1.11.0-alpha01-fongmi`；Transformer/Muxer 使用公开版 `1.11.0-alpha01`。不能将全部 Media3 坐标统一替换为公开版本：这会失去代码正在调用的 fork 扩展接口。也不能把标准 `media3-decoder` 当作 FFmpeg/motion 扩展。

### 4. 检查 Android app 依赖与变体
`app/build.gradle` 定义 `leanback` 与 `mobile` 两个 flavor，ABI splits 为 arm64-v8a 与 armeabi-v7a；当前 workflow 只执行 `:app:assembleLeanbackDebug`。恢复 TV 编译后应补 Mobile 编译和 ABI artifact 验证，但现在先加任务只会重复失败，不能制造成功信号。

### 5. 检查公共 PlayerEngine 接口的私有 API 渗透
`PlayerEngine.java` 直接暴露 `DecoderMode`、`DiscMenuController`、`SubtitleContent`、`SubtitleOffsets`、`SubtitleSelectionState`、`SubtitleTrackInfo` 等 Media3 fork 类型。仅替换一个 import 不够；必须先定义 LG-owned DTO/接口，再逐项迁移调用方和 Exo/MPV 两个实现。

### 6. 检查 PlayerEngineFactory 的 MPV 编译期耦合
`PlayerEngineFactory.java` 直接 import `androidx.media3.mpvplayer.MpvPlayer`，并在 DRM 决策中调用 `MpvPlayer.supportsDrm(...)`；同一工厂直接 new `MpvPlayerEngine`。所以“运行时 MPV 可选”不等于“编译期 MPV 可选”。安全迁移需要 LG-owned capability/provider SPI、独立 MPV adapter 和服务发现/显式注册；Exo-only 构建不应引用 MPV 类型。

### 7. 检查 Exo 真实实现，不把它误判为纯标准 ExoPlayer
`player/exo/ExoPlayerEngine.java` 除标准 ExoPlayer 外，还依赖 `DecoderMode`、`DolbyVisionOutputPolicy`、`FfmpegMotionInterpolationController`、`IsoDiscPreparation`、`IsoNavigationPlayerController`、字幕 transcript controller、`CapturingAudioProcessor` 与 `BufferedPlaybackPcmCapture`。因此 Exo 独立编译的第一步是把这些扩展能力逐项隔离；不能简单删除 import 或返回 null。

### 8. 检查 MPV 真实适配器
`player/mpv/MpvPlayerEngine.java` 直接依赖 `MpvPlayer`、`MpvPlayerConfig`、`MpvDecoderMode`、`MpvEdl` 和 MPV 视频输出/音频直通 API，并且同样实现字幕与 PCM 翻译链。独立 MPV bridge 必须覆盖 Surface 生命周期、播放状态/事件、音视频轨道、字幕 text/bitmap、PCM、DRM 能力声明、脚本与释放流程；普通 MPVLib API 不能直接替代。

### 9. 检查字幕预取和 HLS/Matroska 时间轴契约
`PrefetchedAudioSubtitleTranslation.java` 使用 `HlsPlaybackTimeline`、`MatroskaExtractor.CueIndex`、`AudioClipReader`。这些依赖分别参与 HLS 时间窗口更新、Matroska cue 定位和音频片段读取。不能只添加公开 `media3-transformer` 或 HLS artifact 就假定上述扩展存在；应先定义 LG-owned clip reader / cue index / live-window 接口，再做逐格式适配和测试。

### 10. 明确安全实施顺序与本轮不修改生产代码的原因
建议分阶段实施：
1. 先为播放器定义 LG-owned `PlaybackCapabilities`、`Subtitle* DTO`、`PlaybackPcmCapture`、`TimeshiftWindow` 和 Disc/ISO 能力接口。
2. 把 `PlayerEngine` 的公共 API 从 fork 类型迁移到 LG-owned 类型；保留所有字幕、PCM、时移和章节/菜单语义。
3. 建立 Exo adapter，将公开 Media3 基础 API 与 LG 扩展分开；逐项替代私有扩展。
4. 将 MPV adapter 拆成独立模块，只有 adapter 存在时才注册；MPV native runtime 继续执行 ABI/SONAME/DT_NEEDED/C++ runtime digest 验证。
5. 添加接口契约单测、Exo 播放冒烟测试，再增加 Mobile 和 MPV 测试矩阵。
6. 所有测试真实通过后再从 Draft PR 提交 review；此前不合并。

本轮没有做生产代码改动，是因为现有公共接口把 fork 类型深入传播到 PlayerManager、字幕翻译、时移和 UI 调用方。直接创建同名 stub 或把方法默认返回空值，会把真实播放能力伪装成已实现，风险高于暂时保留编译失败。下一步应按 LG-owned contract 做有测试的分阶段迁移，而不是随机添加 Maven 坐标。
