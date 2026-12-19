# LG-TV-Player 十项并行推进记录 — 2026-12-15（第 15 轮）

- 仓库：`luo1762531/LG-TV-Player`
- 工作分支：`repair/rtmp-classpath-fix`
- 本轮起点 HEAD：`095e09053e100f15ac246f972d73d3958fb56f3d`
- PR #1：Open / Draft，base `repair/media3-baseline`
- 保护分支 `fongmi` 未修改。

## 十项核查

### 1. 最新仓库状态
重新核对 GitHub refs：工作分支仍为 `095e0905...`；PR #1 仍 Open / Draft；`fongmi` 分支是另一个 SHA，没有本轮写入。第14轮 Markdown 报告未触发 Android workflow（workflow 忽略 Markdown 路径），当前没有该提交对应的新构建。

### 2. 找到公开包含两个目标 AAR 的候选仓库
发现 `kukuqi666/TVboxOSC`（AGPL-3.0）在 `engine/core/libs/` 中公开存放：
- `lib-mpvplayer-release.aar`，14,669,818 bytes，Git blob `5747b13b68203afd59d9e8a5556d55f68a1a15b0`
- `lib-decoder-ffmpeg-release.aar`，23,417,470 bytes，Git blob `d5ec37f244cc20e71aa53019c62c848620a162c8`

这是确实存在的二进制，不再是猜测下载地址；但“存在”不等于与 LG 5.9.3 兼容。

### 3. 检查 MPV AAR 内部结构
读取 AAR ZIP 中央目录，确认它含 `classes.jar`，以及 `arm64-v8a`、`armeabi-v7a` 两套 `libmpv.so`、`libplayer.so` 和 `libc++_shared.so`。可作为候选 fork 的真实 MPV runtime 证据；尚未证明与 LG 当前 JNI/Java API ABI 兼容。

### 4. 检查 FFmpeg AAR 内部结构
确认两个 ABI 都有 `libavcodec.so`、`libavformat.so`、`libavutil.so`、`libavfilter.so`、`libswresample.so`、`libswscale.so` 及 `libffmpegJNI.so`。它不是只包含单个解码器的轻量包，而是完整 FFmpeg payload；直接合入会显著影响 APK 体积与 native linker 冲突风险。

### 5. 候选 AAR 的项目版本不匹配
TVboxOSC 当前 app `versionName 3.1.2`，其 engine module 自己维护 PlayerEngine/MPV adapter；公开 README 更新记录显示 MPV module 与校验链在 2026-11-20 整理。它不是 LG 当前基于 FongMi 5.9.3 的同一份播放器源码，不能仅凭 AAR 文件名相同就复制进 `app/libs`。

### 6. 找到更完整的公开 Media3/MPV 源码候选
检查 `Silent1566/webhtv`（GPL-3.0）主分支。它有：
- `third_party/maven`：`1.11.0-alpha01-fongmi` 的 Media3 Maven AAR/POM/模块文件和 sources JAR；
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java`；
- `third_party/mpv-player-jni` JNI 源码；
- `scripts/build_media_deps.sh`、`scripts/build_mpv_native.sh`；
- `third_party/media-lock.json`、MPV native lock。

这比只拿 AAR 更适合做可审计的技术参考。

### 7. Media3 版本坐标相同，但不能证明私有 API 相同
WebHTV 的版本目录也使用 `1.11.0-alpha01-fongmi`。但对其 common、exoplayer、ui 三个 sources JAR 的 ZIP 目录逐一检查，没有发现 LG 当前编译报错涉及的 `DecoderMode`、`DiscMenuController`、`SubtitleContent`、`SubtitleOffsets`、`SubtitleSelectionState`、`SubtitleTrackInfo` 或 `AudioClipReader`。因此仅复用这个 Maven 目录，不能解决 LG 当前所有缺失类型。

### 8. MPV Java API 存在明显差异
WebHTV 当前 app 的 `versionName` 为 5.6.0；LG 当前 app/build.gradle 是 5.9.3。对 LG 的 `MpvPlayerEngine.java` 与 WebHTV 的 `MpvPlayer.java` 进行调用名比对，LG 依赖若干 WebHTV 类文件中不存在的扩展 API，包括：
- 字幕内容、偏移、实时输出与字幕 track metadata；
- PCM capture、音频 passthrough；
- motion interpolation；
- Dolby Vision output policy、video decoder mode；
- disc datasource/controller、end-trim 管理；
- subtitle retry / live-output observers。

通用 `Player` 接口继承方法不作为不兼容证据；上述扩展调用仍需逐项核实，不能将 WebHTV MPV 源码或 AAR 当作 LG 5.9.3 的二进制替换件。

### 9. Exo-only 路线也不能直接绕过私有 API
重新读取 LG 自己的 `ExoPlayerEngine.java`，确认它也直接导入 `DecoderMode`、`DiscMenuController`、`DolbyVisionOutputPolicy`、`BufferedPlaybackPcmCapture`、`SubtitleContent`、`SubtitleOffsets`、`SubtitleSelectionState`、`FfmpegMotionInterpolationController`、ISO 导航/准备类、`SubtitleTrackInfo` 等扩展类型。故仅从 Factory 移除 MPV，仍无法完成 Exo 编译；必须先恢复匹配的 FongMi Media3 API/扩展层。

### 10. 本轮实施决策
没有把 TVboxOSC AAR 或 WebHTV 5.6.0 MPV 实现复制到 LG：版本和调用面尚未证明兼容，且 TVboxOSC AGPL-3.0 与 LG 当前 GPL-3.0 项目的许可证义务需要单独审查。下一步优先追踪与 LG 5.9.3 对应的 Media3/播放器扩展源代码及其许可证；把 WebHTV 的锁定构建脚本作为“可复现构建方法”参考，而不是二进制替换件。若仍无法取得匹配 API，则评估以 LG 自有兼容层重构 Exo 和 MPV adapter，按真实功能逐项迁移，禁止空壳类掩盖错误。

## 本轮结论

- 新发现两个确实存在的公开 AAR，但当前证据不足以证明可用于 LG 5.9.3。
- 新发现一套可审计的 Media3 fork + MPV JNI/native 构建源码，但它的播放器版本为 5.6.0，且 API 与 LG 当前实现存在差异。
- 关键路径修正：Exo 与 MPV 都依赖缺失的 FongMi 扩展 API，因此“先禁用 MPV 就能出 APK”并不成立。
- 本轮没有修改生产代码、Gradle 依赖或 Native 二进制；新增本报告。
- 没有触发本轮 Android 构建，也没有新 APK artifact。
