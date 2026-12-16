import { h, icon, rich, fmtDay, fmtMin, fmtRange, todayISO, daysBetween, debounce } from "../dom.js";
import { dayHref, weekHref } from "../router.js";
import { taskCard } from "./task.js";
import { bar, pgText } from "./ui.js";

export function weekStrip(app, w, activeDate) {
  const { model } = app;
  const today = todayISO();
  const prevW = model.weekMap.get(w.n - 1);
  const nextW = model.weekMap.get(w.n + 1);
  const navBtn = (target, dir) =>
    target
      ? h("a", { class: "icon-btn ws-nav", href: dayHref(target.days[dir === "prev" ? target.days.length - 1 : 0].date), "aria-label": `${dir === "prev" ? "Previous" : "Next"} week (W${target.n})`, title: `W${target.n}` }, icon(dir === "prev" ? "chevL" : "chevR"))
      : h("span", { class: "icon-btn ws-nav is-disabled", "aria-hidden": "true" }, icon(dir === "prev" ? "chevL" : "chevR"));
  return h(
    "div",
    { class: "weekstrip" },
    h("a", { class: "ws-label", href: weekHref(w.n) }, h("b", { text: `W${w.n}` }), h("span", { text: fmtRange(w.start, w.end) })),
    h(
      "div",
      { class: "ws-row" },
      navBtn(prevW, "prev"),
      h(
        "nav",
        { class: "ws-days", "aria-label": `Days of week ${w.n}` },
        w.days.map((d) => {
          const cls = ["ws-pill", d.date === activeDate ? "is-active" : "", d.date === today ? "is-today" : "", d.budget >= 300 ? "is-long" : ""].filter(Boolean).join(" ");
          return h(
            "a",
            { class: cls, href: dayHref(d.date), "aria-current": d.date === activeDate ? "page" : null, title: `${fmtDay(d.date)} · ${fmtMin(d.budget)}${d.note ? ` · ${d.note}` : ""}` },
            h("span", { class: "ws-dow", text: d.dow }),
            h("span", { class: "ws-num", text: fmtDay(d.date, "num") }),
            bar(`day:${d.date}`, "ws-bar")
          );
        })
      ),
      navBtn(nextW, "next")
    )
  );
}

function asideCard(title, iconName, body, cls = "") {
  return h("section", { class: `aside-card ${cls}`.trim() }, h("h3", { class: "aside-title" }, icon(iconName), h("span", { text: title })), body);
}

function notesCard(app, date) {
  const status = h("span", { class: "note-status", "aria-live": "polite" });
  const save = debounce((v) => {
    app.store.setNote(date, v);
    status.textContent = "Saved";
    setTimeout(() => (status.textContent = ""), 1400);
  }, 350);
  const ta = h("textarea", {
    class: "textarea note-area",
    rows: "4",
    placeholder: "What clicked, what didn't, what to redo…",
    "aria-label": `Notes for ${fmtDay(date)}`,
    value: app.store.note(date),
    oninput: (e) => {
      status.textContent = "Saving…";
      save(e.target.value);
    },
  });
  return asideCard("Day notes", "notes", h("div", { class: "note-wrap" }, ta, status));
}

