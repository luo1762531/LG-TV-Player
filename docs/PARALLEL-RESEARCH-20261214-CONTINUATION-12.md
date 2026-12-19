# LG-TV-Player 十项并行推进记录 — 2026-12-14（第 12 轮）

仓库：`luo1762531/LG-TV-Player`  
目标分支：`repair/rtmp-classpath-fix`  
核查分支 HEAD：`9d4c102b67e4bc44ee6b2edd37b8e456fefebdcf`  
保护分支：`fongmi`（HEAD `629ab68c2343457d1e323a2e786a9f0767a3b0ca`，本轮未修改）  
PR #1：Open / Draft / 未合并，base 为 `repair/media3-baseline`。

## 十项并行核查

### 1. 分支与 PR 状态
已重新读取远端 branches、PR 和 Actions。四条工作分支仍存在：`fongmi`、`recovery/exoplayer-first`、`repair/media3-baseline`、`repair/rtmp-classpath-fix`。PR #1 仍为 Draft。对 repair 当前 HEAD `9d4c102...` 查询 push workflow，没有返回对应构建；不能把历史 Run #113 当作当前 HEAD 的构建结果。

### 2. Run #113 的真实状态
Run #113（49301536405）包含两个独立 job：
- **Audit pinned FongMi MPV AAR：success**；
- **Build Android TV APK：failure**，失败点是 `:app:assembleLeanbackDebug`，上传 APK 步骤 skipped。
该 run 产生了 `LG-MPV-AAR-Audit` 和 `LG-TV-Player-JUnit-reports` 两个诊断 artifact；它们不是 APK。故目前仍没有可确认下载的 APK。

### 3. Media3 依赖诊断
现有诊断已证明 Media3 common/exoplayer 等模块能够从固定的 WebHTV Maven 来源解析；至少 `media3-common` 的 AAR 哈希与 WebHTV lock 记录一致。当前核心问题不是简单缺少 Media3 坐标，而是解析到的 AAR 不包含 LG 编译所需的私有/定制 API。不要再通过盲目添加同名依赖或升级版本来掩盖 API 缺口。

### 4. MPV Java API 与 AAR
LG 当前 MPV 调用面来自 FongMi/TV 5.9.3，不能用仅文件名相同的 AAR 认定兼容。repair 分支仓库树仍没有 `lib-mpvplayer-release.aar`、`lib-decoder-ffmpeg-release.aar`，也没有对应的 MPV Java bridge 源文件入口。WebHTV 的 MPV Java 实现是 app 源码，构造器和 Builder API 与 LG 不同，不是可直接替换的 Maven/AAR。

### 5. Native 与 FFmpeg 边界
MPV 的 libmpv/FFmpeg Native、Media3/NextLib 的 FFmpeg 扩展、以及 LG Runtime 所需 AAR 是不同交付物。不能把 NextLib 的 FFmpeg .so 当作 MPV runtime，也不能只检查文件名。恢复候选前必须对 arm64-v8a 和 armeabi-v7a 核对 JNI 注册、SONAME、DT_NEEDED、C++ runtime、ELF 对齐与 Java API 指纹。

### 6. AVBox 参考价值与许可证
[XiaochangXu/AVBox](https://github.com/XiaochangXu/AVBox) 是公开 Android 项目，仓库标注 AGPL-3.0，并说明其基于 TVBoxOS 与 FongMi/TV。它可继续作为手机端界面、源配置管理、播放器组织方式的研究参考；目前没有证据证明它提供与 LG 5.9.3 匹配的 Media3 私有类或 MPV AAR。没有完成许可证评估前，不复制其代码或二进制。

### 7. LibreTV 的定位
[LibreSpark/LibreTV](https://github.com/LibreSpark/LibreTV) 当前是 Next.js 影视聚合与观看平台，标注 AGPL-3.0，不是 Android 原生播放器内核。它有价值的可移植产品思路包括：点播源与直播源统一订阅、M3U/XMLTV EPG、跨源同名聚合、源健康检查、批量探活与源列表导入导出。应只把这些作为 LG 自有源管理功能的需求参考，不引入其 Web 播放层替代 Android 播放器。

### 8. 新发现的 OwnTV / MyIPTV 双引擎参考
[MyIPTV](https://github.com/kherio/MyIPTV) 的仓库说明其为 OwnTV fork，采用 libmpv + Media3 双引擎，核心库与 TV UI 分离；其说明标注 GPLv3。该结构可作为“播放器接口隔离、核心逻辑共享、TV/手机 UI 分离”的架构参考，但它与 LG 当前 Java/FongMi 5.9.3 代码体系不同，且 GPLv3 许可需要先评估，不能直接合并或照搬实现。

### 9. “流浪壳子”检索结果
本轮用精确名称及 GitHub 范围检索，没有找到足以确认项目身份、仓库地址和许可证的可靠结果。暂不将“流浪壳子”列为已验证代码来源；后续如有准确链接，再检查其源码、构建脚本、许可证和实际 TV 适配情况。

### 10. 实施顺序与安全边界
下一阶段按依赖关系推进，而不是堆空壳类：
1. 为每个缺失符号建立来源归属表（Media3 fork / LG app helper / MPV bridge / NextLib / Runtime）。
2. 优先恢复有可审计来源且能匹配 LG 5.9.3 API 的 app-owned helper 与测试。
3. 为 Exo/MPV 建立 LG 自有 engine capability/value-type 边界，避免 `PlayerEngine` 继续暴露 `androidx.media3.*` 私有类型。
4. MPV Java/JNI 与 Native 作为独立交付线核验，不与 Media3 AAR 混为一谈。
5. 添加 app 层播放器契约测试后，再分批迁移 PlayerManager 调用点。
6. 通过后分别构建 Leanback 与 Mobile，再做 ABI/APK 内容检查和设备回归。

## 本轮实际变更与结论
- 本轮只新增本研究记录；没有修改生产 Java/Kotlin、Gradle 依赖、AAR、Native 文件或 `fongmi` 分支。
- PR #1 保持 Draft，不合并。
- 没有新的当前 HEAD 构建结果；没有生成 APK。
- 下一轮继续并行推进十项，重点转向“缺失符号逐项归属 + LG 自有兼容接口的最小可测试实现”，同时继续寻找与 5.9.3 匹配的 MPV/JNI 原始来源。
