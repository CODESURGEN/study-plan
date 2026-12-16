import { h, icon, rich, resChip, fmtDay, fmtHours, fmtRange, RES_ICON, debounce } from "../dom.js";
import { TRACKS, norm } from "../model.js";
import { dayHref, weekHref, refHref, REF_PAGES } from "../router.js";
import { bar, pgText, section, trackBadge, trackPills, segmented, empty } from "./ui.js";

function pageHead(title, sub, extra) {
  return h("header", { class: "page-head" }, h("div", { class: "eyebrow" }, h("span", { text: "Reference" })), h("h1", { class: "page-title", text: title }), sub ? h("p", { class: "page-sub", text: sub }) : null, extra || null);
}

function overview(app) {
  const { data, model, lc } = app;
  const meta = data.meta;
  const lcCount = Object.keys(data.lc).length;
  const stats = [
    [String(data.weeks.length), "weeks"],
    [String(model.days.length), "days"],
    [String(model.tasks.length), "sessions"],
    [fmtHours(model.totalMinutes, 0), "hours"],
    [String(lcCount), "LeetCode problems"],
  ];
  const split = meta.hours.split;
  return h(
    "div",
    { class: "view view-ref" },
    pageHead(meta.title, meta.summary),
    h("blockquote", { class: "takeaway" }, h("span", { class: "takeaway-label" }, icon("message"), "Say this in the room"), h("p", { text: meta.takeaway })),
    h("div", { class: "stat-row" }, stats.map(([v, l]) => h("div", { class: "stat-card" }, h("b", { text: v }), h("span", { text: l })))),
    section(
      "Where the hours go",
      "clock",
      h("div", { class: "split-bar", role: "img", "aria-label": split.map((s) => `${TRACKS[s.track].label} ${s.pct}%`).join(", ") }, split.map((s) => h("span", { class: `tr-${s.track}`, style: { width: `${s.pct}%` }, title: `${TRACKS[s.track].label} ${s.pct}%` }))),
      h("div", { class: "split-legend" }, split.map((s) => h("span", { class: `legend tr-${s.track}` }, h("i"), `${TRACKS[s.track].label} ${s.pct}%`))),
      h("p", { class: "muted small", text: `${meta.hours.weekday} h on weekdays, ${meta.hours.weekend} h per weekend day, ${meta.hours.week} h per standard week.` })
    ),
    section("Weekly template", "today", h("ul", { class: "plain-list" }, meta.hours.template.map((t) => h("li", {}, rich(t, lc))))),
    section(
      "Phases",
      "layers",
      h(
        "div",
        { class: "phase-cards" },
        data.phases.map((p, i) =>
          h(
            "a",
            { class: "phase-card", href: weekHref(p.weeks[0]) },
            h("div", { class: "phase-card-top" }, h("span", { class: "phase-idx", text: `P${i + 1}` }), h("b", { text: p.name }), h("span", { class: "muted small", text: p.weeks.length > 1 ? `W${p.weeks[0]}–${p.weeks[p.weeks.length - 1]}` : `W${p.weeks[0]}` })),
            h("p", { text: p.objective }),
            bar(`phase:${i}`, "bar-ok"),
            h("div", { class: "aside-row small" }, h("span", {}, pgText(`phase:${i}`, "tasks"), " sessions"), pgText(`phase:${i}`, "pct"))
          )
        )
      )
    ),
    section(
      "The bar: what each loop tests and what kills it",
      "target",
      h(
        "div",
        { class: "acc-list" },
        data.bar.map((b) =>
          h("details", { class: "acc" }, h("summary", {}, icon("chevR", "acc-chev"), h("b", { text: b.target })), h("div", { class: "acc-body" }, h("p", {}, h("span", { class: "label", text: "Loop" }), rich(b.loop, lc)), h("p", {}, h("span", { class: "label label-bad", text: "Kills" }), rich(b.kills, lc))))
        )
      )
    )
  );
}

