# LG-TV-Player 并行推进检查点 — 2026-12-14（第 8 轮）

工作分支：`repair/rtmp-classpath-fix`  
PR：[#1](https://github.com/luo1762531/LG-TV-Player/pull/1)，仍为 open / Draft，base 为 `repair/media3-baseline`  
本轮核验分支 HEAD：`bb782eddfb371aa8eba249be60becdea4bbd5342`  
保护分支：`fongmi` 未修改。

## 本轮十项核查

### 1. 核验 PR 与分支状态
通过 GitHub PR API 重新读取 #1：head SHA 与当前修复分支 HEAD 均为 `bb782eddfb371aa8eba249be60becdea4bbd5342`；base 为 `repair/media3-baseline`；PR 未合并且仍为 Draft。此前的旧审计文档中记录过不同 head SHA，不能再把旧 SHA 当作当前状态。

### 2. 重新读取 App 的真实依赖配置
当前 `app/build.gradle` 使用 `libs.bundles.media3`、单独的 Transformer/Muxer、HDR Utils、NextLib Media3 扩展和 RTMP 数据源；RTMP 的 `io.antmedia:rtmp-client` 排除规则仍在。配置将非 Transformer/Muxer 的 Media3 依赖强制到 `1.11.0-alpha01-fongmi`。这只能保证依赖版本对齐，不能凭空补齐播放器私有接口。

### 3. 核对仓库中的 Media3 锁文件与第三方目录
重新读取当前分支完整 Git tree：没有发现 `third_party/` 路径，也没有发现此前猜测的 `third_party/media-lock.json` 或 `third_party/fongmi-repositories-lock.json`。因此，当前可直接证实的是 `settings.gradle` 指向一个本地 `third_party/maven` 路径（若工作树中存在）以及 WebHomeTV 的固定远端 Maven 快照；不能把远端快照的锁文件说成已提交在 LG 仓库。后续必须把远端锁文件、AAR、Sources 与哈希逐项核对后再做结论。

### 4. 核对 Media3 版本边界
`gradle/libs.versions.toml` 当前 pin 为：
- 主 FongMi Media3：`1.11.0-alpha01-fongmi`
- Transformer/Muxer：`1.11.0-alpha01`
- NextLib：`1.10.0-0.12.1-fongmi-softload-av3a-avs3-ffmpeg901-r5`

主 Media3 与官方发布的 Transformer/Muxer 是有意区分的坐标。不能用统一升级或统一降级来“试试看”，否则可能引入传递依赖版本冲突，仍不能解决缺失的 MPV/PCM/字幕私有接口。

### 5. 复核 LiveParser 的解析入口和副作用
`LiveParser.start(Live)` 根据响应内容分派 JSON、M3U 或 TXT；`text(Live,String)` 负责 M3U/TXT 解析并随后调用 `apply()`。M3U/TXT 解析会修改 Live、Group、Channel、Catchup 等 Android App 模型，且会处理换行归一、分组、频道 URL、UA/headers、catch-up 继承和中断标记。它不是一个只输入字符串并输出 DTO 的纯函数，因此现在直接添加普通 JVM 测试容易触碰 Android stub 或模型静态工厂。

### 6. 复核当前测试目录
当前 Git tree 中可见的测试主要是 BuildSrc 的 MPV native verifier 测试，以及 CatVod 的 CancellationRegistry、ParseCompletionGate、PlaybackGeneration 测试。没有发现 `app/src/test/**`、`LiveParserTest` 或 `app/test.gradle`；`app/build.gradle` 只是“文件存在时才 apply”。因此 parser 覆盖率仍是实际空白，现有取消/并发测试不能代替 M3U/TXT/JSON 解析行为测试。

### 7. 再核对 LG MPV Java API 与配置调用
LG 的 `MpvUtil` 直接构造 `MpvPlayer`、`MpvPlayerConfig.Builder`，并调用数据源工厂、字体目录、配置目录、代理、TLS CA、双字幕自动选择排除、字幕布局、Android 字幕选项、磁盘缓存、GPU/Vulkan 和运动插帧配置。此前对照 WebHomeTV/JetStream 已确认其播放器/配置 API 与 LG 不同；这轮没有证据支持简单换包名或复制单个 Player 类即可编译。

### 8. 再核对外置 MPV Runtime 打包边界
`runtime/build.gradle` 对 MPV Runtime 仍指向 `app/libs/lib-mpvplayer-release.aar`；工作流也显式检查 `lib-mpvplayer-release.aar` 与 `lib-decoder-ffmpeg-release.aar`。Runtime 使用 ABI flavor（arm64 / arm32），并排除 `libc++_shared.so`，这与宿主 Runtime 的 C++ 运行库契约相关。没有匹配来源、Java API、JNI ABI、FFmpeg 版本和双 ABI 证据前，不应复制其他项目的 so/AAR 或取消现有兼容性校验。

### 9. 核对 CI 实际门槛
当前 workflow 执行 BuildSrc 测试、CatVod 取消/并发测试、Maven endpoint 检查、MPV 输入诊断、Media3 classpath/重复类诊断，最后只构建 `assembleLeanbackDebug`。没有 Mobile APK 构建步骤；`paths-ignore: '**/*.md'` 会跳过纯文档提交。因此本检查点不会产生新的 Android 构建结果，也不能被误报为编译修复。

### 10. 扩大技术参考面但不移植代码
本轮公开检索再次确认 JetStream 是 Android TV/手机双界面、Media3 + MPV 的参考项目；另发现 mpvNova 是 Android TV-first 的 mpv-android 分支，提供独立 native build 指南与多 ABI 构建说明。两者都只能作为功能/构建方法候选，不能据项目介绍就认定与 LG 的播放器接口、外置 Runtime APK、许可证和双 ABI 负载兼容。WebHTV 固定 Maven 仓库仍是当前配置所引用的具体依赖来源，应继续以锁定提交和文件哈希审计，而非盲目改用其他项目。

## 本轮决策

1. 暂不改 Media3 版本、仓库地址或依赖解析规则。
2. 暂不移植 JetStream、WebHTV 或 mpvNova 的播放器类和二进制。
3. MPV 优先路线仍是恢复来源可追溯、与 LG Runtime 契约匹配的 Java/JNI/FFmpeg 组合；若无法恢复，就按功能组实现 LG 自有适配层。
4. LiveParser 先拆出无 Android 依赖的解析数据层，再补 M3U/TXT/JSON fixtures；不要为了“先有测试”写依赖 Android stub 的脆弱用例。
5. 下一次有意义的生产代码提交应针对已确认的缺失 API 来源或一个边界清楚、可测试的解析 seam，而不是空壳类。
6. PR #1 保持 Draft，不合并；`fongmi` 保持不动。

## 变更与构建状态

本轮是 GitHub 源码、构建配置、PR 状态和公开技术参考的核查记录，**仅文档变更**。没有修改生产 Java/Kotlin、Gradle 依赖、Runtime/native 二进制、签名、UI 或工作流。纯 Markdown 按当前 workflow 规则不会触发 Android 构建。**本轮没有生成 APK。**
