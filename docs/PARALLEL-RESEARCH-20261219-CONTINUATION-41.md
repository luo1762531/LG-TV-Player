# LG-TV-Player 并行推进续报 41（2026-12-19）

## 本轮执行范围

目标仓库：`luo1762531/LG-TV-Player`。
检查分支：`repair/rtmp-classpath-fix`。
用户已授权必要时修改 `fongmi`，但本轮经核对尚无安全、可验证的代码补丁，因此没有修改 `fongmi`，也没有修改任何生产代码或依赖。PR #1 保持 Draft。

## 十项并行任务

1. **分支保护与 HEAD 核对**：当前 `fongmi` HEAD 仍为 `629ab68c2343457d1e323a2e786a9f0767a3b0ca`；`repair/rtmp-classpath-fix` HEAD 为本轮开始时的 `e481d7f1ffeeb2b02752a4047752f8db742f349a`。分支清单仅见 `fongmi`、`recovery/exoplayer-first`、`repair/media3-baseline`、`repair/rtmp-classpath-fix`。本轮未写入主分支。
2. **PR 状态**：PR #1 仍 Open、Draft，head=`repair/rtmp-classpath-fix`，base=`repair/media3-baseline`。本轮没有改 base、没有合并。
3. **CI 状态刷新**：最新可见 Actions 仍为 Run #117（ID `50273536777`，2026-12-18，commit `923059d09ac78521a955a9cb8b0777407d61a9e4`），TV 和 Mobile APK job 均 failure；另一个独立的 `Audit pinned FongMi MPV AAR` job success。Run #117 仍没有 APK artifact。
4. **真实 Java 编译错误归类**：下载并解析 Run #117 TV job 日志。错误不是单一的 Media3 普通依赖缺失，而是多组定制 API / 适配类无法解析：`androidx.media3.mpvplayer.MpvPlayer`、`DiscMenuController`、`DecoderMode`、`SubtitleSelectionState`、`SubtitleContent`、`SubtitleOffsets`、`SubtitleTrackInfo`、`AudioPcmSource`、`PlaybackPcmCapture`、`TimedPcmBuffer`、`Pcm16MonoConverter`、`AudioClipReader`、`CueIndex`、`HlsPlaybackTimeline`、`DefaultSubtitleContentLoader`、`MpvSubtitleContentLoader`、`TimeshiftTimeline`、`BdjRuntime` 等。
5. **源码缺失核查**：对 Run #117 对应 commit 的完整 Git tree 做文件名检索，上述缺失类均没有对应源码文件；`fongmi` HEAD 的完整 tree 同样没有这些类。它们不能通过增加一个 import 或简单修复包名解决。
6. **MPV 原生 AAR 审计重新定性**：独立审计 job 下载的 `mpvlib-fongmi-1.1.11.2.aar` 含 arm64-v8a 与 armeabi-v7a 原生库（包括 `libmpv.so`、`libffmpeg.so`、`libplayer.so` 等），64-bit ELF PT_LOAD 16KB 对齐检查通过。**但 classes.jar 中没有 `androidx.media3.mpvplayer.MpvPlayer`**。所以“原生 AAR 审计通过”不等于“Java MPV API 可编译”，不能把这份 AAR 当作完整播放器依赖。
7. **FongMi Media 仓库核查**：公开的 `FongMi/media` 是 AndroidX Media3 源码仓库（Apache-2.0），其 release tree 未发现 LG 当前引用的 `DiscMenuController`、`SubtitleContent`、`AudioClipReader`、`MpvPlayer` 等扩展类。仅依赖公开的 FongMi/media release 不能满足当前源码。
8. **上游依赖边界证据**：检查 FongMi/TV issue #817。提问者曾报告 5.9.0 构建缺少私有 Media3/MPV 扩展 AAR 和 API；FongMi 回复“沒有開源哦 請參考其他 fork 倉庫”。这进一步确认不能假设上游公开 Media3 仓库包含这些私有扩展。
9. **开放源码候选核对**：检查 `Silent1566/webhtv`（GPL-3.0，当前 main HEAD `3f469e2fe51716c2068a13b9d48f61de34a89e0d`）。它有完整的 `androidx.media3.mpvplayer.MpvPlayer.java`（约 325 KB）和 `MpvPlayerConfig.java`，并在仓库内提供 `third_party/maven/androidx/media3` 本地 Maven artifacts；其 app 也使用本地 Media3 版本 `1.11.0-alpha01-fongmi`。但其 main tree 未见 LG 本轮日志中缺失的公共扩展类（如 DiscMenuController、SubtitleContent、AudioClipReader、TimedPcmBuffer 等），因此只能作为 MPV Java bridge 与本地 Maven 依赖布局的候选参考，不是 LG 的一键完整替代品。
10. **集成路线决策**：停止把 TVboxOSC / FongMi native AAR 当作完整 Java 播放器包；优先做“缺失 API 契约矩阵 + 开源实现可用性核查”。按模块拆为：MPV Java/JNI bridge；Media3 自定义 common/exoplayer API；字幕内容加载与字幕轨道信息；PCM capture/实时音频翻译；BD-J/Timeshift。每个模块必须有可审计源码、许可证、方法签名和测试后才接入。不要删除高级字幕、蓝光菜单或双引擎能力来换取表面编译成功。

