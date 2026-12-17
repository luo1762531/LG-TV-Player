# LG-TV-Player 十项并行推进记录 — 2026-12-17（第 18 轮）

仓库：`luo1762531/LG-TV-Player`
工作分支：`repair/rtmp-classpath-fix`
当前分支 HEAD：`3539301d1388d7c4e2090664c32ebd280ff08546`
PR #1：Open / Draft / 未合并；base `repair/media3-baseline`；head 同上。
保护分支：`fongmi`（本轮未写入）。
范围：远端只读核查 + 本报告；没有修改生产代码、Gradle、AAR、Native 或工作流。

## 十项并行核查

### 1. 仓库与分支状态
GitHub 仓库仍可写，默认分支为 `fongmi`。repair 分支当前 HEAD 为 `3539301d...`。PR #1 仍为 Draft 且未合并。本轮没有向 `fongmi` 写入。

### 2. 当前 HEAD 的 CI 证据
分别按当前 HEAD 查询 push 与 pull_request workflow runs，均未返回对应记录。不能把历史 Run #44/#113 或其他 SHA 的结果算作当前 HEAD 成功。当前没有当前 HEAD 的 APK 构建成功证据。

### 3. PR #1 仍保留为 Draft 的理由
PR 描述记录的 Run #44 中 Build Android TV APK 失败，失败在 `:app:assembleLeanbackDebug` 编译阶段，APK 上传步骤被跳过。PR 的诊断任务通过不等于 APK 通过。继续保持 Draft，不合并。

### 4. Media3 Maven 坐标与私有 API 问题分离
当前版本目录固定 `1.11.0-alpha01-fongmi`，settings 已指向固定 WebHomeTV Maven 快照。既有审计记录显示 `media3-common` AAR 哈希与上游 lock 一致。因此不能把剩余问题简化为“再加一个 Maven 仓库”或“随便升级 Media3”。

### 5. PlayerEngine 接口泄漏范围
当前 `PlayerEngine` 直接暴露 `androidx.media3.*` 的 DecoderMode、DiscMenuController、SubtitleContent、SubtitleOffsets、SubtitleSelectionState、SubtitleTrackInfo，以及 TrackSelectionOverride、CueGroup 等类型。即使暂时不编译 MPV，Exo 和 app 公共接口仍会解析这些类型。下一步应按行为和数据语义拆边界，不能靠空类或固定 null 通过编译。

### 6. FongMi 私有 API 的来源结论
既有对 FongMi/TV#817 的核查记录显示，维护者说明相关 AAR/私有 API 未开源并建议参考其他 fork。公开 Media3 仓库不能提供 LG 当前需要的全部私有契约。不得提取、重新分发未获授权的官方闭源 AAR，也不得伪造 `androidx.*` 类。

### 7. MPV PCM 的可复用底层证据
第 16 轮已把 FongMi AAR 对应源码固定到 mpvlibAndroid commit `70e5f5cf85b4e192d6ba3e0ce32fb84537be8e33`，确认 JNI 有 PCM 支持检测、启停与读取入口，并有带时间戳/格式/plane/generation 元数据的有界队列。它可作为 LG 自有 PCM adapter 的底层候选；仍需完成元数据解码、平面/交错转换、溢出和生命周期测试。

### 8. MPV Player bridge 与 Runtime AAR 仍是独立阻塞
第 17 轮确认公开 WebHomeTV-derived fork 有 MPV SimpleBasePlayer 实现，但其源码与 app 设置、缓存、ISO、诊断等强耦合，且仓库为 GPL-3.0；它不是可直接放进 LG 的通用 AAR。LG runtime 仍期待 `lib-mpvplayer-release.aar` 与 `lib-decoder-ffmpeg-release.aar`，必须分别解决 Java bridge、JNI/native 产物和 Runtime 加载契约。

### 9. CatTV / JetStream UI 参考线索
本轮公开检索定位到 `wobuhui666/TV` 的 JetStream 项目，仓库当前默认分支为 `ui/apple-tv-redesign`，标注 GPL-3.0。它是可继续观察的大屏 UI 方向参考；本轮未复制其布局、图片或代码。LG 当前 Leanback 首页仍是顶部 Logo/标题/时钟 + Leanback VerticalGridView 的纵向列表骨架。可借鉴的方向是更清晰的侧栏/导航层级、焦点态卡片、首页 Hero/海报墙与内容分区，但需要在 LG 自有资源与实现中独立设计。搜索结果尚不能证明 JetStream 就是用户此前说的“CatTV”；若二者不是同一个项目，后续需要准确仓库链接再核对。

### 10. 本轮结论与下一轮实施门槛
- 当前仍没有可确认的 APK。
- 不做无来源的依赖替换，不降级字幕/PCM/ISO 功能，不复制 GPL-3.0 项目代码。
- 优先实施顺序：先列全 PlayerEngine 调用点与契约测试；再迁移可证明为 LG-owned 的纯值类型；单独设计 SubtitleTrackInfo/LiveOutput 与 DiscMenuController 行为接口；MPV bridge/runtime/native 独立推进。
- UI 另开独立设计任务，先产出 LG 自有首页结构与焦点状态规范，再改布局。
- 本轮只新增本报告，没有触发 Android build，没有生成 APK。
