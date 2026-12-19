# LG 参考项目与 MPV 技术路线核查 — 2026-12-14

范围：当前 PR #1 的 head 分支 `repair/rtmp-classpath-fix`。本记录将参考项目分为“可借鉴设计”“可研究的技术实现”和“不可直接复制的代码”，不代表已经集成或通过播放测试。

## 本轮十项结论

### 1. WebHTV 是最值得继续研究的 MPV 工程参考
仓库公开了 `third_party/mpv-player-jni` JNI 源码、`scripts/build_mpv_player_jni.sh`、`scripts/build_mpv_native.sh`、`third_party/mpv-native-lock.json` 和 Media3 lock。它提供从固定源码构建 native 与 JNI 的完整路径，而不只是一个二进制 AAR。

参考： https://github.com/webhtv/webhtv

### 2. WebHTV native 方案有明确的重建成本
锁文件指定 NDK r29（29.0.14206865）、API 24，并固定 MPV/FFmpeg/libplacebo 等源码版本；构建脚本还包含大量补丁、依赖构建和 ELF 处理。LG 当前环境记录使用 NDK 28.2.13676358，不能不经验证就混用工具链或二进制。先做 ARM64 单 ABI 独立构建试验，再考虑 32 位。

### 3. WebHTV 的 MpvPlayer.java 不是可直接复制的通用库
该文件约 307 KB，继承 Media3 `SimpleBasePlayer`，但 imports 了大量 WebHTV 自有播放策略、缓存、ISO、LUT、诊断和设置类。即使 JNI 层可以研究，播放器适配层也必须由 LG 自己实现，不能把该文件原样搬进来。

### 4. OwnTV 证明双内核与自动回退是可行的架构方向
OwnTV 将 libmpv 和 Media3/ExoPlayer 放在一个 `PlaybackEngine` 抽象之后，提供多级 fallback；其公开说明将 MPV 用于广泛格式兼容，Exo 用于快速直播起播。LG 可以借鉴“按媒体类型/失败原因选择引擎”的架构，不必照搬其 Kotlin/Compose 实现。

参考： https://github.com/ahXN00/OwnTV

### 5. OwnTV 的许可证不适合作为默认代码底座
OwnTV 仓库声明 GPL-3.0。可以研究架构和公开行为；若要复制或改编代码，必须先评估 GPL 义务。LG 当前更稳妥的路线是自写 Java 适配层，保留独立 UI 和品牌。

### 6. LibreTV Android TV 适合借鉴影视浏览与遥控 UX
其公开功能包括多服务端搜索、详情选集、Media3 播放、收藏/历史、D-pad 焦点恢复、手机扫码选片与局域网遥控。它需要兼容的 LibreTV 服务端，不等同于 TVBox/CatVodSpider 通用多源生态。

参考： https://github.com/Aaminly/LibreTV-Android-TV

### 7. LibreTV Android 客户端采用 AGPL-3.0
可以参考功能边界和交互流程；若直接复制或改编代码，必须先处理 AGPL-3.0 的再分发/网络服务对应义务。LG 的多源内核应保持独立实现，避免误把单一服务端客户端当成可直接替换的播放器框架。

### 8. LG 已经具备 Mobile flavor，不是缺少移动端源码
当前 `app/build.gradle` 已有 `leanback` 和 `mobile` 两个 product flavor，并启用 arm64-v8a、armeabi-v7a ABI splits。当前 CI 只执行 `assembleLeanbackDebug`，因此缺的是 Mobile 构建验收任务，而不是先重做 Mobile 工程。

建议构建验证命令：`./gradlew :app:assembleMobileDebug --no-daemon`。只有在依赖编译问题解决后再加入正式 CI，避免把当前必失败任务加进主流水线。

### 9. LG 当前已经配置 WebHTV 的固定 Maven 仓库入口
根 `settings.gradle` 已加入 WebHTV 的固定 commit Maven URL；`app/build.gradle` 将 Media3 版本固定为 `1.11.0-alpha01-fongmi`。因此下一步不是盲目再添加 Maven 仓库，而是对照：
- LG 实际解析到的每个 Media3 AAR/POM/module；
- WebHTV `third_party/media-lock.json` 的 FongMi Media3 commit；
- LG Java 源码 import 的类是否真实存在于已解析 AAR；
- Gradle 缓存中实际 AAR 的 SHA-256。

未完成该逐项比对前，不应再添加重复仓库或强行升级 Media3 版本。

### 10. 采用分层移植，不复制整个参考项目
推荐路线：
1. **Exo 基线**：以 LG 当前 Exo 功能为准，先把 Media3 依赖和源代码 API 对齐。
2. **MPV native**：研究 WebHTV 的 lock/build/JNI；先单独验证 ARM64 native build 与 ELF。
3. **MPV adapter**：新建 LG 自己的 `SimpleBasePlayer` 适配层，先实现 Surface、生命周期、播放状态、轨道和错误回调。
4. **统一接口**：再把 LG 的播放器能力接口逐步从 FongMi 私有类型迁出。
5. **产品 UI**：LibreTV 仅参考焦点/搜索/选集交互；LG 保留独立视觉和现有 TV/手机双端。

## CI 证据补充（Run #113）

对 GitHub Actions Run `49301536405` 的失败 job `151696404920` 重新检查后，得到以下确定结果：

- Gradle 成功解析了 `androidx.media3:media3-common`、`media3-exoplayer` 等 `1.11.0-alpha01-fongmi` AAR；所以这不是“完全没有 Media3 依赖”。
- 工作流逐个扫描了 runner 缓存内 Media3 AAR 的 `classes.jar`，并未找到本项目检查的扩展类；编译器随后报出大量 `cannot find symbol`。
- 本次编译共出现 301 条 Java 编译错误，涉及至少 13 个源码文件。
- 主要缺失域包括：MPV Player / MPV subtitle loader、字幕内容与偏移类型、DecoderMode / DiscMenuController、PCM source / timed buffer、ISO / HLS 时间轴、SubtitleTrackInfo、AudioClipReader、CueIndex、TimeshiftTimeline、BDJ Runtime。
- MPV 审计步骤同时报告 LG 工作树中缺少 `app/src/main/java/androidx/media3/mpvplayer/MpvPlayer.java` 和 `MpvPlayerConfig.java`。

因此，当前真正阻塞不是只补一个 AAR 或一个 import。要先对齐整套 Media3 扩展 API 与 LG 源码版本；MPV Player 则必须独立补齐其适配层和 Native 依赖。不要通过空壳同名类掩盖编译错误。

Run #113 的 MPV AAR 静态审计 job 成功，只代表候选 AAR 文件/ABI/ELF 检查通过；不代表它提供上述 Media3 扩展 API，也不代表 APK 编译或设备播放成功。

## 本轮安全边界

- 只新增本参考项目审计文档。
- 不复制 WebHTV、OwnTV 或 LibreTV 的生产代码。
- 不新增或替换任何 AAR、SO、Media3 依赖。
- 不修改 `fongmi` 分支。
- 尚未完成 native 编译、APK 编译或真机播放验收。

## 参考链接

- WebHTV： https://github.com/webhtv/webhtv
- OwnTV： https://github.com/ahXN00/OwnTV
- LibreTV Android TV： https://github.com/Aaminly/LibreTV-Android-TV
