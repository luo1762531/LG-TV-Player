# LG-TV-Player 十项并行推进记录 — 2026-12-14（第 13 轮）

仓库：`luo1762531/LG-TV-Player`  
工作分支：`repair/rtmp-classpath-fix`  
PR #1 当前 head（写入本报告前）：`055489c4988c98f4d941a11ad7c0c3cf96eb7557`  
PR base：`repair/media3-baseline`；状态：Open / Draft / 未合并。  
保护分支 `fongmi` 未修改。本轮没有改生产代码、Gradle、依赖或 Native 二进制。

## 十项并行核查

### 1. PR 与当前构建证据
通过 GitHub API 重新读取 PR #1，确认 head 是本轮前一轮报告提交，PR 仍 Draft / Open。查询该提交的 push workflow 未返回当前 HEAD 构建记录。历史 Run #113 以及 PR 描述中的旧 Run #44 都不是当前 HEAD 的成功构建证明；目前没有可确认的 APK。

### 2. 精确复核 PlayerEngine 的类型泄漏
当前 `PlayerEngine.java` 直接暴露多个 `androidx.media3.*` 私有类型：`DecoderMode`、`DiscMenuController`、`SubtitleContent`、`SubtitleOffsets`、`SubtitleSelectionState`、`SubtitleTrackInfo`，以及 Media3 的 TrackSelectionOverride/CueGroup/Consumer。即使只构建 Exo 引擎，Java 编译仍必须解析这些接口类型。因此必须先处理接口边界，而不是只修 MPV Factory。

### 3. 将缺失符号按语义分组
- **可考虑成为 LG 自有值对象/枚举**：DecoderMode、SubtitleSelectionState、SubtitleOffsets、SubtitleContent。它们表达设置、选择快照、偏移量或字幕内容数据。
- **不能用普通 DTO 替代**：DiscMenuController（光盘菜单控制行为）、SubtitleTrackInfo.LiveOutput（字幕轨实时输出契约）、TrackSelectionRestorer（轨道恢复策略）、IsoDiscPreparation/HlsPlaybackTimeline/AudioClipReader 等执行型接口。
- **需保留 Media3 公共类型**：TrackSelectionOverride、CueGroup、Player/Format 等，除非有单独且经过测试的抽象理由。
禁止在 `androidx.*` 包名下自行造类，也禁止用空方法或固定 null 把编译错误藏起来。

### 4. NewTV2 的兼容值类型参考已读到源码
在 NewTV2 固定提交 `350d6301e18c5a695d6bcc134859635b60882e2c` 中，发现并逐个读取：
- `player/compat/DecoderMode.java`：AUTO/HARDWARE/SOFTWARE/FFMPEG 枚举；
- `player/compat/SubtitleSelectionState.java`：以 TrackSelectionOverride 表示主字幕选择快照；
- `player/compat/SubtitleOffsets.java`：不可变的主/次字幕毫秒偏移；
- `player/compat/SubtitleContent.java`：字幕内容状态与 Entry 数据模型。
这些源码证明 app-owned 类型边界在技术上可行，但不代表可原样搬入 LG；须先审查许可证、字段语义、持久化键和调用方行为。

### 5. NewTV2 的功能取舍已从 README 交叉确认
该项目 README 明确说明其基于 FongMi/TV 5.8.7，采用单一播放引擎；移除了直播、第二播放内核、壁纸/双字幕能力，且 mobile 形态不再编译适配。其 `SubtitleContent` 文档也明确说字幕抄本统一 UNSUPPORTED。故它可作为“如何把值类型移出 Media3 私有包”的结构参考，不能作为 LG 保留双引擎、直播、双字幕和字幕抄本能力的整体代码基线。

### 6. SubtitleTrackInfo 缺少可直接复用的 NewTV2 对应类
在 NewTV2 固定提交中，仓库搜索未找到 `SubtitleTrackInfo` 的 app-owned 兼容类。LG 当前接口还使用 `SubtitleTrackInfo.LiveOutput`。下一步必须根据 LG 实际消费者需要，设计独立的 track metadata 与 live-output callback contract；不能仅照抄 NewTV2 的四个值类型就认为字幕 API 已迁移完成。

### 7. DiscMenuController 不能被误当成普通设置 DTO
LG Exo 侧使用 ISO navigation controller，MPV 侧直接把播放器对象作为 DiscMenuController 返回。NewTV2 虽然 UI 仍出现 disc-menu 按钮文案，但它已不保留 LG 当前双引擎的完整控制器 API。LG 若迁移该接口，应保留导航状态、菜单项/按键动作、生命周期与播放器状态同步；不能用空控制器让 UI 编译通过。

### 8. MPV 原始桥接来源再核查
LG `PlayerEngineFactory` 在编译期直接导入 `androidx.media3.mpvplayer.MpvPlayer` 并调用 `supportsDrm`；`MpvPlayerEngine` 还依赖 PCM capture、motion interpolation、disc datasource、Dolby Vision、字幕内容等定制方法。全局代码搜索这些方法时，能定位到 FongMi app 的调用点，但没有发现公开 MPV Player bridge 源码仓库可供直接恢复。官方公开仓库也不能因同名 AAR 文件而证明 API/JNI 匹配。

### 9. WebHTV / webhtv-mys 新增研究线索
公开的 WebHTV 文档显示其将 MPV native 与 JNI 分开管理：固定 MPV/FFmpeg/NDK 输入，分别维护 arm64-v8a 与 armeabi-v7a，提供构建脚本和 ELF/SONAME/DT_NEEDED 校验；JNI 源码变化才单独重建 `libplayer.so`。这是比“直接拷贝一个 AAR”更可靠的构建可追溯性样本。
但该项目的 MPV Java/JNI 实现与 LG 的 5.9.3 调用面仍未完成方法级兼容证明，且当前 GitHub connector 无法从该 upd.dev 镜像路径读取完整文件内容。本轮只登记为研究参考，不复制其 so/AAR。

### 10. 下一步实施切片与验证门槛
建议先做一个独立、可回滚的小提交：
1. 仅迁移 `DecoderMode`、`SubtitleSelectionState`、`SubtitleOffsets` 这类可证明为 app-owned 的纯值类型，并补充 equals/hashCode/持久化兼容测试；
2. 对 `SubtitleContent` 先写完整状态/入口消费者清单，确保保留 transcript 的 COMPLETE/PARTIAL/TRUNCATED/ERROR 行为，不能采用 NewTV2 的 UNSUPPORTED 降级；
3. 单独设计 SubtitleTrackInfo/LiveOutput 与 DiscMenuController 的行为接口；
4. 把 MPV provider 移出 Exo 编译源集，只有拿到可审计 bridge 与 native inputs 后再恢复 MPV；
5. 分别执行 app JVM tests、Leanback Debug、Mobile Debug、双 ABI native/ELF 检查与设备字幕/PCM/ISO 回归。
在这些门槛通过前，PR #1 保持 Draft，不合并。

## 本轮变更
- 仅新增本研究报告；无生产代码、Gradle、依赖、AAR、Native 或 `fongmi` 分支改动。
- 本轮没有触发 Android build，也没有生成 APK。
- 本轮主要新增价值：将 NewTV2 的“可迁移纯值类型”与“被明确删掉的播放能力”区分开，避免误把精简版当作 LG 的完整修复方案。
