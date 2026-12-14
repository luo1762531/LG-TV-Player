# LG-TV-Player 并行推进记录（2026-12-14 批次）

目标：在不触碰 `fongmi` 主分支、不丢失现有播放器能力、不用空实现掩盖缺失功能的前提下，继续拆解 LG 5.9.3 的构建与播放恢复工作。

## 本批次 10 项任务

### 1. 当前分支与 PR 状态复核
- 修复分支：`repair/rtmp-classpath-fix`；另有 `repair/media3-baseline`。
- PR #1（Draft，未合并）：https://github.com/luo1762531/LG-TV-Player/pull/1
- PR 当前描述记录的校验是 Run #44：BuildSrc 单测、MPV 输入诊断、Media3 classpath 诊断、RTMP 重复类检查通过；`:app:assembleLeanbackDebug` 仍因缺少私有 Media3/FongMi API、MPV Java bridge、FFmpeg decoder、ISO/HLS、字幕/PCM 合约而失败；无 APK artifact。
- 不把旧的 Run #99 与 PR 当前记载的 Run #44 混为同一次构建；需要在下一轮直接读取最新 workflow run 才能更新状态。
- `fongmi` 主分支保持不动。

### 2. Media3 标准依赖与 FongMi 私有 API 分界
- 当前修复分支使用 Media3 `1.11.0-alpha01-fongmi`，标准 Transformer/Muxer 采用 `1.11.0-alpha01`。
- 标准 Media3 依赖已配置；这不能补出 FongMi 私有类。
- FongMi/TV Issue #817 的维护者回复明确表示缺失 AAR/相关实现没有开源，并建议参考其他 fork：https://github.com/FongMi/TV/issues/817#issuecomment-7403543410
- 因此停止继续寻找“公开的原版 AAR 下载地址”作为主方案。改为独立实现 LG 自有兼容层，或选用有完整可审计源代码的替代引擎。

### 3. Runtime MPV 依赖缺口
- `runtime/build.gradle` 的 MPV 模块仍直接要求 `app/libs/lib-mpvplayer-release.aar`。
- 同一流程还将 `app/libs/lib-decoder-ffmpeg-release.aar` 作为 FFmpeg AAR 输入。
- 这些文件不在当前仓库公开源码中；不能通过增加 Maven 标准 Media3 依赖自动获得。
- 生产构建前必须确认两个 AAR 的 classes.jar、ABI、SONAME、DT_NEEDED、C++ runtime 与 ABI 对应关系。

### 4. MPV 替代库候选：Riteshp2001/mpvlibAndroid
- 仓库：https://github.com/Riteshp2001/mpvlibAndroid （library 分支）
- README 声明 MIT；API 24+；提供 MPVLib、Surface 视图、属性/事件 API、AAR 构建脚本；支持 arm64-v8a、armeabi-v7a、x86_64、x86。
- 当前 README 列出的 MPV/FFmpeg/NDK 版本较新，能作为独立 MPV/FFmpeg AAR 构建候选。
- 不可直接替换 LG 的 `androidx.media3.mpvplayer.MpvPlayer`：需要先核对 Kotlin/Java API、JNI 符号、Surface 生命周期、字幕轨道、PCM 获取、章节/轨道选择和运行时装载协议。
- MIT 仅覆盖该仓库所许可的代码；MPV、FFmpeg、libplacebo 等依赖需各自保留许可证与构建来源。

### 5. mpv-android 上游构建链
- 上游：https://github.com/mpv-android/mpv-android
- 公开发布说明提供 NDK、FFmpeg、libmpv、libass、libplacebo 等依赖的版本/提交来源，可用于建立可复现的 native lock 文件。
- 适合借鉴构建流程与版本锁定；不代表其 AAR 或 Java API 与 LG 的 FongMi MPV Runtime 兼容。

### 6. WebHomeTV 原生播放与 Media3 工程参考
- 仓库：https://github.com/webhtv/webhtv
- README 显示其有本地 Media3 Maven、MPV JNI 源码、双 ABI native assets、独立 MPV 构建脚本和依赖锁文件。
- README 标注 GPL-3.0。只借鉴架构、验证策略和可复现构建思路；在完成许可证评估前不复制其代码/补丁/二进制。
- 其仓库的 Media3 fork 与 MPV bridge 是分开的集成层，印证“Media3 标准依赖不能替代 MPV JNI/运行时”的判断。

### 7. JetStream 大屏产品与播放能力参考
- 仓库：https://github.com/wobuhui666/TV
- README 描述 TV / Mobile 两套界面、Exo/Media3 与 MPV 双内核、字幕/音轨、PCM 实时识别、HLS 时移、遥控焦点、来源搜索等功能。
- 可作为功能验收清单与产品体验参考，不直接迁移代码；当前根目录 LICENSE 文件未能从公开内容接口确认，复用前需逐文件核查许可证和来源。

### 8. TVBox 独立 Media3 项目参考
- 仓库：https://github.com/ZxxXinI/tvbox
- README/构建脚本显示 Kotlin、Jetpack Compose、Media3 ExoPlayer、TV 遥控操作、直播与点播；源码版本说明为 1.4.7。
- 可用于比较现代 Media3 播放器接线、TV 焦点与构建组织；不替代 CatVod/FongMi 的数据源体系。
- 根目录 LICENSE 文件未能确认；只作行为/架构参考，未经许可审查不复制源码。

### 9. LibreTV 的适用边界
- 仓库：https://github.com/LibreSpark/LibreTV
- AGPL-3.0；核心是 Next.js/Node Web 应用，使用 ArtPlayer/hls.js，支持多源聚合、M3U/XMLTV 直播、EPG、源健康度与换源测速。
- 对 LG 有价值的是“源健康度、单源超时、换源保留进度、M3U/EPG 数据模型”等产品思路；不是 Android 原生播放器或 Media3/MPV 可替换模块。
- 不把 AGPL Web 应用代码直接并入 LG Android 客户端。

### 10. 下一步实施顺序与验收门槛
1. 从 CI 最新失败日志导出完整缺失符号清单，按 Media3 common/text、Exo HLS/ISO、MPV、FFmpeg、PCM/字幕分组。
2. 先恢复不依赖 MPV 的 Exo 基础编译路径；不删除现有功能调用，不添加空 stub。
3. 逐个确定 LG-owned API 的数据模型与真实行为：字幕文本/位图、字幕偏移/轨道选择、PCM 采集、HLS 时移、ISO 导航。
4. 将 MPV 替代库做独立 spike：构建 AAR、检查四 ABI、验证 arm64 与 armeabi-v7a、Surface/seek/pause/track/subtitle/PCM；确认可行后再接入 Runtime。
5. 增加 Source/ParseJob 取消、超时、迟到结果与切源竞态测试；不再新增重复 resolver/retry 层。
6. 只有通过 Leanback + Mobile 编译、双 ABI native 检查、APK 安装/播放冒烟测试和 artifact 检查，才宣布 APK 可交付。

## 本批次结论
- 本批次完成 10 个方向的复核与替代参考筛选。
- 未修改生产 Java/Kotlin/C++/Gradle 代码；未把不兼容 AAR 或未经许可证审查的源码接入项目。
- 仅更新本研究记录；不会触发 Android 构建（当前 workflow 忽略 Markdown 变更）。
- 当前仍不能确认已生成可交付 APK。
