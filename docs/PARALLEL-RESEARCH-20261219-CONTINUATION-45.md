# LG-TV-Player 并行推进续报 45（2026-12-19）

## 本轮结论

本轮把“缺失 API”追到了真实调用方和公开源码边界，得到一个比上一轮更精确的判断：

**FongMi/TV 的公开应用源码确实在调用这些定制 API，但这些 API 的实现并没有出现在本轮检查的公开 FongMi/media 源码树中；WebHTV 的 Media3 Maven 构建也不是 MPV Java Bridge 的来源。**

因此，不能把“在 FongMi/TV 找到了调用点”误当成“找到了可直接依赖的完整实现”。LG 当前仍缺少这些类的实现来源。

## 十项并行任务及结果

### 1. FongMi/TV 调用点追踪 —— 已完成

检查 FongMi/TV 最新可见提交 `0d3bfd653761de8320cf90dfc886131e2d4d65df`：
- `AudioSubtitleTranslation.java` 使用 `AudioPcmCaptureSession`、`AudioPcmSource`、`AudioPcmStreamTracker`、`PlaybackPcmCapture`、`TimedPcmBuffer`。
- `RealtimeAudioTranslation.java` 使用 `Pcm16MonoConverter`、`TimedPcmBuffer`。
- `MpvPlayerEngine.java` 使用 `BufferedPlaybackPcmCapture`、`MpvPlayer`、`MpvPlayerConfig`、`DiscMenuController`、字幕状态和 Dolby Vision policy。
- `SubtitleFileContent.java` 使用 `SubtitleContent.Loader` 和 `DefaultSubtitleContentLoader`。
这些证明功能调用路径真实存在，而不是 LG 自己拼出来的类名。

### 2. FongMi/media 源码树核验 —— 已完成

检查 `FongMi/media@release`，锁定提交 `2bc207851df311340767e913931ca7b28cab1794`：
- 仓库是 Apache-2.0。
- `libraries/common/src/main/java/androidx/media3/common/audio/` 中可见的是 Media3 常规音频处理类。
- 在该提交的完整 Git tree 中没有 `AudioPcmSource`、`AudioPcmCaptureSession`、`PlaybackPcmCapture`、`TimedPcmBuffer`、`Pcm16MonoConverter`、`DiscMenuController`、`SubtitleContent`、`SubtitleOffsets` 等实现文件。
- FongMi/TV 的调用点不能单独作为这些实现类的来源证明。

### 3. WebHTV Media3 lock 与补丁核验 —— 已完成

检查 WebHTV 锁定的 Media3 fork：
- repo：`fish2018/webhtv`
- branch：`media/release-1.11.0-alpha01-fongmi`
- commit：`e3e922d5c01bc0b564849940fe589daf37360d15`
- version：`1.11.0-alpha01-fongmi`
- lock 中有 19 个 Media3 patch，主要涉及弹幕、Dolby Vision Matroska、字幕字节安全、ISO/UDF 多 extent、HLS precache、AVS3、播放诊断等。
- 这些补丁没有新增 LG 当前缺失的 PCM capture / DiscMenuController / SubtitleContent 这组 API。
所以继续重复下载或更换同一 Media3 版本的 Maven AAR，不会自动补出这些类。

### 4. WebHTV Maven 产物边界 —— 已完成

WebHTV 的构建说明明确：`third_party/maven` 是从锁定的 Media3 源码和 patch 生成的标准 Media3 Maven 产物；App 普通 CI 只解析已生成 AAR，不会现场重编 Media3。MPV JNI 则是单独的 `third_party/mpv-player-jni` 与 App assets/native library 构建链。
这两个层必须分开：Media3 Maven bundle 不等于 MPV Java Bridge，也不等于 FongMi 私有 PCM/字幕 API。

### 5. LG 自身缺失文件清点 —— 已完成

检查 LG 当前修复分支 `61f0f079bdc39806cd41a5a2548e9d53099ac0fc` 的完整 tree：
- `third_party/maven/` 文件数为 0；依赖目前从固定 WebHTV commit 的 raw GitHub Maven URL 解析。
- `app/libs/` 只有 `hook-release.aar` 和 `tvbus-release.aar`。
- LG 没有 `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java`、`MpvPlayerConfig.java`、`is/xyz/mpv/MPVLib.java`。
- LG 也没有 `androidx.media3.common` / `androidx.media3.exoplayer` 下这些自定义 API 的本地实现。
这与 Run #117 的编译失败直接吻合。

### 6. WebHTV MPV Java Bridge 依赖审计 —— 已完成

WebHTV 的 `MpvPlayer.java` 约 307 KB，位于 App source layer，不在 Media3 Maven AAR 内。它直接引用多组 App 自有类型，例如：
`PlaybackTrace`、`PlaybackRoute`、`PlaybackResourceClassifier`、`PlaybackSystemConditionMonitor`、`PlaybackDiskBufferStore`、`IsoSessionManager`、`MpvLutShader`、`MpvConfigStore`、`MpvNetworkRecoveryPolicy`、`MpvSubtitleStylePolicy`。
不能把单个 `MpvPlayer.java` 文件复制到 LG 就认为 MPV Bridge 已接通。

### 7. EasyTV MPV/BD-J 参考审计 —— 已完成

