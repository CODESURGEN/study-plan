import { fmtDay, problemRefs, problemTitle, todayISO } from "./dom.js";

export const TRACKS = {
  dsa: { label: "DSA", name: "DSA / Coding" },
  design: { label: "Design", name: "System Design" },
  ml: { label: "ML", name: "ML Fundamentals" },
  genai: { label: "GenAI", name: "LLM / GenAI" },
  lld: { label: "LLD", name: "LLD / Machine Coding" },
  fde: { label: "FDE", name: "FDE / Behavioral" },
  review: { label: "Review", name: "Weekly Review" },
};
export const TRACK_IDS = Object.keys(TRACKS);

export function buildModel(data) {
  const days = [];
  const tasks = [];
  const dayMap = new Map();
  const weekMap = new Map();
  const taskMap = new Map();
  for (const w of data.weeks) {
    weekMap.set(w.n, w);
    w.minutes = 0;
    for (const d of w.days) {
      d.week = w.n;
      d.idx = days.length;
      d.minutes = 0;
      days.push(d);
      dayMap.set(d.date, d);
      d.tasks.forEach((t, i) => {
        t.key = `${d.date}#${i}`;
        t.date = d.date;
        t.i = i;
        t.week = w.n;
        t.n = Math.max(1, t.checklist.length);
        d.minutes += t.durationMinutes;
        tasks.push(t);
        taskMap.set(t.key, t);
      });
      w.minutes += d.minutes;
    }
  }
  return {
    data,
    days,
    tasks,
    dayMap,
    weekMap,
    taskMap,
    first: days[0].date,
    last: days[days.length - 1].date,
    totalMinutes: tasks.reduce((s, t) => s + t.durationMinutes, 0),
  };
}

export function clampDate(m, iso) {
  if (m.dayMap.has(iso)) return iso;
  return iso < m.first ? m.first : m.last;
}

export function todayInPlan(m) {
  return clampDate(m, todayISO());
}

const blank = () => ({ min: 0, minDone: 0, tasks: 0, tasksDone: 0, items: 0, itemsDone: 0, frac: 0 });
const add = (a, b) => {
  a.min += b.min;
  a.minDone += b.minDone;
  a.tasks += b.tasks;
  a.tasksDone += b.tasksDone;
  a.items += b.items;
  a.itemsDone += b.itemsDone;
};
const fin = (s) => {
  s.frac = s.min ? s.minDone / s.min : 0;
  return s;
};

export function computeProgress(m, done) {
  const task = new Map();
  const day = new Map();
  const week = new Map();
  const phase = new Map();
  const track = new Map();
  const all = blank();
  for (const w of m.data.weeks) {
    const ws = blank();
    for (const d of w.days) {
      const ds = blank();
      for (const t of d.tasks) {
        let c = 0;
        for (let k = 0; k < t.n; k++) if (done[`${t.key}#${k}`]) c++;
        const frac = c / t.n;
        task.set(t.key, { done: c, total: t.n, frac });
        ds.min += t.durationMinutes;
        ds.minDone += t.durationMinutes * frac;
        ds.tasks += 1;
        ds.tasksDone += c === t.n ? 1 : 0;
        ds.items += t.n;
        ds.itemsDone += c;
        if (!track.has(t.track)) track.set(t.track, blank());
        const ts = track.get(t.track);
        ts.min += t.durationMinutes;
        ts.minDone += t.durationMinutes * frac;
        ts.tasks += 1;
        ts.tasksDone += c === t.n ? 1 : 0;
        ts.items += t.n;
        ts.itemsDone += c;
      }
      day.set(d.date, fin(ds));
      add(ws, ds);
    }
    week.set(w.n, fin(ws));
    if (!phase.has(w.phase)) phase.set(w.phase, blank());
    add(phase.get(w.phase), ws);
    add(all, ws);
  }
  for (const s of phase.values()) fin(s);
  for (const s of track.values()) fin(s);
  fin(all);
  return { task, day, week, phase, track, all };
}

