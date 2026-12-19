# LG-TV-Player 并行推进检查点：迁移前置门槛与当前 CI 状态（2026-12-14）

目标分支：`repair/rtmp-classpath-fix`。本记录基于 GitHub 当前 PR、分支文件和提交数据。没有修改生产源代码、Gradle、Workflow 或 `fongmi`，没有合并 PR，也没有声称 APK 已生成。

## 十项检查

1. **PR head 与基线重新确认。** PR #1 为 Open、Draft、未合并，head 为 `repair/rtmp-classpath-fix` / `9527645e3b2d25a54e1a6b4840c4b948ccc36da4`，base 为 `repair/media3-baseline`。PR 当前 mergeable=false。此前文档中的旧 head `4e8363c` 已过时。

2. **当前 head 的 CI 状态。** 对 head SHA 查询 pull_request workflow runs，返回空数组。PR workflow 对 `**/*.md` 配置了 `paths-ignore`，所以最近的文档提交不会触发 Android 构建。不得把 Run #44 或其它旧 run 当成 head `9527645` 的验证结果。

3. **最新可确认的构建结论。** PR 描述记录 Run #44（`49057724763`）在 `d29c65e` 上失败：BuildSrc、MPV input diagnostics、Media3 classpath diagnostics 和 RTMP duplicate-class check 通过；Leanback APK 编译失败；APK upload skipped。该结果只说明该旧 SHA，当前 head 尚无构建证据。

4. **分支文件与 PR base 的差异。** PR head 是修复分支，base 是另一个修复分支 `repair/media3-baseline`，不是 `fongmi`。这意味着 review/merge 前要核对 base 中的提交是否包含预期基线，不能仅凭 PR 标题或“ahead”数量判断能否安全合并。

5. **PlayerEngine 公共接口的真实耦合。** 当前接口导入 Media3 fork 的 `DecoderMode`、`DiscMenuController`、`SubtitleContent`、`SubtitleOffsets`、`SubtitleSelectionState` 和 `SubtitleTrackInfo`。这些类型会让 app 层即使只需要共享播放语义，也必须解析 FongMi 私有 API。迁移应先新增 LG-owned 类型，再逐调用点改签名，不应一次性重命名或删方法。

6. **现有默认行为的风险。** `PlayerEngine` 已有默认 `null`、空列表、`UNSUPPORTED`、`false` 或空方法。它们可能是可选能力，也可能掩盖某个引擎缺少必要实现。迁移时要先建立能力矩阵，把每个默认行为标注为“合法可选”“必须实现”或“需要显式状态”，不能再通过新增默认空实现扩大隐藏故障面。

7. **Exo 与 MPV 的编译依赖不是同一层。** `PlayerEngineFactory` 直接 import `androidx.media3.mpvplayer.MpvPlayer` 并调用 DRM 能力；它也直接创建 `MpvPlayerEngine`。但 MPV 引擎还依赖 MPV config、EDL、音频直通和视频输出 API。先只把工厂改成反射并不能让 app 脱离 MPV 编译依赖，因为 MPV engine 源文件仍然参与 app 编译。需要真实的独立 Gradle adapter/source-set 边界。

8. **Exo 仍依赖 fork 的非标准能力。** Exo engine 依赖 Dolby Vision policy、decoder mode、FFmpeg motion interpolation、ISO navigation、字幕 transcript/live output、PCM capture 等。标准 ExoPlayer 可以作为底层，但不能证明这些扩展已被公开 artifact 提供。逐项替换时需要对应真实实现和回归测试。

9. **测试基础设施缺口。** 现有审计记录指出 app 模块没有 `app/src/test` 和 `app/src/androidTest` 测试树；目前可见的 JVM 并发测试主要在 `catvod` 与 BuildSrc。新增播放器迁移之前，至少要有 app JVM 契约测试；需要设备验证的 MPV Surface、字幕轨道和 PCM 路径再单独接入 instrumentation。不要在编译基线未恢复时添加一批无法执行的设备测试。

10. **本轮确定的安全实施顺序。**
   - A. 为字幕、PCM、时移、ISO/Disc、解码能力建立 LG-owned contract 和 capability 状态。
   - B. 先迁移 `PlayerEngine` 公共签名与调用方；保持旧实现可编译期间不删除旧能力。
   - C. Exo adapter 逐项实现 contract，并对字幕、PCM、时移、章节/菜单做契约测试。
   - D. MPV adapter 独立成模块；只有 bridge 和 native runtime 输入通过 ABI/JNI/SONAME/DT_NEEDED/C++ runtime 检查后才注册。
   - E. 先恢复 Leanback Debug APK，再补 Mobile Debug APK、两种 ABI 的 artifact 核验和安装冒烟。
   - F. PR 从 Draft 转为 Ready 之前，必须有当前 head 的成功 CI、APK artifact 和许可证/二进制来源清单。

## 本轮结论

- 没有新的当前 head Android build 结果；APK 仍未被证实可交付。
- 没有修改 Java/Kotlin/C++/Gradle/Workflow 文件。
- 没有添加 stub、没有移除字幕/PCM/时移能力、没有改变双内核策略。
- `fongmi` 主线未触碰；PR #1 继续保持 Draft。
- 下一次代码修改应从 LG-owned player contract 的最小可测试切片开始，而不是再次改依赖版本或增加纯诊断 workflow 步骤。
