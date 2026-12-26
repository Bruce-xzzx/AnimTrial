const $ = (id) => document.getElementById(id),
  root = document.querySelector("main");
let zh = navigator.language.startsWith("zh");
const t = (en, cn) => (zh ? cn : en),
  esc = (x) =>
    String(x)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
const P = "selected_time_s",
  R = "release_elapsed_s",
  sample = $("sample").textContent,
  rows = parseTrials(sample);
const icons = {
  play: "M6 4L20 12 6 20Z",
  folder: "M3 19V5H10L13 8H21V19Z",
  compare: "M3 7H21M8 3V11M3 17H21M16 13V21",
  shield: "M12 2L20 5V11Q20 17 12 22Q4 17 4 11V5ZM8 11L11 14L16 9",
  globe:
    "M2 12H22M12 2A10 10 0 1 0 12 22A10 10 0 1 0 12 2M12 2Q4 12 12 22Q20 12 12 2",
  graph: "M2 12H6L9 4L14 20L17 12H22",
};
const icon = (k) =>
  k
    ? '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="' +
      icons[k] +
      '"/></svg>'
    : "";
const btn = (id, label, cls = "", pic = "", attrs = "") =>
  '<button id="' +
  id +
  '" class="' +
  cls +
  '" ' +
  attrs +
  ">" +
  icon(pic) +
  label +
  "</button>";
const toggle = (id, label, on) =>
  btn(id, label, "", "", 'aria-pressed="' + on + '"');
const select = (id, arr, index, name) =>
  '<select id="' +
  id +
  '" aria-label="' +
  name +
  '">' +
  arr
    .map(
      (x, i) =>
        "<option " +
        (i === index ? "selected" : "") +
        ' value="' +
        i +
        '">' +
        esc(x) +
        "</option>",
    )
    .join("") +
  "</select>";
const states = ["clip", "clear", "unknown"],
  results = () =>
    zh ? ["穿模", "未见穿模", "未知"] : ["Clipping", "No clip seen", "Unknown"];
const shortBatch = (r) => s.aliases.get(r.batch) || r.batch,
  names = (r) => esc(shortBatch(r) + " / " + r.trial),
  num = (n) =>
    n == null ? "—" : Number(n.toFixed(3)) === n ? n.toFixed(3) : String(n),
  seconds = (n) => (n == null ? "—" : num(n) + " s");
function aliases(data) {
  const batches = new Set(data.map((r) => r.batch)),
    map = new Map();
  let i = 0;
  for (const b of batches)
    if (/^R[0-9a-f]{32}$/i.test(b)) {
      let key;
      do {
        key = "R" + ++i;
      } while (batches.has(key));
      map.set(b, key);
    }
  return map;
}
function session(data, type) {
  return {
    data,
    type,
    page: 0,
    aliases: aliases(data),
    pins: [data[0], data[1]],
    focus: data[0],
    seq: data[0].sequence,
    batch: null,
    filter: 0,
    axis: P,
    dirty: false,
    distribution: false,
    auto: false,
    exported: false,
  };
}
function example() {
  let x = session(
    rows.map((r) => ({ ...r })),
    "sample",
  );
  x.batch = "A";
  x.focus = x.pins[0] = x.data[3];
  x.pins[1] = x.data[7];
  return x;
}
let s = example(),
  saved = null,
  step = 0,
  after = false,
  panel = false,
  groups = [],
  mode = "replace",
  ok = false,
  busy = false,
  epoch = 0,
  undo = null;
const uniq = (k) => [...new Set(s.data.map((d) => d[k]))];
const subset = () =>
  s.data.filter(
    (r) => r.sequence === s.seq && (s.batch === null || s.batch === r.batch),
  );
