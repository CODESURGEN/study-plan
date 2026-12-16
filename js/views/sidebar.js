import { h, icon, fmtDay, fmtRange, todayISO } from "../dom.js";
import { todayInPlan } from "../model.js";
import { dayHref, weekHref, refHref, REF_PAGES } from "../router.js";
import { bar, pgText } from "./ui.js";

function activeWeekOf(app, route) {
  if (route.name === "day") return app.model.dayMap.get(route.date).week;
  if (route.name === "week") return route.n;
  return null;
}

export function renderSidebar(app, route) {
  const { model, store } = app;
  const el = app.els.sidebar;
  const prevScroll = el.querySelector(".sb-scroll")?.scrollTop || 0;
  const today = todayISO();
  const planToday = todayInPlan(model);
  const active = activeWeekOf(app, route);
  if (active != null && app.ui.lastWeek !== active) {
    app.ui.openWeeks = new Set([active]);
    app.ui.lastWeek = active;
  }
  const closed = new Set(store.pref("closedPhases") || []);
  const rerender = () => {
    renderSidebar(app, app.route);
    app.paint(app.els.sidebar);
  };

  const head = h(
    "div",
    { class: "sb-head" },
    h(
      "a",
      { class: "brand", href: dayHref(planToday) },
      h("span", { class: "brand-mark", text: "L2" }),
      h("span", { class: "brand-text" }, h("b", { text: "L2 Prep" }), h("small", { text: fmtRange(model.first, model.last) }))
    ),
    h("button", { class: "icon-btn sb-hide", type: "button", "aria-label": "Hide sidebar", title: "Hide sidebar ( [ )", onclick: () => app.toggleSidebar() }, icon("sidebar"))
  );

  const overall = h(
    "div",
    { class: "sb-overall" },
    h("div", { class: "sb-overall-row" }, h("span", { class: "sb-overall-label", text: "Overall" }), pgText("all", "pct", "sb-overall-pct")),
    bar("all", "bar-accent"),
    h("div", { class: "sb-overall-row sub" }, pgText("all", "hours"), pgText("all", "tasks"))
  );

  const isToday = route.name === "day" && route.date === planToday;
  const nav = h(
    "nav",
    { class: "sb-nav", "aria-label": "Quick actions" },
    h("a", { class: `sb-link${isToday ? " is-active" : ""}`, href: dayHref(planToday) }, icon("today"), h("span", { text: "Today" }), h("kbd", { text: "T" })),
    h("button", { class: "sb-link", type: "button", onclick: () => app.openSearch() }, icon("search"), h("span", { text: "Search" }), h("kbd", { text: "/" })),
    h("button", { class: "sb-link", type: "button", onclick: () => app.openTools() }, icon("tool"), h("span", { text: "Tools" }), h("span", { class: "sb-due", dataset: { stat: "due" } }), h("kbd", { text: "E" }))
  );

  const phases = model.data.phases.map((p, pi) => {
    const hasActive = active != null && p.weeks.includes(active);
    const isOpen = hasActive || !closed.has(pi);
    const weeks = p.weeks.map((n) => {
      const w = model.weekMap.get(n);
      const open = app.ui.openWeeks.has(n);
      const days = open
        ? h(
            "ul",
            { class: "days" },
            w.days.map((d) => {
              const cls = ["dy", route.name === "day" && route.date === d.date ? "is-active" : "", d.date === today ? "is-today" : "", d.date < today ? "is-past" : ""].filter(Boolean).join(" ");
              return h(
                "li",
                {},
                h(
                  "a",
                  { class: cls, href: dayHref(d.date), "aria-current": route.name === "day" && route.date === d.date ? "page" : null },
                  h("span", { class: "dy-dot", dataset: { pg: `day:${d.date}` } }),
                  h("span", { class: "dy-dow", text: d.dow }),
                  h("span", { class: "dy-date", text: fmtDay(d.date, "dm") }),
                  pgText(`day:${d.date}`, "tasks", "dy-count")
                )
              );
            })
          )
        : null;
      const wcls = ["wk", n === active ? "is-active" : "", w.days.some((d) => d.date === today) ? "is-current" : ""].filter(Boolean).join(" ");
      return h(
        "li",
        { class: wcls },
        h(
          "div",
          { class: "wk-row" },
          h(
            "button",
            {
              class: "wk-toggle",
              type: "button",
              "aria-expanded": String(open),
              "aria-label": `${open ? "Hide" : "Show"} days of week ${n}`,
              onclick: () => {
                if (app.ui.openWeeks.has(n)) app.ui.openWeeks.delete(n);
                else app.ui.openWeeks.add(n);
                rerender();
              },
            },
            icon("chevR")
          ),
          h(
            "a",
            { class: "wk-link", href: weekHref(n), title: `W${n} · ${w.theme}`, "aria-current": route.name === "week" && route.n === n ? "page" : null },
            h("span", { class: "wk-n", text: `W${n}` }),
            h("span", { class: "wk-theme", text: w.theme })
          ),
          h("span", { class: "wk-mini", title: "Week progress" }, bar(`week:${n}`, "bar-thin"), pgText(`week:${n}`, "pct", "wk-pct"))
        ),
        days
      );
    });
    return h(
      "div",
      { class: `phase${isOpen ? " is-open" : ""}` },
      h(
        "button",
        {
          class: "phase-head",
          type: "button",
          "aria-expanded": String(isOpen),
          onclick: () => {
            const set = new Set(store.pref("closedPhases") || []);
            if (isOpen) set.add(pi);
            else set.delete(pi);
            store.setPref("closedPhases", [...set]);
            if (isOpen && hasActive) app.ui.lastWeek = null;
            rerender();
          },
        },
        icon("chevR", "phase-chev"),
        h("span", { class: "phase-name" }, h("span", { class: "phase-idx", text: `P${pi + 1}` }), h("span", { text: p.name })),
        pgText(`phase:${pi}`, "tasks", "phase-count")
      ),
      bar(`phase:${pi}`, "bar-thin phase-bar"),
      isOpen ? h("ul", { class: "weeks" }, weeks) : null
    );
  });

  const refs = h(
    "nav",
    { class: "sb-nav", "aria-label": "Reference" },
    REF_PAGES.map((p) => h("a", { class: `sb-link${route.name === "ref" && route.page === p.id ? " is-active" : ""}`, href: refHref(p.id) }, icon(p.icon), h("span", { text: p.label })))
  );

  const foot = h(
    "div",
    { class: "sb-foot" },
    h("button", { class: "sb-link", type: "button", onclick: () => app.openSettings() }, icon("sliders"), h("span", { text: "Settings & backup" })),
    h("button", { class: "icon-btn", type: "button", "aria-label": "Keyboard shortcuts", title: "Keyboard shortcuts ( ? )", onclick: () => app.openHelp() }, icon("keyboard"))
  );

  const scroll = h("div", { class: "sb-scroll" }, overall, nav, h("div", { class: "sb-label", text: "Plan" }), phases, h("div", { class: "sb-label", text: "Reference" }), refs);
  el.replaceChildren(head, scroll, foot);
  scroll.scrollTop = prevScroll;
  const cur = scroll.querySelector(".dy.is-active") || scroll.querySelector(".wk.is-active");
  if (cur && app.ui.scrollSidebar) {
    app.ui.scrollSidebar = false;
    const r = cur.getBoundingClientRect();
    const box = scroll.getBoundingClientRect();
    if (r.top < box.top + 40 || r.bottom > box.bottom - 40) cur.scrollIntoView({ block: "center" });
  }
}
