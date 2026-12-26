# <img src="tools/animtrial/brand/frames.svg" width="36" height="36" alt=""> AnimTrial

[English](README.md) · **简体中文**　 /　 v0.5.0-beta.1（预发行版）　 /　 Record. Compare. Review.

**在浏览器里对比 UE5 Motion Matching 动画测试。** 同样是松开前进键，为什么有时第一人称镜头会穿进身体？打开 Recorder JSON 或七列 CSV，对照两次急停的动画位置，找到值得回看的画面，再导出人工复核结果。

**[在线体验](https://bruce-xzzx.github.io/AnimTrial/)**　·　[下载离线工具包](https://github.com/Bruce-xzzx/AnimTrial/releases/download/v0.5.0-beta.1/AnimTrial-v0.5.0-beta.1-offline.zip)　·　[在 UE5 中采集](docs/stop_recorder.zh-CN.md)

复核无需安装 UE 或 Python。导入的文件只在浏览器本地处理。不支持导入视频、自动检测穿模或自动修复动画。

![新版界面的合成示例。T04 和 T08 在松键后时间轴重合，切到动画播放后分开，分布视图按人工结果分组。](docs/media/animtrial.gif)

### 先看同一次操作的两个时间

打开示例，**T04** 和 **T08** 已经选好。两次合成测试的镜头俯仰都是 −80°，只有 T04 被标注为穿模。

| 时间依据 | T04 | T08 | 怎么读 |
| --- | ---: | ---: | --- |
| 松键后 | 0.350 秒 | 0.350 秒 | 像秒表，从松开按键开始计时 |
| 动画播放 | 0.910 秒 | 1.550 秒 | 像视频进度条，看动画播到了第几秒 |

切换时间依据，就能看到播放位置相差 **0.640 秒**。薄荷绿和浅紫标识两次测试。点**分布**查看穿模、未见穿模和未知的数量。仅凭时间差无法判断穿模原因。

### 用自己的数据

1. 点**打开记录**，选择一份或多份 `gsr/1` 松键记录（如 `T0001.json`），也可以按[七列模板](tools/stop-review/template.csv)准备 CSV。想先试用，可打开[两份合成 JSON](tools/animtrial/fixtures)，保留原文件名。
2. 核对导入预检数量。**追加**另一次运行的记录，点**对比批次**。请检查两条记录的动画和编号，自动匹配可能选到不同动画。
3. 在工具外回看自己的画面，只标注有把握的结果。关闭前导出 CSV 并核对下载文件。**保留原始 JSON**，CSV 无法恢复全部帧、来源和搜索状态。

直读 JSON 默认选松键帧。`players[0].time_s` 是实际播放位置，导出到 `selected_time_s`。`search.time_s` 单独表示搜索命中时间。需要复核后续帧时，可选用 [Python 转换流程](examples/stop-recorder-synthetic/README.zh-CN.md)。[时间字段说明](docs/recorder_time_semantics.md) · [离线 HTML](tools/animtrial/AnimTrial.html) · [旧版 Stop Review](tools/stop-review/README.zh-CN.md)

### 采集自己的急停记录

[下载源码](https://github.com/Bruce-xzzx/AnimTrial/releases/download/v0.5.0-beta.1/AnimTrial-v0.5.0-beta.1-source.zip) → [编译 GASP Stop Recorder 0.1](docs/stop_recorder.zh-CN.md) → 录制一次急停 → 用 AnimTrial 打开 JSON。

采集需要 C++ 工具链。安装与 PIE 测试使用 Windows、UE **5.4.4** 和官方 GASP 5.4 标准样例，该环境无需 AnimBP 接线。Win64 Development 在另一套工程中验证。已验证范围限于主图单个 Motion Matching 节点和未分组的序列播放。[限制与编辑器退出说明](KNOWN_LIMITATIONS.md) · [测试范围](TESTING.md) · [UE 教程](docs/TUTORIALS.md)

### 项目来历与反馈

我是一名高中生，开发第一人称恐怖游戏时遇到偶发穿模。在私人工程里完成 149 次急停诊断后，我开始把排查经验整理成工具，项目原名 HorrorFirstPersonGASP-Tools。编程、测试和技术分析使用了 AI 辅助。

欢迎用最小合成示例[反馈问题](https://github.com/Bruce-xzzx/AnimTrial/issues/new/choose)。请勿上传私人记录或游戏资产。[参与贡献](CONTRIBUTING.md) · [发行说明](RELEASE_NOTES.md) · [MIT](LICENSE) © 2026 Bruce-xzzx · [授权范围](ASSET_LICENSES.md) · [第三方声明](THIRD_PARTY_NOTICES.md)
