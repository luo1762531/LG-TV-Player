# LG-TV-Player 十项并行推进记录 — 2026-12-14（第 9 轮）

本轮工作范围：GitHub 分支状态、失败构建日志、Media3 依赖源、MPV Java API、JNI/native lock、LiveParser 和可借鉴项目。  
主工作 PR：[#1](https://github.com/luo1762531/LG-TV-Player/pull/1)  
PR head：`4861fa4b507056645925dfdcfd66f50736fb69aa`  
PR base：`repair/media3-baseline`  
PR 状态：open / Draft / 未合并。  
本轮没有向 `fongmi` 主分支提交内容。

## 十项核查

### 1. 区分两个不同工作分支，避免混淆构建结果
最新可见失败构建 #103 并不是 PR #1 的修复分支构建。它来自独立分支 `recovery/exoplayer-first`，提交 `459c58495483c47dcbe1b2c11ff56a491c6b5f07`，构建记录：[Actions #103](https://github.com/luo1762531/LG-TV-Player/actions/runs/49232046753)。PR #1 当前 head 仍是 `4861fa4...`。后续不能把 #103 的结果误报为当前 PR 分支刚提交的验证结果。

### 2. 读取 #103 的完整失败日志
通过 GitHub Actions Job 日志读取到 300 条 Java 编译错误行，失败发生在 `:app:compileLeanbackDebugJavaWithJavac`。主要缺失符号集中在 Media3 私有扩展、MPV、字幕/PCM 和 ISO/HLS 扩展。Actions #103 没有生成任何 workflow artifacts，APK 上传步骤未能产出文件。

### 3. 核对 recovery/exoplayer-first 的依赖源
该分支的 `settings.gradle` 只配置 Maven Central、Google Maven、`app/libs` flatDir 和 JitPack；没有配置 WebHTV 固定 Maven 快照，也没有本地 `third_party/maven` 源。其 `app/build.gradle` 直接添加官方 `androidx.media3:1.11.1` 的 ExoPlayer、Dash、HLS、UI、Session、Transformer、Effect 和 Muxer。

### 4. 明确“添加 Transformer/Muxer”为什么不够
#103 日志仍然报错缺少 `AudioClipReader`、`SubtitleContent`、`SubtitleOffsets`、`SubtitleSelectionState`、`DecoderMode`、`DolbyVisionOutputPolicy`、`DiscMenuController`、`MediaChapter`、`MediaEdition`、`HlsPlaybackTimeline`、`CueIndex`、`SubtitleTrackInfo`、`TrackSelectionRestorer`、`AudioPcmSource`、`PlaybackPcmCapture` 和 `TimedPcmBuffer` 等。它们不是仅靠添加标准 Transformer/Muxer 模块就能得到的 API。

### 5. 核对 recovery 分支的 AAR 实物
该分支 `app/libs` 当前只有 `hook-release.aar` 和 `tvbus-release.aar`，没有 MPV Player / FFmpeg 解码 AAR。与此同时 Runtime 打包规则仍然要求 `app/libs/lib-mpvplayer-release.aar` 和 `app/libs/lib-decoder-ffmpeg-release.aar`。因此该分支即使补齐标准 Media3 模块，也仍缺少 MPV Java/JNI 运行时输入。

### 6. 审计 repair 分支所使用的 Media3 来源
PR #1 所在 `repair/rtmp-classpath-fix` 分支的 `settings.gradle` 已指向固定 WebHTV 提交的 `third_party/maven` Maven 目录；版本目录锁定 `1.11.0-alpha01-fongmi`，Transformer/Muxer 则仍使用标准 `1.11.0-alpha01`。WebHTV 的 `media-lock.json` 进一步记录 FongMi Media3 源仓库 `fish2018/webhtv`、分支 `media/release-1.11.0-alpha01-fongmi`、提交 `e3e922d5c01bc0b564849940fe589daf37360d15`、18 项补丁哈希和多份 AAR/Sources 哈希。这个锁文件可用于追溯依赖，但不能证明它包含 LG 全部自定义 MPV/PCM API。

### 7. 对比 LG 与 WebHTV 的 MPV Config Builder
LG `MpvUtil` 通过 `new MpvPlayerConfig.Builder()` 配置数据源工厂、字体目录、配置目录、代理、TLS CA、双字幕自动选择、字幕布局、Android 字幕选项和磁盘缓存等。WebHTV 固定提交的 `MpvPlayerConfig` 使用 `MpvPlayerConfig.builder(context)`，公开配置项是 `configDir/cacheDir/caFile/hwdec/vo/gpuContext/gpuApi/ao/cache/demuxer...`。Builder 构造方式和方法集合均不同，不能通过替换 AAR 或改 import 直接兼容。

### 8. 对比 MPV Player 自定义接口
LG 的 `MpvPlayerEngine` 调用字幕内容加载/重试、字幕偏移、双字幕选择、PCM capture、字幕观察、光盘 DataSource、解码模式、Dolby Vision 输出策略、EndTrim 等扩展方法。WebHTV 的 `MpvPlayer` 是一个约 307 KB 的完整实现，继承 `SimpleBasePlayer`，拥有大量自己的策略与状态模块；但其公开自定义 API 与 LG 的调用契约并不相同。逐项对比没有得到一个可直接替换的兼容实现。不能把继承自 Media3 Player 的通用方法误当成 LG 私有接口已经存在。

### 9. 核验 WebHTV 的 MPV native/JNI 构建契约
WebHTV 的 `mpv-native-lock.json` 固定 FongMi/mpv-android 提交 `99a60ad2141d5ace94453590903c2c6b9a0a2443`、NDK `29.0.14206865`、Android API 24，并锁定 MPV/FFmpeg/libplacebo 等源输入。其 JNI README 说明 `libplayer.so` 是单独构建的 JNI 桥，针对 MPV 事件、Blu-ray ISO 和重命名后的 FFmpeg SONAME 有项目专属改动。JNI 目录的 MIT 许可证不等于整个 MPV/FFmpeg 二进制栈均为 MIT；逐项许可证与 ABI/ELF 兼容仍需单独审计。

### 10. 复核 LiveParser 和其他播放器参考
WebHTV 的 `LiveParser` 增加了可播放 URL 过滤和 meta-channel 过滤，但其模型修改流程与 LG 当前版本并非完全一致；固定提交的测试树中未发现专门的 `LiveParserTest`。WebHTV 的 MPV 策略测试很多，但不能替代 LG 自己的 M3U/TXT/JSON 解析回归测试。mpvNova 可作为 Android TV 播放器 UI/解码设置的参考，但其 README 明确表示不支持手机/平板；官方 mpv-android 也明确说明项目本身不是可直接导入的 AAR 库。

## 本轮结论与下一步

1. `recovery/exoplayer-first` 的官方 Media3 1.11.1 路线没有恢复 FongMi/项目私有接口，#103 的 300 条编译错误证明它还不是可用 APK 构建路线。
2. `repair/rtmp-classpath-fix` 的固定 Media3 Maven 来源更接近正确版本基线，但 MPV Java/JNI AAR 与 LG 的自定义播放器契约仍需独立解决。
3. 不建议把 WebHTV 的整个 307 KB MPV Player 类、其 native 二进制或 mpvNova AAR 直接移植到 LG。
4. 下一步应先建立“LG 所需 API → 实际来源文件/AAR → 版本/哈希 → 运行时契约”的逐项矩阵；找不到来源的 API 才决定是恢复原 AAR，还是实现 LG 自己的适配层。
5. LiveParser 应先抽取 Android 无关的解析 DTO/逻辑，再做 M3U/TXT/JSON fixtures，不复制另一项目的整个 parser。
6. PR #1 保持 Draft；不合并，不修改 `fongmi`。

## 变更与 APK 状态

本轮仅提交研究报告，没有修改生产 Java/Kotlin、Gradle 依赖、AAR/native 文件、签名或 workflow。**没有生成 APK。**
