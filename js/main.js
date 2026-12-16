import data from "../data/plan.js";
import { $, h, fmtDay, fmtHours, todayISO, setCatalog } from "./dom.js";
import { buildModel, computeProgress, clampDate, todayInPlan, streak } from "./model.js";
import { createStore, dueCount } from "./store.js";
import { createSync, describe } from "./sync.js";
import { parseRoute, dayHref, weekHref } from "./router.js";
import { renderSidebar } from "./views/sidebar.js";
import { renderTopbar, renderBottombar } from "./views/topbar.js";
import { renderDay } from "./views/day.js";
import { renderWeek } from "./views/week.js";
import { renderRef, refTitle } from "./views/reference.js";
import { openSearch } from "./views/search.js";
import { openTools } from "./views/tools.js";
import { openSettings, openHelp } from "./views/settings.js";
import { layerOpen, closeLayer, toast } from "./views/ui.js";

setCatalog({ lc: data.lc, cses: data.cses || {} });
const model = buildModel(data);
const store = createStore(model);
const sync = createSync(store);
const els = {
  app: $("#app"),
  sidebar: $("#sidebar"),
  topbar: $("#topbar"),
  main: $("#main"),
  bottombar: $("#bottombar"),
  scrim: $("#scrim"),
};
const mobileMQ = matchMedia("(max-width: 899px)");
const lightMQ = matchMedia("(prefers-color-scheme: light)");

const FMT = {
  pct: (s) => `${Math.round((s.frac || 0) * 100)}%`,
  frac: (s) => `${s.done}/${s.total}`,
  items: (s) => `${s.itemsDone}/${s.items}`,
  tasks: (s) => `${s.tasksDone}/${s.tasks}`,
  hours: (s) => `${fmtHours(s.minDone)} / ${fmtHours(s.min)} h`,
  hoursShort: (s) => `${fmtHours(s.minDone, 0)}/${fmtHours(s.min, 0)} h`,
};

const app = {
  model,
  store,
  sync,
  data,
  els,
  P: null,
  route: null,
  cache: {},
  ui: {
    openWeeks: new Set(),
    lastWeek: null,
    scrollSidebar: true,
    today: todayISO(),
    search: { q: "", tracks: new Set(), status: "all" },
    tools: { tab: "errors", errFilter: "due", scoreKind: null },
    questions: { q: "", tracks: new Set(), level: "all" },
    library: { q: "", type: "all", tracks: new Set() },
    openStory: null,
    redrawTools: () => {},
  },
  progress: () => app.P,
  go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  },
  neighbours,
  paint,
  paintStats,
  toggleSidebar,
  openSearch: (opts) => openSearch(app, opts),
  openTools: (tab, ctx) => openTools(app, tab, ctx),
  openSettings: () => openSettings(app),
  openHelp: () => openHelp(),
};

function recompute() {
  app.P = computeProgress(model, store.state.done);
}

function stat(ref) {
  const i = ref.indexOf(":");
  const kind = i < 0 ? ref : ref.slice(0, i);
  const id = i < 0 ? "" : ref.slice(i + 1);
  const P = app.P;
  if (kind === "all") return P.all;
  if (kind === "task") return P.task.get(id);
  if (kind === "day") return P.day.get(id);
  if (kind === "week") return P.week.get(+id);
  if (kind === "phase") return P.phase.get(+id);
  if (kind === "track") return P.track.get(id);
  return null;
}

function paint(root = document) {
  for (const el of root.querySelectorAll("[data-pg]")) {
    const s = stat(el.dataset.pg);
    if (!s) continue;
    const f = s.frac || 0;
    el.style.setProperty("--p", f.toFixed(4));
    el.dataset.state = f >= 0.9999 ? "done" : f > 0 ? "partial" : "none";
  }
  for (const el of root.querySelectorAll("[data-pt]")) {
    const s = stat(el.dataset.pt);
    const fn = FMT[el.dataset.fmt || "pct"];
    if (s && fn) el.textContent = fn(s);
  }
  const done = store.state.done;
  for (const el of root.querySelectorAll("[data-ck]")) el.checked = !!done[el.dataset.ck];
  paintStats(root);
}

