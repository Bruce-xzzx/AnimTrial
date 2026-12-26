// Load Recorder.js and the public Stop Review parseTrials first.
// One local worker per selection. Only immutable summaries cross back to the UI.
function trialFileWorker(parseCSV, readRecorder, maxRows) {
  "use strict";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  async function read({ file, frame, result }) {
    const bytes = await file.arrayBuffer();
    let text;
    try { text = decoder.decode(bytes); }
    catch { throw { code: "UTF8", en: "Invalid UTF-8", zh: "UTF-8 编码错误" }; }
    if (/\.json$/i.test(file.name))
      return [await readRecorder(bytes, text, file.name, frame, result)];
    if (frame !== undefined || result !== undefined)
      throw { code: "PICK", en: "Picks require Recorder JSON", zh: "指定帧仅适用于 Recorder JSON" };
    try { return parseCSV(text); }
    catch (e) {
      if (!e.zhMessage) throw e;
      throw { code: "CSV", en: e.message, zh: e.zhMessage };
    }
  }
  // A request that cannot be decoded never reaches onmessage. Null is the
  // transfer-failure signal; normal replies are always arrays of groups.
  self.addEventListener("messageerror", () => self.postMessage(null));
  self.onmessage = async ({ data }) => {
    const groups = [];
    let total = 0;
    for (const [index, item] of data.entries()) {
      const name = item.file.name;
      try {
        const rows = await read(item);
        total += rows.length;
        if (total > maxRows) {
          groups.push({ name, index, code: "ROW_BUDGET", error: ["Split this import", "请分批导入"] });
          break;
        }
        groups.push({ name, index, rows, bytes: item.file.size });
      } catch (e) {
        const detail = e?.en && e?.zh ? [e.en, e.zh] : ["File read failed", "文件读取失败"];
        groups.push({ name, index, code: e?.en ? e.code : "READ", error: detail });
      }
    }
    self.postMessage(groups);
  };
}