function view() {
  const all = subset(),
    list = all.filter((r) => !s.filter || r.result === states[s.filter - 1]);
  const focus = list.includes(s.focus) ? s.focus : list[0];
  return { list, focus, counts: summarizeTrials(all) };
}
function matchInfo() {
  const [a, b] = s.pins;
  if (
    !a ||
    !b ||
    (a.batch === b.batch && a.sequence && a.sequence === b.sequence)
  )
    return "";
  const same = !!a.sequence && a.sequence === b.sequence,
    id = a.trial === b.trial;
  const rule = s.auto
    ? same
      ? id
        ? t(
            "First matching record in import order",
            "按文件顺序取其他批次首个同动画同编号测试",
          )
        : t(
            "Fallback: first record with matching sequence",
            "回退到首个同动画测试，编号不同",
          )
      : t("Fallback: first trial from another batch", "回退到其他批次首条记录")
    : a.batch === b.batch
      ? t("Same batch", "同一批次")
      : t("Cross-batch pair", "跨批次对比");
  return (
    '<div class="match" role="status">' +
    rule +
    " · " +
    (same
      ? t("Same sequence", "动画相同")
      : t("Different or missing sequence", "动画不同或缺失")) +
    " · " +
    (id ? t("Same ID", "编号相同") : t("Different IDs", "编号不同")) +
    (zh ? "。" : ". ") +
    t(
      "Check conditions. Δ does not measure fix quality.",
      "请核对实验条件，差值不能证明修复效果。",
    ) +
    "</div>"
  );
}
let helpOpen = false;
function reading(shown, focus) {
  const c = summarizeTrials(shown),
    [a, b] = s.pins;
  const total = t(
    "Filtered: " + c.total + " tests",
    "当前筛选共 " + c.total + " 次测试",
  );
  const counts = states.map((k, i) => results()[i] + " " + c[k]).join(" · ");
  const isExample =
    s.type === "sample" &&
    !s.distribution &&
    !step &&
    a &&
    b &&
    [a, b].every((r) => r === s.data[3] || r === s.data[7]);
  const explain = (k) => {
    const title =
      k === P ? t("Playback", "播放位置") : t("After release", "松键后时间");
    if (a[k] == null || b[k] == null)
      return title + t(" unavailable", "缺数据，无法比较");
    if (a[k] === b[k]) return title + t(" both at ", "都是 ") + seconds(a[k]);
    return title + t(" differs by ", "相差 ") + seconds(delta(a[k], b[k]));
  };
  const pair =
    a && b
      ? names(a) +
        " ↔ " +
        names(b) +
        "　" +
        explain(R) +
        t(" · ", "，") +
        explain(P) +
        (!a.sequence || a.sequence !== b.sequence
          ? t(" · Different or missing animation.", " · 动画不同或缺失。")
          : "")
      : t(
          "Select two tests to see the time difference.",
          "选两次测试后可看时间差。",
        );
  const axis =
    s.axis === P
      ? t(
          "Like a video progress bar: how far has the animation played?",
          "像视频进度条，表示动画播到了第几秒。",
        )
      : t(
          "Like a stopwatch: how much time has passed since the key was released?",
          "像秒表，从松开按键开始计时，看过去了多久。",
        );
  const missing = shown.filter((r) => r[s.axis] == null).length;
  return (
    '<div class="reading"><div class="totals" aria-live="polite"><b>' +
    total +
    "</b>　" +
    counts +
    (missing ? t(" · Missing time: ", " · 缺时间 ") + missing : "") +
    "</div>" +
    '<div id="pairSummary" class="' +
    (isExample ? "case" : "") +
    '">' +
    pair +
    "</div>" +
    '<div class="axisHint"><b>' +
    (s.axis === P
      ? t("Playback position", "动画播放位置")
      : t("Time after release", "松键后时间")) +
    "</b> · " +
    axis +
    "</div>" +
    '<details id="readHelp" ' +
    (helpOpen ? "open" : "") +
    "><summary>" +
    t("How to read this chart", "怎么看这张图？") +
    "</summary><div>" +
    "<p>" +
    (s.distribution
      ? t(
          "Each row groups tests by manual result. The number on the right counts tests, including those missing a time.",
          "每一行是一种人工判断，右侧数字是测试数，包括缺少时间的测试。",
        )
      : t(
          "Mint ● and purple ◆ identify tests 1 and 2. They do not mean safe or unsafe. The bottom row shows all filtered tests. Pick a dot, then use Set as 1 or 2 to change the pair.",
          "薄荷绿 ● 和浅紫 ◆ 分别代表对比 1、2，不表示安全或危险。底行圆点来自当前筛选的全部测试。点圆点只会选中，点「设为对比 1 / 2」才会更换对比对象。",
        )) +
    "</p>" +
    "<p>" +
    t(
      "Each dot marks a test. Further right means later. A number groups nearby tests. Click repeatedly to cycle. The white ring marks the group and the vertical line shows the exact selected time.",
      "一个圆点代表一次测试，越靠右表示时间越晚。数字表示附近有几次测试，重复点击可轮换。白圈标出选中的组，竖线标出当前测试的准确时间。",
    ) +
    "</p>" +
    '<p><b class="clip">' +
    t("Orange: clipping", "橙色：穿模") +
    '</b> · <b class="clear">' +
    t("Blue: no clip seen", "蓝色：未见穿模") +
    "</b> · " +
    t(
      "Gray: unknown. Dashed ! includes clipping. Dashed ? mixes unknown and no clip seen.",
      "灰色：未知。虚线 ! 表示组里有穿模，虚线 ? 表示未见穿模和未知混在一起。",
    ) +
    "</p>" +
    "<p>" +
    t(
      "Clipping means a body part appears through another surface or blocks the camera from inside. These labels come from people. Δ is the absolute gap in seconds (s), not a cause or a score. A dash means missing data.",
      "穿模指身体穿过物体，或镜头看到身体内部。标签来自人工判断。Δ 表示两个时间相差几秒（s），不能说明原因或修复效果。— 表示数据缺失。",
    ) +
    "</p>" +
    "<p>" +
    t(
      "Playback starts with the animation. The stopwatch starts at key release. The animation may already be playing then. ",
      "动画开始播放和松开按键是两个计时起点。松键时，动画可能已经播了一段。",
    ) +
    (focus
      ? t("Selected: ", "当前选中：") +
        names(focus) +
        " · " +
        play() +
        " " +
        seconds(focus[P]) +
        " · " +
        release() +
        " " +
        seconds(focus[R])
      : t("No matching tests.", "没有匹配的测试。")) +
    "</p></div></details></div>"
  );
}
function focusActions(focus) {
  if (!focus) return "";
  return (
    '<div class="row assign">' +
    [0, 1]
      .map((i) =>
        btn(
          "assign" + i,
          (i ? "◆ " : "● ") + t("Set as ", "设为对比 ") + (i + 1),
          i ? "b" : "a",
          "",
          s.pins[i] === focus ? "disabled" : "",
        ),
      )
      .join("") +
    "</div>"
  );
}
function focusRow(r) {
  s.focus = r;
  s.seq = r.sequence;
  if (s.batch !== null) s.batch = r.batch;
  s.filter = 0;
}
function source() {
  return s.type === "sample" || s.synthetic
    ? s.type === "sample"
      ? t("Synthetic demo", "合成示例")
      : s.data[0].source
        ? t("Recorder JSON · synthetic", "Recorder JSON · 合成")
        : t("Synthetic CSV", "合成 CSV")
    : s.data.some((r) => r.source)
      ? s.data.some((r) => !r.source)
        ? t("Local JSON + CSV", "本地 JSON + CSV")
        : t("Recorder JSON · release frame", "Recorder JSON · 松键帧")
      : t("Local CSV", "本地 CSV");
}
const play = () => t("Playback", "动画播放"),
  release = () => t("After release", "松键后"),
  batch = () => t("Batch", "批次");
