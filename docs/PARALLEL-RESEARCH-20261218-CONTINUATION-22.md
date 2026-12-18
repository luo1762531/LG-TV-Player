# LG-TV-Player 十项并行推进记录 — 2026-12-18（第 22 轮）

仓库：`luo1762531/LG-TV-Player`
工作分支：`repair/rtmp-classpath-fix`
本轮 CI 工作流提交：`40cf9a8a17f1bb21d5d05cabd48808d74eee175b`
Run #114：`50270333141`，提交 `0238d0481476f29ff4aba61180acf74a064c933d`，状态：进行中。
Run #115：`50270604874`，提交 `40cf9a8a17f1bb21d5d05cabd48808d74eee175b`，状态：pending（受同分支 concurrency 队列约束）。
`fongmi`：`629ab68c2343457d1e323a2e786a9f0767a3b0ca`，未修改。
PR #1：Open / Draft / 未合并；head 已更新到本轮 CI 提交。
分支 compare：相对 fongmi ahead 250、behind 0（本报告提交后会再增加一个文档提交）。

## 十项任务

### 1. Run #114 真实进度核查
已确认 BuildSrc 单元测试成功；Google Maven plugin endpoints 检查成功。当前运行停留在 `:catvod:testDebugUnitTest` 的播放/解析取消门测试，尚未进入 Media3 classpath 诊断和 Leanback APK 编译。不能把已通过的前置步骤描述为 APK 构建成功。

### 2. 取消与并发测试审计
实际检查了三个测试类：
- `CancellationRegistryTest`：测试取消后注册立即取消、已完成项移除、注册与 cancelAll 竞争 200 次。
- `ParseCompletionGateTest`：测试单次完成、取消抑制迟到回调、success/timeout 竞争只有一个赢家。
- `PlaybackGenerationTest`：测试新播放代次淘汰旧代次、stop 使在途代次失效、失效后不会重新变为 current。
这些是并发原语测试，不等同于对真实 Android ParseJob/WebView 集成生命周期的端到端测试。

### 3. ParseJob 生命周期复核
当前 `ParseJob` 通过 `ParseCompletionGate` 保证一次完成、`CancellationRegistry<Call>` 取消网络调用，并 shutdown 两个 executor；WebView 清理被投递到主线程。注意到 superParse 的 latch 等待在取消时仍依赖线程中断/任务结束；后续应增加取消与 latch 退出测试，确保取消不会留下等待线程。不得再新增重复 resolver/retry 层。

### 4. 播放代次隔离
已有 `PlaybackGeneration` 原语测试覆盖旧播放被新播放覆盖。下一步要追踪它在播放器切换、stop、预加载消费、字幕异步回调和错误恢复中的真实调用点，重点防止旧会话回调污染新会话。当前没有修改生产播放代码。

### 5. MPV Java/Runtime 适配
再次核对 `MpvUtil` 和 `runtime/build.gradle`：LG 依赖缺失的 `lib-mpvplayer-release.aar`、`lib-decoder-ffmpeg-release.aar`，并通过独立 Runtime APK 传递 MPV 运行时；`MpvUtil.loadRuntime()` 先检查 restart-required，再调用 `RuntimeModule.MPV.load()`。不可改成直接把第三方 MPV AAR 打进主 APK；需维持 Runtime loader、ABI 元数据、兼容 ID、host libc++ digest 校验。

### 6. 双引擎路由
`PlayerEngineFactory` 当前对 CMG、SMB 和 MPV 不支持的 DRM 强制走 Exo；MPV 只有在用户启用且 `MpvPlayerEngine.isAvailable()` 时选择。任何 LG-owned adapter 必须维持这组路由规则，并增加 MPV 不可用、DRM、SMB、CMG 的单元/行为测试。

### 7. Exo / Media3 API 恢复边界
`PlayerEngine` 直接暴露多组 FongMi 私有类型：DecoderMode、DiscMenuController、SubtitleContent、SubtitleOffsets、SubtitleSelectionState、SubtitleTrackInfo、CueGroup 等。后续先做 API 使用点和语义矩阵，分为纯值类型、播放器行为接口、音视频数据管线；不得以同包空类或 UNSUPPORTED 默认值让编译通过。字幕 transcript、位图/文本字幕、PCM 捕获、ISO/HLS 能力必须保留。

### 8. TV 首页 / 遥控器交互规格
继续保留 LG 自有 UI 路线：左侧清晰导航、Hero 主视觉、继续观看和影视/直播横向内容行、焦点缩放与焦点恢复、空状态/加载状态/离线状态。需要单独做 D-pad 焦点路径表和 10-foot 字号/间距规范；CatTV 仅作视觉参考，JetStream 作为 Android TV 组件/焦点行为参考，不直接移植 GPL/AGPL 代码或素材。本轮没有改 UI 源码。

### 9. 新增 Mobile Debug APK 构建门槛（本轮实际修改）
已核实 `app/build.gradle` 声明 `leanback` 与 `mobile` 两个 product flavor，因此增加 `:app:assembleMobileDebug` 是准确任务名。更新 `.github/workflows/android.yml`：在 Leanback Debug APK 构建成功后，追加 Mobile Debug APK 构建；Mobile 输出写入 `build/ci/mobile-debug-build.log`；编译诊断 artifact 同时收集 Leanback 和 Mobile 两份日志。APK 上传步骤继续收集 `app/build/outputs/apk/`。此门槛按顺序执行，Leanback 失败时 Mobile 不会掩盖首要阻塞。

### 10. 分支/PR/产物保护
验证工作流文件已包含 Mobile 构建步骤；Run #115 已被 GitHub 创建但目前 pending，不能声称已开始或通过。PR #1 仍 Open / Draft / 未合并。fongmi SHA 仍为 `629ab68c...`。当前尚无 Run #114/115 的 APK artifact；不能宣称 APK 已生成。只有两种变体均编译成功并上传工件后，才算通过 CI APK 产物门槛。

## 本轮实际变更
- 修改 `.github/workflows/android.yml`：增加独立 Mobile Debug APK 构建和两份编译日志归档。
- 未修改生产播放器 Java/Kotlin、Media3 依赖、MPV/FFmpeg AAR、Native runtime 或 UI。
- 不合并 PR，不修改 `fongmi`。
