# LG-TV-Player 并行研究续报 39（2026-12-18）

## 本轮结论

本轮把调查重点从“继续寻找 FongMi 官方 AAR”转向“验证公开 fork 是否存在可审计的配套 AAR”。找到一个此前未纳入主线候选的仓库：`kukuqi666/TVboxOSC`。它的 `engine/core/libs` 目录公开包含：

- `lib-mpvplayer-release.aar`，14,669,818 bytes，Git blob SHA `5747b13b68203afd59d9e8a5556d55f68a1a15b0`
- `lib-decoder-ffmpeg-release.aar`，23,417,470 bytes，Git blob SHA `d5ec37f244cc20e71aa53019c62c848620a162c8`

仓库根许可证为 AGPL-3.0。根构建脚本会对这两个 AAR 计算 SHA-256 并拼成 MPV runtime ID，说明该 fork 至少把“播放器 AAR、FFmpeg AAR 必须成套”作为构建契约。该发现是**可进一步核验的候选来源**，不是已验证可直接放进 LG 的依赖，也没有把 AAR 复制进 LG。

## 十项并行核查

1. **FongMi 官方来源闭环**：复核 FongMi/TV #817。提问者明确列出两个缺失 AAR 和 FongMi 私有 API；维护者回复“沒有開源哦 請參考其他 fork 倉庫”。官方源码路线不再作为主搜索方向。
2. **旧问题线索复核**：FongMi/TV #778 只得到“fork 大佬主页的其他项目，自己补齐”和提问者“找到了”的回复，没有给出仓库或下载链接，不能据此认定找到的包就是同一版本。
3. **公开 AAR 候选发现**：在 TVboxOSC 找到上述两个同名 AAR，记录文件大小和 Git blob SHA；二者的文件 SHA-256 尚未独立计算。
4. **候选版本配套机制**：TVboxOSC 根 build.gradle 明确计算两份 AAR 的 SHA-256，形成 `mpvRuntimeId`；其 engine/core/build.gradle 将 AAR 作为本地依赖打包。这比来源不明的单独 AAR 更可审计，但仍需锁定提交、版本和二进制哈希。
5. **Java API 表面比较**：TVboxOSC 的 MpvUtil 使用 `androidx.media3.mpvplayer.MpvPlayer`、`MpvAndroidOptions`、`MpvSubtitleOptions` 和 `MpvPlayerConfig.Builder`，构建播放器使用 `MpvPlayer.Builder(...).setDecode(...).setConfig(...).build()`。与 LG 同属一组私有包名，值得作为 API 兼容候选；但 LG 使用 `setVideoDecoderMode` 及更丰富的 DataSource、字幕内容、字体、代理和运动插帧配置，不能仅凭包名认定二进制兼容。
6. **播放器功能缺口核对**：TVboxOSC 的 MpvPlayerEngine 展示了基本播放、音轨/字幕轨选择、副字幕、播放错误回退和播放生命周期；其代码明确对交互式蓝光菜单返回“不支持”，未见 LG 所需的字幕转录/实时输出、PCM 捕获、完整光盘菜单与 HLS 时移 API 证据。不能拿它的应用层实现覆盖 LG。
7. **LG Runtime APK 输入契约**：LG runtime/build.gradle 将 `lib-mpvplayer-release.aar` 作为 MPV 输入包，将 `lib-decoder-ffmpeg-release.aar` 作为 FFmpeg 配套输入；PrepareRuntimeTask 会从 MPV AAR 提取指定 ABI 的 `libmpv.so`、`libplayer.so`，并生成含文件 SHA-256 的 runtime.json。
8. **LG 原生 ABI/链接契约**：MpvNativeLibraries 要求 MPV AAR 的 `libmpv.so` 与 `libplayer.so` 均依赖统一的 `libffmpeg.so`，禁止依赖 `libmv*`/`libmw*` 或其他拆分 FFmpeg；`libplayer.so` 还必须依赖 `libmpv.so`。FFmpeg AAR 必须提供 `libffmpeg.so`、`libffmpegJNI.so`（以及存在时的 Dovi JNI），并检查 SONAME、DT_NEEDED、ABI 和 C++ runtime。
9. **WebHomeTV 原生方案复核**：WebHomeTV 有完整 MPV/FFmpeg native 构建脚本、锁定的 MPV/FFmpeg/NDK 输入及双 ABI assets；但其 native 产物采用 `libmvcodec.so`、`libmvformat.so`、`libmwscale.so` 等重命名拆分 FFmpeg。LG 当前 verifier 明确拒绝这些拆分依赖，因此 WebHomeTV 的现成 .so 不能直接塞进 LG Runtime。要采用必须重建为 LG 的统一 `libffmpeg.so` 链接契约并重新审查依赖冲突。
10. **许可证与行动边界**：TVboxOSC 仓库为 AGPL-3.0；WebHomeTV 仓库为 GPL-3.0。两者都可以作为审计/行为参考，但在评估分发、修改和源码提供义务前，不把其代码或二进制并入 LG。没有修改播放器生产代码，没有替换依赖，没有触碰 `fongmi`。

