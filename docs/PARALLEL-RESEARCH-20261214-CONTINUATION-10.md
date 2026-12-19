# LG-TV-Player 十项并行推进记录 — 2026-12-14（第 10 轮）

主工作 PR：[#1](https://github.com/luo1762531/LG-TV-Player/pull/1)
当前 PR head：2dc4a67d4feff0623d15eda8bd867c577919c743
PR base：repair/media3-baseline
状态：open / Draft / 未合并
本轮未修改生产代码、Gradle 依赖或 fongmi 主分支。

## 十项核查

### 1. 核对当前 PR 与构建状态
PR #1 当前仍为 Draft，head 是 2dc4a67d4feff0623d15eda8bd867c577919c743。该提交仅增加 Markdown 研究报告，workflow 对 Markdown 设置 paths-ignore，因此该提交没有触发 Android 构建。repair 分支最近可见的失败构建仍为 #99（SHA b7517b57f96592fb768e41ce7685b0d3e4166c0e）。

### 2. 确认 LG MPV Java 源码来自 FongMi/TV 5.9.3
逐字比较 LG 当前 repair 分支与 FongMi/TV 提交 ebb3b5b01325cd16da93e07646368e6df3a055c9：
- MpvPlayerEngine.java：两份文件内容完全相同，均为 15,490 字符。
- MpvUtil.java：两份文件内容完全相同，均为 10,323 字符。
FongMi/TV 该提交的 app/build.gradle 是 versionCode 593、versionName 5.9.3。因此 LG 当前 MPV Java 调用契约来自 FongMi 5.9.3，不应拿旧版播放器 AAR 盲目替换。

### 3. 核对官方 FongMi/TV Git 树里的 AAR
FongMi/TV 提交 ebb3b5b01325cd16da93e07646368e6df3a055c9 的 Git 树中，app/libs 只有 hook-release.aar 和 tvbus-release.aar；没有 lib-mpvplayer-release.aar、lib-decoder-ffmpeg-release.aar，也没有 app/src/*/assets/mpv-libs 资产目录。也就是说，官方源码仓库当前公开树本身无法提供这两个本地 AAR 的字节内容。

### 4. 核对 LG Runtime 的硬性输入
LG runtime/build.gradle 在 MPV runtime 模块明确读取 app/libs/lib-mpvplayer-release.aar，并将 app/libs/lib-decoder-ffmpeg-release.aar 作为 FFmpeg AAR 输入交给 PrepareRuntimeTask。两者不是普通可选依赖；缺失会阻断 Runtime 模块的打包与完整性校验。

### 5. 核对 WebHTV 的 Media3 Maven 是否包含 MPV Player
WebHTV 固定提交 0eedf2f806dd569c95c82269945bb8ce30a5d495 的 third_party/maven/androidx/media3 目录提供 Media3 各模块 AAR、POM、module 与 sources JAR；没有 androidx.media3.mpvplayer Maven 坐标。MpvPlayer.java 与 MpvPlayerConfig.java 是 WebHTV app/src/main/java 下的应用源码，不是该 Maven 仓库发布的 MPV Player AAR。因此 LG settings.gradle 中的 WebHTV Maven 地址只能补充 Media3，不会自动补出 lib-mpvplayer-release.aar。

### 6. 评估 TVboxOSC 公开 AAR 候选
TVboxOSC 提交 793e60e6b4f1fb607f728909e8c410eccfdeb736（2026-11-20）确实提交了：
- engine/core/libs/lib-mpvplayer-release.aar：14,669,818 bytes，Git blob SHA 5747b13b68203afd59d9e8a5556d55f68a1a15b0。
- engine/core/libs/lib-decoder-ffmpeg-release.aar：23,417,470 bytes，Git blob SHA d5ec37f244cc20e71aa53019c62c848620a162c8。
但这只是同名文件候选。TVboxOSC 的 MpvPlayerEngine 使用的是另一套较窄的调用面；仓库用 AAR 指纹把宿主与运行时模块配对，并不能证明这些 AAR 提供 LG 5.9.3 当前所需的全部方法和 JNI ABI。未取得类签名、FFmpeg JNI 注册和 ELF 依赖验证前，不能复制到 LG。

### 7. 评估 NewTV2 的公开 AAR 候选
NewTV2 提交 e4103d3d6f5787f850a736422ae3495f77acb792（2026-11-10）也提交了同名 MPV/FFmpeg AAR。但该提交说明明确写明：它把应用降级到公共 Media3 API，移除 Live/IPTV 功能；同时 app/build.gradle 排除了 lib-decoder-ffmpeg-release.aar，因为其中 libffmpeg.so 与 classes.jar 的 ffmpegInitialize JNI 参数数量不一致，可能导致 JNI_OnLoad 注册失败。它不能作为 LG 当前完整直播/点播构建的直接替代品。

### 8. 对照历史 MPV Player 源码
bkhq/tvbox 的 backup/media/libraries/mpvplayer 历史源码只公开了较早的 MpvPlayer 与 MpvPlayerConfig API。将其公开方法与 LG 当前 MpvPlayerEngine 对照，只有 addSubtitle、getAudioChannelCount、setAudioOutputListener 三个调用能直接匹配；Config Builder 也只匹配 addDiskCacheOptions、addTlsCaFileFromAsset、build 三项。getPlaybackPcmCapture、getSubtitleContentForSelection、setDiscDataSourceFactory、setDolbyVisionOutputPolicy 等关键 LG 调用均不存在。这份历史源码可用于理解架构，不能作为当前 AAR 的替代。

### 9. 核对 WebHTV MPV Native 资产与实现边界
WebHTV 提交的双 ABI native assets 位于 app/src/arm64_v8a/assets/mpv-libs 和 app/src/armeabi_v7a/assets/mpv-libs，包含 libmpv.so、libplayer.so 及重命名 FFmpeg 库；它们不是 LG Runtime 所需的两个 AAR。WebHTV 当前 MpvPlayer 是 SimpleBasePlayer + MPVLib observer 的另一套实现，公开 API 与 LG 当前 MpvPlayerEngine 的定制接口不同。即使二进制能下载，也必须重新验证 JNI、SONAME、DT_NEEDED、ABI、C++ runtime 和播放功能，不能仅凭文件名复用。

### 10. 复核 LiveParser 测试切入点
LG 当前 LiveParser 将网络取数、JSON/M3U/TXT 识别、模型创建、分组/频道修改和 apply() 后处理放在同一类中；Live 模型还依赖 Android、Room、App、Spider、Auth 等环境。LG app/build.gradle 当前没有配置 app/src/test 的 Robolectric/MockWebServer 测试链，仓库中也没有 LiveParserTest。安全的下一步应先抽出无 Android 依赖的解析 DTO/纯函数，再为 JSON、M3U、TXT 建 fixtures；本轮不直接改 parser，避免改变分组、catch-up、header/DRM 等既有行为。

## 本轮决策

1. 当前最核心的构建阻塞已收敛为两个缺失的本地 AAR 输入，以及 Media3 私有扩展是否完整进入编译 classpath。
2. WebHTV Maven 可以提供 FongMi Media3，但不提供 MPV Player AAR。
3. TVboxOSC 与 NewTV2 的同名 AAR 都是候选样本，不是已证明兼容的替代品；NewTV2 的 FFmpeg AAR 还有明确 JNI 不匹配记录。
4. 下一步应优先寻找与 FongMi/TV 5.9.3 完全匹配的 MPV/FFmpeg AAR 原始指纹或构建来源；若找不到，则需要恢复对应 MPV Player 源模块并锁定其 MPV/FFmpeg/JNI 构建输入。
5. PR #1 继续保持 Draft，不合并；fongmi 主分支不动。

## 变更与 APK 状态

本轮仅增加研究报告，没有修改生产 Java/Kotlin、Gradle、AAR、Native 或 workflow。没有触发新的 Android 构建，也没有生成 APK。
