import { h, icon, fmtDay } from "../dom.js";
import { describe } from "../sync.js";
import { todayInPlan } from "../model.js";
import { dayHref, weekHref, REF_PAGES } from "../router.js";
import { miniRing, pgText } from "./ui.js";

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

function crumbs(app, route) {
  const { model } = app;
  const sep = () => icon("chevR", "crumb-sep");
  if (route.name === "day") {
    const d = model.dayMap.get(route.date);
    const w = model.weekMap.get(d.week);
    return [
      h("span", { class: "crumb crumb-phase", text: model.data.phases[w.phase].name }),
      sep(),
      h("a", { class: "crumb", href: weekHref(w.n), text: `Week ${w.n}` }),
      sep(),
      h("span", { class: "crumb is-current", text: fmtDay(d.date) }),
    ];
  }
  if (route.name === "week") {
    const w = model.weekMap.get(route.n);
    return [h("span", { class: "crumb crumb-phase", text: model.data.phases[w.phase].name }), sep(), h("span", { class: "crumb is-current", text: `Week ${w.n}` })];
  }
  const page = REF_PAGES.find((p) => p.id === route.page);
  return [h("span", { class: "crumb crumb-phase", text: "Reference" }), sep(), h("span", { class: "crumb is-current", text: page ? page.label : "" })];
}

export function renderTopbar(app, route) {
  const planToday = todayInPlan(app.model);
  const onToday = route.name === "day" && route.date === planToday;
  const syncBtn = app.sync.connected()
    ? [
        h(
          "button",
          {
            class: "icon-btn tb-sync",
            type: "button",
            "aria-label": "Sync status",
            dataset: { sync: "" },
            onpointerenter: (e) => (e.currentTarget.title = `Sync: ${describe(app.sync.status)}`),
            onclick: () => app.openSettings(),
          },
          icon("cloud"),
          h("span", { class: "sync-dot" })
        ),
      ]
    : [];
  app.els.topbar.replaceChildren(
    h("button", { class: "icon-btn tb-menu", type: "button", "aria-label": "Toggle navigation", title: "Toggle sidebar ( [ )", onclick: () => app.toggleSidebar() }, icon("sidebar")),
    h("nav", { class: "crumbs", "aria-label": "Breadcrumb" }, crumbs(app, route)),
    h(
      "div",
      { class: "tb-stats", "aria-label": "Progress summary" },
      h("span", { class: "stat stat-streak", title: "Current streak (days with at least one tick)" }, icon("flame", "ic-fill"), h("b", { dataset: { stat: "streak" } }), h("span", { class: "stat-unit", text: "d" })),
      h("span", { class: "stat stat-hours", title: "Hours completed / planned" }, icon("clock"), pgText("all", "hoursShort")),
      h("span", { class: "stat stat-tasks", title: "Sessions completed / total" }, icon("check"), pgText("all", "tasks")),
      h("span", { class: "stat stat-pct", title: "Overall progress" }, miniRing("all"), pgText("all", "pct"))
    ),
    h(
      "button",
      { class: "btn btn-ghost tb-search", type: "button", onclick: () => app.openSearch(), title: "Search ( / or ⌘K )" },
      icon("search"),
      h("span", { class: "tb-search-label", text: "Search" }),
      h("kbd", { text: IS_MAC ? "⌘K" : "Ctrl K" })
    ),
    h("a", { class: `btn tb-today${onToday ? " is-on" : ""}`, href: dayHref(planToday), title: "Jump to today ( T )" }, icon("today"), h("span", { text: "Today" })),
    ...syncBtn,
    h("button", { class: "icon-btn tb-tools", type: "button", "aria-label": "Tools", title: "Error log, numbers, stories, scores ( E )", onclick: () => app.openTools() }, icon("tool"), h("span", { class: "dot-badge", dataset: { stat: "dueDot" } })),
    h("button", { class: "icon-btn tb-settings", type: "button", "aria-label": "Settings", title: "Settings & backup", onclick: () => app.openSettings() }, icon("sliders"))
  );
}

export function renderBottombar(app, route) {
  const planToday = todayInPlan(app.model);
  const nav = app.neighbours(route);
  const btn = (label, iconName, opts) => h(opts.href ? "a" : "button", { class: `bb-btn${opts.on ? " is-on" : ""}`, type: opts.href ? null : "button", "aria-label": label, ...opts.attrs }, icon(iconName), h("span", { text: label }));
  app.els.bottombar.replaceChildren(
    btn("Prev", "chevL", { attrs: { href: nav.prev || null, "aria-disabled": nav.prev ? null : "true", class: `bb-btn${nav.prev ? "" : " is-disabled"}` }, href: !!nav.prev }),
    btn("Search", "search", { attrs: { onclick: () => app.openSearch() } }),
    btn("Today", "today", { href: true, on: route.name === "day" && route.date === planToday, attrs: { href: dayHref(planToday) } }),
    btn("Tools", "tool", { attrs: { onclick: () => app.openTools() } }),
    btn("Next", "chevR", { attrs: { href: nav.next || null, "aria-disabled": nav.next ? null : "true", class: `bb-btn${nav.next ? "" : " is-disabled"}` }, href: !!nav.next })
  );
}
