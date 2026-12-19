# LG-TV-Player 并行推进续报 43（2026-12-19）

## 本轮结论先行

本轮找到一个新的重要候选：`ctowl2018/NewTV2` 仓库把一整套 FongMi 定制 Media3 AAR 放在公开仓库的 `app/libs` 中（含 common、exoplayer、mpvplayer、FFmpeg decoder、UI 等）。这比只看到 Maven 依赖坐标更接近可验证的依赖来源。

但它基于 FongMi/TV 5.8.7，且明确采用了单一 EXO 引擎与字幕能力降级；它不是 LG 当前双引擎/实时音频/字幕/ISO 功能的直接依赖包。该仓库当前提交未找到 LICENSE 文件，不能把二进制直接复制进 LG 并当作可自由再分发的依赖。

本轮只做审计与证据归档，没有复制 AAR、没有改生产代码/Gradle、没有修改 fongmi 主分支，也没有生成 APK。

## 十项并行任务

1. **刷新 LG Actions**：最新可见 Run #117（ID `50273536777`，2026-12-18 10:11 UTC）仍为 failure；Run #116 同样失败，Run #115 cancelled。没有更晚的新构建。
2. **刷新分支与 PR**：`repair/rtmp-classpath-fix` HEAD 为本报告提交前的 `82b1614db784db151a692088773670a94369f77f`；`fongmi` 仍为 `629ab68c2343457d1e323a2e786a9f0767a3b0ca`。PR #1 仍 Open/Draft，未合并。
3. **审计 NewTV2 仓库与发布**：`ctowl2018/NewTV2` 基于 FongMi/TV 5.8.7，定位为 Android TV 点播项目；README 明确写明单一播放引擎、直播移除、第二播放内核移除、双字幕功能裁剪、mobile 不再编译适配。其最新可见 Release 为 `v5.8.7.NewTV2.20261218.123112`，发布 Leanback arm64-v8a 与 armeabi-v7a APK。
4. **盘点 NewTV2 AAR**：公开 Git tree 含 `lib-common-release.aar`、`lib-container-release.aar`、`lib-datasource-release.aar`、`lib-decoder-release.aar`、`lib-decoder-ffmpeg-release.aar`、`lib-exoplayer-release.aar`、HLS/DASH/RTSP、`lib-mpvplayer-release.aar`、`lib-ui-release.aar`、`lib-ui-danmaku-release.aar` 等 20 个左右本地 AAR。重要文件 Git blob SHA 与大小见下表。
5. **核对 NewTV2 依赖接入方式**：其 `settings.gradle` 使用 `flatDir { dirs "$rootDir/app/libs" }`，`app/build.gradle` 用 `fileTree(dir: "libs", include: ["*.aar"])` 直接加载本地 AAR，并排除 `lib-decoder-ffmpeg-release.aar`。因此它的 AAR 不依赖公开 Maven 坐标解析。
6. **确认 FFmpeg AAR 风险**：NewTV2 的 app/build.gradle 注释明确指出 `lib-decoder-ffmpeg-release.aar` 中 `libffmpeg.so` 与 classes.jar 版本不一致（JNI 初始化参数数量不一致），可能导致 JNI_OnLoad 注册失败与 CheckJNI abort；并因携带大体积不可加载 so 而排除。不能把“有 AAR 文件”当作“可直接安全使用”。
7. **检查兼容性降级实现**：NewTV2 把 `SubtitleContent`、`SubtitleSelectionState`、`SubtitleOffsets`、`DecoderMode` 改为 app 自有 compat 类型。源码注释明确说明其中 SubtitleContent 降级后不再有字幕抄本能力，统一返回 UNSUPPORTED；SelectionState 只是只读 UI 投影；DecoderMode 只是设置值类型。这是可参考的兼容层设计，但不满足 LG 必须保留完整字幕能力的要求。
8. **检查字幕加载候选**：`zhoujck/DIY_TvBox` 有 `DefaultSubtitleContentLoader` 与 `SubtitleTranscriptSession` 兼容实现，能通过 DataSource 下载外置字幕并用 Media3 parser 解析；注释也明确 embedded tracks（无外部文件）和不支持格式返回 UNSUPPORTED，播放轨本身不受影响；transcript-as-playable-track 路径仍 inactive。可作为外置字幕内容面板参考，不可冒充完整的内嵌字幕转录实现。
9. **检查缺失的实时音频/ISO 能力**：NewTV2 tree 未发现 LG 所需的 AudioPcmSource、TimedPcmBuffer、RealtimeAudioTranslation、DiscMenuController/ISO/BD-J 的独立兼容实现；README 又明确裁剪双字幕/第二内核。故它不能填补 LG 的 PCM 实时翻译、双引擎与 BD-J/ISO 依赖缺口。
10. **许可证与合并风险审计**：NewTV2 当前目标 commit 下 `LICENSE` 路径返回 404，未发现明确仓库许可证。FongMi issue #817 的回复原文为“沒有開源哦 請參考其他 fork 倉庫”，并关闭为 not_planned。现阶段只能将 NewTV2 作为可审计候选参考，不能未经授权把 AAR 当作可再分发依赖；也不能因它能编译就接受其功能裁剪。