export function renderDay(app, route) {
  const { model, lc } = app;
  const d = model.dayMap.get(route.date);
  const w = model.weekMap.get(d.week);
  const phase = model.data.phases[w.phase];
  const today = todayISO();
  const prev = model.days[d.idx - 1];
  const next = model.days[d.idx + 1];
  const delta = daysBetween(today, d.date);
  const rel = delta === 0 ? h("span", { class: "badge badge-accent", text: "Today" }) : h("span", { class: "badge", text: delta === 1 ? "Tomorrow" : delta === -1 ? "Yesterday" : delta > 0 ? `In ${delta} days` : `${-delta} days ago` });

  const head = h(
    "header",
    { class: "page-head day-head" },
    h("div", { class: "eyebrow" }, h("a", { href: weekHref(w.n), text: `Week ${w.n} · ${w.theme}` }), rel),
    h("h1", { class: "page-title", text: fmtDay(d.date, "long") }),
    h(
      "div",
      { class: "page-meta" },
      h("span", { class: "meta-item" }, icon("clock"), `${fmtMin(d.budget)} planned`),
      h("span", { class: "meta-item" }, icon("layers"), `${d.tasks.length} sessions`),
      h("span", { class: "meta-item" }, icon("grid"), phase.name),
      d.note ? h("span", { class: "note-chip" }, icon("spark"), d.note) : null
    ),
    h(
      "div",
      { class: "page-progress" },
      bar(`day:${d.date}`, "bar-lg bar-ok"),
      pgText(`day:${d.date}`, "pct", "pg-pct"),
      h("span", { class: "pg-sub" }, pgText(`day:${d.date}`, "items"), " items"),
      h("span", { class: "pg-sub" }, pgText(`day:${d.date}`, "hours"))
    )
  );

  const tasks = h("div", { class: "tasks" }, d.tasks.map((t) => taskCard(app, t)));

  const dayNav = h(
    "nav",
    { class: "pager", "aria-label": "Day navigation" },
    prev
      ? h("a", { class: "pager-link", href: dayHref(prev.date) }, icon("chevL"), h("span", {}, h("small", { text: "Previous" }), h("b", { text: fmtDay(prev.date) })))
      : h("span"),
    next
      ? h("a", { class: "pager-link is-next", href: dayHref(next.date) }, h("span", {}, h("small", { text: "Next" }), h("b", { text: fmtDay(next.date) })), icon("chevR"))
      : h("span")
  );

  const weekCard = asideCard(
    `Week ${w.n}`,
    "layers",
    h(
      "div",
      { class: "aside-week" },
      h("p", { class: "aside-theme", text: w.theme }),
      bar(`week:${w.n}`, "bar-ok"),
      h("div", { class: "aside-row" }, h("span", {}, pgText(`week:${w.n}`, "tasks"), " sessions"), pgText(`week:${w.n}`, "hours")),
      h("a", { class: "link-arrow", href: weekHref(w.n) }, "Week syllabus & resources", icon("arrowR"))
    )
  );
  const errCard = asideCard(
    "Error log",
    "bug",
    h(
      "div",
      { class: "aside-err" },
      h("p", { class: "due-line", dataset: { stat: "dueLine" } }),
      h("button", { class: "btn btn-sm", type: "button", onclick: () => app.openTools("errors") }, icon("plus"), "Log a miss")
    )
  );
  const weekend = asideCard("Weekend deliverable", "target", h("p", { class: "aside-text" }, rich(w.weekend, lc)));
  const check = asideCard("End-of-week check", "check", h("p", { class: "aside-text" }, rich(w.check, lc)));
  const gate = w.gate
    ? asideCard(
        `Gate after W${w.gate.afterWeek}`,
        "alert",
        h("div", {}, h("ul", { class: "aside-list" }, w.gate.pass.map((p) => h("li", {}, rich(p, lc)))), h("p", { class: "aside-text muted" }, h("b", { text: "If missed: " }), rich(w.gate.ifMissed, lc))),
        "is-gate"
      )
    : null;
  const mocks = w.mocks && w.mocks.length ? asideCard("Mocks this week", "target", h("ul", { class: "aside-list" }, w.mocks.map((m) => h("li", {}, h("b", { text: m.type }), h("br"), h("span", { class: "muted", text: m.format })))), "is-mock") : null;

  const aside = h("aside", { class: "day-aside", "aria-label": "Week context" }, weekCard, errCard, notesCard(app, d.date), gate, mocks, weekend, check);

  return h("div", { class: "view view-day" }, weekStrip(app, w, d.date), h("div", { class: "day-grid" }, h("div", { class: "day-main" }, head, tasks, dayNav), aside));
}