function createTrialCore(parseCSV) {
  "use strict";
  const MiB = 1024 * 1024;
  const columns = ["batch", "trial", "sequence", "selected_time_s",
    "release_elapsed_s", "pitch_deg", "result"];
  // Budget for a full, canonical seven-column UTF-8 export (including merged files).
  // A UTF-16 unit costs <=3 bytes; a doubled quote costs 2, a surrogate pair 4.
  // JS decimal output uses <=17 significant digits. Fixed notation down to 1e-6
  // needs at most 24 bytes plus a possible pitch sign. Exponent form is shorter.
  const maxRows = 2500;
  const rowBytes = 3 * 128 * 3 + (24 + 24 + 25) + 7 // three text fields, numbers, unknown
    + 2 * columns.length + (columns.length - 1) + 2; // quotes, commas, CRLF
  const exportBound = columns.join(",").length + maxRows * rowBytes; // ASCII header
  const csvMiB = Math.ceil(exportBound / MiB); // 3,135,071 bytes rounded to 3 MiB
  const limits = Object.freeze({ files: 2500, csv: csvMiB * MiB, json: 32 * MiB,
    bytes: 256 * MiB, preview: 5000, trials: maxRows, issues: 40 });
  const plans = new WeakMap(), valid = new WeakSet(), byteCosts = new WeakMap();
  const freeze = Object.freeze;
  const empty = freeze([]);
  const problem = (code, en, zh) => Object.assign(new Error(en), { code, zhMessage: zh });
  function row(r) {
    if (r.source) freeze(r.source);
    valid.add(r);
    return freeze(r);
  }
  function seal(groups) {
    return freeze(groups.map(g => {
      if (g.rows) {
        // Retain the cost but never the File or its contents. Also covers legacy
        // callers combining results from individual read() calls into one plan.
        const cost = freeze({ bytes: g.bytes });
        g.rows = freeze(g.rows.map(r => {
          byteCosts.set(r, cost);
          return row(r);
        }));
      }
      if (g.error) {
        g.error = freeze(g.error.map(s => "[" + g.code + "] " + s));
      }
      return freeze(g);
    }));
  }
  function failure(code, en, zh, name = "Import", index = 0) {
    return seal([{ name, index, code, error: [en, zh] }]);
  }
  function readMany(files, { signal } = {}) {
    const cancel = () => failure("ABORT", "Import cancelled", "已取消导入");
    if (signal?.aborted) return Promise.resolve(cancel());
    if (!files.length || files.length > limits.files)
      return Promise.resolve(failure("FILES", "Choose 1–2500 files", "请选择 1–2500 个文件"));
    const items = [], errors = [];
    let total = 0;
    for (const item of files) {
      const { file, frame, result } = item instanceof File ? { file: item } : item ?? {};
      const index = items.length;
      if (!(file instanceof File))
        return Promise.resolve(failure("FILE", "Expected File", "需要文件", "Import", index));
      const name = file.name;
      const limit = /\.json$/i.test(name) ? limits.json : /\.csv$/i.test(name) ? limits.csv : 0;
      if (!limit || name.length > 255 || file.size > limit)
        errors.push({ name: name.slice(0, 255), index, code: "FILE",
          error: ["Use CSV ≤" + csvMiB + " MiB or JSON ≤32 MiB, filename ≤255",
            "仅支持 CSV ≤" + csvMiB + " MiB 或 JSON ≤32 MiB，文件名最多 255 字符"] });
      total += file.size;
      items.push({ file, frame, result });
    }
    if (errors.length) return Promise.resolve(seal(errors));
    if (total > limits.bytes)
      return Promise.resolve(failure("BYTE_BUDGET", "Selection exceeds 256 MiB", "所选文件合计超过 256 MiB"));
    return new Promise(resolve => {
      let worker, url, settled = false;
      const abort = () => finish(cancel());
      function finish(groups) {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", abort);
        if (worker) {
          worker.onmessage = worker.onerror = null;
          worker.removeEventListener("messageerror", transferFailed);
          worker.terminate();
        }
        if (url) URL.revokeObjectURL(url);
        resolve(groups);
      }
      const transferFailed = () => finish(failure("WORKER",
        "Import data transfer failed. Your workspace is unchanged. Retry the import.",
        "导入数据传输失败，工作区未变。请重试导入。"));
      const broken = () => finish(failure("WORKER", "Check local Worker and CSP support",
        "请检查浏览器 Worker 和 CSP 设置"));
      try {
        const js = "(" + trialFileWorker + ")((" + parseCSV + "), (" +
          recorderReader + ")(), " + limits.preview + ");";
        url = URL.createObjectURL(new Blob([js], { type: "text/javascript" }));
        worker = new Worker(url);
        worker.onmessage = e => Array.isArray(e.data) ? finish(seal(e.data)) : transferFailed();
        worker.onerror = broken;
        // Some browsers dispatch this event without an onmessageerror property.
        worker.addEventListener("messageerror", transferFailed);
        signal?.addEventListener("abort", abort, { once: true });
        worker.postMessage(items);
      } catch { broken(); }
    });
  }
  async function read(file, options = {}) {
    const [g] = await readMany([{ file, frame: options.frame, result: options.result }], options);
    if (g.error) throw Object.assign([...g.error], { code: g.code });
    return g.rows;
  }

  // Reserve the converter's Run + numeric trial namespace, even for re-imported CSV.
  const run = b => /^R[0-9a-f]{32}$/i.test(b);
  function identity(r) {
    const trial = run(r.batch) && /^T[0-9]+$/i.test(r.trial)
      ? "T" + r.trial.slice(1).replace(/^0+(?=\d)/, "") : r.trial;
    return JSON.stringify([run(r.batch) ? r.batch.toUpperCase() : r.batch, trial]);
  }
  // Only validated, finite scalar fields enter this key. CSV has no frame proof.
  function observation(r, result = r.result) {
    return JSON.stringify([r.source?.sha256, r.source?.frame,
      ...columns.map(k => k === "result" ? result : r[k])]);
  }
  function matchesResident(current, incoming) {
    return observation(current) === observation(incoming,
      incoming.result === "unknown" ? current.result : incoming.result);
  }
  function plan(groups, base = empty, mode = "append") {
    const seen = new Map(), batches = new Map(), next = [], issues = [], codes = [];
    const counts = [0, 0, 0, 0];
    let total = 0;
    function note(kind, code, at, en, zh) {
      counts[kind]++;
      const i = issues.length < limits.issues ? issues.length :
        kind >= 2 ? codes.indexOf("DUPLICATE") : -1;
      if (i >= 0) {
        issues[i] = freeze([at, "[" + code + "] " + en, "[" + code + "] " + zh]);
        codes[i] = code;
      }
    }
    // TC-01: compare the selection strictly before applying any resident-label
    // exception. Keep distinct variants so A,A,B and B,A,A count identically.
    const selection = new Map();
    function stage(r, file) {
      if (!valid.has(r)) {
        note(3, "ROW", file, "Use validated input rows", "请使用已校验的行");
        return;
      }
      const key = identity(r), signature = observation(r);
      if (!selection.has(key)) selection.set(key, new Map());
      const variants = selection.get(key);
      if (variants.has(signature))
        note(1, "DUPLICATE", file + " · " + r.batch + "/" + r.trial,
          "Repeated input counted once", "相同输入只计一次");
      else variants.set(signature, { r, file });
    }
    function add(r, file, resident) {
      if (!valid.has(r)) {
        note(3, "ROW", file, "Use validated input rows", "请使用已校验的行");
        return;
      }
      const key = identity(r), previous = seen.get(key);
      const at = file + " · " + r.batch + "/" + r.trial;
      if (run(r.batch)) {
        const batch = r.batch.toUpperCase();
        if (batches.has(batch) && batches.get(batch) !== r.batch) {
          note(2, "RUN_CASE", at, "Run spelling differs", "相同运行编号大小写不一致");
          return;
        }
        batches.set(batch, r.batch);
      }
      if (previous) {
        if (!resident && previous.resident && matchesResident(previous.r, r))
          note(1, "DUPLICATE", at, "Skipped, existing label kept", "跳过重复，保留原标签");
        else note(2, "CONFLICT", at, "Check source, pick or label against " + previous.file,
          "请核对来源、观察帧或标签，对照 " + previous.file);
        return;
      }
      seen.set(key, { r, resident, file });
      if (!resident) { next.push(r); counts[0]++; }
    }
    if (mode !== "append" && mode !== "replace")
      note(3, "MODE", "Import", "Invalid mode", "模式无效");
    if (mode === "append") for (const r of base) add(r, "Workspace", true);
    let bytes = 0;
    if (!groups.length || groups.length > limits.files)
      note(3, "FILES", "Import", "Choose 1–2500 files", "请选择 1–2500 个文件");
    else for (const [i, g] of groups.entries()) {
      const at = "#" + ((g.index ?? i) + 1) + " " + g.name;
      if (g.error) {
        note(3, g.code || g.error.code || "READ", at, ...g.error.map(x => x.replace(/^\[\w+\] /, "")));
        continue;
      }
      if (!g.rows?.length || (total += g.rows.length) > limits.preview) {
        note(3, "ROW_BUDGET", at, "Expected 1–5000 preview rows", "预检行数须为 1–5000");
        break;
      }
      const costs = new Set(g.rows.map(r => byteCosts.get(r)));
      for (const cost of costs) bytes += cost?.bytes ?? 0;
      if (bytes > limits.bytes) {
        note(3, "BYTE_BUDGET", at, "Selection exceeds 256 MiB", "所选文件合计超过 256 MiB");
        break;
      }
      for (const r of g.rows) stage(r, at);
    }
    for (const [key, variants] of selection) {
      let first = variants.values().next().value;
      if (variants.size > 1) {
        // Choose a resident match for accounting only. Every other distinct
        // variant still conflicts, so no row of this plan can be committed.
        const current = seen.get(key)?.r;
        if (current) {
          for (const v of variants.values()) {
            if (matchesResident(current, v.r)) { first = v; break; }
          }
        }
        for (const v of variants.values()) {
          if (v !== first)
            note(2, "CONFLICT", v.file + " · " + v.r.batch + "/" + v.r.trial,
              "Input conflicts with " + first.file, "新增记录与以下输入冲突 " + first.file);
        }
      }
      add(first.r, first.file, false);
    }
    if (seen.size > limits.trials)
      note(3, "CAPACITY", "Import", "Limit of 2500 trials", "工作区最多 2500 条");
    const ready = counts[0] > 0 && !counts[2] && !counts[3];
    const report = freeze({ counts: freeze(counts), issues: freeze(issues), codes: freeze(codes),
      next: ready ? freeze(next) : empty, ready, mode });
    if (ready) plans.set(report, base);
    return report;
  }
  function apply(report, current = empty, { confirmReplace = false } = {}) {
    if (!report.ready || plans.get(report) !== current)
      throw problem("STALE", "Invalid or stale plan", "预检无效或已过期");
    if (report.mode === "replace" && current.length && confirmReplace !== true)
      throw problem("CONFIRM", "Confirm replacement including labels", "请确认替换工作区与标签");
    plans.delete(report);
    return report.mode === "replace" ? report.next : freeze(current.concat(report.next));
  }
  function update(data, index, item) {
    const changed = data.slice();
    changed[index] = item;
    return freeze(changed);
  }
  function label(data, index, result) {
    const r = data[index];
    if (!Number.isInteger(index) || !valid.has(r) || !["unknown", "clear", "clip"].includes(result) ||
        (result === "clear" && r.source && r.source.end_reason !== "complete"))
      throw problem("LABEL", "Invalid label or interrupted clear", "标签无效，中断窗口不得标为未见穿模");
    const edited = row({ ...r, result });
    byteCosts.set(edited, byteCosts.get(r));
    return update(data, index, edited);
  }
  function reselect(data, index, picked, { confirmReset = false } = {}) {
    const old = data[index];
    if (!Number.isInteger(index) || !valid.has(old) || !valid.has(picked) || !old.source ||
        old.source.sha256 !== picked.source?.sha256 || identity(old) !== identity(picked) ||
        picked.result !== "unknown" || picked.source.frame === old.source.frame)
      throw problem("PICK", "Pick another frame from the same file, without a label",
        "请从同一文件选取另一帧，不传标签");
    if (old.result !== "unknown" && confirmReset !== true)
      throw problem("CONFIRM", "Confirm resetting the old label", "请确认重置旧帧标签");
    return update(data, index, picked);
  }
  function toCSV(data) {
    const quote = x => '"' + String(x ?? "").replaceAll('"', '""') + '"';
    return [columns.join(","), ...data.map(r => columns.map(k => quote(r[k])).join(","))].join("\r\n");
  }
  return freeze({ limits, read, readMany, plan, apply, identity, label, reselect, toCSV });
}