## 本轮最重要的结论

- Run #117 的 Media3 classpath 诊断通过，仅表示常规依赖坐标可解析；并不验证所需扩展类存在。
- MPV AAR 的 native ABI/16KB 对齐已通过独立 job，但该 AAR 缺少 Java `MpvPlayer` wrapper。
- 当前项目的主要构建障碍是**未纳入仓库的私有/定制 Media3 API 与 MPV Java bridge**，外加音频字幕捕获链路缺失；不是简单的 Gradle SDK 配置问题。
- `Silent1566/webhtv` 提供公开 MPV bridge 与本地 Maven 依赖布局的参考，但仍缺少部分 LG 当前接口，且 GPL-3.0 许可证必须纳入合规审查。
- 主分支 `fongmi` 本轮没有任何改动；PR #1 仍 Draft；没有成功 APK。

## 下一轮十项

1. 对照 `Silent1566/webhtv` 的 `MpvPlayer.java` 与 LG 的 `MpvPlayerEngine/MpvUtil/MpvScriptSession`，生成 API 方法签名差异表。
2. 检查其 `MpvPlayerConfig`、`MPVLib` JNI wrapper、native build scripts 和锁文件，评估只借鉴公开实现的可行性。
3. 对照其本地 Maven `media3-common`、`media3-exoplayer`、`media3-transformer`、`media3-muxer` 的 POM/模块边界，查明 LG 当前定制 API 缺失范围。
4. 逐个审计 DiscMenuController/BD-J/Timeshift 的来源与接口，不以“菜单不可用”作为替代。
5. 审计 SubtitleContent/SubtitleOffsets/SubtitleSelectionState/SubtitleTrackInfo/CueIndex 的职责与兼容实现可能性。
6. 审计 AudioPcmSource/PlaybackPcmCapture/TimedPcmBuffer/Pcm16MonoConverter/AudioClipReader 的数据流、时钟和资源释放契约。
7. 确认字幕 OCR/翻译/双字幕与 MPV/Exo 两个引擎的共用边界。
8. 评估 GPL-3.0 参考实现的合规义务；只做独立实现或经明确许可的代码使用，不把仓库内容直接拼入。
9. 形成可分阶段的最小真实编译目标：先 common/exoplayer 核心，再 MPV bridge，再字幕/音频增强，再 BD-J/Timeshift。
10. 在修复分支提交第一组有测试覆盖的适配层后，分别触发 Leanback/Mobile 构建；只有两个 APK artifact 均成功才推进 PR。

## 证据链接

- Run #117：`https://github.com/luo1762531/LG-TV-Player/actions/runs/50273536777`
- PR #1：`https://github.com/luo1762531/LG-TV-Player/pull/1`
- FongMi issue #817：`https://github.com/FongMi/TV/issues/817`
- FongMi/media：`https://github.com/FongMi/media`
- Silent1566/webhtv：`https://github.com/Silent1566/webhtv`
