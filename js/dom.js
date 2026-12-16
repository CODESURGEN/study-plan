const SVG_NS = "http://www.w3.org/2000/svg";

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k === "dataset") Object.assign(el.dataset, v);
      else if (k === "style" && typeof v === "object") {
        for (const [sk, sv] of Object.entries(v)) {
          if (sk.startsWith("--")) el.style.setProperty(sk, sv);
          else el.style[sk] = sv;
        }
      } else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === "value" && (tag === "input" || tag === "textarea" || tag === "select")) el.value = v;
      else if (v === true) el.setAttribute(k, "");
      else el.setAttribute(k, v);
    }
  }
  appendKids(el, children);
  return el;
}

function appendKids(el, kids) {
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const PATHS = {
  menu: "M4 6h16M4 12h16M4 18h16",
  sidebar: "M4 4h16v16H4zM9.5 4v16",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM20 20l-4.6-4.6",
  x: "M6 6l12 12M18 6L6 18",
  chevL: "M15 18l-6-6 6-6",
  chevR: "M9 18l6-6-6-6",
  chevD: "M6 9l6 6 6-6",
  check: "M5 12.5l4.5 4.5L19 7.5",
  flame: "M12 3c.6 3.3 4.8 5.4 4.8 10a4.8 4.8 0 0 1-9.6 0c0-2.3 1.2-3.8 2.4-4.9.1 1.6.8 2.7 1.9 3.2.4-2.8-.4-5.5.5-8.3z",
  clock: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2",
  today: "M4.5 5.5h15v14h-15zM4.5 9.5h15M8.5 3.5v4M15.5 3.5v4M10.5 14h3",
  book: "M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19",
  notes: "M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5",
  paper: "M7 3h7l4 4v14H7zM10 9h4M10 13h5M10 17h3",
  video: "M8 5.5v13l10.5-6.5z",
  course: "M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5v4.5c3 2.2 8 2.2 11 0v-4.5",
  article: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  docs: "M9 7.5L4.5 12 9 16.5M15 7.5l4.5 4.5-4.5 4.5",
  repo: "M7 4v10M7 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17 9c0 4-4 5-10 6",
  dataset: "M4.5 6c0-1.6 3.4-2.8 7.5-2.8s7.5 1.2 7.5 2.8-3.4 2.8-7.5 2.8S4.5 7.6 4.5 6zM4.5 6v12c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8V6M4.5 12c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8",
  tool: "M14.5 6.5a4 4 0 0 0-5.3 5.3L3.5 17.5l3 3 5.7-5.7a4 4 0 0 0 5.3-5.3l-2.6 2.6-2.3-.7-.7-2.3z",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  plus: "M12 5v14M5 12h14",
  trash: "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13",
  edit: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
  upload: "M12 20V9M7 14l5-5 5 5M5 4h14",
  layers: "M12 3.5l8.5 4.5-8.5 4.5L3.5 8zM3.5 12.5l8.5 4.5 8.5-4.5M3.5 16.5L12 21l8.5-4.5",
  grid: "M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z",
  target: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 11.6v.8",
  help: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 16.8v.4",
  alert: "M12 4l9 16H3zM12 10v4.5M12 17.2v.3",
  library: "M5 4v16M9.5 4v16M13.5 5.2l4.3 14.6M3.5 20h17",
  bug: "M8.5 9a3.5 3.5 0 0 1 7 0v5a3.5 3.5 0 0 1-7 0zM12 12v5.5M4.5 12.5h4M15.5 12.5h4M5.5 7l3 2M18.5 7l-3 2M5.5 19l3-2M18.5 19l-3-2",
  hash: "M5 9h14M5 15h14M10 4L8 20M16 4l-2 16",
  message: "M4.5 5h15v11h-11L4.5 20z",
  gauge: "M4 17.5a8 8 0 1 1 16 0M12 17.5l3.5-5.5",
  external: "M14 4.5h5.5V10M19.5 4.5L11 13M18 14v5.5H4.5V6H10",
  keyboard: "M3 6.5h18v11H3zM7 10.5h.01M11 10.5h.01M15 10.5h.01M7.5 14h9",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  moon: "M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z",
  refresh: "M19.5 11a7.5 7.5 0 1 0-2.2 5.3M19.5 4.5V11H13",
  play: "M9 7v10l8-5z",
  lock: "M6.5 11h11v9h-11zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  calc: "M6 3.5h12v17H6zM8.5 6.5h7v3h-7zM9 13h.01M12 13h.01M15 13h.01M9 16.5h.01M12 16.5h.01M15 16.5h.01",
  spark: "M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4M6 6l2.6 2.6M15.4 15.4L18 18M6 18l2.6-2.6M15.4 8.6L18 6",
  arrowR: "M5 12h14M13 6l6 6-6 6",
  cloud: "M7.5 19h10a4 4 0 0 0 .4-7.98A6 6 0 0 0 6.3 9.6 4.75 4.75 0 0 0 7.5 19z",
};

export function icon(name, cls) {
  const s = document.createElementNS(SVG_NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("class", cls ? `ic ${cls}` : "ic");
  s.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(SVG_NS, "path");
  p.setAttribute("d", PATHS[name] || PATHS.spark);
  s.append(p);
  return s;
}

export function ring(cls) {
  const s = document.createElementNS(SVG_NS, "svg");
  s.setAttribute("viewBox", "0 0 36 36");
  s.setAttribute("class", cls ? `ring-svg ${cls}` : "ring-svg");
  s.setAttribute("aria-hidden", "true");
  for (const c of ["ring-track", "ring-fill"]) {
    const e = document.createElementNS(SVG_NS, "circle");
    e.setAttribute("cx", "18");
    e.setAttribute("cy", "18");
    e.setAttribute("r", "15");
    e.setAttribute("pathLength", "100");
    e.setAttribute("class", c);
    s.append(e);
  }
  return s;
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DOW_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MON_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n) => String(n).padStart(2, "0");

export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (s, n) => {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
export const todayISO = () => toISO(new Date());
export const daysBetween = (a, b) => Math.round((fromISO(b) - fromISO(a)) / 86400000);

export function fmtDay(s, style = "short") {
  const d = fromISO(s);
  if (style === "long") return `${DOW_LONG[d.getDay()]} ${d.getDate()} ${MON_LONG[d.getMonth()]} ${d.getFullYear()}`;
  if (style === "dm") return `${d.getDate()} ${MON[d.getMonth()]}`;
  if (style === "dow") return DOW[d.getDay()];
  if (style === "num") return String(d.getDate());
  return `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`;
}

export function fmtRange(a, b) {
  const x = fromISO(a);
  const y = fromISO(b);
  if (x.getMonth() === y.getMonth()) return `${x.getDate()}–${y.getDate()} ${MON[y.getMonth()]}`;
  return `${x.getDate()} ${MON[x.getMonth()]} – ${y.getDate()} ${MON[y.getMonth()]}`;
}

export function fmtMin(m) {
  const v = Math.round(m);
  if (v < 60) return `${v} min`;
  const hrs = v / 60;
  return `${Number.isInteger(hrs) ? hrs : +hrs.toFixed(2)} h`;
}

export function fmtHours(m, digits = 1) {
  const hrs = m / 60;
  return Number.isInteger(hrs) ? String(hrs) : hrs.toFixed(digits);
}

const CATALOG = { lc: {}, cses: {} };

export function setCatalog(c) {
  Object.assign(CATALOG, c);
}

const PROB_RX = /\b(LC|CSES)\s?(\d{1,4})(?!\d)/g;

export function problemRefs(text) {
  return Array.from(text.matchAll(PROB_RX), (m) => `${m[1]} ${+m[2]}`);
}

export function problemTitle(ref) {
  const [src, n] = ref.split(" ");
  const e = (src === "LC" ? CATALOG.lc : CATALOG.cses)[n];
  return e ? e.t : "";
}

export function problemOptions() {
  return [
    ...Object.entries(CATALOG.lc).map(([n, e]) => `LC ${n} — ${e.t}`),
    ...Object.entries(CATALOG.cses).map(([n, e]) => `CSES ${n} — ${e.t}`),
  ];
}

const DIFF = { E: "Easy", M: "Medium", H: "Hard" };

function csesPill(n) {
  const e = CATALOG.cses[n];
  if (!e) return document.createTextNode(`CSES ${n}`);
  return h(
    "span",
    { class: "lc" },
    h(
      "a",
      { class: "lc-link d-C", href: `https://cses.fi/problemset/task/${n}`, target: "_blank", rel: "noopener noreferrer", title: `CSES ${n} — ${e.t}` },
      h("span", { class: "lc-num", text: `CSES ${n}` }),
      h("span", { class: "lc-sep", text: " — " }),
      h("span", { class: "lc-title", text: e.t })
    )
  );
}

function lcPill(n) {
  const e = CATALOG.lc[n];
  if (!e) return document.createTextNode(`LC ${n}`);
  const wrap = h("span", { class: "lc" });
  wrap.append(
    h(
      "a",
      {
        class: `lc-link d-${e.d}`,
        href: `https://leetcode.com/problems/${e.s}/`,
        target: "_blank",
        rel: "noopener noreferrer",
        title: `LC ${n} — ${e.t} · ${DIFF[e.d] || ""}${e.p ? " · Premium" : ""}`,
      },
      h("span", { class: "lc-num", text: `LC ${n}` }),
      h("span", { class: "lc-sep", text: " — " }),
      h("span", { class: "lc-title", text: e.t }),
      e.p ? icon("lock", "lc-lock") : null
    )
  );
  if (e.p && e.f) {
    wrap.append(
      h("a", { class: "lc-alt", href: e.f, target: "_blank", rel: "noopener noreferrer", title: `Free version (${e.fl})`, text: e.fl === "LintCode" ? "LintCode" : "Free" })
    );
  }
  if (e.v) {
    wrap.append(
      h(
        "a",
        { class: "lc-alt lc-vid", href: `https://www.youtube.com/watch?v=${e.v}`, target: "_blank", rel: "noopener noreferrer", title: "NeetCode walkthrough — watch only after a real attempt", "aria-label": `NeetCode video for LC ${n}` },
        icon("play")
      )
    );
  }
  return wrap;
}

export function rich(text) {
  const frag = document.createDocumentFragment();
  if (!text) return frag;
  let last = 0;
  for (const m of text.matchAll(PROB_RX)) {
    frag.append(text.slice(last, m.index));
    last = m.index + m[0].length;
    const pill = m[1] === "LC" ? lcPill(+m[2]) : csesPill(+m[2]);
    const tail = /^[,.;:)\]]+/.exec(text.slice(last));
    if (tail) {
      frag.append(h("span", { class: "nw" }, pill, tail[0]));
      last += tail[0].length;
    } else frag.append(pill);
  }
  frag.append(text.slice(last));
  return frag;
}

export function highlight(text, tokens) {
  const frag = document.createDocumentFragment();
  const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = [];
  for (const t of tokens) {
    const m = /^(lc|cses)#(\d+)$/.exec(t);
    if (m) parts.push(`${m[1] === "lc" ? "LC" : "CSES"}\\s?${m[2]}(?!\\d)`);
    else if (t.length > 1 && !t.includes("#")) parts.push(esc(t));
  }
  if (!parts.length) {
    frag.append(text);
    return frag;
  }
  const rx = new RegExp(`(${parts.join("|")})`, "gi");
  let last = 0;
  for (const m of text.matchAll(rx)) {
    if (!m[0]) continue;
    frag.append(text.slice(last, m.index), h("mark", { text: m[0] }));
    last = m.index + m[0].length;
  }
  frag.append(text.slice(last));
  return frag;
}

export const RES_ICON = { book: "book", notes: "notes", paper: "paper", video: "video", course: "course", article: "article", docs: "docs", repo: "repo", dataset: "dataset", tool: "tool" };

export function resChip(r) {
  return h(
    "a",
    { class: `res res-${r.type}`, href: r.url, target: "_blank", rel: "noopener noreferrer", title: `${r.label} — ${r.url}` },
    icon(RES_ICON[r.type] || "article"),
    h("span", { text: r.label })
  );
}

export function debounce(fn, ms) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
