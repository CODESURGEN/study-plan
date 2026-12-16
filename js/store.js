import { todayISO, addDays, uid } from "./dom.js";

const KEY = "l2-plan-v4";
const V3 = "l2-plan-v3";
const SYNCED = ["done", "activity", "notes", "errors", "numbers", "stories", "scores"];

export const STORY_COLUMNS = ["Amazon LPs", "Anthropic values", "Googleyness", "MS AA", "Atlassian values", "Uber leadership", "Scale Credo", "Palantir"];

const r4 = (...names) => names.map((name) => ({ name, max: 4 }));

export const SCORE_KINDS = {
  hld: {
    label: "HLD design",
    min: 1,
    dims: r4("Requirements", "Estimation", "API", "Data model", "High-level", "Deep dives", "Trade-offs", "Communication"),
    hint: "45-min template: requirements 5 · estimation 3 · API 5 · data 5 · high-level 10 · deep dives 15 · wrap 2. Bar: average 2.5+ with no dimension at 1.",
  },
  ml: {
    label: "ML design",
    min: 1,
    dims: r4("Objective & proxy-label risk", "Requirements", "Data & labels", "Features", "Model ladder", "Offline eval", "Serving", "Online eval & monitoring"),
    hint: "Minute budgets 5/3/7/5/8/5/5/7. Model ladder: heuristic, then GBDT, then deep.",
  },
  genai: {
    label: "GenAI design",
    min: 1,
    dims: r4("Scoping questions", "Simplest-viable ladder", "Data & ACLs", "Retrieval", "Generation", "Guardrails", "Evals", "Serving & $/query", "Failures & escalation"),
    hint: "8 scoping questions first, then the ladder: prompt, RAG, tools, agent, fine-tune.",
  },
  dsa: {
    label: "DSA mock",
    min: 1,
    dims: r4("Communication", "Problem solving", "Code quality", "Verification"),
    hint: "4-axis score. Count silent gaps over 30 s; dry-run your own edge case before saying done.",
  },
  lld: {
    label: "Machine coding",
    min: 0,
    total: true,
    dims: [
      { name: "Correctness", max: 5 },
      { name: "Validations", max: 3 },
      { name: "Extensibility", max: 4 },
      { name: "Separation", max: 3 },
      { name: "Tests", max: 3 },
      { name: "Readability", max: 2 },
    ],
    hint: "20-point rubric, 0 if it doesn't run. Bar: 16/20 or better.",
  },
  beh: {
    label: "Behavioral",
    min: 1,
    dims: r4("STAR+L structure", "Action in 'I' (60%)", "Scope owned", "Ambiguity resolved", "Mechanism left behind", "Business metric"),
    hint: "90-s and 4-min versions. Every story should survive the 6-probe ladder.",
  },
};

export const ERROR_REASONS = ["Wrong pattern", "Missed invariant", "Edge case", "Off-by-one / bug", "Complexity", "Too slow", "Misread prompt", "Silent / communication", "Other"];
export const REVIEW_OFFSETS = [1, 3, 7, 21];

export const DEFAULT_NUMBERS = [
  { group: "Throughput", label: "1M requests/day", value: "≈ 12 QPS", note: "86,400 s/day ≈ 10^5 s" },
  { group: "Throughput", label: "100M requests/day", value: "≈ 1.2K QPS", note: "Peak ≈ 2-3× average" },
  { group: "Throughput", label: "1B requests/day", value: "≈ 12K QPS", note: "" },
  { group: "Latency", label: "Main memory reference", value: "≈ 100 ns", note: "" },
  { group: "Latency", label: "SSD random read", value: "≈ 100 µs", note: "" },
  { group: "Latency", label: "Read 1 MB sequentially from memory", value: "≈ 250 µs", note: "" },
  { group: "Latency", label: "Same-DC round trip", value: "≈ 0.5 ms", note: "" },
  { group: "Latency", label: "Read 1 MB sequentially from SSD", value: "≈ 1 ms", note: "" },
  { group: "Latency", label: "Disk seek", value: "≈ 10 ms", note: "" },
  { group: "Latency", label: "Packet CA → Netherlands → CA", value: "≈ 150 ms", note: "" },
  { group: "Data stores", label: "Redis", value: "≈ 100K ops/s per node", note: "" },
  { group: "Data stores", label: "Postgres", value: "≈ 5-10K writes/s per node", note: "" },
  { group: "LLM / GPU", label: "KV cache per token", value: "2 × L × n_kv × d_head × bytes", note: "Llama-3-8B ≈ 128 KB; 70B ≈ 320 KB (fp16)" },
  { group: "LLM / GPU", label: "HBM bandwidth", value: "H100 SXM 3.35 TB/s · A100-80GB ≈ 2.0 TB/s · L4 300 GB/s", note: "Decode ceiling ≈ bandwidth / weight bytes" },
  { group: "LLM / GPU", label: "Training memory (Adam, mixed precision)", value: "≈ 16 bytes/param", note: "Weights + grads + optimizer states" },
  { group: "LLM / GPU", label: "Training compute", value: "≈ 6·N·D FLOPs", note: "N params, D tokens" },
  { group: "LLM / GPU", label: "Inference compute", value: "≈ 2·N FLOPs per token", note: "" },
  { group: "Estimation targets", label: "1B × 256-d fp32 vectors", value: "≈ 1 TB raw · PQ ≈ 32 GB", note: "Estimation Set C" },
  { group: "Estimation targets", label: "10M chunks × 1536-d fp32", value: "≈ 61 GB", note: "Estimation Set D" },
];

