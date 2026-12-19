# LG-TV-Player 十项并行推进记录 — 2026-12-18（第 20 轮）

仓库：`luo1762531/LG-TV-Player`  
工作分支：`repair/rtmp-classpath-fix`  
本轮核查 PR head：`b6f60bc8327e5e93d0dc7e700e311f7dee808572`（2026-12-17 02:13 UTC）  
保护分支：`fongmi` = `629ab68c2343457d1e323a2e786a9f0767a3b0ca`，未写入。  
PR #1：Open / Draft / 未合并；base 为 `repair/media3-baseline`。  
分支比较：repair 相对 fongmi ahead 246、behind 0。

## 十项并行核查

### 1. 分支保护与提交边界
重新核对 PR #1 head、fongmi 分支和 compare 结果。当前 repair 分支相对 fongmi ahead 246、behind 0；fongmi 仍停留在 `629ab68c...`。本轮仅新增本报告，不修改 fongmi。

### 2. 最新 CI 证据
仓库 Actions 最近一次可见运行是 Run #113（2026-12-14，代码 SHA `8c4764e7...`）：Build Android TV APK job 失败，失败步骤为 `:app:assembleLeanbackDebug`；APK 上传步骤跳过。并行的 “Audit pinned FongMi MPV AAR” job 成功。注意：Run #113 的 SHA 早于当前 PR head `b6f60bc...`，不能把它说成当前 head 的新构建。当前 PR head 仍没有成功 APK 的证据。

### 3. 工作流与依赖诊断
当前 repair 分支的 `.github/workflows/android.yml` 已执行 BuildSrc 测试、播放/解析取消门测试、MPV 输入盘点、Media3 compile classpath 检查、重复类检查，再执行 Leanback Debug APK 编译。诊断通过并不代表 javac 或 APK 已通过。

### 4. Media3 API 缺口
当前版本目录仍同时包含 FongMi Media3 变体与标准 Published Transformer/Muxer 依赖。此前 API recovery matrix 已确认标准 Media3 artifacts 不包含播放器私有扩展 API。下一步必须按真实调用点恢复/实现契约，不能再通过反复加标准 Media3 Maven 依赖期待私有类型自动出现。

### 5. Exo 播放链
保留 ISO/光盘导航、HLS 时间线、字幕轨道/字幕文本与位图、PCM 捕获、音频处理和预加载语义。任何接口拆分都要用调用点与行为测试证明等价；不接受空实现或静默降级。

### 6. MPV Java/JNI 链
LG 当前 MPV Engine 与 WebHomeTV/公开 MPV bridge 并非 API 兼容：播放器和配置调用面存在大量 LG 专有方法。应独立设计 LG-owned Java adapter、JNI contract 和 Runtime APK 输入，不能直接把其他项目的播放器类当成替换件。

### 7. Native / ABI / Runtime
继续保留 ARM64 与 ARM32 分开验证、ABI 元数据、SONAME、DT_NEEDED、host `libc++_shared.so` digest、兼容 ID 与 16 KB ELF 对齐门槛。Run #113 的 MPV AAR 审计 job 成功，只说明其审计流程成功；不能据此声称该 AAR 已可无缝集成到 LG。

### 8. CatTV UI 实地核查
确认用户提到的 CatTV 仓库为 https://github.com/cx342662/CatTV。README 包含 TV 首页与播放页截图；代码采用 Kotlin/Compose 页面，首页有可切换布局、Hero/Backdrop、海报卡片横向列表、搜索/源选择控件；主屏幕包含导航与页面切换结构。它的仓库许可证是 AGPL-3.0，README 明确说明项目基于 AVBox、TVBoxOS、FongMi/TV 二次开发。因此仅提取视觉设计观察，不复制代码、资源或品牌素材。

### 9. JetStream 官方 TV UI 参考
官方 Android TV JetStream 示例明确展示 TabRow、Carousel、TvLazyRow、ImmersiveList、TvLazyColumn、TvVerticalGrid、TV Material Surface/Card 与焦点轮廓。适合作为 LG 自有 TV UI 的焦点/遥控器行为和布局规范参考；不需要把整个示例应用搬入当前播放器。

### 10. OwnTV / FluxTV 参考与当前 LG UI 差距
OwnTV 采用 Compose for TV、双引擎（MPV + Exo/Media3）和 remote-first 架构，并将 Core 与界面拆分；其仓库为 GPL-3.0，适合研究架构边界，不直接移植代码。LG 当前 Leanback 首页仍是顶部 Logo/标题/时钟 + VerticalGridView 的纵向结构。后续 LG 首页应单独设计品牌导航、沉浸式焦点 Hero、横向内容行、播放继续观看区与清晰的 D-pad 焦点路径。

## 本轮结论与下一门槛

- 本轮完成分支、PR、CI、CatTV、JetStream、OwnTV 和当前首页结构的十项核查。
- 新增本报告；没有改动生产 Java/Kotlin、Gradle 依赖、AAR、Native 文件或工作流。
- 当前没有可确认的 LG APK 产物；PR 继续 Draft，不合并。
- 下一轮优先：抓取 Run #113 编译失败日志并按缺失 API 家族分组；建立 LG PlayerEngine 的完整接口/调用点表；选出第一批可独立、无损拆分的值对象与测试；并行形成 LG 首页的独立 UI 规格。
- 不改变 `fongmi`，不使用空实现，不删除现有播放能力。