function paintSync() {
  if (!!els.topbar.querySelector(".tb-sync") !== sync.connected()) {
    renderTopbar(app, app.route);
    paint(els.topbar);
  }
  const st = sync.status;
  for (const el of document.querySelectorAll("[data-sync]")) {
    el.dataset.state = st.state;
    el.title = `Sync: ${describe(st)}`;
  }
}

function paintStats(root = document) {
  const due = dueCount(store.list("errors"));
  const sk = streak(store.state.activity);
  for (const el of root.querySelectorAll("[data-stat]")) {
    const k = el.dataset.stat;
    if (k === "streak") el.textContent = String(sk);
    else if (k === "due") {
      el.textContent = due ? String(due) : "";
      el.hidden = !due;
    } else if (k === "dueDot") el.hidden = !due;
    else if (k === "dueLine") {
      el.textContent = due ? `${due} problem${due === 1 ? "" : "s"} due for re-solve` : "Nothing due for re-solve";
      el.classList.toggle("is-due", !!due);
    }
  }
}

function neighbours(r) {
  if (!r) return { prev: null, next: null };
  if (r.name === "day") {
    const d = model.dayMap.get(r.date);
    const p = model.days[d.idx - 1];
    const n = model.days[d.idx + 1];
    return { prev: p ? dayHref(p.date) : null, next: n ? dayHref(n.date) : null };
  }
  if (r.name === "week") {
    return { prev: model.weekMap.has(r.n - 1) ? weekHref(r.n - 1) : null, next: model.weekMap.has(r.n + 1) ? weekHref(r.n + 1) : null };
  }
  return { prev: null, next: null };
}

function titleFor(r) {
  if (r.name === "day") return `${fmtDay(r.date)} · L2 Prep`;
  if (r.name === "week") return `W${r.n} · ${model.weekMap.get(r.n).theme} · L2 Prep`;
  return `${refTitle(r.page)} · L2 Prep`;
}

function samePage(a, b) {
  if (!a || !b || a.name !== b.name) return false;
  if (a.name === "day") return a.date === b.date;
  if (a.name === "week") return a.n === b.n;
  return a.page === b.page;
}

function redirect(hash) {
  history.replaceState(null, "", hash);
  render();
}

function render() {
  const r = parseRoute(location.hash);
  if (r.name === "home") return redirect(dayHref(todayInPlan(model)));
  if (r.name === "day" && !model.dayMap.has(r.date)) return redirect(dayHref(clampDate(model, r.date)));
  if (r.name === "week" && !model.weekMap.has(r.n)) return redirect(weekHref(Math.min(Math.max(r.n, 1), data.weeks.length)));
  const prev = app.route;
  const same = samePage(prev, r);
  app.route = r;
  app.ui.today = todayISO();
  app.ui.scrollSidebar = !same;
  let view;
  try {
    view = r.name === "day" ? renderDay(app, r) : r.name === "week" ? renderWeek(app, r) : renderRef(app, r);
  } catch (err) {
    view = h("div", { class: "empty" }, h("p", { text: `Something went wrong rendering this page: ${err.message}` }));
    console.error(err);
  }
  els.main.replaceChildren(view);
  renderSidebar(app, r);
  renderTopbar(app, r);
  renderBottombar(app, r);
  paint();
  paintSync();
  document.title = titleFor(r);
  if (mobileMQ.matches) toggleSidebar(false);
  const target =
    r.name === "day" && r.task != null
      ? document.getElementById(`task-${r.task}`)
      : r.name === "week" && r.item != null
        ? document.getElementById(`item-${r.item}`)
        : r.name === "ref" && r.focus != null
          ? document.getElementById(`q-${r.focus}`)
          : null;
  if (target) {
    requestAnimationFrame(() => {
      target.scrollIntoView({ block: "start", behavior: same ? "smooth" : "auto" });
      target.classList.remove("is-flash");
      void target.offsetWidth;
      target.classList.add("is-flash");
    });
  } else if (!same) window.scrollTo(0, 0);
}

function applyTheme() {
  const pref = store.pref("theme") || "dark";
  const t = pref === "system" ? (lightMQ.matches ? "light" : "dark") : pref;
  document.documentElement.dataset.theme = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", t === "light" ? "#fafaf9" : "#0c0d0f");
}

function syncSidebarMode() {
  const mobile = mobileMQ.matches;
  els.app.classList.toggle("sb-hidden", !mobile && store.pref("sidebar") === false);
  if (!mobile) els.app.classList.remove("sb-open");
  els.sidebar.inert = mobile && !els.app.classList.contains("sb-open");
}