export function streak(activity) {
  let n = 0;
  let d = new Date();
  const key = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  if (!activity[key(d)]) d.setDate(d.getDate() - 1);
  while (activity[key(d)]) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

const LC_NORM = /\blc\s*#?(\d{1,4})(?!\d)/g;

export function norm(s) {
  return s
    .toLowerCase()
    .replace(/[–—]/g, "-")
    .replace(LC_NORM, " lc#$1 ")
    .replace(/\bcses\s*#?(\d{3,4})(?!\d)/g, " cses#$1 ")
    .replace(/\bw(?:eek|k)?\s?(\d{1,2})(?![\d.])/g, " wk#$1 ")
    .replace(/\b(?:ch(?:apter)?s?|sec(?:tion)?s?|§)\.?\s*(\d{1,2})(?:\s*-\s*(\d{1,2}))?((?:\s*(?:,|and)\s*\d{1,2}(?![\d.]))*)/g, (_, a, b, rest) => {
      const out = [];
      const x = +a;
      const y = b ? +b : x;
      for (let i = x; i <= Math.min(y, x + 12); i++) out.push(`ch#${i}`);
      for (const r of (rest || "").match(/\d{1,2}/g) || []) out.push(`ch#${r}`);
      return ` ${out.join(" ")} `;
    })
    .replace(/\s+/g, " ");
}

const refTitles = (text) => problemRefs(text).map(problemTitle).join(" ");

export function buildSearchIndex(m) {
  const docs = [];
  for (const t of m.tasks) {
    const text = [t.title, t.objective, ...t.checklist, ...t.protocol, ...(t.ideas || [])].join(" \n ");
    const lcTitles = refTitles(text);
    const hay = norm(
      [text, t.resources.map((r) => r.label).join(" "), lcTitles, TRACKS[t.track].label, fmtDay(t.date), fmtDay(t.date, "long"), `w${t.week}`].join(" \n ")
    );
    docs.push({ kind: "task", t, hay, title: norm(t.title) });
  }
  for (const w of m.data.weeks) {
    w.items.forEach((it, k) => {
      const lcTitles = refTitles(it.text);
      docs.push({ kind: "item", w, it, k, hay: norm(`${it.text} ${lcTitles} ${w.theme} w${w.n} ${TRACKS[it.track].label}`), title: norm(w.theme) });
    });
  }
  m.data.questions.forEach((q, k) => {
    docs.push({ kind: "question", q, k, hay: norm(`${q.q} ${q.answer} ${TRACKS[q.track].label} ${q.level}`), title: norm(q.q) });
  });
  return docs;
}

export function queryTokens(q) {
  return norm(q)
    .split(" ")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function matches(hay, tok) {
  if (tok.includes("#")) {
    const rx = new RegExp(`(^|\\s)${tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\d)`);
    return rx.test(hay);
  }
  let i = hay.indexOf(tok);
  while (i !== -1) {
    if (i === 0 || !/[a-z0-9]/.test(hay[i - 1])) return true;
    i = hay.indexOf(tok, i + 1);
  }
  return false;
}

export function search(docs, q, { tracks, status, progress, limit = 400 }) {
  const toks = queryTokens(q);
  const out = { task: [], item: [], question: [], total: 0 };
  for (const d of docs) {
    const track = d.kind === "task" ? d.t.track : d.kind === "item" ? d.it.track : d.q.track;
    if (tracks.size && !tracks.has(track)) continue;
    if (d.kind === "task" && status !== "all") {
      const p = progress.task.get(d.t.key);
      const isDone = p && p.frac >= 1;
      if (status === "done" ? !isDone : isDone) continue;
    }
    if (d.kind !== "task" && (!toks.length || status !== "all")) continue;
    if (toks.length && !toks.every((t) => matches(d.hay, t))) continue;
    out[d.kind].push(d);
  }
  out.total = out.task.length + out.item.length + out.question.length;
  out.tokens = toks;
  out.task = out.task.slice(0, limit);
  out.item = out.item.slice(0, 30);
  out.question = out.question.slice(0, 20);
  return out;
}

export function snippet(t, toks) {
  if (!toks.length) return "";
  const lines = [t.objective, ...t.checklist, ...t.protocol, ...(t.ideas || [])];
  let best = "";
  let score = 0;
  for (const line of lines) {
    const n = norm(line);
    const s = toks.reduce((a, tok) => a + (matches(n, tok) ? 1 : 0), 0);
    if (s > score) {
      score = s;
      best = line;
    }
  }
  if (best) return best;
  for (const ref of problemRefs(lines.join(" "))) {
    const title = problemTitle(ref);
    if (title && toks.some((tok) => norm(title).includes(tok))) return `${ref} — ${title}`;
  }
  const r = t.resources.find((x) => toks.some((tok) => norm(x.label).includes(tok)));
  return r ? r.label : "";
}
