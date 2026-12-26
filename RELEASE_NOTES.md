# AnimTrial v0.5.0-beta.1 · Pre-release

**[Try AnimTrial](https://bruce-xzzx.github.io/AnimTrial/)** · [English guide](https://github.com/Bruce-xzzx/AnimTrial/blob/v0.5.0-beta.1/README.md) · [中文指南](https://github.com/Bruce-xzzx/AnimTrial/blob/v0.5.0-beta.1/README.zh-CN.md)

Open a GASP Stop Recorder trial in your browser, compare playback across runs and export your review. The viewer reads `gsr/1` JSON directly. No Python or Unreal installation is required to review a recording.

### Which file should I download?

- **[Offline toolkit](https://github.com/Bruce-xzzx/AnimTrial/releases/download/v0.5.0-beta.1/AnimTrial-v0.5.0-beta.1-offline.zip)** — extract the folder and open `AnimTrial.html`. Includes two synthetic JSON trials, sample CSV, a blank template and bilingual instructions.
- **[Source](https://github.com/Bruce-xzzx/AnimTrial/releases/download/v0.5.0-beta.1/AnimTrial-v0.5.0-beta.1-source.zip)** — the full project including GASP Stop Recorder 0.1 source, optional Python converter, viewer source, tests and guides. Build the plugin locally.
- **[SHA256SUMS.txt](https://github.com/Bruce-xzzx/AnimTrial/releases/download/v0.5.0-beta.1/SHA256SUMS.txt)** covers those two project-built archives. GitHub-generated source archives have different bytes.

### What changed

- The optional Python converter now rejects nonzero numbers that would become zero and invalid search times, including strings and booleans. Explicit nulls stay missing. If an earlier export is suspect, convert the original JSON again to a fresh path.

- Preview multiple files, review duplicates and conflicts, then append or replace. Compare tests across batches. Check the IDs and animation names before drawing conclusions.
- Switch between playback and time since release. Use Distribution to see manual results. The synthetic walkthrough shows two observations at 0.350 s with a playback gap of 0.640 s.
- Export and check the seven-column CSV before leaving. Keep the JSON separately. Reload clears the workspace and CSV omits search state, frame provenance and raw telemetry. Imported files stay local. No video analysis or automatic clipping detection.

### Upgrading from v0.4

HorrorFirstPersonGASP-Tools is now AnimTrial. Update your [demo bookmark](https://bruce-xzzx.github.io/AnimTrial/) and Git remote to [Bruce-xzzx/AnimTrial](https://github.com/Bruce-xzzx/AnimTrial). Existing seven-column files remain supported within the [input limits](https://github.com/Bruce-xzzx/AnimTrial/blob/v0.5.0-beta.1/KNOWN_LIMITATIONS.md). Direct import starts at release, so a zero elapsed time is expected. For later observations the Python converter still supports `--pick`. The legacy viewer has a smaller CSV limit. The [v0.4.0-alpha.1 pre-release](https://github.com/Bruce-xzzx/AnimTrial/releases/tag/v0.4.0-alpha.1) remains available.

Recorder coverage remains Windows, UE 5.4.4 and the documented GASP configuration. The Profiler-triggered editor exit crash has an unknown root cause. Normal PIE exit regression passed. No new UE compatibility claim.

### 中文速览

本次为预发行版。可选的 Python 转换器会拒绝下溢为零的非零数值及字符串、布尔类型的搜索时间。合法空值仍保留。旧导出如有疑问，请用原始 JSON 重新转换到新路径。

解压离线工具包，双击 `AnimTrial.html` 即可直读 Recorder 的松键 JSON 或七列 CSV。支持多文件预检、跨批次对比和人工标注。刷新前请导出并核对 CSV，另存原始 JSON。采集仍需在 Windows 上为 UE 5.4.4 编译 Recorder。请更新仓库地址和在线体验书签，旧版 Release 继续保留。
