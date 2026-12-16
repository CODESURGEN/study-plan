import { h, icon, fmtDay, highlight, todayISO } from "../dom.js";
import { TRACKS, buildSearchIndex, search, snippet, todayInPlan } from "../model.js";
import { dayHref, weekHref, refHref, REF_PAGES } from "../router.js";
import { openLayer, closeLayer, trackPills, segmented, miniRing } from "./ui.js";

const STATUS = [
  ["all", "All"],
  ["pending", "Pending"],
  ["done", "Completed"],
];
const EXAMPLES = ["LC 238", "DDIA ch 5", "Xu ch 4", "rate limiter", "KV cache", "Raft", "QLoRA", "story matrix"];

export function openSearch(app, init = {}) {
  if (!app.cache.searchDocs) app.cache.searchDocs = buildSearchIndex(app.model);
  const st = app.ui.search;
  if (init.q != null) st.q = init.q;
  let rows = [];
  let active = 0;

  const input = h("input", {
    class: "pal-input",
    type: "search",
    placeholder: "Search topics, LC 238, DDIA ch 5, Xu ch 4…",
    value: st.q,
    "aria-label": "Search the plan",
    "aria-controls": "pal-results",
    autocomplete: "off",
    spellcheck: "false",
    enterkeyhint: "go",
  });
  const results = h("div", { class: "pal-results", id: "pal-results", role: "listbox", "aria-label": "Results" });
  const count = h("span", { class: "pal-count", "aria-live": "polite" });

  const setActive = (i, scroll = true) => {
    if (!rows.length) return;
    active = Math.max(0, Math.min(rows.length - 1, i));
    rows.forEach((r, k) => r.setAttribute("aria-selected", String(k === active)));
    input.setAttribute("aria-activedescendant", rows[active].id);
    if (scroll) rows[active].scrollIntoView({ block: "nearest" });
  };

  const open = (href) => {
    closeLayer();
    app.go(href);
  };

  const row = (href, kids, cls = "") => {
    const id = `pr-${rows.length}`;
    const el = h("a", { class: `pal-row ${cls}`.trim(), href, id, role: "option", "aria-selected": "false", onclick: (e) => {
      e.preventDefault();
      open(href);
    } }, kids);
    el.addEventListener("mousemove", () => {
      const k = rows.indexOf(el);
      if (k !== active) setActive(k, false);
    });
    rows.push(el);
    return el;
  };

  const groupHead = (text, extra) => h("div", { class: "pal-group" }, h("span", { text }), extra ? h("span", { class: "pal-group-extra", text: extra }) : null);

  const suggestions = () => {
    const today = todayInPlan(app.model);
    const d = app.model.dayMap.get(today);
    const out = [groupHead("Jump to")];
    out.push(row(dayHref(today), [icon("today", "pal-ic"), h("span", { class: "pal-main" }, h("span", { class: "pal-title", text: `Today · ${fmtDay(today)}` }))]));
    out.push(row(weekHref(d.week), [icon("layers", "pal-ic"), h("span", { class: "pal-main" }, h("span", { class: "pal-title", text: `This week · W${d.week} · ${app.model.weekMap.get(d.week).theme}` }))]));
    for (const p of REF_PAGES) out.push(row(refHref(p.id), [icon(p.icon, "pal-ic"), h("span", { class: "pal-main" }, h("span", { class: "pal-title", text: p.label }))]));
    out.push(groupHead("Try"));
    out.push(
      h(
        "div",
        { class: "pal-try" },
        EXAMPLES.map((q) =>
          h("button", {
            class: "chip",
            type: "button",
            text: q,
            onclick: () => {
              input.value = q;
              st.q = q;
              run();
              input.focus();
            },
          })
        )
      )
    );
    return out;
  };

  const run = () => {
    rows = [];
    active = 0;
    const filtered = st.tracks.size || st.status !== "all";
    if (!st.q.trim() && !filtered) {
      results.replaceChildren(...suggestions());
      count.textContent = "";
      setActive(0, false);
      return;
    }
    const res = search(app.cache.searchDocs, st.q, { tracks: st.tracks, status: st.status, progress: app.progress(), limit: 250 });
    const toks = res.tokens;
    const out = [];
    if (res.task.length) {
      let lastWeek = null;
      for (const d of res.task) {
        const t = d.t;
        if (t.week !== lastWeek) {
          lastWeek = t.week;
          out.push(groupHead(`Week ${t.week} · ${app.model.weekMap.get(t.week).theme}`));
        }
        const snip = snippet(app.model, t, toks);
        out.push(
          row(
            dayHref(t.date, t.i),
            [
              miniRing(`task:${t.key}`, `pal-ring tr-${t.track}`),
              h(
                "span",
                { class: "pal-main" },
                h("span", { class: "pal-title" }, highlight(t.title, toks)),
                snip && snip !== t.title ? h("span", { class: "pal-snip" }, highlight(snip, toks)) : null
              ),
              h("span", { class: "pal-side" }, h("span", { class: `track-badge tr-${t.track}`, text: TRACKS[t.track].label }), h("span", { class: "pal-when", text: fmtDay(t.date) }))
            ],
            t.date === todayISO() ? "is-today" : ""
          )
        );
      }
    }
    if (res.item.length) {
      out.push(groupHead("Week syllabus"));
      for (const d of res.item) {
        out.push(
          row(weekHref(d.w.n, d.k), [
            icon("book", "pal-ic"),
            h("span", { class: "pal-main" }, h("span", { class: "pal-snip is-solo" }, highlight(d.it.text, toks))),
            h("span", { class: "pal-side" }, h("span", { class: `track-badge tr-${d.it.track}`, text: TRACKS[d.it.track].label }), h("span", { class: "pal-when", text: `W${d.w.n}` })),
          ])
        );
      }
    }
    if (res.question.length) {
      out.push(groupHead("Question bank"));
      for (const d of res.question) {
        out.push(
          row(refHref("questions", d.k), [
            icon("help", "pal-ic"),
            h("span", { class: "pal-main" }, h("span", { class: "pal-title" }, highlight(d.q.q, toks))),
            h("span", { class: "pal-side" }, h("span", { class: `track-badge tr-${d.q.track}`, text: TRACKS[d.q.track].label })),
          ])
        );
      }
    }
    if (!out.length) out.push(h("div", { class: "pal-empty" }, icon("search"), h("p", { text: "No matches. Try a problem number (LC 76), a chapter (DDIA ch 9) or a topic (consistent hashing)." })));
    const shown = res.task.length + res.item.length + res.question.length;
    count.textContent = res.total > shown ? `${shown} of ${res.total}` : `${res.total} result${res.total === 1 ? "" : "s"}`;
    results.replaceChildren(...out);
    app.paint(results);
    setActive(0, false);
    results.scrollTop = 0;
  };

  input.addEventListener("input", () => {
    st.q = input.value;
    run();
  });

  const onKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive(active + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(active - 1);
    } else if (e.key === "Enter" && rows[active] && (document.activeElement === input || !e.target.closest("button"))) {
      e.preventDefault();
      open(rows[active].getAttribute("href"));
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (input.value && document.activeElement === input) {
        input.value = "";
        st.q = "";
        run();
      } else closeLayer();
    }
  };

  const filters = h(
    "div",
    { class: "pal-filters" },
    trackPills(st.tracks, () => run()),
    segmented(STATUS, st.status, (v) => {
      st.status = v;
      run();
    }, "Status")
  );

  const layer = openLayer({
    kind: "palette",
    label: "Search",
    focus: input,
    content: [
      h("div", { class: "pal-head" }, icon("search", "pal-search-ic"), input, count, h("kbd", { class: "pal-esc", text: "esc" })),
      filters,
      results,
      h("div", { class: "pal-foot" }, h("span", {}, h("kbd", { text: "↑" }), h("kbd", { text: "↓" }), " navigate"), h("span", {}, h("kbd", { text: "↵" }), " open"), h("span", {}, h("kbd", { text: "esc" }), " close")),
    ],
  });
  layer.panel.addEventListener("keydown", onKey);
  run();
  requestAnimationFrame(() => input.select());
}