function tracks(app) {
  const { data, lc } = app;
  return h(
    "div",
    { class: "view view-ref" },
    pageHead("Tracks & exit criteria", "What each track must prove by week 22, and the core resources behind it."),
    data.tracks.map((t) =>
      h(
        "section",
        { class: `track-card tr-${t.id}` },
        h("div", { class: "track-card-head" }, trackBadge(t.id), h("h2", { text: t.name }), h("span", { class: "track-pg" }, pgText(`track:${t.id}`, "tasks"), " sessions · ", pgText(`track:${t.id}`, "hours"))),
        bar(`track:${t.id}`, "bar-track"),
        h("p", { class: "track-goal" }, rich(t.goal, lc)),
        t.exitCriteria.length ? h("div", {}, h("h3", { class: "mini-title", text: "Exit criteria" }), h("ul", { class: "plain-list" }, t.exitCriteria.map((c) => h("li", {}, rich(c, lc))))) : null,
        t.resources.length
          ? h(
              "div",
              {},
              h("h3", { class: "mini-title", text: "Resources" }),
              h("ul", { class: "track-res" }, t.resources.map((r) => h("li", {}, h("span", { class: "track-res-text" }, rich(r.text, lc)), r.links.length ? h("span", { class: "res-row" }, r.links.map(resChip)) : null)))
            )
          : null
      )
    )
  );
}

function mocks(app) {
  const { data, model } = app;
  return h(
    "div",
    { class: "view view-ref" },
    pageHead("Mock schedule", `${data.mocks.length} mock blocks from week 6 to week 22.`),
    h(
      "div",
      { class: "timeline" },
      data.mocks.map((m) => {
        const w = model.weekMap.get(m.week);
        return h(
          "a",
          { class: "tl-item", href: weekHref(m.week) },
          h("span", { class: "tl-week" }, h("b", { text: `W${m.week}` }), h("small", { text: fmtRange(w.start, w.end) })),
          h("span", { class: "tl-body" }, h("b", { text: m.type }), h("span", { class: "muted", text: m.format }))
        );
      })
    )
  );
}

const LEVELS = [
  ["all", "All levels"],
  ["screen", "Screen"],
  ["onsite", "Onsite"],
  ["deep_followup", "Deep follow-up"],
];
const LEVEL_LABEL = { screen: "Screen", onsite: "Onsite", deep_followup: "Deep follow-up" };

function questions(app, route) {
  const { data, lc } = app;
  const st = app.ui.questions;
  const list = h("div", { class: "acc-list" });
  const count = h("span", { class: "muted small" });
  const draw = () => {
    const toks = norm(st.q).split(" ").filter(Boolean);
    const rows = data.questions
      .map((q, k) => ({ q, k }))
      .filter(({ q }) => (!st.tracks.size || st.tracks.has(q.track)) && (st.level === "all" || q.level === st.level) && (!toks.length || toks.every((t) => norm(`${q.q} ${q.answer}`).includes(t))));
    count.textContent = `${rows.length} of ${data.questions.length}`;
    list.replaceChildren(
      ...(rows.length
        ? rows.map(({ q, k }) =>
            h(
              "details",
              { class: "acc qa", id: `q-${k}`, open: route.focus === k || null },
              h("summary", {}, icon("chevR", "acc-chev"), h("span", { class: "qa-q" }, h("span", { class: "qa-tags" }, trackBadge(q.track), h("span", { class: "badge", text: LEVEL_LABEL[q.level] || q.level })), h("span", { text: q.q }))),
              h("div", { class: "acc-body" }, h("p", {}, rich(q.answer, lc)))
            )
          )
        : [empty("No questions match these filters.")])
    );
  };
  const input = h("input", {
    class: "input",
    type: "search",
    placeholder: "Filter questions…",
    "aria-label": "Filter questions",
    value: st.q,
    oninput: debounce((e) => {
      st.q = e.target.value;
      draw();
    }, 120),
  });
  draw();
  return h(
    "div",
    { class: "view view-ref" },
    pageHead("Question bank", "Interviewer wording with the answer shape a strong candidate gives. Open one, answer aloud first, then compare."),
    h(
      "div",
      { class: "filter-bar" },
      input,
      trackPills(st.tracks, draw, Object.keys(TRACKS).filter((t) => data.questions.some((q) => q.track === t))),
      segmented(LEVELS, st.level, (v) => {
        st.level = v;
        draw();
      }, "Level"),
      count
    ),
    list
  );
}

function traps(app) {
  const { data, lc } = app;
  return h(
    "div",
    { class: "view view-ref" },
    pageHead("Traps", "The failure patterns this plan is built to prevent, each with its fix."),
    h(
      "ol",
      { class: "trap-list" },
      data.traps.map((t) => h("li", { class: "trap" }, h("p", { class: "trap-q" }, rich(t.trap, lc)), h("p", { class: "trap-fix" }, h("span", { class: "label label-ok", text: "Fix" }), rich(t.fix, lc))))
    )
  );
}

