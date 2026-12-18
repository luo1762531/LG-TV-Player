# LG-TV-Player 十项并行推进记录 — 2026-12-18（第 21 轮）

仓库：`luo1762531/LG-TV-Player`
分支：`repair/rtmp-classpath-fix`
本轮工作流提交：`0238d0481476f29ff4aba61180acf74a064c933d`
Run #114：`50270333141`，由本轮 CI 工作流变更触发。
保护分支 `fongmi`：`629ab68c2343457d1e323a2e786a9f0767a3b0ca`，未修改。

## 十项并行任务

### 1. MPV AAR 实物审计（新增结论）
下载并检查 Run #113 的 `LG-MPV-AAR-Audit` 工件。AAR SHA-256 与工作流固定值匹配：`ce4b63f08d156d4a1628f06d0b9694b9a20eb809d84a9acd3efb56c37b279a44`。AAR 含 arm64-v8a、armeabi-v7a、x86、x86_64 四套 JNI 目录；每套含 `libc++_shared.so`、`libffmpeg.so`、`libmpv.so`、`libplayer.so`。审计中 arm64-v8a 的四个 ELF 均通过 PT_LOAD 0x4000 对齐门槛。32 位 ABI 对齐按报告记录，不纳入 16 KB 64 位门槛。
关键限制：classes.jar 含 `is.xyz.mpv.MPVLib`，但不含 `androidx.media3.mpvplayer.MpvPlayer`。这证明 native runtime 候选存在，不证明可直接编译或运行 LG 当前 MPV 引擎。AAR 的 `libc++_shared.so` 必须与 host runtime 做哈希/符号/ABI 冲突审计后再决定是否打包。

### 2. JNI 依赖图
AAR 的 ARM64 ELF 依赖显示：`libmpv.so` 需要 `libffmpeg.so`、`libc++_shared.so`、EGL/GLES/OpenSLES 等；`libplayer.so` 需要 `libffmpeg.so`、`libmpv.so`、`libc++_shared.so` 及 Android 系统库。后续必须按实际 SONAME 与 DT_NEEDED 形成加载顺序，不能只把 AAR 放入 app/libs。

### 3. MPV Java adapter 路线
建议先以 LG-owned `MpvRuntimeAdapter` 隔离 MPVLib 的 Kotlin/JNI API：初始化/释放、属性读写、事件观察、流注册、字幕帧回调、截图/缩略图、日志回调。之后由 adapter 实现 Media3 `Player`（基于 `SimpleBasePlayer` 或等价状态机）。不可把 MPVLib 直接伪装成 `MpvPlayer`，更不能添加空类满足编译。

### 4. PlayerEngine 边界
当前 `PlayerEngine` 直接暴露 `DecoderMode`、`DiscMenuController`、`SubtitleContent`、`SubtitleOffsets`、`SubtitleSelectionState`、`SubtitleTrackInfo`、`CueGroup`、`Format`、`MediaItem`、`Player` 等 fork 类型。安全迁移第一步应先增加 LG-owned 的纯值对象/能力模型（例如 decoder capability、subtitle capability、engine capability snapshot），再分批迁移调用方。不得一次性删除 fork 类型。

### 5. Exo / 私有 Media3 能力
`ExoPlayerEngine` 构造时直接依赖 IsoNavigationPlayerController、CapturingAudioProcessor、BufferedPlaybackPcmCapture、FfmpegMotionInterpolationController、PreloadedMediaItemQueue 等。必须将 ISO 导航、PCM 采集、字幕转录、位图字幕、运动插帧和预加载分别建立行为契约；先追溯私有 API 真实来源，无法恢复时才设计 LG-owned 替代实现。

### 6. 播放路由与降级
`PlayerEngineFactory` 对 CMG、SMB、MPV 不支持的 DRM 强制使用 Exo；MPV 仅在用户设置启用且 `MpvPlayerEngine.isAvailable()` 时选择。任何新 adapter 必须保持此规则，并测试 MPV 不可用时 Exo 回退、DRM/SMB/CMG 路由不变。

### 7. CI 编译诊断持久化（本轮实际修改）
更新 `.github/workflows/android.yml`：Leanback 编译输出通过 `tee` 写入 `build/ci/leanback-debug-build.log`，并新增 always-run artifact 上传步骤，工件名 `LG-TV-Player-Compile-Diagnostics`，保留 14 天。这样即使编译失败，也能下载完整 javac 诊断，按缺失类/包/方法精确分组。Run #114 由此提交触发，首次状态为 queued；结果必须以后续 Actions 状态为准。

### 8. TV 首页 UI 规格
已核实当前首页仍是顶部 Logo/标题/时钟 + VerticalGridView 的传统纵向结构。建议 LG 首页采用自有品牌与可读性优先的 10-foot UI：
- 左侧窄导航：主页、直播、影视、收藏、历史、设置；焦点状态明显，支持 D-pad 上下左右与返回。
- 顶部/首屏 Hero：精选内容背景、标题、简介、来源/清晰度元信息、播放/详情操作；不自动播放预览作为默认行为。
- 内容行：继续观看、最近更新、热门推荐、直播频道；每行横向滚动，卡片海报比例统一、焦点放大有上限，避免边缘裁切。
- 顶栏：品牌标识、搜索入口、当前数据源/网络状态、时间；不让时钟占据主要视觉区域。
- 状态：加载骨架、无数据、配置错误、离线模式和图片失败都要有独立状态；焦点从详情返回后恢复到原卡片。
- 性能：海报异步加载、焦点切换不触发整页重组；首屏先展示本地可用数据。
此为设计规格，不是已落地的 UI 代码。CatTV 仅作视觉研究，JetStream 仅作 Android TV 焦点/组件行为参考；不复制 AGPL/GPL 项目代码或资源。

### 9. Mobile 与 Leanback 双变体
当前 workflow 只执行 `:app:assembleLeanbackDebug`。Leanback 修复后必须新增独立 `:app:assembleMobileDebug` 构建门槛，核对 arm64-v8a 与 armeabi-v7a 输出、manifest feature、launcher intent 和应用安装启动。TV APK 成功不能替代手机 APK 验证。

### 10. 分支、PR 与发布门槛
Run #113 仍是旧 SHA `8c4764e7...` 的失败结果，不代表当前 head。Run #114 才是本轮工作流变更触发的验证。PR #1 仍 Open / Draft / 未合并；`fongmi` 保持 `629ab68c...`。在 Leanback、Mobile、ABI、播放回归、APK 工件和许可证审查全部通过前，不转 Ready、不合并。

## 本轮实际变更
- 修改：`.github/workflows/android.yml`，新增完整 Leanback 编译日志 artifact 上传。
- 未修改：播放器生产 Java/Kotlin、Gradle 依赖、Native AAR、运行时加载器、TV UI。
- 新增本报告用于记录 AAR 证据、MPV adapter 路线和首页设计规格。
