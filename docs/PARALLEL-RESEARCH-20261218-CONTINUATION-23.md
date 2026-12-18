# LG-TV-Player 十项并行推进记录 — 2026-12-18（第 23 轮）

工作分支：`repair/rtmp-classpath-fix`
Run #114：`50270333141`，head `0238d0481476f29ff4aba61180acf74a064c933d`，仍在运行。
Run #115：`50270604874`，已因同分支更新被取消（并非编译失败）。
Run #116：`50271095111`，head `42af9145fe93fcefbb21f654df31cb60b0905564`，pending。
`fongmi` 分支保护 SHA 仍为 `629ab68c2343457d1e323a2e786a9f0767a3b0ca`。

## 本轮十项

1. **实测单元测试结果**：Run #114 JUnit artifact 已下载并检查。BuildSrc `MpvNativeLibrariesTest` 通过；CatVod 的 `CancellationRegistryTest`、`ParseCompletionGateTest`、`PlaybackGenerationTest` 三组测试均报告 0 failures / 0 errors。
2. **CI 诊断阶段**：Run #114 的 MPV 输入检查成功，Media3 compile classpath 检查成功。当前已进入 `:app:assembleLeanbackDebug`，尚未获得编译最终结论。
3. **Media3 Maven 仓库核查**：检查 webhtv 上游固定提交 `0eedf2f806dd569c95c82269945bb8ce30a5d495` 的 `third_party/maven/androidx/media3` 目录，确认存在项目使用的 17 个 FongMi 模块（common、container、database、datasource、datasource-okhttp、datasource-rtmp、decoder、effect、exoplayer、dash、hls、rtsp、smoothstreaming、extractor、session、ui、ui-danmaku）。Transformer/Muxer 不在该私有仓库中，LG 当前通过公开版本单独引入。
4. **依赖版本关系**：LG 当前使用 `1.11.0-alpha01-fongmi`，Transformer/Muxer 使用 `1.11.0-alpha01`。这是有意分开的依赖关系，不能粗暴地把所有 Media3 模块都替换成公开版本。
5. **上游 MPV 实现研究**：固定上游提交中存在 `androidx.media3.mpvplayer.MpvPlayer`（约 307 KB 的源码实现）及 `MpvPlayerConfig`，并有对应 `MpvPlayerEngine`。这说明 MPV 接入不只是一个 native AAR；还包含一个实现 Media3 `Player` 状态机、Surface、Tracks、MediaItem、事件、生命周期的完整适配层。仅凭 mpvlib AAR 的 `MPVLib` JNI 类不能替代它。
6. **MPV 适配边界**：上游 `MpvPlayerEngine` 将 mpv 播放器包装成 Media3 Player，并保留 ExoUtil 负责 MediaItem 构建；LG 后续应设计自己的 adapter，避免直接复制大块 GPL 源码或引入许可证冲突。
7. **双引擎路由**：再次核对 LG `PlayerEngineFactory`，CMG、SMB、MPV 不支持的 DRM 路径仍强制 Exo；MPV 只在设置启用且 Runtime 可用时选择。后续测试要覆盖上述三种回退情形。
8. **Mobile CI 独立性修正**：本轮发现上一版 Mobile 构建步骤在 Leanback 失败时会因默认 success 条件而跳过。已在 `.github/workflows/android.yml` 给 Mobile Debug 构建步骤增加 `if: always()`，确保 TV 构建失败时仍尝试编译手机版本；总体 Job 仍会保留 TV 的失败结论。工作流提交：`42af9145fe93fcefbb21f654df31cb60b0905564`。
9. **UI 方向**：TV 首页继续按 LG 自有品牌实现；CatTV 的视觉语言只做参考，JetStream 用于 TV 焦点与 Compose for TV 交互研究。本轮没有改 UI 代码。
10. **发布安全**：Run #114 仍未结束；Run #115 被新提交取消；Run #116 等待执行。尚未取得 Leanback/Mobile APK 工件，不能声称 APK 已生成。PR #1 保持 Open / Draft，`fongmi` 未修改。

## 本轮变更
- `.github/workflows/android.yml`：Mobile Debug 构建改为 `if: always()`，TV 构建失败后也继续尝试 Mobile 编译。
- 新增本轮研究记录。
- 没有改动生产播放器源代码、Media3 版本、MPV AAR、Native runtime 或 UI。