function libraryIndex(app) {
  if (app.cache.library) return app.cache.library;
  const map = new Map();
  const add = (r, ref) => {
    if (!map.has(r.url)) map.set(r.url, { ...r, refs: [], weeks: new Set(), tracks: new Set() });
    const e = map.get(r.url);
    if (ref) {
      e.refs.push(ref);
      if (ref.week) e.weeks.add(ref.week);
      if (ref.track) e.tracks.add(ref.track);
    }
  };
  for (const t of app.model.tasks) for (const r of t.resources) add(r, { kind: "task", date: t.date, i: t.i, week: t.week, track: t.track });
  for (const w of app.data.weeks) w.items.forEach((it, k) => it.resources.forEach((r) => add(r, { kind: "item", week: w.n, k, track: it.track })));
  for (const t of app.data.tracks) for (const r of t.resources) for (const l of r.links) add(l, { kind: "track", track: t.id });
  const list = [...map.values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: "base" }));
  app.cache.library = list;
  return list;
}

const TYPE_LABEL = { book: "Books", notes: "Chapter notes", paper: "Papers", video: "Videos", course: "Courses", article: "Articles", docs: "Docs", repo: "Repos", dataset: "Datasets", tool: "Tools" };

function library(app) {
  const all = libraryIndex(app);
  const st = app.ui.library;
  const types = Object.keys(TYPE_LABEL).filter((t) => all.some((r) => r.type === t));
  const host = (u) => {
    try {
      return new URL(u).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  };
  const out = h("div", { class: "lib" });
  const count = h("span", { class: "muted small" });
  const draw = () => {
    const q = st.q.trim().toLowerCase();
    const rows = all.filter((r) => (st.type === "all" || r.type === st.type) && (!st.tracks.size || [...r.tracks].some((t) => st.tracks.has(t))) && (!q || `${r.label} ${r.url}`.toLowerCase().includes(q)));
    count.textContent = `${rows.length} of ${all.length} links`;
    const groups = types.map((t) => ({ t, rows: rows.filter((r) => r.type === t) })).filter((g) => g.rows.length);
    out.replaceChildren(
      ...(groups.length
        ? groups.map((g) =>
            h(
              "section",
              { class: "lib-group" },
              h("h2", { class: "sec-title" }, icon(RES_ICON[g.t]), h("span", { text: `${TYPE_LABEL[g.t]} · ${g.rows.length}` })),
              h(
                "ul",
                { class: "lib-list" },
                g.rows.map((r) => {
                  const tasks = r.refs.filter((x) => x.kind === "task");
                  const where = tasks.slice(0, 4).map((x) => h("a", { class: "where", href: dayHref(x.date, x.i), text: `W${x.week} ${fmtDay(x.date, "dow")}` }));
                  if (!tasks.length) {
                    const wk = r.refs.find((x) => x.kind === "item");
                    if (wk) where.push(h("a", { class: "where", href: weekHref(wk.week, wk.k), text: `W${wk.week} syllabus` }));
                    else if (r.refs.some((x) => x.kind === "track")) where.push(h("a", { class: "where", href: refHref("tracks"), text: "Track resource" }));
                  }
                  if (tasks.length > 4) where.push(h("span", { class: "where more", text: `+${tasks.length - 4}` }));
                  return h("li", { class: "lib-item" }, resChip(r), h("span", { class: "lib-host", text: host(r.url) }), h("span", { class: "lib-where" }, where));
                })
              )
            )
          )
        : [empty("No links match these filters.")])
    );
  };
  draw();
  return h(
    "div",
    { class: "view view-ref" },
    pageHead("Library", "Every link attached anywhere in the plan, with where it is used."),
    h(
      "div",
      { class: "filter-bar" },
      h("input", {
        class: "input",
        type: "search",
        placeholder: "Filter by title or site…",
        "aria-label": "Filter links",
        value: st.q,
        oninput: debounce((e) => {
          st.q = e.target.value;
          draw();
        }, 120),
      }),
      segmented([["all", "All"], ...types.map((t) => [t, TYPE_LABEL[t]])], st.type, (v) => {
        st.type = v;
        draw();
      }, "Type"),
      trackPills(st.tracks, draw, ["dsa", "design", "ml", "genai", "lld", "fde"]),
      count
    ),
    out
  );
}

const PAGES = { overview, tracks, mocks, questions, traps, library };

export function renderRef(app, route) {
  const fn = PAGES[route.page] || overview;
  return fn(app, route);
}

export const refTitle = (page) => (REF_PAGES.find((p) => p.id === page) || {}).label || "Reference";
