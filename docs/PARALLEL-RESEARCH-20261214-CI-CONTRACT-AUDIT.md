# LG-TV-Player 并行推进记录：CI 失败日志与播放契约拆分（2026-12-14）

本轮继续沿用 `repair/rtmp-classpath-fix`，不改动 `fongmi` 主分支、不合并 Draft PR、不以空实现或删除功能来换取编译通过。

## 10 项任务

### 1. PR / 分支状态
- PR #1 仍为 Open + Draft，未合并：https://github.com/luo1762531/LG-TV-Player/pull/1
- 当前 PR 描述最新记录 Run #44（run id `49057724763`，代码 SHA `d29c65e6ea429a8762154fa05750b76f83c52cee`）。
- PR 描述更新时间为 2026-12-14 13:07 UTC；本轮没有新代码提交或新构建。
- `fongmi` 主分支未触碰。

### 2. 直接复核 Run #44 的 Jobs / Steps
- Job `Build Android TV APK` 已完成，结论 failure。
- 成功：Checkout、Java 21、Android SDK、BuildSrc unit tests、MPV input diagnostics、Media3 compile-classpath diagnostics。
- 失败：`Build Android TV Debug APK`。
- `Upload APK` 被跳过；该 Run 没有交付 APK。
- 本轮从 job log 直接提取错误，而非仅依赖 PR 描述。

### 3. 错误组 A：Media3 fork 私有 common/text/util 契约
CI 缺失：
- `DecoderMode`, `DolbyVisionOutputPolicy`
- `DiscMenuController`, `DiscMenuState`
- `SubtitleContent`, `SubtitleOffsets`, `SubtitleSelectionState`
- `TrackSelectionRestorer`, `TrackSelectionUtil`
- `TimeshiftTimeline`, `VideoTransform`, `PlaybackSettings`

这些不是增加标准 `media3-common` 就能自然得到的 API。它们需要对应 fork 的源代码/制品，或 LG 自有且行为完整的兼容实现。

### 4. 错误组 B：Exo 扩展模块与专用类
CI 缺失：
- `androidx.media3.decoder.ffmpeg` / `FfmpegMotionInterpolationController`
- `androidx.media3.exoplayer.hls.HlsPlaybackTimeline`
- `androidx.media3.exoplayer.iso.IsoDiscPreparation` / `IsoNavigationPlayerController`
- `androidx.media3.exoplayer.text.SubtitleTrackInfo` / `MatroskaSubtitleFileReader`
- `MatroskaExtractor.CueIndex`
- `androidx.media3.transformer.AudioClipReader`

依赖目录中有标准 `media3-decoder`，但没有声明 `media3-decoder-ffmpeg` artifact；而且即使补上标准 FFmpeg decoder artifact，也不能假定它包含 FongMi 的 motion interpolation 扩展类。HLS timeline、ISO 导航、字幕 reader 与 CueIndex 也必须逐个追溯来源和 API。

### 5. 错误组 C：MPV Java/JNI bridge
CI 缺失：
- `androidx.media3.mpvplayer.MpvPlayer`
- `MpvPlayerConfig`, `MpvDecoderMode`, `MpvEdl`
- `MpvPlayer.AudioPassthroughChange`, `MpvPlayer.VideoOutputOption`
- `MpvPlayer` 的日志、启动脚本、音频输出、motion interpolation、PCM capture 等方法面。

这不是单个 MPV AAR 文件名问题，而是 LG 当前代码依赖了一整套 FongMi 特定的 Media3 Player adapter。普通 MPVLib 只提供底层 mpv 控制 API，需要 LG-owned adapter 才能接入 Player/Runtime。

### 6. PCM 采集契约：不能用普通录音替代
`ExoPlayerEngine` 使用 `CapturingAudioProcessor`，并将其绑定到 `ExoPlayerSession`；`MpvPlayerEngine` 则通过 `MpvPlayer.getPlaybackPcmCapture()` 取得原生播放 PCM。
共同上层使用 `AudioPcmSource`、`PlaybackPcmCapture`、`TimedPcmBuffer`、`Pcm16MonoConverter`。这说明实时字幕翻译需要“当前播放器解码后的 PCM”，不是麦克风录音，也不能用空缓冲假装支持。
下一步应将 PCM 数据源接口从 fork 包名中抽成 LG 自有 API，并为 Exo / MPV 分别提供真实实现与状态（AVAILABLE、PASSTHROUGH、TUNNELING、NATIVE_CAPTURE_UNAVAILABLE 等）。

### 7. 字幕契约：保留文本、位图、实时输出和字幕偏移
`PlayerEngine` 当前暴露：
- 字幕选择状态和字幕内容；
- 主/副字幕轨道选择与恢复；
- 字幕 offsets；
- `SubtitleTrackInfo.LiveOutput`；
- 文本 cue 观察与位图 cue 观察；
- 外部字幕 URI、字幕翻译轨道插入、重试与 transcript 支持能力。

因此不应仅为了通过编译而把字幕接口简化为单一字符串或全部返回 UNSUPPORTED。应先定义 LG 自己的数据结构，再按 Exo/MPV 能力明确实现与不支持状态。

### 8. HLS 时移与 ISO 导航边界
- `TimeshiftPlayback` 使用 `TimeshiftTimeline` 保存节目窗口、进度映射、seek 时间换算和 source restart 状态。
- Exo engine 创建 `IsoNavigationPlayerController`，并使用 `IsoDiscPreparation`，说明 ISO 导航不只是文件打开，还涉及章节/edition/menu 状态。
- 两项都属于播放器能力，不可通过返回空 timeline 或 no-op controller 保留“功能存在”的假象。
- 先把 timeline 数据契约和纯 JVM 测试分离，再实现播放器适配。

### 9. MPV 是否可选：现有工厂仍有编译期硬依赖
`PlayerEngineFactory` 在编译期直接 import `androidx.media3.mpvplayer.MpvPlayer`，并调用 `MpvPlayer.supportsDrm(...)`；MPV engine 同样直接创建 `MpvPlayer`。即使运行时通过 `isMpvReady()` 选择 Exo，编译仍必须有 MPV bridge 类型。
因此不能只把 MPV Runtime APK 标记为可选就解决编译问题。真正可选化需要把 DRM 能力、engine 创建和 MPV bridge 从公共工厂的静态引用中解耦（例如 LG-owned provider/接口 + 独立 MPV adapter 模块），同时保持 MPV 可用时的完整能力。

### 10. CI 验收缺口与后续实施次序
当前 workflow 只运行 `:app:assembleLeanbackDebug`，没有 Mobile 变体编译/打包门槛。建议在 TV 主编译恢复后加入：
1. `:app:assembleMobileDebug`（先核对实际 variant 名称）
2. Runtime MPV arm64 / arm32 单独打包和 ABI ELF 检查
3. 安装级冒烟测试：启动、Exo 播放、HLS、字幕、seek、切源
4. 若 MPV AAR/bridge 完成，再执行 MPV 播放、字幕/轨道、PCM、Surface 释放测试
5. 检查 APK artifact 存在、体积、manifest package/version 和 ABI。

## 本轮可确认结论
- 10 项复核完成；Run #44 的测试/诊断步骤通过，最终 Java 编译仍失败，APK 上传未执行。
- 失败是多组缺失 API 契约，不是单一 Maven 下载问题。
- 本轮没有修改生产代码，没有新增 stub，没有改变分支保护状态；仅写入本研究记录。
- 下一轮应先建立 LG-owned 播放契约与 adapter 边界，并对现有接口逐项映射真实实现；不要继续随机添加 Maven 坐标。