function fresh() {
  return {
    v: 4,
    done: {},
    activity: {},
    notes: {},
    errors: [],
    numbers: null,
    stories: [],
    scores: [],
    prefs: { theme: "dark", sidebar: true, protoOpen: false, closedPhases: [] },
  };
}

function hydrate(raw) {
  const base = fresh();
  return { ...base, ...raw, prefs: { ...base.prefs, ...(raw.prefs || {}) } };
}

function parse(raw) {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function migrateTicks(ticks, model, into) {
  let n = 0;
  for (const [k, v] of Object.entries(ticks || {})) {
    if (!v) continue;
    const m = /^(\d{4}-\d{2}-\d{2})#(\d+)$/.exec(k);
    if (!m) continue;
    const t = model.taskMap.get(`${m[1]}#${m[2]}`);
    if (!t) continue;
    for (let i = 0; i < t.n; i++) into.done[`${t.key}#${i}`] = 1;
    if (t.date <= todayISO()) into.activity[t.date] = (into.activity[t.date] || 0) + 1;
    n++;
  }
  return n;
}

export function createStore(model) {
  let state = fresh();
  const listeners = new Set();
  const saved = parse(localStorage.getItem(KEY));
  if (saved && saved.v === 4) state = hydrate(saved);
  else {
    const old = parse(localStorage.getItem(V3));
    if (old && typeof old === "object") state.migrated = migrateTicks(old, model, state);
  }
  let ok = true;
  const persist = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      ok = true;
    } catch {
      ok = false;
    }
    return ok;
  };
  persist();
  const emit = (type, detail) => listeners.forEach((fn) => fn(type, detail));
  const touch = () => {
    const d = todayISO();
    state.activity[d] = (state.activity[d] || 0) + 1;
  };
  const arr = (name) => {
    if (name === "numbers" && !state.numbers) state.numbers = DEFAULT_NUMBERS.map((r) => ({ id: uid(), ...r }));
    return state[name];
  };

  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    const next = parse(e.newValue);
    if (next && next.v === 4) {
      state = hydrate(next);
      emit("external", "storage");
    }
  });

  return {
    get state() {
      return state;
    },
    get healthy() {
      return ok;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    isDone: (k) => !!state.done[k],
    setItem(k, on) {
      if (on) {
        state.done[k] = 1;
        touch();
      } else delete state.done[k];
      persist();
      emit("progress", k);
    },
    setTask(t, on) {
      for (let i = 0; i < t.n; i++) {
        const k = `${t.key}#${i}`;
        if (on) state.done[k] = 1;
        else delete state.done[k];
      }
      if (on) touch();
      persist();
      emit("progress", t.key);
    },
    note: (date) => state.notes[date] || "",
    setNote(date, text) {
      if (text.trim()) state.notes[date] = text;
      else delete state.notes[date];
      persist();
      emit("note", date);
    },
    pref: (k) => state.prefs[k],
    setPref(k, v) {
      state.prefs[k] = v;
      persist();
      emit("pref", k);
    },
    clearMigrated() {
      delete state.migrated;
      persist();
    },
    list: (name) => arr(name),
    upsert(name, rec, silent) {
      const list = arr(name);
      const i = rec.id ? list.findIndex((x) => x.id === rec.id) : -1;
      if (i >= 0) list[i] = { ...list[i], ...rec };
      else list.unshift({ ...rec, id: rec.id || uid() });
      persist();
      emit(silent ? "quiet" : "tools", name);
    },
    remove(name, id) {
      const list = arr(name);
      const i = list.findIndex((x) => x.id === id);
      if (i >= 0) list.splice(i, 1);
      persist();
      emit("tools", name);
    },
    resetNumbers() {
      state.numbers = DEFAULT_NUMBERS.map((r) => ({ id: uid(), ...r }));
      persist();
      emit("tools", "numbers");
    },
    syncDoc() {
      return JSON.parse(JSON.stringify(Object.fromEntries(SYNCED.map((k) => [k, state[k] ?? null]))));
    },
    applySync(doc) {
      for (const k of SYNCED) state[k] = doc[k];
      persist();
      emit("external", "sync");
    },
    exportData() {
      return { app: "l2-prep-plan", version: 4, exported: new Date().toISOString(), state };
    },
    importData(obj) {
      if (obj && obj.state && obj.state.v === 4) {
        state = hydrate(obj.state);
        persist();
        emit("external");
        return { ok: true, kind: "full backup" };
      }
      const ticks = obj && (obj.ticks || obj);
      if (ticks && typeof ticks === "object") {
        const n = migrateTicks(ticks, model, state);
        if (n) {
          persist();
          emit("external");
          return { ok: true, kind: `${n} ticked sessions from the old site` };
        }
      }
      return { ok: false };
    },
    resetProgress() {
      state.done = {};
      state.activity = {};
      persist();
      emit("external");
    },
    resetAll() {
      const prefs = state.prefs;
      state = fresh();
      state.prefs = prefs;
      persist();
      emit("external");
    },
  };
}

export function reviewSlots(entry, today = todayISO()) {
  return REVIEW_OFFSETS.map((offset) => {
    const due = addDays(entry.created, offset);
    const done = !!(entry.reviews && entry.reviews[offset]);
    return { offset, due, done, overdue: !done && due < today, today: !done && due === today };
  });
}

export function dueCount(errors, today = todayISO()) {
  let n = 0;
  for (const e of errors) if (reviewSlots(e, today).some((s) => !s.done && s.due <= today)) n++;
  return n;
}
