import { h, icon, rich, resChip, fmtDay, fmtMin, fmtRange, fmtHours, todayISO } from "../dom.js";
import { TRACKS, TRACK_IDS } from "../model.js";
import { dayHref, weekHref } from "../router.js";
import { bar, pgText, miniRing, section, trackBadge } from "./ui.js";

export function renderWeek(app, route) {
  const { model, lc } = app;
  const w = model.weekMap.get(route.n);
  const phase = model.data.phases[w.phase];
  const today = todayISO();
  const prevW = model.weekMap.get(w.n - 1);
  const nextW = model.weekMap.get(w.n + 1);
  const itemHours = w.items.reduce((s, it) => s + it.hours, 0);

  const head = h(
    "header",
    { class: "page-head" },
    h("div", { class: "eyebrow" }, h("span", { text: `Phase ${w.phase + 1} · ${phase.name}` }), h("span", { class: "badge", text: `Week ${w.n} of ${model.data.weeks.length}` })),
    h("h1", { class: "page-title", text: w.theme }),
    h(
      "div",
      { class: "page-meta" },
      h("span", { class: "meta-item" }, icon("today"), fmtRange(w.start, w.end)),
      h("span", { class: "meta-item" }, icon("clock"), `${fmtHours(w.minutes)} h scheduled`),
      h("span", { class: "meta-item" }, icon("layers"), `${w.days.reduce((s, d) => s + d.tasks.length, 0)} sessions`)
    ),
    h("div", { class: "page-progress" }, bar(`week:${w.n}`, "bar-lg bar-ok"), pgText(`week:${w.n}`, "pct", "pg-pct"), h("span", { class: "pg-sub" }, pgText(`week:${w.n}`, "tasks"), " sessions"), h("span", { class: "pg-sub" }, pgText(`week:${w.n}`, "hours")))
  );

  const days = h(
    "div",
    { class: "week-days" },
    w.days.map((d) =>
      h(
        "a",
        { class: `wd-card${d.date === today ? " is-today" : ""}`, href: dayHref(d.date) },
        h("div", { class: "wd-top" }, h("span", { class: "wd-dow", text: d.dow }), h("span", { class: "wd-date", text: fmtDay(d.date, "dm") }), miniRing(`day:${d.date}`, "wd-ring")),
        h("div", { class: "wd-meta" }, h("span", { text: fmtMin(d.budget) }), h("span", { text: `${d.tasks.length} sessions` })),
        d.note ? h("div", { class: "wd-note", text: d.note }) : null,
        h(
          "ul",
          { class: "wd-tasks" },
          d.tasks.map((t) => h("li", { class: `tr-${t.track}`, dataset: { pg: `task:${t.key}` } }, h("span", { class: "wd-dot" }), h("span", { class: "wd-title", text: t.title })))
        )
      )
    )
  );

  const byTrack = TRACK_IDS.map((id) => ({ id, items: w.items.map((it, k) => ({ ...it, k })).filter((it) => it.track === id) })).filter((g) => g.items.length);
  const syllabus = h(
    "div",
    { class: "syllabus" },
    byTrack.map((g) =>
      h(
        "div",
        { class: `syl-group tr-${g.id}` },
        h("div", { class: "syl-head" }, trackBadge(g.id), h("span", { class: "syl-name", text: TRACKS[g.id].name }), h("span", { class: "syl-hours", text: `${+g.items.reduce((s, it) => s + it.hours, 0).toFixed(2)} h` })),
        h(
          "ul",
          { class: "syl-list" },
          g.items.map((it) =>
            h(
              "li",
              { class: `syl-item${route.item === it.k ? " is-focus" : ""}`, id: `item-${it.k}` },
              h("span", { class: "syl-h", text: `${it.hours} h` }),
              h("div", { class: "syl-body" }, h("p", {}, rich(it.text, lc)), it.resources.length ? h("div", { class: "res-row" }, it.resources.map(resChip)) : null)
            )
          )
        )
      )
    )
  );

  const pager = h(
    "nav",
    { class: "pager", "aria-label": "Week navigation" },
    prevW ? h("a", { class: "pager-link", href: weekHref(prevW.n) }, icon("chevL"), h("span", {}, h("small", { text: `Week ${prevW.n}` }), h("b", { text: prevW.theme }))) : h("span"),
    nextW ? h("a", { class: "pager-link is-next", href: weekHref(nextW.n) }, h("span", {}, h("small", { text: `Week ${nextW.n}` }), h("b", { text: nextW.theme })), icon("chevR")) : h("span")
  );

  return h(
    "div",
    { class: "view view-week" },
    head,
    section("Days", "today", days),
    section(`Syllabus · ${+itemHours.toFixed(2)} h of items`, "book", syllabus),
    h(
      "div",
      { class: "card-grid" },
      h("section", { class: "info-card" }, h("h3", { class: "aside-title" }, icon("target"), h("span", { text: "Weekend deliverable" })), h("p", {}, rich(w.weekend, lc))),
      h("section", { class: "info-card" }, h("h3", { class: "aside-title" }, icon("check"), h("span", { text: "End-of-week check" })), h("p", {}, rich(w.check, lc)))
    ),
    w.gate
      ? section(
          `Gate after week ${w.gate.afterWeek}`,
          "alert",
          h("div", { class: "info-card is-gate" }, h("ul", { class: "gate-list" }, w.gate.pass.map((p) => h("li", {}, rich(p, lc)))), h("p", { class: "muted" }, h("b", { text: "If missed: " }), rich(w.gate.ifMissed, lc)))
        )
      : null,
    w.mocks && w.mocks.length
      ? section("Mocks", "target", h("div", { class: "mock-list" }, w.mocks.map((m) => h("div", { class: "info-card is-mock" }, h("b", { text: m.type }), h("p", { class: "muted", text: m.format })))))
      : null,
    pager
  );
}
