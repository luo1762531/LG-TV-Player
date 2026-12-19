# LG-TV-Player 十项并行推进记录 — 2026-12-17（第 19 轮）

仓库：`luo1762531/LG-TV-Player`
工作分支：`repair/rtmp-classpath-fix`
本轮核查 HEAD：`b13278a4fe1643587beb11ded38fcb3da9e67b43`
保护分支：`fongmi`，核查 SHA `629ab68c2343457d1e323a2e786a9f0767a3b0ca`，未写入。
PR #1：Open / Draft / 未合并；head 为 repair 分支；base 为 `repair/media3-baseline`。

## 十项核查结论

### 1. 分支和记录一致性
本轮重新读取 Git refs：repair 分支已从旧记录中的 `3539301d...` 前进到 `b13278a4...`；`fongmi` 仍为 `629ab68c...`。上一轮记录中的“当前 HEAD”是提交前的旧值，不能继续沿用。本报告以本轮实时读取值为准。

### 2. 当前提交 CI
对 `b13278a4...` 分别查询 push 和 pull_request 事件，均无 workflow runs。没有当前 HEAD 的 APK 构建成功证据。

### 3. PR #1 构建门槛
PR 描述记录 Run #44 在 `:app:assembleLeanbackDebug` 编译阶段失败，APK 上传跳过；诊断任务通过不能代替 APK 成功。PR 继续保持 Draft，不合并。

### 4. PlayerEngine 接口是主要编译边界
完整读取 `PlayerEngine.java`，接口直接暴露多组 Media3 类型：`DecoderMode`、`DiscMenuController`、`TrackSelectionOverride`、`SubtitleSelectionState`、`SubtitleContent`、`SubtitleOffsets`、`SubtitleTrackInfo`、`CueGroup`、`Format`、`MediaItem`、`Player`、`PlaybackException` 等。它不是只补一个缺失 import 就能解决的问题。

### 5. Exo 引擎深度依赖私有扩展
`ExoPlayerEngine` 构造和行为依赖 `IsoNavigationPlayerController`、`IsoDiscPreparation`、`LibassSubtitleController`、`SubtitleTranscriptSession`、`FfmpegMotionInterpolationController`、`BufferedPlaybackPcmCapture`、`CapturingAudioProcessor`、预加载队列等扩展。应按可独立替代的功能组拆分，不能用空实现代替。

### 6. MPV 引擎是另一条完整运行时链
`MpvPlayerEngine` 直接依赖 `MpvPlayer`、`MpvDecoderMode`、`MpvEdl`、`MpvPlayerConfig` 和 MPV PCM 捕获接口。仅添加 Media3 Maven common/exoplayer 依赖不会提供这些包。MPV bridge、JNI、ABI native payload、Runtime 加载配置应作为独立工作流处理。

### 7. 引擎工厂已有回退/路由逻辑
`PlayerEngineFactory` 按设置和 `MpvPlayerEngine.isAvailable()` 决定 MPV/EXO；对 CMG、SMB、以及 MPV 不支持的 DRM 会强制走 Exo。修改引擎接口时必须保留这套路由语义，不能把 MPV 不可用直接变成播放失败，也不能复制第二套 resolver。

### 8. UI 现状已精确定位
Leanback `activity_home.xml` 当前是纵向 LinearLayout：顶部 Logo、标题、时钟，下方一个 `ProgressLayout` 包裹 `VerticalGridView`。这解释了首页为什么仍偏传统列表。后续 UI 改造应单独增加 LG 的导航/内容区层级和遥控器焦点状态，不应先动播放引擎；也不直接复制 JetStream/CatTV 的布局或资源。

### 9. 构建变体和依赖范围
`app/build.gradle` 同时定义 leanback/mobile flavors，依赖本地 `app/libs/*.aar`、Media3 bundle、Transformer/Muxer、NextLib 扩展及 RTMP。当前仓库树中 `app/libs` 仅见 `hook-release.aar` 和 `tvbus-release.aar`，没有此前缺失清单中的 MPV/FFmpeg/Media3 私有 AAR。版本目录固定 `1.11.0-alpha01-fongmi`。不应再把“加一个标准 Media3 依赖”当作完整修复。

### 10. 本轮变更边界和下一步
本轮完成源码边界与构建门槛核查；没有修改生产代码、Gradle、AAR、Native 或工作流。下一步优先建立 PlayerEngine API 的逐项调用点清单和 feature contract，再选取完全可验证的 LG-owned 纯数据类型做第一阶段解耦；随后才是字幕/ISO/PCM 行为适配。UI 可并行先做独立的 LG 首页规格文档。不得伪造 `androidx.*` 类、不得静默删除功能、不得宣称已生成 APK。
