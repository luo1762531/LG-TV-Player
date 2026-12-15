# LG-TV-Player 十项并行推进记录 — 2026-12-15（第 14 轮）

- 仓库：`luo1762531/LG-TV-Player`
- 工作分支：`repair/rtmp-classpath-fix`
- 核查起点 HEAD：`a5dec071deadf42c1bb145ca22842279bd6ed909`
- PR #1：Open / Draft；head 与上述 SHA 一致；base：`repair/media3-baseline`
- 保护分支 `fongmi` 未修改。
- 本轮只新增本报告；没有修改生产 Java、Gradle 依赖、Native 二进制或运行时打包逻辑。

## 十项并行核查

### 1. 分支、PR 与构建状态
通过 GitHub refs 与 PR API 重新核实：工作分支 HEAD 仍为 `a5dec071...`；PR #1 仍 Open / Draft，未合并。该 SHA 没有 push 或 pull_request 对应的 workflow run。不能把历史 Run #44、#99 或 #113 当成当前 HEAD 的构建结果。

### 2. Media3 Maven 源已经指向固定快照，不是简单漏配仓库
当前 `settings.gradle` 已声明本地 `third_party/maven`，并固定引用 WebHTV 的不可变快照：
`https://raw.githubusercontent.com/webhtv/webhtv/0eedf2f806dd569c95c82269945bb8ce30a5d495/third_party/maven`。
`gradle/libs.versions.toml` 使用 `1.11.0-alpha01-fongmi`。因此继续随意换 Maven URL 或重复升级普通 Media3 版本，不会自动补出私有扩展类。

### 3. PlayerEngine 接口仍直接泄漏私有 Media3 类型
重新读取 `app/src/main/java/com/fongmi/android/tv/player/engine/PlayerEngine.java`，确认其方法签名直接引用：
- `DecoderMode`、`DiscMenuController`
- `SubtitleContent`、`SubtitleOffsets`、`SubtitleSelectionState`
- `SubtitleTrackInfo` 及其 `LiveOutput`
- `TrackSelectionOverride`、`CueGroup`、`Consumer` 等公共/扩展类型

这意味着即使只保留 Exo 实现，编译器仍必须解析接口中的全部类型。只从 APK 中移除 MPV Native，不能解决这层编译错误。

### 4. PlayerEngineFactory 在编译期硬依赖 MPV
`PlayerEngineFactory.java` 同时导入 `androidx.media3.mpvplayer.MpvPlayer` 和 `MpvPlayerEngine`，创建 MPV 引擎，并调用 `MpvPlayer.supportsDrm(...)`。所以“默认选择 Exo”或隐藏 MPV 开关都不是编译隔离。真正隔离需要独立 provider/module/source-set 边界，并同步迁移 DRM 能力判断。

### 5. MPV 实现依赖的是大面积定制 API，不是一个播放器类
`MpvPlayerEngine.java` 的实际调用覆盖字幕抄本加载/重试/实时输出、PCM capture、音频直通、Dolby Vision 输出策略、视频输出切换、光盘菜单、运动插帧、结束时间裁剪等。WebHTV 的公开 MPV Player 不是 LG 的同接口实现；不能把一个同名 AAR 或一个 JNI 库视作完整替代。

### 6. 当前 app/libs 中没有所需 MPV/FFmpeg AAR
对当前提交的完整 Git tree 检查后，`app/libs` 只有 `hook-release.aar` 与 `tvbus-release.aar`。缺少：
- `lib-mpvplayer-release.aar`
- `lib-decoder-ffmpeg-release.aar`

仓库内也没有等价的 MPV Player Java source entry point。该缺失已被 Android workflow 的诊断步骤明确检查。

### 7. Runtime APK 打包输入与 app compile classpath 是两个独立问题
`runtime/build.gradle` 的 MPV profile 以 `app/libs/lib-mpvplayer-release.aar` 为主输入，并把 `lib-decoder-ffmpeg-release.aar` 作为 FFmpeg payload 输入。即使 app 编译类路径补齐，Runtime APK 仍需这两个真实、ABI 匹配的输入；反过来只补 Runtime payload 也不能让 Java 编译通过。

### 8. WebHTV 是可复现构建参考，但不能直接替换 LG 的运行时
WebHTV 文档展示了锁定 MPV、FFmpeg、libplacebo、NDK 的 native lock，分 ABI 构建 `libmpv.so` 与 `libplayer.so`，并检查 ELF 的 SONAME/DT_NEEDED。其默认做法是把 native assets 放在宿主 app 的 assets 目录；LG 则通过独立 Runtime APK 安装、兼容 ID 和宿主 `libc++_shared.so` 摘要校验来加载。两种装载契约不同，不能直接复制 assets 或绕过现有校验。

### 9. 当前 Android workflow 不会因 Markdown 报告提交而自动构建
`.github/workflows/android.yml` 有 `workflow_dispatch`，push 分支包括 `fongmi`、`repair/media3-baseline`、`repair/**`，但配置了 `paths-ignore: '**/*.md'`。所以研究报告提交不会触发 Android build。workflow 当前只运行 `assembleLeanbackDebug`，没有 Mobile build gate；即使将来 TV 构建通过，也还需单独验证 Mobile 变体。

### 10. 本轮实施决策：不制造假修复，先补齐真实 API 来源
本轮没有找到可证明与 LG 当前调用面二进制兼容的 MPV AAR/FFmpeg AAR，也没有找到可直接替换的完整 FongMi 私有 Media3 API 源码产物。因此不创建空类、不删功能、不复制 WebHTV 的不兼容 player 实现。下一步按以下顺序推进：
1. 对每个缺失 Media3 符号确定源仓库、模块、固定 commit、许可证与发布产物；
2. 先恢复共享 Media3 fork API，再处理 Exo 的 ISO/HLS/字幕/PCM 扩展；
3. 单独建立 LG MPV adapter/provider，并实现与当前 RuntimeModule 契约匹配的两 ABI native/runtime 包；
4. 补上 PlayerEngine/字幕/PCM 的 JVM contract tests；
5. 增加 Leanback + Mobile 构建门槛、APK 内容检查与设备播放回归；
6. 在上述验证通过前，PR #1 保持 Draft。

## 本轮变更与结果

- 新增本研究报告；未改生产代码或依赖。
- 未触发 Android build；当前没有新的 APK artifact。
- 最大进展：把“Media3 依赖解析”“PlayerEngine 编译 API”“MPV Java/JNI”“Runtime APK native payload”四个不同阻塞层进一步拆清，避免继续在 Maven 坐标或单个 AAR 上重复试错。
