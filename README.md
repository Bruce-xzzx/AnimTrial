# <img src="tools/animtrial/brand/frames.svg" width="36" height="36" alt=""> AnimTrial

**English** · [简体中文](README.zh-CN.md)　 /　 v0.5.0-beta.1 (Pre-release)　 /　 Record. Compare. Review.

**Compare UE5 Motion Matching tests in your browser.** When a first-person camera clips through the body on some stops, which animation frames are worth checking? Open Recorder JSON or a seven-column CSV, compare two runs and export your manual observations.

**[Try the live demo](https://bruce-xzzx.github.io/AnimTrial/)**　·　[Download for offline use](https://github.com/Bruce-xzzx/AnimTrial/releases/download/v0.5.0-beta.1/AnimTrial-v0.5.0-beta.1-offline.zip)　·　[Record in UE5](docs/stop_recorder.md)

No install, UE or Python required to review. Files stay in your browser. AnimTrial does not accept video, detect clipping or repair animation.

![Synthetic T04 and T08 in AnimTrial. The release markers coincide, playback positions separate and Distribution groups the manual results.](docs/media/animtrial.gif)

### Try the two clocks

Open the demo with **T04** and **T08** already selected. These synthetic tests share a camera pitch of −80°. Only T04 is labelled *Clipping*.

| Time axis | T04 | T08 | What it measures |
| --- | ---: | ---: | --- |
| After release | 0.350 s | 0.350 s | A stopwatch started when the key was released |
| Playback | 0.910 s | 1.550 s | Position in the animation, like a video progress bar |

Switch axes to see the **0.640 s** gap. Mint and violet identify the two tests. **Distribution** groups manual results, including *Unknown*. Different playback positions alone cannot explain clipping.

### Use your data

1. **Open Recording** and select one or more `gsr/1` trial files such as `T0001.json`, or use the [CSV template](tools/stop-review/template.csv). Try [two synthetic JSON files](tools/animtrial/fixtures) first. Keep their filenames.
2. Review the import counts. **Append** another run, then **Compare Batches**. Check both animation and test IDs before interpreting the pair. The fallback may select a different animation.
3. Verify against your own footage separately. Label only what you observed. Export the CSV and check the download before closing. **Keep the original JSON** for frames, provenance and search state.

Direct JSON review starts at the release frame. `players[0].time_s` is playback, exported as `selected_time_s`. `search.time_s` is a separate search hit. For a later observation use the [optional Python workflow](examples/stop-recorder-synthetic/README.md). [Timing details](docs/recorder_time_semantics.md) · [Offline HTML](tools/animtrial/AnimTrial.html) · [Legacy Stop Review](tools/stop-review/README.md)

### Record your own stops

[Source package](https://github.com/Bruce-xzzx/AnimTrial/releases/download/v0.5.0-beta.1/AnimTrial-v0.5.0-beta.1-source.zip) → [Build GASP Stop Recorder 0.1](docs/stop_recorder.md) → record a stop → open its JSON in AnimTrial.

Recording needs C++ build tools. Stock GASP 5.4 installation and PIE were tested on Windows with UE **5.4.4**, without AnimBP wiring in that setup. Win64 Development was tested separately. Coverage is limited to one main-graph Motion Matching node with ungrouped sequence playback. [Limits and editor exit caveat](KNOWN_LIMITATIONS.md) · [Test scope](TESTING.md) · [UE guides](docs/TUTORIALS.md)

### Origin and feedback

I started HorrorFirstPersonGASP-Tools as a high school student building a first-person horror game. After 149 diagnostic stops in my private project, I turned the review process into these tools. I use AI assistance for coding, testing and technical analysis.

[Report a problem](https://github.com/Bruce-xzzx/AnimTrial/issues/new/choose) with a minimal synthetic example. Keep private captures and game assets out of issues. [Contributing](CONTRIBUTING.md) · [Release notes](RELEASE_NOTES.md) · [MIT](LICENSE) © 2026 Bruce-xzzx · [Scope](ASSET_LICENSES.md) · [Notices](THIRD_PARTY_NOTICES.md)