## NewTV2 AAR 关键清单（Git tree 元数据）

| 文件 | 大小（bytes） | Git blob SHA |
|---|---:|---|
| lib-common-release.aar | 665,485 | `a4d35810e2f2cb3d35b62fe3ab162263926cdb88` |
| lib-exoplayer-release.aar | 3,027,490 | `87a2cd8877888b5c11786ec00a5c252d8d1a73aa` |
| lib-exoplayer-hls-release.aar | 272,851 | `d4adfadd50d1262820e9deee590788929e45e380` |
| lib-decoder-ffmpeg-release.aar | 27,831,856 | `a57af349ae9c39b1c2fd71b481e7d38efd61ce40` |
| lib-mpvplayer-release.aar | 15,032,957 | `eb094889a52517482669777fb88cdd5385bc462c` |
| lib-ui-release.aar | 369,324 | `8f8041e5f59ab0f0e7e353d2a5939da46b470bd8` |
| lib-ui-danmaku-release.aar | 2,070,259 | `4c6311f5cd009a135b363c8497b50dd6fb23f9b4` |

LG 当前工作分支的 `app/libs` 只有 `hook-release.aar` 与 `tvbus-release.aar`，没有上述 Media3/MPV AAR。

## 重要兼容性判断

- NewTV2 AAR 是 5.8.7 系列；LG 当前代码包含更多 5.9.0 / 新扩展接口调用，不能仅凭文件名或包名判断二进制兼容。
- NewTV2 已裁剪 MPV/EXO 双引擎与双字幕/音频翻译相关能力。它的成功构建不证明 LG 当前功能能在相同依赖下正常工作。
- NewTV2 的 FFmpeg AAR 明确被排除；不应把它加入 LG 的 `fileTree` 后期待所有 decoder API 都能工作。
- NewTV2 的兼容层对部分字幕 UI 返回 UNSUPPORTED，是降级而非功能实现。LG 的要求是保留功能，因此不能照搬这一退化策略。
- FongMi 对私有 AAR 的公开回复仍是“没有开源”，与当前没有可确认的官方 5.9.0 AAR 下载源相吻合。

## 下一轮十项任务

1. 通过可访问的 GitHub blob/对象途径取得 NewTV2 AAR 的二进制内容，在隔离环境检查 classes.jar 类清单与 JNI ABI；先不引入 LG。
2. 对比 NewTV2 AAR 的类清单与 LG 当前 imports，明确哪些 API 在 5.8.7 AAR 存在、哪些缺失。
3. 检查 NewTV2 的 `lib-mpvplayer-release.aar` 与 LG 当前 MPV native AAR 的版本、ABI、16KB 对齐、JNI 入口差异。
4. 检查其他 fork（含 DIY_TvBox、TVboxOSC、公开的 NewTV2 衍生分支）是否有更完整的字幕/PCM/ISO 源码与明确许可。
5. 查找是否有可复现的 Media3 私有分支构建脚本/源码提交，而不是只依赖预编译 AAR。
6. 为 LG 建立 API 覆盖矩阵：common、exoplayer、hls、ffmpeg、mpvplayer、ui、danmaku、ISO/BD-J、字幕、PCM。
7. 评估将 app compat 类型从 androidx.media3 命名空间移至 LG 自有包的影响，避免与未来依赖二进制重复定义。
8. 设计不依赖缺失私有 PCM 类的可验证音频采集备选方案，但必须保持播放音频不被破坏并实测时钟同步。
9. 对字幕 transcript loader 做外置字幕、内嵌字幕、位图字幕、延迟偏移、取消/重试的完整测试矩阵。
10. 只有在许可证、二进制兼容、ABI 与功能回归都通过后，才在修复分支做小步集成并触发 TV/Mobile 构建。

## 参考链接

- LG Run #117：`https://github.com/luo1762531/LG-TV-Player/actions/runs/50273536777`
- LG PR #1：`https://github.com/luo1762531/LG-TV-Player/pull/1`
- NewTV2 源码：`https://github.com/ctowl2018/NewTV2`
- NewTV2 Release：`https://github.com/ctowl2018/NewTV2/releases`
- NewTV2 AAR 目录：`https://github.com/ctowl2018/NewTV2/tree/350d6301e18c5a695d6bcc134859635b60882e2c/app/libs`
- DIY_TvBox 字幕 loader：`https://github.com/zhoujck/DIY_TvBox/blob/1ce2c56267cd743e2abc934f56ff36c6a03b0d4e/DIY/fongmi/app/src/main/java/androidx/media3/exoplayer/text/DefaultSubtitleContentLoader.java`
- FongMi AAR issue：`https://github.com/FongMi/TV/issues/817`