function guide() {
  if (!step && !after) return "";
  const copy = [
    t(
      "Next: switch the axis, compare batches or return to your workspace.",
      "下一步可切换时间轴、跨批次对比或返回工作区。",
    ),
    t(
      "T04 and T08 are both 0.350 s after release at −80°. What was playing?",
      "T04 与 T08 均在松键后 0.350 秒，俯仰角 −80°。此时动画播到哪里？",
    ),
    t(
      "The clocks start at different events. Playback is 0.910 s vs 1.550 s, a gap of 0.640 s.",
      "两个时钟起点不同。同一动画播到 0.910 和 1.550 秒，相差 0.640 秒。",
    ),
    t(
      "T04 was marked clip, T08 no clip seen. These manual observations do not prove a cause.",
      "T04 人工标记为穿模，T08 未见穿模。时间差不能证明原因。",
    ),
  ];
  return (
    '<div class="notice bar" role="status"><div><b>' +
    (step
      ? step + " / 3 · " + t("Synthetic walkthrough", "合成引导")
      : t("Comparison ready", "对比已保留")) +
    "</b><p>" +
    copy[step] +
    '</p></div><div class="row">' +
    (step
      ? (step > 1 ? btn("back", t("Back", "上一步")) : "") +
        btn(
          "next",
          step === 3 ? t("Finish", "完成") : t("Next", "下一步"),
          "primary",
        ) +
        btn("skip", t("Skip", "跳过"), "flat") +
        btn("exit", t("Exit", "退出"), "flat")
      : btn("dismiss", "×", "", "", 'aria-label="Dismiss / 关闭"')) +
    "</div></div>"
  );
}
function importer() {
  let html =
    '<section class="pad"><div class="bar"><h2>' +
    t("Open recording · local preview", "打开记录 · 本地预检") +
    "</h2>" +
    btn("cancel", t("Cancel", "取消")) +
    '</div><div class="drop"><b>' +
    t(
      "Drop Recorder JSON or seven-column CSV files here",
      "拖入 Recorder JSON 或七列 CSV，支持多选",
    ) +
    "</b><details><summary>" +
    t("File types and limits", "格式与大小限制") +
    "</summary><p>" +
    t(
      "UTF-8 · JSON ≤32 MiB · CSV ≤" + core.limits.csv / 1048576 + " MiB · 256 MiB per selection · 2,500 trials",
      "UTF-8 · JSON ≤32 MiB · CSV ≤" + core.limits.csv / 1048576 + " MiB · 单次 ≤256 MiB · 最多 2500 条",
    ) +
    '</p></details><input type="file" multiple id="files" aria-label="Recorder JSON / CSV" accept=".csv,.json"></div><div class="row">' +
    btn("template", t("Blank template", "空白模板")) +
    btn("sampleCSV", t("Sample CSV", "示例 CSV")) +
    "</div><details><summary>" +
    t("Recording & CSV columns", "采集方式与 CSV 列名") +
    "</summary><p>" +
    t(
      "Capture requires UE Recorder and C++. gsr/1 release windows only. Keep original names (T0001.json). Review starts at release. Sequence names become aliases. CSV columns below.",
      "采集需要 UE Recorder 和 C++。仅支持 gsr/1 松键窗口。保留原文件名（如 T0001.json）。默认复核松键帧，动画名以别名显示。CSV 列名如下。",
    ) +
    "</p><code>" +
    sample.split("\n")[0] +
    "</code></details>";
  if (uniq("batch").length < 2)
    html +=
      '<p class="a">' +
      t(
        "Compare batches: choose another Run or batch.",
        "对比批次需不同 Run 或批次。",
      ) +
      "</p>";
  if (busy) html += '<p role="status">' + t("Reading…", "读取中…") + "</p>";
  if (groups.length) {
    const { counts, issues } = plan();
    html +=
      "<p>" +
      groups
        .slice(0, 6)
        .map((g) => esc(g.name))
        .join(" · ") +
      (groups.length > 6 ? " … × " + groups.length : "") +
      '</p><div class="row">' +
      btn("replace", t("Replace", "替换"), mode === "replace" ? "on a" : "") +
      btn(
        "append",
        t("Append", "追加"),
        mode === "append" ? "on a" : "",
        "",
        canAppend() ? "" : "disabled",
      ) +
      "<small>" +
      t(
        "Append to local data. Duplicates skipped. Conflicts block import. Editing ends undo.",
        "可追加到本地记录。重复跳过，冲突阻止导入。改标签后无法撤销导入。",
      ) +
      '</small></div><p class="chips" role="status">' +
      counts
        .map(
          (n, i) =>
            "<span>" +
            t(
              ["New", "Duplicates", "Conflicts", "Errors"][i],
              ["新增", "重复", "冲突", "错误"][i],
            ) +
            " " +
            n +
            "</span>",
        )
        .join("") +
      "</p>";
    if (mode === "append" && counts[2])
      html +=
        "<p>" +
        t(
          "Conflicts block this selection. Check labels within the selection and against the workspace.",
          "本次导入被阻止。请核对新文件之间以及与工作区的标签和来源。",
        ) +
        "</p>";
    for (const [file, en, cn] of issues)
      html += '<p class="error">' + esc(file) + " · " + esc(t(en, cn)) + "</p>";
    if (s.dirty)
      html +=
        '<p class="error">' +
        t(
          "Manual edits present. Export your CSV before replacing.",
          "已有人工修改，替换前建议导出。",
        ) +
        "</p>";
    if (needsOK())
      html +=
        '<p><label><input type="checkbox" id="confirm" ' +
        (ok ? "checked" : "") +
        ">" +
        t(
          "Replace the current workspace and its labels",
          "确认替换当前工作区和标签",
        ) +
        "</label></p>";
    html += btn(
      "apply",
      t("Apply import", "确认导入"),
      "primary",
      "",
      allowed() ? "" : "disabled",
    );
  }
  return html + "</section>";
}
function canAppend() {
  return s.type === "local";
}
function needsOK() {
  return mode === "replace" && (s.dirty || s.edited || s.type !== "sample");
}
function plan() {
  return core.plan(groups, s.data, mode);
}
function allowed() {
  const { counts: c } = plan();
  return !busy && c[0] > 0 && !c[2] && !c[3] && (!needsOK() || ok);
}
let controller,
  notice = "";
