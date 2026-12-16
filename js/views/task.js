import { h, icon, ring, rich, resChip, fmtMin } from "../dom.js";
import { TRACKS } from "../model.js";
import { pgText } from "./ui.js";

export const TOOL_META = {
  errors: { icon: "bug", label: "Error log" },
  numbers: { icon: "calc", label: "Numbers sheet" },
  stories: { icon: "message", label: "Story bank" },
  scores: { icon: "gauge", label: "Score log" },
};

export function taskCard(app, t, opts = {}) {
  const ref = `task:${t.key}`;
  const toggleAll = () => {
    const p = app.progress().task.get(t.key);
    app.store.setTask(t, !(p && p.done === p.total));
  };

  const ringBtn = h(
    "button",
    { class: "task-ring", type: "button", dataset: { pg: ref }, "aria-label": `Toggle every item in “${t.title}”`, title: "Mark the whole session done / undone", onclick: toggleAll },
    ring(),
    icon("check", "ring-check")
  );

  const head = h(
    "header",
    { class: "task-head" },
    ringBtn,
    h(
      "div",
      { class: "task-heading" },
      h(
        "div",
        { class: "task-meta" },
        h("span", { class: "track-badge", text: TRACKS[t.track].label }),
        h("span", { class: "meta-item" }, icon("clock"), fmtMin(t.durationMinutes)),
        h("span", { class: "meta-item meta-count" }, pgText(ref, "frac"), " done"),
        opts.showDate ? h("span", { class: "meta-item", text: opts.showDate }) : null
      ),
      h("h3", { class: "task-title", id: `tt-${t.date}-${t.i}` }, rich(t.title)),
      t.objective ? h("p", { class: "task-obj" }, rich(t.objective)) : null
    )
  );

  const list = h(
    "ul",
    { class: "checklist", "aria-labelledby": `tt-${t.date}-${t.i}` },
    t.checklist.map((c, k) => {
      const key = `${t.key}#${k}`;
      const id = `ck-${t.date}-${t.i}-${k}`;
      return h(
        "li",
        { class: "ck" },
        h("input", { type: "checkbox", class: "ck-input", id, dataset: { ck: key }, onchange: (e) => app.store.setItem(key, e.target.checked) }),
        h("label", { class: "ck-label", for: id }, h("span", { class: "ck-box", "aria-hidden": "true" }, icon("check")), h("span", { class: "ck-text" }, rich(c)))
      );
    })
  );

  const proto = t.protocol.length
    ? h(
        "details",
        { class: "proto", open: app.store.pref("protoOpen") || null },
        h("summary", {}, icon("chevR", "proto-chev"), h("span", { text: "How to approach" }), h("span", { class: "count", text: t.protocol.length })),
        h("ul", { class: "proto-list" }, t.protocol.map((p) => h("li", {}, rich(p))))
      )
    : null;

  const ideas = t.ideas && t.ideas.length
    ? h(
        "details",
        { class: "proto ideas" },
        h("summary", {}, icon("chevR", "proto-chev"), h("span", { text: "Key ideas" }), h("span", { class: "ideas-hint", text: "open after you've tried" }), h("span", { class: "count", text: t.ideas.length })),
        h("ul", { class: "proto-list" }, t.ideas.map((p) => h("li", {}, rich(p))))
      )
    : null;

  const tools = (t.tools || []).filter((k) => TOOL_META[k]);
  const foot =
    t.resources.length || tools.length
      ? h(
          "footer",
          { class: "task-foot" },
          t.resources.length ? h("div", { class: "res-row" }, t.resources.map(resChip)) : null,
          tools.length
            ? h(
                "div",
                { class: "tool-row" },
                tools.map((k) => h("button", { class: "tool-btn", type: "button", onclick: () => app.openTools(k, { task: t }) }, icon(TOOL_META[k].icon), TOOL_META[k].label))
              )
            : null
        )
      : null;

  return h("article", { class: `task tr-${t.track}`, id: `task-${t.i}`, dataset: { pg: ref } }, head, h("div", { class: "task-body" }, list, proto, ideas, foot));
}