## 结论与下一步

- **优先验证 TVboxOSC 的两份 AAR**：先锁定 TVboxOSC 的 commit，再取得 AAR 文件并计算独立 SHA-256；列出 AAR 的 classes.jar API、JNI ABI、SONAME、DT_NEEDED、manifest/consumer rules。
- 对比 LG 的全部调用点，逐个确认 `MpvPlayer.Builder`、`MpvPlayerConfig`、`MpvAndroidOptions`、`MpvSubtitleOptions`、`MpvVideoEqualizer`、字幕内容/实时输出、PCM 和光盘菜单方法。缺失任何核心能力都不能直接替换。
- 对 FFmpeg AAR 单独核对统一 `libffmpeg.so` 与现有 nextlib 的 FFmpeg native 是否冲突，不能只看 AAR 文件名。
- 若 API/ABI/许可证均无法闭环，则回到 LG 自有 adapter + 可重建 native 的路线，而不是用空实现或降级功能通过编译。

## 当前状态

- 活动分支：`repair/rtmp-classpath-fix`
- 本轮只新增本研究文档；无生产代码、依赖或 native 二进制变更。
- `fongmi` 分支保持保护状态。
- PR #1 仍为 Draft/Open/未合并。
- 仍未确认 TV/Mobile APK 成功构建；不得把本轮 AAR 候选发现描述为 APK 已可生成。

## 证据链接

- FongMi #817：https://github.com/FongMi/TV/issues/817
- FongMi #778：https://github.com/FongMi/TV/issues/778
- TVboxOSC AAR 目录：https://github.com/kukuqi666/TVboxOSC/tree/main/engine/core/libs
- TVboxOSC 根构建脚本：https://github.com/kukuqi666/TVboxOSC/blob/main/build.gradle
- TVboxOSC MpvUtil：https://github.com/kukuqi666/TVboxOSC/blob/main/engine/core/src/main/java/com/kukuqi/tvbox/engine/player/mpv/MpvUtil.java
- TVboxOSC MpvPlayerEngine：https://github.com/kukuqi666/TVboxOSC/blob/main/engine/core/src/main/java/com/kukuqi/tvbox/engine/player/mpv/MpvPlayerEngine.java
- WebHomeTV MPV native build：https://github.com/webhtv/webhtv/blob/main/scripts/build_mpv_native.sh
- LG runtime build：https://github.com/luo1762531/LG-TV-Player/blob/repair/rtmp-classpath-fix/runtime/build.gradle
- LG MPV native contract：https://github.com/luo1762531/LG-TV-Player/blob/repair/rtmp-classpath-fix/buildSrc/src/main/groovy/com/fongmi/gradle/MpvNativeLibraries.groovy
