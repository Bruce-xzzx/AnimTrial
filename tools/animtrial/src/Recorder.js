// Self-contained so it can run inside a local Blob worker.
// Never pass untrusted text to the JS compiler. Only decode JSON string tokens.
function recorderReader() {
  "use strict";
  function fail(code, path, en, zh) {
    throw { code, en: path + " · " + en, zh: path + " · " + zh };
  }
  function check(ok, path, en, zh, code = "FIELD") {
    if (!ok) fail(code, path, en, zh);
  }

  function parse(text) {
    let i = 0, nodes = 0;
    const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
    const ws = /[ \r\n\t]*/y;
    const space = () => { ws.lastIndex = i; ws.exec(text); i = ws.lastIndex; };
    const syntax = () => fail("JSON", "@" + i, "Invalid JSON", "JSON 语法错误");
    function string() {
      const start = i++;
      while (i < text.length) {
        if (i - start > 16384) fail("LIMIT", "@" + i, "Long string", "字符串过长");
        const ch = text[i++];
        if (ch === "\\") i++;
        if (ch !== '"') continue;
        let s;
        try { s = JSON.parse(text.slice(start, i)); } catch { syntax(); }
        if (/[\uD800-\uDFFF]/u.test(s)) fail("UNICODE", "@" + i, "Lone surrogate", "孤立代理项");
        return s;
      }
      syntax();
    }
    function value(path, depth, integer) {
      if (depth > 48 || ++nodes > 500000)
        fail("LIMIT", path, "JSON depth or item limit", "JSON 深度或元素数超限");
      space();
      const ch = text[i];
      if (ch === '"') return string();
      if (ch === "[" || ch === "{") {
        const array = ch === "[", close = array ? "]" : "}";
        const obj = array ? [] : Object.create(null);
        i++; space();
        if (text[i] === close) { i++; return obj; }
        for (;;) {
          if (array) {
            obj.push(value(path + "[" + obj.length + "]", depth + 1, false));
          } else {
            if (text[i] !== '"') syntax();
            const k = string();
            if (k.length > 128) fail("LIMIT", path, "Long key", "字段名过长");
            const child = path + "." + k;
            if (Object.hasOwn(obj, k))
              fail("DUPLICATE_KEY", child, "Repeated JSON key", "JSON 字段重复");
            space();
            if (text[i++] !== ":") syntax();
            const id = /^(trial|release_frame|frame|release_trial|pose_index|mode|custom_mode)$/.test(k);
            obj[k] = value(child, depth + 1, id);
          }
          space();
          if (text[i] === close) { i++; return obj; }
          if (text[i++] !== ",") syntax();
          space();
        }
      }
      if (text.startsWith("true", i)) { i += 4; return true; }
      if (text.startsWith("false", i)) { i += 5; return false; }
      if (text.startsWith("null", i)) { i += 4; return null; }
      number.lastIndex = i;
      const m = number.exec(text);
      if (!m) syntax();
      i = number.lastIndex;
      const token = m[0], x = Number(token);
      if (token.length > 128 || !Number.isFinite(x) ||
          (x === 0 && /[1-9]/.test(token.split(/[eE]/)[0])))
        fail("NUMBER", path, "Non-representable number", "数字溢出或下溢");
      if (integer && (!Number.isSafeInteger(x) || /[.eE]/.test(token)))
        fail("INTEGER", path, "Expected an exact integer", "须为精确整数");
      return x;
    }
    const root = value("$", 0, false);
    space();
    if (i !== text.length) syntax();
    return root;
  }

  const isObject = x => x !== null && typeof x === "object" && !Array.isArray(x);
  const name = x => typeof x === "string" && !!x.trim() && !/[\x00-\x1f\x7f]/.test(x);
  const finite = (x, min = 0, max = 86400) => Number.isFinite(x) && min <= x && x <= max;
  const id = (x, low = 0, high = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(x) && low <= x && x <= high;
  const maxID = 2147483647;
  const unavailable = ["mesh_unavailable", "no_anim_instance", "no_graph_update",
    "no_anim_class", "multiple_nodes", "no_node", "no_player", "no_current_player_tick"];
  function source(s, path) {
    check(isObject(s) && (s.asset === null || name(s.asset)), path + ".asset",
      "Expected asset name or null", "需要资产名或 null");
    check(s.time_s === null || (finite(s.time_s) && !!s.asset), path + ".time_s",
      "Expected seconds with an asset, or null", "需要资产和有效秒数，或 null");
  }
  function motion(f, p) {
    const s = f.search, stack = f.players;
    check(Array.isArray(stack), p + ".players", "Expected list", "需要播放器列表");
    stack.forEach((x, i) => source(x, p + ".players[" + i + "]"));
    const status = f.motion_status;
    check(status === "observed" ? isObject(s) && stack.length > 0 :
      s === null && (status === "no_search_state" ? stack.length > 0 :
        unavailable.includes(status) && !stack.length),
      p + ".motion_status", "Inconsistent search or player state", "搜索或播放器状态不一致");
    if (s !== null) {
      source(s, p + ".search");
      check(name(s.database) && (s.pose_index === null || id(s.pose_index, 0, maxID)) &&
        typeof s.jumped === "boolean" && typeof s.mirrored === "boolean",
        p + ".search", "Invalid search metadata", "搜索元数据错误");
    }
    check(f.pitch_deg === null || finite(f.pitch_deg, -90, 90), p + ".pitch_deg",
      "Expected pitch in ±90° or null", "俯仰角须在 ±90° 内或为 null");
    for (const k of ["yaw_deg", "roll_deg", "forward", "right"])
      check(f[k] === null || Number.isFinite(f[k]), p + "." + k, "Number or null", "需要数字或 null");
    for (const k of ["velocity_cm_s", "accel_cm_s2", "camera_cm"])
      check(f[k] === null || (Array.isArray(f[k]) && f[k].length === 3 && f[k].every(Number.isFinite)),
        p + "." + k, "Vector or null", "需要三维向量或 null");
    for (const k of ["mode", "custom_mode"])
      check(f[k] === null || id(f[k], 0, 255), p + "." + k, "Byte or null", "需要字节值或 null");
  }
  function validate(w) {
    check(isObject(w) && w.schema === "gsr/1", "$.schema", "Expected gsr/1", "仅支持 gsr/1", "SCHEMA");
    check(typeof w.run === "string" && /^[0-9a-f]{32}$/i.test(w.run), "$.run", "Invalid Run ID", "运行编号无效");
    check(id(w.trial, 1, maxID), "$.trial", "Expected a release trial, not a snapshot", "需要急停试次，不支持快照");
    check(id(w.release_frame), "$.release_frame", "Missing release", "松键帧无效");
    check(name(w.engine) && name(w.action), "$.engine/action", "Expected names", "引擎或输入动作缺失");
    check(finite(w.pre_s, 0, 5) && finite(w.post_s, 0, 10), "$.pre_s/post_s", "Invalid window", "采样窗口无效");
    check(["complete", "stopped", "pawn_changed", "sample_limit"].includes(w.end_reason),
      "$.end_reason", "Invalid end reason", "结束状态无效");
    check(Array.isArray(w.frames) && w.frames.length >= 1 && w.frames.length <= 4096,
      "$.frames", "Expected 1–4096 frames", "需要 1–4096 帧");
    let previous = -1, game = 0, clock = 0, anchor;
    for (const [i, f] of w.frames.entries()) {
      const p = "$.frames[" + i + "]";
      check(isObject(f) && id(f.frame) && f.frame > previous, p + ".frame", "Frame order", "帧编号须递增");
      check(finite(f.game_s, game, 1e12) && finite(f.monotonic_s, clock, 1e12) &&
        finite(f.delta_s) && f.delta_s > 0, p, "Invalid clocks or tick", "时钟倒退或帧间隔无效");
      previous = f.frame; game = f.game_s; clock = f.monotonic_s;
      check((f.release_trial === null || id(f.release_trial, 1, maxID)) &&
        ((f.release_trial === w.trial) === (f.frame === w.release_frame)),
        p + ".release_trial", "Release anchor mismatch", "松键事件与试次不符");
      if (f.frame === w.release_frame) anchor = f;
      motion(f, p);
    }
    check(anchor, "$.release_frame", "Anchor absent", "未找到松键帧");
    w.frames.forEach((f, i) => {
      const t = f.since_release_s;
      check(finite(t, -5) && Math.abs(f.game_s - anchor.game_s - t) < 1e-6 &&
        (f === anchor ? t === 0 : f.frame < anchor.frame ? t <= 0 : t >= 0),
        "$.frames[" + i + "].since_release_s", "Inconsistent release clock", "松键后时钟不一致");
    });
    check(w.end_reason !== "complete" || w.frames.at(-1).since_release_s >= w.post_s,
      "$.end_reason", "Incomplete post window", "松键后采样不足");
  }

  async function sha(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  }
  return async function readRecorder(bytes, text, file, frame, result = "unknown") {
    const w = parse(text);
    validate(w);
    const trial = "T" + String(w.trial).padStart(4, "0");
    check(file === trial + ".json", "$.trial", "Filename must be " + trial + ".json",
      "文件名应为 " + trial + ".json", "FILENAME");
    const pick = frame === undefined ? w.release_frame : frame;
    const f = w.frames.find(x => x.frame === pick);
    check(f && pick >= w.release_frame, "$.frames", "Pick a recorded frame at or after release",
      "请指定松键帧或此后已有帧", "PICK");
    check(["clip", "unknown", "clear"].includes(result) &&
      !(result === "clear" && w.end_reason !== "complete"),
      "result", "Invalid label or interrupted clear", "标签无效或中断窗口标为未见穿模", "LABEL");
    check(globalThis.crypto?.subtle, "SHA-256", "Secure context required", "需要安全上下文", "CRYPTO");
    const player = f.players[0];
    const sequence = player?.asset ?
      "seq_" + (await sha(new TextEncoder().encode(player.asset))).slice(0, 16) : "";
    return {
      batch: "R" + w.run, trial, sequence, selected_time_s: player?.time_s ?? null,
      release_elapsed_s: f.since_release_s, pitch_deg: f.pitch_deg, result,
      hit: f.search?.time_s ?? null,
      source: { kind: "gsr/1", sha256: await sha(bytes), frame: pick,
        release_frame: w.release_frame, end_reason: w.end_reason,
        motion_status: f.motion_status, player_count: f.players.length }
    };
  };
}
