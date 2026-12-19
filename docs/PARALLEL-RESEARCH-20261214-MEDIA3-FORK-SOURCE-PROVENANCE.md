# LG-TV-Player 十项推进补充：锁定 Media3 源码仓库核对（2026-12-14）

本记录补充核实 LG 的 Media3 Maven 依赖为什么“解析成功但缺少编译期类型”。仅修改文档，未改生产代码。

## 1. 找到锁定清单真正使用的 Media3 源码提交
WebHTV 的 `third_party/media-lock.json` 指向 `fish2018/webhtv` 的 `media/release-1.11.0-alpha01-fongmi` 分支，锁定提交 `e3e922d5c01bc0b564849940fe589daf37360d15`。GitHub 当前将这段历史保留在 `webhtv/webhtv`，该提交信息为 “Complete FongMi Media3 1.11 migration”。

源码提交：
https://github.com/webhtv/webhtv/commit/e3e922d5c01bc0b564849940fe589daf37360d15

## 2. 逐文件检查了 Media3 fork 的源码树
对该提交的 Git tree（8,955 条路径）按文件名检查 LG 编译缺失的类型。以下类型没有对应的 Media3 源文件：
- `DecoderMode`
- `DolbyVisionOutputPolicy`
- `DiscMenuController` / `DiscMenuState`
- `SubtitleContent` / `SubtitleOffsets` / `SubtitleSelectionState`
- `TrackSelectionRestorer`
- `HlsPlaybackTimeline`
- `IsoDiscPreparation`
- `SubtitleTrackInfo`
- `AudioClipReader`
- `TimeshiftTimeline`
- `MatroskaSubtitleFileReader`
- `CueIndex`
- `FfmpegMotionInterpolationController`
- `AudioPcmSource` / `PlaybackPcmCapture` / `TimedPcmBuffer`

`TrackSelectionUtil` 确实存在，但它不能替代 LG 引用的 `TrackSelectionRestorer`。

## 3. 得到更准确的根因
当前证据表明：Gradle 能成功解析并下载 `1.11.0-alpha01-fongmi`，不代表这个 fork 的源码/API 就与 LG 当前 Java 源码匹配。锁定的 Media3 fork 本身没有 LG 代码所引用的这批类型。故不能通过重复添加 Maven 仓库、强制同一版本号或简单清理缓存解决。

## 4. 区分 Media3 核心扩展和应用层功能
缺失项分属不同责任域，不能全部当作“Media3 缺包”处理：
- 公共契约：解码模式、杜比视界策略、光盘菜单状态、字幕内容/偏移/选择状态；
- Exo 扩展：HLS 时间轴、ISO 光盘准备、字幕轨道信息、音频片段读取；
- 应用播放器层：时移时间轴、字幕文件读取、字幕 Cue 索引；
- FFmpeg/音频扩展：运动补帧、PCM 源和带时间戳的 PCM 缓冲；
- MPV adapter：MPV Player、MPV subtitle loader 等。

每个责任域都要单独找源码/替代实现和测试，不要把所有缺失类塞进一个伪造的兼容 AAR。

## 5. 验证 MPV Player 并不是 Media3 fork 的一个 Maven 类
WebHTV 在 App 源码中维护自己的 `androidx.media3.mpvplayer.MpvPlayer`，而不是由 Media3 公共 AAR 自动提供。LG 当前 app 源码没有对应的 MPV adapter source tree，CI 编译也报告 `androidx.media3.mpvplayer` 不存在。

## 6. 量化 WebHTV MPV Player 的移植成本
锁定 WebHTV App 提交中的 `MpvPlayer.java` 约 307,142 字符、84 个 import，其中 23 个 import 指向 WebHTV 自己的 App 类（设置、缓存、ISO、播放诊断、恢复策略等）。它不是可直接放入 LG 的独立播放器库。可研究其 `SimpleBasePlayer` 设计和状态同步，不应整文件复制。

源码：
https://github.com/webhtv/webhtv/blob/0eedf2f806dd569c95c82269945bb8ce30a5d495/app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java

## 7. 明确不能用单个 MPV AAR 替代整个播放器层
之前审计的 `mpvlibAndroid` AAR 只提供较低层的 MPV JNI 能力，不包含 LG 当前代码期待的 `androidx.media3.mpvplayer.MpvPlayer`。WebHTV 自己也通过 App 源码和 native JNI 桥接整合，不是只引入一个 AAR 即可。

## 8. 重新划分 Exo 最小可运行目标
第一阶段应该先定义“普通网络 VOD/HLS + 基础音轨/字幕 + 播放控制”的最小 Exo 合同；把 ISO 菜单、时移、PCM 实时翻译、运动补帧、复杂双字幕作为独立可选能力，但在用户界面中明确显示能力状态。只有通过调用链确认功能可降级且有测试，才能暂时关闭某个能力。

## 9. 设定构建诊断的正确检查方式
下一次构建诊断应分开输出：
- Gradle 坐标是否解析；
- 每个 AAR 的 SHA-256 和来源；
- AAR classes.jar 是否包含目标 class；
- 目标 class 的 public method/signature 是否与 LG 调用匹配；
- Java 编译结果；
- 单元测试和实机回归结果。

仅检查 dependencyInsight 或版本号不能证明 API 可用。也不能把 grep 没找到当作所有第三方依赖都缺失；对 nextlib/FFmpeg 应单独检查其 AAR。

## 10. 推荐的工程实施顺序
1. 暂停对 Media3 版本号和 Maven URL 的无目的调整。
2. 生成 LG missing-symbol → expected artifact/source → replacement owner → caller → test 的矩阵。
3. 先迁移 LG 自有的字幕、解码、PCM value object 和能力接口。
4. 将 Exo 特定扩展从公共 `PlayerEngine` 接口剥离。
5. 为基础 Exo 播放路径添加 app 层单元/仪器测试。
6. 用独立 MPV adapter SPI 隔离 MPV 类型和 UI 设置。
7. 评估是否复用 WebHTV/其他项目的实现时先完成许可证和依赖审计。
8. 先构建 Leanback Debug，再构建 Mobile Debug。
9. 再做 ARM ABI、APK 内容、设备解码、Surface 和字幕验证。
10. 全部通过后才将 PR #1 从 Draft 转为 Ready。

## 最终结论
当前阻塞不是“缺少 Media3 依赖坐标”，而是“LG Java 源码依赖一组不在当前锁定 Media3 fork API 中的扩展类型，且 MPV adapter 也未随 App 源码恢复”。最可靠路线是补齐匹配实现或迁移到 LG 自有接口，而不是继续盲目添加依赖或写空壳类。
