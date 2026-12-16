const META = "l2-plan-sync";
const ENDPOINT = "api/sync";
const PUSH_DELAY = 1200;
const PULL_GAP = 5000;
const MAX_ROUNDS = 5;
const KEEPALIVE_LIMIT = 60000;
const BLOCKED = new Set(["auth", "unavailable", "unconfigured"]);

const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const canon = (x) => JSON.stringify(x, (_, v) => (isObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
const same = (a, b) => canon(a) === canon(b);

export const emptyDoc = () => ({ done: {}, activity: {}, notes: {}, errors: [], numbers: null, stories: [], scores: [] });

export function normDoc(d) {
  const src = isObj(d) ? d : {};
  const obj = (x) => (isObj(x) ? x : {});
  const list = (x) => (Array.isArray(x) ? x.filter(isObj) : []);
  return {
    done: obj(src.done),
    activity: obj(src.activity),
    notes: obj(src.notes),
    errors: list(src.errors),
    numbers: Array.isArray(src.numbers) ? list(src.numbers) : null,
    stories: list(src.stories),
    scores: list(src.scores),
  };
}

const joinText = (l, r) => (l.includes(r) ? l : r.includes(l) ? r : `${l}\n\n${r}`);

function merge3(b, l, r, onText) {
  if (same(l, r)) return l;
  if (same(l, b)) return r;
  if (same(r, b)) return l;
  if (isObj(l) && isObj(r)) {
    const bb = isObj(b) ? b : {};
    const out = {};
    for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
      const v = merge3(bb[k], l[k], r[k], onText);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (l === undefined) return r;
  if (r === undefined) return l;
  if (onText && typeof l === "string" && typeof r === "string") return joinText(l, r);
  return l;
}

function mergeCounts(b, l, r) {
  const out = {};
  for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
    const lv = Number(l[k]) || 0;
    const rv = Number(r[k]) || 0;
    const v = b && lv !== rv ? lv + rv - (Number(b[k]) || 0) : Math.max(lv, rv);
    if (v > 0) out[k] = v;
  }
  return out;
}

function mergeList(b, l, r) {
  const keyOf = (x) => (x.id != null ? `#${x.id}` : canon(x));
  const index = (a) => Object.fromEntries(a.map((x) => [keyOf(x), x]));
  const B = b ? index(b) : undefined;
  const L = index(l);
  const R = index(r);
  const M = merge3(B, L, R) || {};
  const out = [];
  const seen = new Set();
  const add = (x) => {
    const k = keyOf(x);
    if (seen.has(k) || M[k] === undefined) return;
    seen.add(k);
    out.push(M[k]);
  };
  for (const x of l) if (!(B && keyOf(x) in B) && !(keyOf(x) in R)) add(x);
  r.forEach(add);
  l.forEach(add);
  return out;
}

function mergeWhole(b, l, r, first) {
  if (same(l, r)) return l;
  if (first) return r ?? l;
  if (same(l, b)) return r;
  if (same(r, b)) return l;
  return l ?? r;
}

export function mergeDocs(base, local, remote) {
  const first = !base;
  const b = base || emptyDoc();
  return {
    done: merge3(first ? undefined : b.done, local.done, remote.done) || {},
    activity: mergeCounts(first ? null : b.activity, local.activity, remote.activity),
    notes: merge3(first ? undefined : b.notes, local.notes, remote.notes, true) || {},
    errors: mergeList(first ? null : b.errors, local.errors, remote.errors),
    numbers: mergeWhole(b.numbers, local.numbers, remote.numbers, first) ?? null,
    stories: mergeList(first ? null : b.stories, local.stories, remote.stories),
    scores: mergeList(first ? null : b.scores, local.scores, remote.scores),
  };
}

class SyncError extends Error {
  constructor(state, message) {
    super(message);
    this.state = state;
  }
}

function loadMeta() {
  try {
    const m = JSON.parse(localStorage.getItem(META));
    return m && typeof m.key === "string" ? m : null;
  } catch {
    return null;
  }
}

function saveMeta(m) {
  try {
    if (m) localStorage.setItem(META, JSON.stringify(m));
    else localStorage.removeItem(META);
  } catch {}
}

async function request(method, key, body, flush) {
  const payload = body ? JSON.stringify(body) : undefined;
  let res;
  try {
    res = await fetch(ENDPOINT, {
      method,
      cache: "no-store",
      keepalive: !!flush && !!payload && payload.length < KEEPALIVE_LIMIT,
      headers: { Authorization: `Bearer ${key}`, ...(payload ? { "Content-Type": "application/json" } : {}) },
      body: payload,
    });
  } catch {
    throw new SyncError("offline", "Offline. Changes will sync when you're back online.");
  }
  const json = (res.headers.get("content-type") || "").includes("application/json");
  const data = json ? await res.json().catch(() => null) : null;
  if (!data) {
    if (res.ok || [404, 405, 501].includes(res.status)) throw new SyncError("unavailable", "This site has no sync server. Open the Vercel deployment to sync.");
    throw new SyncError("error", `Sync server error (HTTP ${res.status}).`);
  }
  if (res.ok || res.status === 409) return { status: res.status, data };
  if (res.status === 401) throw new SyncError("auth", "The server rejected this sync key.");
  if (res.status === 503) throw new SyncError("unconfigured", data.error || "Sync isn't configured on the server.");
  throw new SyncError("error", data.error || `Sync failed (HTTP ${res.status}).`);
}

function ago(iso) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (!(s >= 0)) return "just now";
  if (s < 45) return "just now";
  if (s < 5400) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 129600) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function describe(st) {
  if (st.state === "off") return "Not connected";
  if (st.state === "syncing") return "Syncing…";
  if (st.state === "ok") return st.at ? `Synced ${ago(st.at)}` : "Connected";
  return st.message || "Sync failed";
}

export function createSync(store) {
  const listeners = new Set();
  const initial = loadMeta();
  let status = { state: initial ? "ok" : "off", at: initial ? initial.at || null : null, message: "" };
  let inflight = null;
  let queued = null;
  let timer = 0;
  let lastPull = 0;

  const setStatus = (patch) => {
    status = { ...status, ...patch };
    listeners.forEach((fn) => fn(status));
  };
  const blocked = () => BLOCKED.has(status.state);

  async function cycle(pull, flush) {
    let m = loadMeta();
    if (!m) return;
    const key = m.key;
    const live = () => {
      const cur = loadMeta();
      return cur && cur.key === key ? cur : null;
    };
    let remote = null;
    if (pull || !m.base) {
      const r = await request("GET", key);
      if (!(m = live())) return;
      remote = r.data;
    }
    for (let round = 0; round < MAX_ROUNDS; round++) {
      let local = normDoc(store.syncDoc());
      if (remote && (remote.rev !== m.rev || !m.base)) {
        const theirs = remote.doc ? normDoc(remote.doc) : null;
        if (theirs) {
          const merged = mergeDocs(m.base ? normDoc(m.base) : null, local, theirs);
          if (!same(merged, local)) {
            store.applySync(merged);
            local = merged;
          }
        }
        m = { ...m, rev: remote.rev, base: theirs || emptyDoc() };
        saveMeta(m);
        remote = null;
      }
      if (same(local, m.base)) {
        if (pull) {
          m = { ...m, at: new Date().toISOString() };
          saveMeta(m);
        }
        return;
      }
      const r = await request("PUT", key, { base: m.rev, doc: local }, flush);
      if (!(m = live())) return;
      if (r.status === 200) {
        saveMeta({ ...m, rev: r.data.rev, base: local, at: r.data.at });
        return;
      }
      remote = r.data;
    }
    throw new SyncError("error", "Too many edits collided. Try Sync now.");
  }

  function run(pull = true, flush = false) {
    if (!loadMeta()) return Promise.resolve();
    if (inflight) {
      queued = { pull: (queued && queued.pull) || pull };
      return inflight;
    }
    clearTimeout(timer);
    timer = 0;
    if (pull) lastPull = Date.now();
    setStatus({ state: "syncing", message: "" });
    inflight = cycle(pull, flush)
      .then(
        () => {
          const m = loadMeta();
          setStatus(m ? { state: "ok", at: m.at || null, message: "" } : { state: "off", at: null, message: "" });
        },
        (err) => {
          const e = err instanceof SyncError ? err : new SyncError("error", (err && err.message) || "Sync failed.");
          setStatus({ state: e.state, message: e.message });
        }
      )
      .finally(() => {
        inflight = null;
        if (queued) {
          const q = queued;
          queued = null;
          run(q.pull);
        }
      });
    return inflight;
  }

  function schedule() {
    if (!loadMeta() || blocked()) return;
    clearTimeout(timer);
    timer = setTimeout(() => run(false), PUSH_DELAY);
  }

  function pullIfStale() {
    if (loadMeta() && !blocked() && Date.now() - lastPull > PULL_GAP) run(true);
  }

  store.subscribe((type, detail) => {
    if (type === "pref" || (type === "external" && (detail === "sync" || detail === "storage"))) return;
    schedule();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (loadMeta() && !blocked()) run(false, true);
    } else pullIfStale();
  });
  window.addEventListener("focus", pullIfStale);
  window.addEventListener("online", () => loadMeta() && run(true));

  return {
    get status() {
      return status;
    },
    connected: () => !!loadMeta(),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    start() {
      if (loadMeta()) run(true);
    },
    syncNow: () => run(true),
    push: () => run(false),
    async connect(raw) {
      const key = String(raw || "").trim();
      if (key.length < 16) return { ok: false, message: "That key is too short. Paste the SYNC_KEY value you set in Vercel." };
      clearTimeout(timer);
      while (inflight) await inflight;
      saveMeta({ key, rev: 0, base: null, at: null });
      await run(true);
      if (BLOCKED.has(status.state)) {
        const message = status.message;
        saveMeta(null);
        setStatus({ state: "off", at: null, message: "" });
        return { ok: false, message };
      }
      return { ok: true };
    },
    disconnect() {
      clearTimeout(timer);
      timer = 0;
      saveMeta(null);
      setStatus({ state: "off", at: null, message: "" });
    },
  };
}