function toggleSidebar(force) {
  if (mobileMQ.matches) {
    const open = force ?? !els.app.classList.contains("sb-open");
    els.app.classList.toggle("sb-open", open);
    els.sidebar.inert = !open;
    document.body.classList.toggle("no-scroll", open);
    if (open) {
      const cur = els.sidebar.querySelector(".dy.is-active") || els.sidebar.querySelector(".sb-link");
      if (cur) cur.focus({ preventScroll: false });
    }
    return;
  }
  const show = force ?? store.pref("sidebar") === false;
  store.setPref("sidebar", show);
  els.app.classList.toggle("sb-hidden", !show);
}

const typing = (el) =>
  !!el && (el.isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el.tagName === "INPUT" && !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"].includes(el.type)));

function onKey(e) {
  if (e.defaultPrevented) return;
  const mod = e.metaKey || e.ctrlKey;
  if (mod && (e.key === "k" || e.key === "K")) {
    e.preventDefault();
    if (layerOpen() === "palette") closeLayer();
    else app.openSearch();
    return;
  }
  if (e.key === "Escape") {
    if (layerOpen()) {
      e.preventDefault();
      closeLayer();
    } else if (els.app.classList.contains("sb-open")) toggleSidebar(false);
    else if (typing(document.activeElement)) document.activeElement.blur();
    return;
  }
  if (layerOpen() || mod || e.altKey || typing(e.target)) return;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const n = neighbours(app.route);
    const href = e.key === "ArrowLeft" ? n.prev : n.next;
    if (href) {
      e.preventDefault();
      app.go(href);
    }
    return;
  }
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === "t") app.go(dayHref(todayInPlan(model)));
  else if (k === "/") app.openSearch();
  else if (k === "e") app.openTools();
  else if (k === "[") toggleSidebar();
  else if (k === "?") app.openHelp();
  else return;
  e.preventDefault();
}

function bindSwipe() {
  let sx = 0;
  let sy = 0;
  let t0 = 0;
  let on = false;
  els.main.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length !== 1) {
        on = false;
        return;
      }
      const t = e.touches[0];
      sx = t.clientX;
      sy = t.clientY;
      t0 = Date.now();
      on = sx > 24 && sx < innerWidth - 24 && !e.target.closest(".weekstrip, .matrix-wrap, .seg, .pills, .res-row, input, textarea, select, pre");
    },
    { passive: true }
  );
  els.main.addEventListener(
    "touchend",
    (e) => {
      if (!on) return;
      on = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - sx;
      const dy = t.clientY - sy;
      if (Date.now() - t0 > 600 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return;
      const n = neighbours(app.route);
      const href = dx < 0 ? n.next : n.prev;
      if (href) app.go(href);
    },
    { passive: true }
  );
}

store.subscribe((type, detail) => {
  if (type === "progress") {
    recompute();
    paint();
  } else if (type === "tools") paintStats();
  else if (type === "pref") {
    if (detail === "theme") applyTheme();
    if (detail === "protoOpen") render();
  } else if (type === "external") {
    recompute();
    applyTheme();
    syncSidebarMode();
    const active = document.activeElement;
    if (detail === "sync" && typing(active) && els.main.contains(active)) {
      paint();
      active.addEventListener("blur", () => render(), { once: true });
    } else render();
  }
});

applyTheme();
recompute();
syncSidebarMode();
lightMQ.addEventListener("change", () => store.pref("theme") === "system" && applyTheme());
mobileMQ.addEventListener("change", syncSidebarMode);
window.addEventListener("hashchange", render);
document.addEventListener("keydown", onKey);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && todayISO() !== app.ui.today) render();
});
els.scrim.addEventListener("click", () => toggleSidebar(false));
els.sidebar.addEventListener("click", (e) => {
  if (mobileMQ.matches && e.target.closest("a[href]")) toggleSidebar(false);
});
bindSwipe();
render();
sync.subscribe(paintSync);
sync.start();
if (store.state.migrated) {
  toast(`Carried over ${store.state.migrated} ticked sessions from the previous version`);
  store.clearMigrated();
}
if (!store.healthy) toast("Browser storage is blocked, so progress won't be saved", "err");