function closePanel() {
  controller?.abort();
  notice = "";
  panel = false;
  groups = [];
  busy = ok = false;
  epoch++;
}
async function load(files) {
  if (!files.length) return;
  if (saved) restore();
  controller?.abort();
  controller = new AbortController();
  notice = "";
  const token /* import sequence */ = ++epoch;
  panel = busy = true;
  groups = [];
  ok = false;
  mode = canAppend() ? "append" : "replace";
  render();
  const items = await core.readMany(files, { signal: controller.signal });
  if (token !== epoch) return;
  groups = items;
  busy = false;
  render();
}
function timeline({ list: shown, focus } = view()) {
  const k = s.axis,
    dist = s.distribution,
    [a, b] = s.pins;
  const values = [a, b, s.focus, ...s.data.filter((r) => r.sequence === s.seq)]
    .map((r) => r?.[k])
    .filter((n) => n != null);
  const raw = Math.max(0.01, ...values) / 4,
    scale = 10 ** Math.floor(Math.log10(raw)),
    end =
      4 *
      scale *
      [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10].find(
        (x) => x * scale >= raw,
      );
  const pct = (r) => (r[k] / end) * 100;
  const both = a?.[k] != null && b?.[k] != null;
  const band = both
    ? '<div class="range" style="left:' +
      Math.min(pct(a), pct(b)) +
      "%;width:" +
      Math.abs(pct(a) - pct(b)) +
      '%"></div>'
    : "";
  const line = (r, i) =>
    '<div class="lane ' +
    (i ? "b" : "a") +
    '"><span class="id">' +
    (i ? "◆2 " : "●1 ") +
    (r
      ? names(r) +
        '<small class="tag ' +
        r.result +
        '">' +
        results()[states.indexOf(r.result)] +
        "</small>"
      : "—") +
    '</span><div class="track">' +
    band +
    '<div class="rail">' +
    (r?.[k] != null
      ? '<div class="fill" style="width:' + pct(r) + '%"></div>'
      : "") +
    "</div>" +
    (r?.[k] != null
      ? '<div class="needle" style="left:' + pct(r) + '%"></div>'
      : "") +
    '</div><span class="time">' +
    seconds(r?.[k]) +
    "</span></div>";
  function scatter(items, key) {
    const marks = [];
    for (const r of items
      .filter((x) => x[k] != null)
      .sort((a, b) => a[k] - b[k])) {
      const prev = marks.at(-1);
      if (prev && ((pct(r) - pct(prev[0])) * trackWidth) / 100 < 31)
        prev.push(r);
      else marks.push([r]);
    }
    const dots = marks
      .map((g, i) => {
        const r = g.includes(focus) ? focus : g[0],
          n = g[(g.indexOf(focus) + 1) % g.length];
        const mixed = g.some((x) => x.result !== r.result);
        const hint = esc(
          (mixed
            ? states
                .map(
                  (k, j) =>
                    results()[j] +
                    " × " +
                    g.filter((x) => x.result === k).length,
                )
                .join(" · ") + " | "
            : "") +
            g
              .slice(0, 12)
              .map(
                (x) =>
                  x.batch +
                  "/" +
                  x.trial +
                  " " +
                  results()[states.indexOf(x.result)] +
                  " " +
                  seconds(x[k]),
              )
              .join(" · "),
        );
        return btn(
          "dot" + key + "-" + i,
          mixed
            ? g.some((x) => x.result === "clip")
              ? "!"
              : "?"
            : g.length > 1
              ? g.length
              : "",
          "dot " +
            (mixed ? "mixed" : r.result) +
            (r === focus ? " active" : ""),
          "",
          'aria-label="' +
            hint +
            '" title="' +
            hint +
            '" data-row="' +
            s.data.indexOf(n) +
            '" style="left:' +
            pct(g[0]) +
            '%"',
        );
      })
      .join("");
    const cursor =
      items.includes(focus) && focus?.[k] != null
        ? '<div class="needle" style="pointer-events:none;left:' +
          pct(focus) +
          '%"></div>'
        : "";

    return (
      "<div " +
      (key === 0 ? 'id="track"' : "") +
      ' class="track"><div class="rail"></div>' +
      cursor +
      dots +
      "</div>"
    );
  }
  const lanes = dist
    ? states
        .map((state, i) => {
          const items = shown.filter((r) => r.result === state),
            missing = items.filter((r) => r[k] == null).length;
          return (
            '<div class="lane bucket ' +
            state +
            '"><span>' +
            results()[i] +
            "</span>" +
            scatter(items, i) +
            '<span class="time">' +
            items.length +
            (missing
              ? '<small class="tag">' +
                t("No time ", "缺时间 ") +
                missing +
                "</small>"
              : "") +
            "</span></div>"
          );
        })
        .join("")
    : line(a, 0) +
      line(b, 1) +
      '<div class="lane"><small>' +
      t("Tests", "全部") +
      " · " +
      shown.length +
      "</small>" +
      scatter(shown, 0) +
      '<span class="chooseDot">' +
      t("Select a dot", "点圆点选择") +
      "</span></div>";
  const detail = focus
    ? "<strong>" +
      t("Selected ", "当前选中 ") +
      names(focus) +
      (dist ? "" : " · " + seconds(focus[k])) +
      "</strong>" +
      " · " +
      esc(s.seq || "—") +
      " · " +
      (focus.pitch_deg == null ? "—" : focus.pitch_deg + "°") +
      " · " +
      results()[states.indexOf(focus.result)]
    : t("No matching trials", "无符合记录");
  return (
    '<section><div class="bar rule"><div class="row">' +
    icon("graph") +
    "<h2>" +
    t("Test timeline", "测试时间轴") +
    '</h2><span class="badge green">' +
    source() +
    '</span></div><div class="row modes"><div role="group" aria-labelledby="viewTitle"><small id="viewTitle">' +
    t("View", "查看方式") +
    '</small><div class="seg">' +
    toggle("compare", t("Compare", "对比"), !dist) +
    toggle("distribution", t("Distribution", "分布"), dist) +
    '</div></div><div role="group" aria-labelledby="clockTitle"><small id="clockTitle">' +
    t("Time axis", "时间依据") +
    '</small><div class="seg">' +
    toggle("playback", play(), k === P) +
    toggle("release", release(), k === R) +
    "</div></div></div></div>" +
    reading(shown, focus) +
    '<div class="chart"><div class="lane"><small>' +
    (dist ? t("Manual", "人工标签") : t("Label", "人工标签")) +
    '</small><div class="ruler">' +
    [0, 1, 2, 3, 4]
      .map(
        (i) =>
          '<span class="tick" style="left:' +
          i * 25 +
          '%">' +
          Number(((end * i) / 4).toPrecision(6)) +
          "</span>",
      )
      .join("") +
    '</div><small style="text-align:right">' +
    (dist ? t("Count", "数量") : "s") +
    "</small></div>" +
    lanes +
    '<div class="bar"><span class="mut">' +
    detail +
    "</span>" +
    focusActions(focus) +
    (dist ? "" : "<small>" + t("Gap", "相差") + "</small>") +
    '<strong class="diff">' +
    (dist
      ? t("Focus ", "选中 ") + seconds(focus?.[k])
      : "Δ " + (both ? seconds(delta(a[k], b[k])) : "—")) +
    "</strong></div></div></section>"
  );
}

