# LG-TV-Player 十项并行推进记录 — 2026-12-14（第 11 轮）

主工作 PR：[#1](https://github.com/luo1762531/LG-TV-Player/pull/1)
本轮核查起点：PR head `c2c451bf43c94c56b9fb4c59575f190d5a991292`
PR base：`repair/media3-baseline`
状态：open / Draft / 未合并
本轮未修改生产代码、Gradle 依赖、AAR/Native 资产或 `fongmi` 主分支。

## 十项核查

### 1. 重新核对 PR 与分支
PR #1 仍为 Draft、未合并，分支为 `repair/rtmp-classpath-fix`。当前核查起点 head 为 `c2c451bf43c94c56b9fb4c59575f190d5a991292`。`fongmi` 分支 HEAD 仍为 `629ab68c2343457d1e323a2e786a9f0767a3b0ca`，本轮没有写入该分支。

### 2. 核对 repair 分支的完整仓库资产树
在 PR head 的 Git tree（1,822 项）中：
- `third_party/` 文件/目录数量为 0；
- 没有 `third_party/maven`、MPV Native assets 或 `lib-mpvplayer-release.aar`；
- `app/libs` 仅有 `hook-release.aar`、`tvbus-release.aar`；
- 另有 QuickJS runtime AAR，但与 MPV 播放器无关。
因此，当前 repair 分支尚未恢复 WebHTV 那套可复现依赖输入。

### 3. 用真实 CI 日志区分“依赖模块缺失”和“类缺失”
repair 分支最近可见的失败构建 #99（SHA `b7517b57f96592fb768e41ce7685b0d3e4166c0e`）的 `leanbackDebugCompileClasspath` 明确解析到了：
- `androidx.media3:media3-common:1.11.0-alpha01-fongmi`
- `androidx.media3:media3-exoplayer:1.11.0-alpha01-fongmi`
- 以及 datasource、decoder、extractor、HLS、DASH、UI 等同版本模块。
所以不能再把问题简单归结为“Media3 common/exoplayer 依赖没加上”。模块坐标确实在编译 classpath，但编译仍找不到 LG 要求的定制类；这是制品内容/API 契约不匹配。

### 4. 核对 CI 对 AAR 与源码入口的实测
#99 的诊断步骤逐项输出：
- `app/libs/lib-mpvplayer-release.aar`：MISSING
- `app/libs/lib-decoder-ffmpeg-release.aar`：MISSING
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java`：MISSING
- `app/src/main/java/androidx/media3/mpvplayer/MpvPlayerConfig.java`：MISSING
- `app/src/main/java/is/xyz/mpv/MPVLib.java`：MISSING
这不是推测，而是 CI 在该提交上的实际文件检查结果。Runtime 模块要求的两个 AAR 与 app 编译所需的 MPV Java 实现均未进入仓库。

### 5. 核对 WebHTV 的 Media3 制品规模与锁定来源
WebHTV 固定提交 `0eedf2f806dd569c95c82269945bb8ce30a5d495` 的 Git tree 中有 17 个 Media3 Maven AAR；`media-lock.json` 将 Media3 固定为 `1.11.0-alpha01-fongmi`，源仓库记录为 `fish2018/webhtv`、分支 `media/release-1.11.0-alpha01-fongmi`、commit `e3e922d5c01bc0b564849940fe589daf37360d15`，并为 19 个 Media3 patch 和关键 AAR/source JAR 记录 SHA-256。
这套 lock 可以作为依赖来源与完整性校验的研究样本；它不等于 LG 缺失的 MPV Player AAR。

### 6. 识别 WebHTV Maven 的边界
WebHTV Maven 负责提供 `androidx.media3:media3-*` 制品；`MpvPlayer.java`、`MpvPlayerConfig.java` 则位于 WebHTV app 源码树，不是 Maven 中的独立 `androidx.media3.mpvplayer` 坐标。LG 当前 settings.gradle 引用该固定 Maven URL，能解析 Media3 模块，却不能凭此得到 MPV Player、MPV JNI 或 Runtime 所需 AAR。

### 7. 对照 MPV Player API：不能直接把 WebHTV 代码当成 LG AAR
LG 当前 `MpvUtil` 采用 `new MpvPlayerConfig.Builder()`，并调用 `setDataSourceFactory`、`setDefaultFontDirectories`、`addConfigDirectory`、`setSubtitleLayoutDefaults`、`setProxyUrl` 等接口；LG 还通过 `new MpvPlayer.Builder(...).setVideoDecoderMode(...).setConfig(...).build()` 创建播放器。
WebHTV 的 `MpvPlayerConfig` 则使用 `MpvPlayerConfig.builder(context)`，配置面主要是 `configDir/cacheDir/caFile/hwdec/vo/gpuContext/gpuApi/ao` 等；其 `MpvPlayer` 构造方式是 `new MpvPlayer(context, config)`，并继承 `SimpleBasePlayer`。两边的 Builder、配置和播放器构造契约不同，不能直接复制 WebHTV 类文件后就认为兼容。

### 8. 核对 WebHTV Native 的完整性优势与移植风险
WebHTV 固定树中同时提交 arm64-v8a 与 armeabi-v7a 的 MPV native assets，包括 `libmpv.so`、`libplayer.so`、重命名后的 FFmpeg 库和 `libc++_shared.so`；native lock 固定 mpv-android commit `99a60ad2141d5ace94453590903c2c6b9a0a2443`、NDK `29.0.14206865`、Android API 24，以及 MPV/FFmpeg/libplacebo 等输入。WebHTV README 说明普通 Gradle 打包直接使用已提交二进制，只有修改 native/JNI 时才重建，并提供双 ABI ELF 校验脚本。
这给 LG 提供了可审计的构建方法参考，但不能将其 so/AAR 直接塞进 LG：JNI API、SONAME、DT_NEEDED、ABI、C++ runtime 和播放器 Java API 都需要成套匹配。

### 9. 复核 CI 失败是否已经产生 APK
repair #99 的 Java 编译任务失败，后续 Upload APK 被跳过；Recovery #103 属于另一条 `recovery/exoplayer-first` 分支，也在 Java 编译阶段失败，Actions artifact 列表为 0。两条分支的失败不能混为一个 PR 构建结果。当前没有可下载的 APK。

### 10. 检查解析测试与安全改造边界
WebHTV 树有大量 MPV 策略单元测试及双字幕 instrumentation tests，但没有发现 `LiveParserTest` 或针对 `api/parser` 的 parser tests。LG 的 `LiveParser` 仍将 JSON/M3U/TXT 解析、Live/Group/Channel 模型写入、catch-up/header/DRM 处理放在同一类。可安全推进的方向仍是先抽离 Android-free 解析 DTO/纯函数并建立 fixtures，再逐步验证 JSON、M3U、TXT；本轮不直接改解析行为。

## 本轮结论与下一步

1. 目前至少有两类相互独立的阻塞：MPV Player/FFmpeg AAR 与 Java/JNI 入口缺失；Media3 模块虽已解析，但 LG 编译需要的定制类并未由当前已解析制品满足。
2. WebHTV 是值得借鉴的“锁定源码 + patch + Maven AAR + 双 ABI native assets + 校验脚本”完整工程样本，但它的 MPV Java API 与 LG 5.9.3 调用面不同，不能作为二进制直接替换品。
3. 下一轮应优先把 #99 的缺失符号逐个归属到：Media3 fork 源码、LG 自定义扩展、MPV Player 模块、FFmpeg decoder AAR；同时寻找与 LG 5.9.3 调用契约一致的原始 AAR 指纹/构建来源。
4. 在拿到类签名、JNI 注册表和两种 ABI 的 ELF 依赖校验前，不恢复未知来源 AAR，也不以空壳类或随意升级 Media3 来压制编译错误。
5. PR #1 继续保持 Draft，不合并；`fongmi` 主分支保持不动。

## 变更与 APK 状态

本轮仅增加研究记录；没有修改生产 Java/Kotlin、Gradle、依赖版本、AAR、Native 资产或 workflow。该 Markdown 文件按当前 workflow 的 paths-ignore 规则不会触发 Android 构建。没有生成 APK。
