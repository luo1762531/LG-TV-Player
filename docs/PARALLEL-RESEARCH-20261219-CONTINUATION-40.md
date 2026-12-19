# LG-TV-Player 并行研究续报 40（2026-12-19）

## 本轮范围

只做只读源码审计与研究记录，目标分支 `repair/rtmp-classpath-fix`。未修改播放器实现、依赖、AAR 或 native 二进制；未触碰 `fongmi`，未合并 PR。

## 十项并行任务结果

1. **仓库与分支状态复核**：GitHub 当前可见分支包括 `fongmi`、`recovery/exoplayer-first`、`repair/media3-baseline`、`repair/rtmp-classpath-fix`。`fongmi` 当前 HEAD 为 `629ab68c2343457d1e323a2e786a9f0767a3b0ca`；研究分支 HEAD 为 `a3d9a7388610ecd4a4a8d027b5c69deb1208ecb5`。PR #1 仍 Open/Draft，base 为 `repair/media3-baseline`。
2. **CI 最新状态**：Actions 当前最新可见仍为 Run #117（2026-12-18，commit `923059d09ac78521a955a9cb8b0777407d61a9e4`），状态 failure。BuildSrc、取消门禁、MPV 输入诊断、Media3 classpath 诊断和 RTMP duplicate-class 检查通过；Leanback 与 Mobile Debug APK 编译均失败，APK 上传 skipped。后续仅 Markdown 记录不会触发 paths-ignore 下的 APK build。
3. **TVboxOSC 候选提交锁定**：`kukuqi666/TVboxOSC` 当前 main HEAD 为 `793e60e6b4f1fb607f728909e8c410eccfdeb736`，仓库许可证 AGPL-3.0，README/仓库说明已标注暂停更新。之前发现的两份 AAR 位于 `engine/core/libs`，但本轮仍未取得二进制字节计算独立 SHA-256，也未做 ELF/SONAME/DT_NEEDED 检验；不能称为已验证依赖。
4. **候选 AAR 配套机制核对**：TVboxOSC 根 `build.gradle` 对 `lib-mpvplayer-release.aar` 与 `lib-decoder-ffmpeg-release.aar` 分别计算 SHA-256 并拼成 `mpvRuntimeId`；`engine/core/build.gradle` 以本地 AAR 作为 engine 的 API 依赖，启用 arm64-v8a 与 armeabi-v7a，并绑定 NDK 29.0.14206865。这个 runtime 指纹机制可供 LG 借鉴，但它不证明候选包符合 LG 的 native 链接契约。
5. **候选 MPV Java API 对照**：TVboxOSC `MpvUtil` 实际使用 `MpvPlayer`、`MpvAndroidOptions`、`MpvPlayerConfig`、`MpvSubtitleOptions`、`MpvLibrary`，构造器为 `MpvPlayer.Builder(...).setDecode(...).setConfig(...).build()`。存在相同私有包命名空间只能证明 API 家族相似，不能证明 LG 调用的全部方法/签名存在；必须逐方法对照 LG 调用点及 AAR classes.jar。
6. **光盘菜单功能边界核对**：TVboxOSC 的 `MpvPlayerEngine.start()` 对交互式 BD-J 菜单明确返回“不支持”，仅对 BD-J 主标题准备后播放；HLS IO 错误有一次格式重试。它不能作为保留 LG 完整光盘菜单能力的直接替代实现。
7. **副字幕能力核对**：TVboxOSC 有副字幕选择状态、轨道候选和样式设置，也支持添加外部字幕；这只覆盖轨道选择/显示层。尚未发现与 LG 的字幕实时输出、字幕转录会话、OCR/翻译管线、位图与文本内容加载契约相等的证据，不能据此替换 LG 字幕模块。
8. **OwnTV 双端共享架构复核**：`ahXN00/OwnTV` 与 `OwnTV_Mobile` 都把共享播放引擎放在 `OwnTV_Core`，两端各自绑定 DI 与界面；TV 端用 libmpv 作为主全屏播放、Media3/ExoPlayer 用于 Live preview，移动端重用同一核心但单独处理 PiP、音频焦点、后台播放和投屏。这证明“双端 UI 分离、播放核心共享”有成熟公开架构先例；OwnTV/OwnTV_Core 均 GPL-3.0，仅作架构参考，不复制代码。
9. **OwnTV TV Surface/UI 生命周期复核**：`MpvVideoSurface` 通过 SurfaceHolder.Callback 将 Surface attach/detach 到播放器，并处理 Surface 尺寸、重建 token、帧率匹配和缩放布局；其播放器 HUD 把状态、Chrome、控件、对话框拆分。这些是 LG 未来自有 UI/播放器适配层可参考的边界设计，不是可直接移植的 Java 代码。
10. **FluxTV 可靠性机制复核**：`oaatiq/FluxTV`（GPL-3.0）用单实例 ExoPlayer、诊断事件和 RecoveryPolicy 管理直播播放；恢复策略有最大次数、指数退避、按 HTTP/播放错误类型缩短重试预算，并由稳定播放重置预算。可将该“有限恢复状态机”作为 LG 现有 Source/ParseJob/PlayerEngine 设计评审参考；不应另建重复解析器或无限重试循环。FluxTV 是 Media3 单引擎，不解决 LG MPV JNI/Runtime 缺失问题。

## 新的阶段性判断

- TVboxOSC 是目前值得继续做二进制审计的 MPV AAR 候选，但许可证 AGPL-3.0、项目暂停维护、AAR 字节级来源与 JNI 兼容性尚未闭环；暂不引入 LG。
- OwnTV 的共享核心模式比复制两套应用更适合 LG 的 TV/手机双端方向；可借鉴“核心引擎 + 平台外壳 + 独立 DI/Surface 生命周期”架构，但许可证要求先审查。
- FluxTV 的 bounded retry 可作为行为规格参考，不应替换 LG 现有的 Source/ParseJob 和 PlayerEngine 边界。
- CatTV/JetStream 的视觉方向仍单独保留：本轮没有把参考项目 UI 代码引入生产工程。

## 下一步十项

1. 取得 TVboxOSC 两份 AAR 的可校验二进制副本并计算 SHA-256。
2. 扫描 AAR 的 classes.jar，导出完整 public/protected 方法签名。
3. 比较 LG 所有 MpvPlayer/MpvPlayerConfig/MpvSubtitleOptions 调用点，形成逐方法兼容表。
4. 检查两份 AAR 的 ABI、ELF class、SONAME、DT_NEEDED、16KB page alignment。
5. 验证 FFmpeg AAR 的统一 `libffmpeg.so` 是否满足 LG runtime verifier，检查与 NextLib 的符号/SONAME 冲突。
6. 继续对照字幕实时输出、OCR/翻译、PCM capture、AudioClipReader 与字幕转录能力。
7. 逐项核对 BD-J/ISO 导航 API，明确候选包对交互式菜单的能力缺口。
8. 对照 OwnTV_Core 的核心接口，整理 LG TV/Mobile 共享播放核心的独立架构草图（不改生产代码）。
9. 将 FluxTV 有限重试状态机与 LG 现有取消/回退机制对照，找出可测试的行为契约。
10. 继续保持 PR #1 Draft；只有 TV/Mobile 编译、native ABI、功能回归和 APK artifact 全部验证通过后才考虑转 Ready。

## 当前结论

本轮为源码审计与文档记录，不是代码修复。Run #117 仍是最新已核实失败构建；没有成功 APK 或可下载 artifact 的证据。