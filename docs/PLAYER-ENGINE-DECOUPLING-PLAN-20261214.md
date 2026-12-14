# LG Player Engine 解耦实施审计 — 2026-12-14

范围：`repair/rtmp-classpath-fix`；主 PR #1；仅记录本轮已核实的源码事实和可执行迁移顺序。

本文件是工程审计记录，不代表已完成代码迁移或 APK 构建。

## 本轮十项核查

### 1. 公共接口本身仍被私有 Media3 API 污染
`app/src/main/java/com/fongmi/android/tv/player/engine/PlayerEngine.java` 直接暴露：
- `DecoderMode`、`DiscMenuController`
- `SubtitleContent`、`SubtitleOffsets`、`SubtitleSelectionState`
- `SubtitleTrackInfo`、`CueGroup`、Media3 `TrackSelectionOverride`

因此，即使暂时排除 MPV 实现，接口也不能在标准 Media3 上独立编译。第一步应建立 LG 自有数据类型与能力接口；不要在第一轮就重写完整播放器行为。

### 2. ExoPlayer 不是“只依赖标准 Media3”
当前 `ExoPlayerEngine.java` 引用 `DecoderMode`、`DiscMenuController`、`DolbyVisionOutputPolicy`、字幕扩展类型、`FfmpegMotionInterpolationController`、`IsoNavigationPlayerController`、`EndTrimMediaSource`、`PreloadedMediaItemQueue`、`CapturingAudioProcessor` 等扩展。
需要逐项分类为：
- 标准 Media3 可直接替代；
- 可由 LG 自己封装；
- 可以降级/关闭的可选功能；
- 必须重新实现的高级功能。

### 3. MPV 依赖集中在播放器工厂与适配器
`PlayerEngineFactory.java` 直接导入 `androidx.media3.mpvplayer.MpvPlayer`，并通过 `MpvPlayer.supportsDrm()` 判断 DRM 兼容性。应把 DRM 能力查询放进 LG 的 `PlayerEngine`/能力对象，不让工厂认识 MPV 类。

### 4. PlayerManager 存在 MPV 直连点
本轮在 `PlayerManager.java` 发现 MPV 直接引用，包括：
- MPV 脚本执行、脚本状态和脚本重载；
- 视频输出选项及待确认状态；
- 音频直通状态变更；
- 外部音轨判断；
- MPV Runtime 安装检查与引擎类型切换。

不要用一次性删除 imports 的方式处理。应分别抽象为可选能力接口，例如 `ScriptEngine`、`VideoOutputCapabilities`、`AudioOutputCapabilities`，并让 Exo 在不支持时返回明确的“不支持”。

### 5. 字幕是独立迁移域
把字幕内容、选择状态、偏移、实时字幕输出、字幕轨道元数据先改成 LG 自有模型；Media3 的 `Format`、`CueGroup` 和 `TrackSelectionOverride` 仅留在 Exo 适配器边界。保留现有字幕 UI 行为作为回归标准。

### 6. PCM 与实时翻译不能绑定到 MPV
Exo 当前使用 `CapturingAudioProcessor`，MPV 旧适配器使用定制 PCM capture。LG 应定义统一的 PCM 事件/缓冲接口，携带采样率、声道数、时间戳和缓冲生命周期；两种内核分别实现。MPV AAR 的低层 PCM 方法不等于已经实现 LG 的时间戳/线程安全契约。

### 7. ISO/HLS/时移能力要从播放器抽象拆开
ISO 光盘导航、HLS playback timeline 和时移状态不应作为公共播放器核心的强制类型。建立可选导航/时间轴能力；不支持的引擎应明确返回能力缺失，不应阻断普通 HLS/点播播放。

### 8. MPV Runtime 输入仍是硬编码文件契约
`runtime/build.gradle` 在 `module == 'mpv'` 时硬编码读取：
- `app/libs/lib-mpvplayer-release.aar`
- `app/libs/lib-decoder-ffmpeg-release.aar`

并将前者作为输入 AAR、后者作为 FFmpeg AAR 交给 `PrepareRuntimeTask`。已审计的第三方 MPV Native AAR 不是这两份制品的直接替代。应先定义唯一、版本锁定的 Native bundle 输入格式，再写适配任务；不能把来源不同的 FFmpeg/JNI 二进制混装。

### 9. CI 当前不验证完整产品矩阵
当前 Android workflow 主构建命令为 `./gradlew :app:assembleLeanbackDebug`；没有对应的 Mobile APK 验收，也没有在主工作流中构建 MPV Runtime。应按依赖可用性拆成阶段：
1. 标准 Exo 编译；
2. TV APK；
3. Mobile APK；
4. MPV Native/Runtime；
5. ABI 与 APK 安装/启动检查。

### 10. 文档提交不会触发常规构建
workflow 的 `paths-ignore` 会忽略 Markdown；MPV audit 还有独立的提交信息触发条件。因此研究文档提交成功不能被当作代码编译通过。本轮文档提交预期不会触发 Android 构建。

## 建议实施顺序

### 阶段 A：先让公共接口可编译
1. 新建 LG 自有的 `SubtitleSelection`、`SubtitleOffset`、`SubtitleTrackDescriptor` 等模型。
2. 新建 `DecoderCapabilities`、`DiscNavigation`、`PcmCapture` 等可选能力接口。
3. 将 `PlayerEngine` 的方法签名逐步改为 LG 自有类型；一次只迁移一个能力域。
4. 为 Exo 适配器补上标准 Media3 映射与不支持能力的明确实现。
5. 添加 JVM 单元测试，验证能力协商和不支持路径。

### 阶段 B：隔离 MPV
6. 将 MPV 专有实现和引用移动到独立 source set/module；MPV 未安装时主 app 不应加载 MPV 类。
7. 将 `PlayerEngineFactory` 改为通过能力注册/工厂注入创建引擎。
8. 将 `PlayerManager` 的脚本、音频输出、视频输出调用改成可选能力接口。
9. 为 MPV Surface、事件回调、轨道同步和 PCM 线程安全建立适配器测试。

### 阶段 C：Native 与交付
10. 锁定 MPV/FFmpeg/JNI 的同源版本、ABI、NDK、C++ runtime、ELF 依赖与哈希；再接入 Runtime 打包。
11. 分别构建 TV、Mobile、Runtime；每个 APK 都执行 artifact 检查。
12. 真机测试启动、点播、直播、字幕、音轨、遥控器和返回/切换生命周期。

## 本轮变更边界

- 只新增本审计文档。
- 不修改 Java/Kotlin 生产代码、Gradle 依赖、AAR/so 文件。
- 不修改 `fongmi` 分支。
- 不声称 APK 已生成；文档提交不触发被忽略的 Android CI。