检查 `hjdhnx/easytv`：
- GPL-3.0 项目。
- 有完整 MPV Java Bridge、`MpvPlayerConfig`、`MPVLib.java` 和 `third_party/mpv-player-jni`。
- JNI 树有 libbluray HDMV input、disc navigation patches，以及菜单路由、导航输入、liveness、reopen 等测试。
- 但它的 MPV Bridge 仍然引用 FongMi App 层类；仓库内没有 LG 缺失的 `AudioPcmSource`、`TimedPcmBuffer`、`SubtitleContent`、`DiscMenuController`、`SubtitleOffsets` 等实现。
结论：适合研究 BD-J/ISO/JNI 测试策略，不是可直接加入 LG 的依赖。

### 8. Silent1566 fork 审计 —— 已完成

检查 `angel888k/webhtv-2026-silent1566-`：
- GitHub 仓库元数据标注 GPL-3.0。
- 有 MPV Java Bridge 和 MPV engine，但仍基于 FongMi App package。
- 仓库搜索没有找到上述 PCM/字幕/DiscMenu 自定义 API 的定义。
结论：可以比较 MPV bridge 差异，不解决 Media3 私有 API 缺失。

### 9. Moyingshi 参考审计 —— 已完成

检查 `xinyonghuu/moyingshi`：
- 有独立包名下的 MPV Bridge、MPVLib、两种 ABI 的 native assets 和 JNI rebuild 记录。
- Bridge 引用的是 `com.github.aiyingshi.osc.tv` 自己的 App 类；不是 LG/FongMi 的可直接替换实现。
- 可借鉴 JNI 包名变更后重编 `libplayer.so`、双 ABI 校验、ISO/BD-J native 测试；不能把其 Java/native 二进制直接当作 LG 的兼容组件。
- 未在该仓库根目录找到可直接确认的 LICENSE 文件；不按“可自由复制”处理。

### 10. LG CI / 分支状态复核 —— 已完成

- 最新可见 Actions 仍是 Run #117（ID `50273536777`），结论 failure；TV 与 Mobile Java compile 失败，APK artifact 没有生成。
- 该 run 的 artifacts 只有 JUnit reports、MPV AAR audit、compile diagnostics，没有 APK。
- PR #1 仍为 Open / Draft。
- `fongmi` 主分支仍是 `629ab68c2343457d1e323a2e786a9f0767a3b0ca`，未修改。
- 本轮没有修改生产代码，没有触发无意义的重复构建。

## 下一步实施决策

不再把“换 Maven 仓库”列为主修复方向。接下来按以下顺序实施：

1. **API ownership 清单**：每个缺失类标记为 Media3 标准 API、FongMi 私有 API、MPV Bridge API 或 LG 自有 API。
2. **优先采用 LG 自有包名**：不要在 `androidx.media3.*` 下伪造 AndroidX 类；把需要的播放器公共契约迁移到 LG 自己的 package。
3. **PCM 单独实现与测试**：Exo 从实际 AudioProcessor/AudioSink 输出端捕获；MPV 走 MPV 原生 PCM tap；两者统一 PTS、sample rate、channel、buffer/backpressure、drain/cancel contract。
4. **字幕内容独立实现**：外置字幕、内嵌文本字幕、位图字幕分开标记能力，不以 `UNSUPPORTED` 空实现代替功能。
5. **Disc/ISO 双引擎契约**：Exo 的 ISO reader 与 MPV/libbluray BD-J navigation 分开实现，统一只暴露菜单状态和遥控器输入。
6. **MPV Bridge 移植只做最小闭包**：先列出全部 App 私有依赖，再逐个用 LG 已有组件替代，不能整包复制。
7. **双 ABI native 校验**：MPV、FFmpeg、JNI bridge 版本锁、符号、ELF 16KB 对齐、JNI class/method signature 一起校验。
8. **建立 contract tests**：seek/discontinuity、切音轨、暂停/恢复、播放结束 drain、buffer overflow、取消、字幕偏移、BD-J 菜单按键都要有测试。
9. **TV/Mobile 编译门禁**：两个 variant 的 Java compile 都通过后，才进行 APK assemble。
10. **保持主分支不动**：修复分支验证完成前不合并、不覆盖 `fongmi`。

## 参考链接

- LG Run #117：`https://github.com/luo1762531/LG-TV-Player/actions/runs/50273536777`
- LG PR #1：`https://github.com/luo1762531/LG-TV-Player/pull/1`
- FongMi/TV 当前调用方：`https://github.com/FongMi/TV/tree/0d3bfd653761de8320cf90dfc886131e2d4d65df`
- FongMi/media release：`https://github.com/FongMi/media/tree/release`
- WebHTV Media3 lock：`https://github.com/webhtv/webhtv/blob/main/third_party/media-lock.json`
- WebHTV Media3 build script：`https://github.com/webhtv/webhtv/blob/main/scripts/build_media_deps.sh`
- WebHTV MPV Bridge：`https://github.com/webhtv/webhtv/blob/main/app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java`
- EasyTV MPV/JNI：`https://github.com/hjdhnx/easytv/tree/master/third_party/mpv-player-jni`
- Moyingshi MPV Bridge：`https://github.com/xinyonghuu/moyingshi/tree/main/app/src/main/java/androidx/media3/mpvplayer`
- Silent1566 fork：`https://github.com/angel888k/webhtv-2026-silent1566-`