const delta = (x, y) => Number(Math.abs(x - y).toPrecision(12));
function pinChoices() {
  return ["—", ...s.data.map((r) => shortBatch(r) + " / " + r.trial)];
}
function expandPin(e) {
  const el = e.target;
  if (!el.matches("select[data-lazy]")) return;
  const initial = el.value;
  el.innerHTML = pinChoices()
    .map((x, i) => '<option value="' + i + '">' + esc(x) + "</option>")
    .join("");
  el.value = initial;
  delete el.dataset.lazy;
}
root.addEventListener("focusin", expandPin);
root.addEventListener("pointerdown", expandPin);
function comparison() {
  const [a, b] = s.pins;
  const metric = (name, k, fmt = seconds) =>
    '<div class="pair"><small>' +
    name +
    '</small><span class="num">' +
    fmt(a?.[k]) +
    '</span><span class="num">' +
    fmt(b?.[k]) +
    '</span><span class="num">' +
    (a?.[k] != null && b?.[k] != null ? fmt(delta(a[k], b[k])) : "—") +
    "</span></div>";
  const choices = s.data.length > 150 ? null : pinChoices();
  return (
    '<section id="comparison"><div class="bar"><h2>' +
    t("Compare tests", "测试对比") +
    "</h2>" +
    btn("swap", t("⇄ Swap", "⇄ 互换"), "flat") +
    "</div>" +
    matchInfo() +
    (s.pins.some((r) => r?.source || (r && shortBatch(r) !== r.batch))
      ? "<details><summary>" +
        t("Run IDs & source frames", "运行编号与帧来源") +
        "</summary>" +
        s.pins
          .map((r) =>
            r
              ? "<p>" +
                esc(shortBatch(r) + " = " + r.batch + " / " + r.trial) +
                (r.source
                  ? " · " +
                    esc(
                      r.source.kind +
                        " #" +
                        r.source.frame +
                        " · " +
                        r.source.end_reason +
                        " · " +
                        r.source.motion_status,
                    )
                  : " · CSV") +
                "</p>"
              : "",
          )
          .join("") +
        "</details>"
      : "") +
    '<div class="pair"><small>' +
    batch() +
    " / ID</small>" +
    s.pins
      .map(
        (r, i) =>
          '<div class="' +
          (i ? "b" : "a") +
          '">' +
          (i ? "◆ " : "● ") +
          t("Test ", "对比 ") +
          (i + 1) +
          (choices
            ? select(
                "pin" + i,
                choices,
                s.data.indexOf(r) + 1,
                t("Test ", "测试 ") + (i + 1),
              )
            : '<select id="pin' +
              i +
              '" aria-label="' +
              t("Trial ", "测试 ") +
              (i + 1) +
              '" data-lazy><option value="' +
              (s.data.indexOf(r) + 1) +
              '">' +
              (r ? names(r) : "—") +
              "</option></select>") +
          "</div>",
      )
      .join("") +
    "<small>" +
    t("Gap Δ", "相差 Δ") +
    '</small></div><div class="pair"><small>' +
    t("Sequence", "动画") +
    "</small>" +
    s.pins.map((r) => "<span>" + esc(r?.sequence || "—") + "</span>").join("") +
    "</div>" +
    metric(play(), P) +
    metric(release(), R) +
    metric(t("Camera pitch", "俯仰角"), "pitch_deg", (n) =>
      n == null ? "—" : n + "°",
    ) +
    metric(t("Search hit", "搜索命中"), "hit") +
    '<div class="pair"><small>' +
    t("Manual label", "人工标签") +
    "</small>" +
    s.pins
      .map((r) =>
        r
          ? '<b class="' +
            r.result +
            '">' +
            results()[states.indexOf(r.result)] +
            "</b>"
          : "—",
      )
      .join("") +
    "</div><details><summary>" +
    t("Timing fields & CSV", "时间字段与 CSV 说明") +
    "</summary><p>" +
    t(
      "Playback = first player position. Search hit = matched pose time, absent from CSV. A gap alone cannot establish cause.",
      "播放时间是首播放器位置。搜索命中是匹配姿势的时间，CSV 不含该值。时间差不能证明原因。",
    ) +
    "</p>players[0].time_s → selected_time_s · search.time_s → " +
    t("Search hit", "命中") +
    " · release_elapsed_s → " +
    release() +
    "<p>" +
    t(
      "— means missing. Compare the same sequence and review interval. Unknown is not clear. CSV cannot restore frame history, search or full telemetry.",
      "— 表示缺失。建议比较相同动画及复核区间。未知不等于未见穿模。CSV 无法恢复帧来源、搜索和完整遥测。",
    ) +
    "</p></details></section>"
  );
}
const pageSize = 40;
function log({ list, counts }) {
  const pages = Math.max(1, Math.ceil(list.length / pageSize));
  s.page = Math.min(s.page, pages - 1);
  const seq = uniq("sequence"),
    bs = uniq("batch");
  const lab = (name, control) => "<label>" + name + control + "</label>";
  return (
    '<section class="log"><div class="bar"><h2>' +
    t("Test log", "测试记录") +
    " <small>" +
    list.length +
    " / " +
    s.data.length +
    "</small></h2>" +
    btn("export", t("↓ Export CSV", "↓ 导出 CSV"), "flat") +
    '</div><div class="exporthint">' +
    t(
      "CSV saves review results only. Keep the original JSON.",
      "CSV 只保存复核结果，请保留原始 JSON。",
    ) +
    '</div><div class="filters">' +
    lab(
      t("Animation", "动画"),
      select(
        "sequence",
        seq.map((x) => x || "—"),
        seq.indexOf(s.seq),
        "Sequence / 动画",
      ),
    ) +
    lab(
      batch(),
      select(
        "batch",
        [
          t("All", "全部"),
          ...bs.map((batch) =>
            shortBatch({ batch }) === batch
              ? batch
              : shortBatch({ batch }) + " · " + batch,
          ),
        ],
        bs.indexOf(s.batch) + 1,
        batch(),
      ),
    ) +
    lab(
      t("Review", "复核"),
      select(
        "result",
        [
          t("All", "全部") + " · " + counts.total,
          ...results().map((x, i) => x + " " + counts[states[i]]),
        ],
        s.filter,
        t("Review", "复核"),
      ),
    ) +
    '</div><div class="logline mut"><span>ID</span><span>' +
    play() +
    "</span><span>" +
    release() +
    "</span><span>" +
    t("Manual", "人工") +
    '</span><span class="wide">' +
    t("Assign", "对比位") +
    '</span></div><div class="scroll">' +
    list
      .slice(s.page * pageSize, (s.page + 1) * pageSize)
      .map((r) => {
        const i = s.data.indexOf(r);
        return (
          '<div class="logline ' +
          (s.focus === r ? "selected" : "") +
          '">' +
          btn("row" + i, names(r), "flat", "", 'data-row="' + i + '"') +
          '<span class="num">' +
          seconds(r[P]) +
          '</span><span class="num">' +
          seconds(r[R]) +
          '</span><span class="' +
          r.result +
          '">' +
          select(
            "label" + i,
            results(),
            states.indexOf(r.result),
            t("Manual label ", "人工标签 ") + names(r),
          ) +
          '</span><div class="slot">' +
          s.pins
            .map((p, j) =>
              btn(
                "set" + j + "_" + i,
                j ? "◆ 2" : "● 1",
                (j ? "b" : "a") + (p === r ? " on" : ""),
                "",
                'aria-label="' + names(r) + " → " + (j + 1) + '"',
              ),
            )
            .join("") +
          "</div></div>"
        );
      })
      .join("") +
    (list.length
      ? ""
      : '<p class="pad">' + t("No matches", "无符合记录") + "</p>") +
    "</div>" +
    (pages > 1
      ? '<div class="bar">' +
        btn(
          "prev",
          t("Previous", "上一页"),
          "",
          "",
          "" + (s.page ? "" : "disabled"),
        ) +
        " " +
        (s.page + 1) +
        " / " +
        pages +
        btn(
          "more",
          t("Next", "下一页"),
          "",
          "",
          s.page + 1 < pages ? "" : "disabled",
        ) +
        "</div>"
      : "") +
    "</section>"
  );
}
let trackWidth = 800;
function protect(e) {
  e.preventDefault();
  e.returnValue = true;
}
// Keep manual browsing independent of the selection until a new navigation intent.
let renderedSession;
function revealSelected(box) {
  const row = box.querySelector(".selected");
  if (!row) return;
  const bounds = box.getBoundingClientRect();
  const rect = row.getBoundingClientRect();
  if (rect.top < bounds.top || rect.height > box.clientHeight)
    box.scrollTop += rect.top - bounds.top;
  else if (rect.bottom > bounds.bottom)
    box.scrollTop += rect.bottom - bounds.bottom;
}
function render(target, locate = false) {
  helpOpen = $("readHelp")?.open ?? helpOpen;
  const current = view(),
    pending = (saved || s).dirty;
  if (pending) window.addEventListener("beforeunload", protect);
  else window.removeEventListener("beforeunload", protect);
  const old = document.activeElement.id;
  if (renderedSession)
    renderedSession.logScroll = document.querySelector(".scroll").scrollTop;
  renderedSession = s;
  if (locate)
    s.page = current.focus ? Math.floor(current.list.indexOf(current.focus) / pageSize) : 0;
  document.documentElement.lang = zh ? "zh-CN" : "en";
  root.innerHTML =
    '<header><div class="row">' +
    logo +
    "<strong>" +
    brand.name +
    '</strong><span class="badge">v0.5.0-beta.1' +
    '</span><span class="wide mut">' +
    brand.line +
    '</span></div><div class="row"><span class="row wide green">' +
    icon("shield") +
    t("Local only", "仅本地处理") +
    "</span>" +
    btn("lang", t("简体中文", "English"), "flat", "globe") +
    '</div></header><div class="bar intro"><div><h1>' +
    t("Compare animation trials.", "对比多次动画记录") +
    '</h1><p class="mut">' +
    t(
      "Pick two tests. How long since key release? How far into the animation?",
      "选两次测试，看看松键后过了多久，动画播到了哪里。",
    ) +
    '</p></div><div class="actions">' +
    (step ? "" : btn("tour", t("Start guide", "开始引导"), "primary", "play")) +
    btn("open", t("Open Recording", "打开记录"), "", "folder") +
    btn(
      "batches",
      t("Compare Batches", "对比批次"),
      "",
      "compare",
      current.focus ? "" : "disabled",
    ) +
    '</div></div><div class="meta">' +
    t(
      "Try the example or open local JSON / CSV files. No installation. No video input or automatic clipping detection.",
      "直接体验示例，或打开本地 JSON / CSV 文件。无需安装，不支持视频或自动识别穿模。",
    ) +
    "</div>" +
    (panel ? importer() : "") +
    (notice ? '<div class="warn">' + notice + "</div>" : "") +
    guide() +
    '<div class="bar" style="margin-bottom:10px"><div class="row">' +
    (step || panel || saved
      ? ""
      : btn(
          "reset",
          s.type === "sample"
            ? t("↺ Reset example", "↺ 重置示例")
            : t("View example", "查看示例"),
          "flat",
        )) +
    (saved && !step
      ? btn(
          "restore",
          t("Read-only demo · Return to workspace", "只读演示 · 返回工作区"),
          "a",
        )
      : "") +
    (undo && !saved ? btn("undo", t("Undo import", "撤销导入")) : "") +
    '</div><small role="status">' +
    (pending ? t("Unsaved labels · ", "标签未保存 · ") : "") +
    t(
      "Drop JSON / CSV anywhere · Reload clears data",
      "可拖入 JSON / CSV · 刷新清空数据",
    ) +
    "</small></div>" +
    (pending
      ? '<div class="warn">' +
        t(
          "Export before leaving. Mobile and browser settings can suppress exit prompts. ",
          "离开前请导出。浏览器设置或移动端可能阻止离开提示。",
        ) +
        (!saved
          ? s.exported
            ? btn("ack", t("I verified the CSV", "已核对下载的 CSV"))
            : btn("save", t("Export labels", "导出标签"))
          : t("Return to export.", "请返回工作区导出。")) +
        "</div>"
      : "") +
    '<div id="plot">' +
    timeline(current) +
    '</div><div class="bottom">' +
    comparison() +
    log(current) +
    "</div><footer><span>" +
    brand.subtitle +
    t(" · Based on ", " · 源自 ") +
    brand.origin +
    "</span><span>" +
    t("Offline review", "离线复核") +
    "</span></footer>";
  resize();
  const logBox = document.querySelector(".scroll");
  logBox.scrollTop = s.logScroll || 0;
  if (locate) revealSelected(logBox);
  for (const x of document.querySelectorAll("select[id^=label]")) {
    const src = s.data[+x.id.slice(5)].source;
    if (src && src.end_reason !== "complete") {
      x.options[1].disabled = true;
      x.title = t(
        "Interrupted window: cannot mark no clip seen",
        "窗口中断，不能标为未见穿模",
      );
    }
  }
  if (saved)
    document.querySelectorAll("select[id^=label]").forEach((x) => {
      x.disabled = true;
      x.title = t(
        "Read-only walkthrough. Return to workspace to edit.",
        "演示只读，返回工作区后可编辑。",
      );
    });
  const el = $(target || old);
  if (el) el.focus({ preventScroll: true });
}
function resize() {
  const w = $("track").clientWidth;
  if (w !== trackWidth) {
    helpOpen = $("readHelp")?.open ?? helpOpen;
    trackWidth = w;
    $("plot").innerHTML = timeline();
  }
}
window.addEventListener("resize", resize);
function restore() {
  if (saved) s = saved;
  saved = null;
  step = 0;
  after = false;
}
function demo(guided) {
  closePanel();
  if (!saved) saved = s;
  s = example();
  step = guided ? 1 : 0;
  after = false;
  s.axis = guided ? R : P;
}
function pin(i, r) {
  s.auto = false;
  if (r && r === s.pins[1 - i]) s.pins[1 - i] = s.pins[i];
  s.pins[i] = r;
  if (r) focusRow(r);
}
function download(text, name) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  // Never offer a save acknowledgement for a file rejected by our byte gate.
  if (blob.size > core.limits.csv) throw new RangeError("CSV byte budget exceeded");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function exportCSV() {
  download(
    core.toCSV(s.data),
    s.synthetic || s.type === "sample" ? "synthetic-review" : "review",
  );
}
root.addEventListener("click", (e) => {
  const el = e.target.closest("button");
  if (!el) return;
  const id = el.id;
  let target;
  if (step && (el.dataset.row != null || id.startsWith("set"))) step = 0;
  if (step && ["batches", "swap", "playback", "release"].includes(id)) step = 0;
  if (!["lang", "dismiss"].includes(id)) after = false;
  if (id === "assign0" || id === "assign1") {
    const r = view().focus;
    if (!r) return;
    const index = +id.at(-1);
    if (s.pins[1 - index] === r) s.pins[1 - index] = s.pins[index];
    s.pins[index] = r;
    s.auto = false;
    s.distribution = false;
    step = 0;
    target = "compare";
  } else if (id === "prev" || id === "more") {
    s.page += id === "more" ? 1 : -1;
    document.querySelector(".scroll").scrollTop = 0;
  } else if (id === "lang") zh = !zh;
  else if (id === "compare" || id === "distribution") {
    s.distribution = id === "distribution";
    step = 0;
  } else if (id === "ack") {
    s.dirty = false;
    s.exported = false;
  } else if (id === "open") {
    restore();
    closePanel();
    panel = true;
    target = "files";
  } else if (id === "reset" || id === "tour") {
    if (id === "reset" && s.type === "sample" && !s.dirty) {
      s = example();
      after = false;
    } else demo(id === "tour");
    target = step ? "next" : "release";
  } else if (id === "restore" || id === "exit") {
    restore();
    target = "tour";
  } else if (id === "dismiss") after = false;
  else if (id === "next" || id === "back" || id === "skip") {
    step = id === "skip" ? 0 : step + (id === "next" ? 1 : -1);
    if (step > 3) step = 0;
    s.axis = step === 1 ? R : P;
    after = !step;
    target = step ? "next" : "release";
  } else if (id === "playback" || id === "release")
    s.axis = id === "playback" ? P : R;
  else if (id === "swap") s.pins.reverse();
  else if (id === "batches") {
    const x = view().focus || s.focus,
      y =
        s.data.find(
          (r) =>
            r.batch !== x.batch &&
            !!x.sequence &&
            r.sequence === x.sequence &&
            r.trial === x.trial,
        ) ||
        s.data.find(
          (r) =>
            r.batch !== x.batch && !!x.sequence && r.sequence === x.sequence,
        ) ||
        s.data.find((r) => r.batch !== x.batch);
    if (y) {
      s.batch = null;
      s.pins = [x, y];
      s.auto = true;
      s.focus = x;
      s.distribution = false;
      s.filter = 0;
      target = "pin1";
    } else {
      restore();
      closePanel();
      panel = true;
      target = "files";
      mode = "append";
    }
  } else if (id === "cancel") closePanel();
  else if (id === "template")
    return download(sample.split("\n")[0] + "\r\n", "template");
  else if (id === "sampleCSV") return download(sample, "synthetic");
  else if (id === "export" || id === "save") {
    try {
      exportCSV();
      notice = "";
    } catch {
      notice = t(
        "Download failed. Labels kept. Retry export.",
        "下载失败，标签已保留，请重试。",
      );
      s.exported = false;
      render();
      return;
    }
    if (!s.dirty) return;
    s.exported = true;
    target = "ack";
  } else if (id === "replace" || id === "append") {
    mode = id;
    ok = false;
  } else if (id === "apply" && allowed()) {
    let next;
    try {
      next = core.apply(plan(), s.data, { confirmReplace: ok || !needsOK() });
    } catch (e) {
      notice = esc(t(e.message, e.zhMessage));
      render();
      return;
    }
    undo = s;
    s = session(next, "local");
    s.synthetic =
      next.every((r) => syntheticHashes.includes(r.source?.sha256)) ||
      core.toCSV(next) === core.toCSV(rows);
    if (mode === "append") s.dirty = undo.dirty;
    closePanel();
    target = "undo";
  } else if (id === "undo") {
    s = undo;
    undo = null;
    closePanel();
  } else if (el.dataset.row != null) {
    s.focus = s.data[+el.dataset.row];
    target = id;
  } else if (id.startsWith("set")) {
    pin(+id[3], s.data[+id.slice(5)]);
  } else return;
  const locate = el.dataset.row != null || id.startsWith("set") ||
    id === "assign0" || id === "assign1" || (id === "batches" && target === "pin1");
  render(target, locate);
  if (target) $(target)?.scrollIntoView({ block: "nearest" });
  if (id === "batches" && target === "pin1")
    $("comparison").scrollIntoView({ block: "nearest" });
});
root.addEventListener("change", (e) => {
  const { id, value, files, checked } = e.target,
    i = +value;
  if (id === "files") return load([...files]);
  after = false;
  if (step && id !== "confirm") step = 0;
  if (id === "confirm") ok = checked;
  else if (id === "sequence" || id === "batch") {
    if (id === "sequence") {
      s.seq = uniq("sequence")[i];
      s.batch = null;
    } else {
      s.batch = uniq("batch")[i - 1] ?? null;
      if (!subset().length)
        s.seq = s.data.find((r) => r.batch === s.batch).sequence;
    }
    const list = subset();
    s.auto = false;
    s.focus = list[0];
    s.pins = [list[0], list[1]];
    s.filter = 0;
  } else if (id === "result") {
    s.filter = i;
  } else if (id.startsWith("pin")) pin(+id[3], s.data[i - 1]);
  else if (id.startsWith("label")) {
    const pos = +id.slice(5),
      prior = s.data[pos];
    if (saved) return;
    if (s.type === "sample") prior.result = states[i];
    else {
      try {
        s.data = core.label(s.data, pos, states[i]);
      } catch (e) {
        notice = esc(t(e.message, e.zhMessage));
        render();
        return;
      }
      if (s.focus === prior) s.focus = s.data[pos];
      s.pins = s.pins.map((x) => (x === prior ? s.data[pos] : x));
    }
    s.edited = true;
    s.dirty = true;
    s.exported = false;
    ok = false;
    undo = null;
  } else return;
  if (id === "result" || id.startsWith("label")) {
    const { list, focus } = view();
    if (focus) s.focus = focus;
    if (
      s.filter &&
      (s.pins.some((r) => r && !list.includes(r)) ||
        (!s.pins[0] && list.length))
    ) {
      s.pins = list.slice(0, 2);
      while (s.pins.length < 2) s.pins.push(undefined);
      s.auto = false;
    }
    if (!s.filter && !s.pins[0]) s.pins = [list[0], list[1]];
  }
  const locate = ["sequence", "batch", "result"].includes(id) ||
    (id.startsWith("pin") && i > 0) || (id.startsWith("label") && s.filter !== 0);
  render(undefined, locate);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (panel) closePanel();
    else if (saved) restore();
    else return;
    render("tour");
  }
});
document.addEventListener("dragover", (e) => {
  e.preventDefault();
  root.classList.add("drag");
});
document.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) root.classList.remove("drag");
});
document.addEventListener("drop", (e) => {
  e.preventDefault();
  root.classList.remove("drag");
  if (e.dataTransfer.files.length) {
    load([...e.dataTransfer.files]);
    $("files")?.scrollIntoView({ block: "center" });
  }
});
render();
