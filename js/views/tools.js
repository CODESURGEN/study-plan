import { h, icon, rich, fmtDay, todayISO, debounce, problemRefs, problemTitle, problemOptions } from "../dom.js";
import { ERROR_REASONS, STORY_COLUMNS, SCORE_KINDS, reviewSlots } from "../store.js";
import { openLayer, panelHead, segmented, empty, toast, armed } from "./ui.js";
import { TOOL_META } from "./task.js";

const TABS = ["errors", "numbers", "stories", "scores"];

const field = (label, control, cls = "") => h("label", { class: `field ${cls}`.trim() }, h("span", { class: "field-label", text: label }), control);

function cleanProblem(raw) {
  const m = /^(LC|CSES)\s?(\d{1,4})(?:\s*[—-].*)?$/i.exec(raw.trim());
  const ref = m ? `${m[1].toUpperCase()} ${+m[2]}` : "";
  return ref && problemTitle(ref) ? ref : raw.trim();
}

function errorsTab(app, ctx) {
  const st = app.ui.tools;
  const today = todayISO();
  const all = app.store.list("errors");
  const fromTask = ctx.task ? [...new Set(problemRefs([ctx.task.title, ...ctx.task.checklist].join(" ")))] : [];

  const problem = h("input", { class: "input", list: "lc-options", placeholder: "LC 238, CSES 1195, or a topic", "aria-label": "Problem", autocomplete: "off" });
  const reason = h("select", { class: "select", "aria-label": "Why it failed" }, ERROR_REASONS.map((r) => h("option", { value: r, text: r })));
  const date = h("input", { class: "input", type: "date", value: today, max: today, "aria-label": "Missed on" });
  const note = h("textarea", { class: "textarea", rows: "2", placeholder: "The fix: the pattern, invariant or edge case that would have cracked it", "aria-label": "Fix or insight" });
  const datalist = h("datalist", { id: "lc-options" }, problemOptions().map((value) => h("option", { value })));

  const form = h(
    "form",
    {
      class: "tool-form",
      onsubmit: (e) => {
        e.preventDefault();
        const p = problem.value.trim();
        if (!p) {
          problem.focus();
          return;
        }
        app.store.upsert("errors", { problem: cleanProblem(p), reason: reason.value, note: note.value.trim(), created: date.value || today, reviews: {} });
        toast("Logged. Re-solves scheduled at +1, +3, +7 and +21 days.");
      },
    },
    h("div", { class: "form-grid form-grid-3" }, field("Problem", problem), field("Why it failed", reason), field("Missed on", date)),
    field("Fix / insight", note),
    fromTask.length
      ? h(
          "div",
          { class: "quick" },
          h("span", { class: "muted small", text: "From this session:" }),
          fromTask.map((ref) =>
            h("button", {
              class: "chip",
              type: "button",
              text: ref,
              title: problemTitle(ref),
              onclick: () => {
                problem.value = ref;
                note.focus();
              },
            })
          )
        )
      : null,
    h("div", { class: "form-actions" }, h("button", { class: "btn btn-primary", type: "submit" }, icon("plus"), "Add to log")),
    datalist
  );

  const rows = all.map((e) => ({ e, slots: reviewSlots(e, today) }));
  const isDue = (r) => r.slots.some((s) => !s.done && s.due <= today);
  const isCleared = (r) => r.slots.every((s) => s.done);
  const counts = { due: rows.filter(isDue).length, open: rows.filter((r) => !isCleared(r)).length, cleared: rows.filter(isCleared).length, all: rows.length };
  const filter = st.errFilter || "due";
  const shown = rows
    .filter((r) => (filter === "all" ? true : filter === "due" ? isDue(r) : filter === "cleared" ? isCleared(r) : !isCleared(r)))
    .sort((a, b) => {
      const na = a.slots.find((s) => !s.done);
      const nb = b.slots.find((s) => !s.done);
      return (na ? na.due : "9999") < (nb ? nb.due : "9999") ? -1 : 1;
    });

  const list = shown.length
    ? h(
        "ul",
        { class: "err-list" },
        shown.map(({ e, slots }) => {
          const del = h("button", { class: "icon-btn icon-btn-sm", type: "button", "aria-label": "Delete entry", title: "Delete" }, icon("trash"));
          del.addEventListener("click", () => {
            const copy = { ...e };
            app.store.remove("errors", e.id);
            toast("Entry deleted", "ok", { label: "Undo", run: () => app.store.upsert("errors", copy) });
          });
          return h(
            "li",
            { class: "err" },
            h(
              "div",
              { class: "err-top" },
              h("span", { class: "err-problem" }, rich(e.problem)),
              h("span", { class: "badge", text: e.reason }),
              h("span", { class: "muted small err-date", text: `Missed ${fmtDay(e.created)}` }),
              del
            ),
            e.note ? h("p", { class: "err-note", text: e.note }) : null,
            h(
              "div",
              { class: "slots", role: "group", "aria-label": "Re-solve schedule" },
              slots.map((s) =>
                h(
                  "button",
                  {
                    type: "button",
                    class: `slot${s.done ? " is-done" : s.overdue ? " is-overdue" : s.today ? " is-today" : ""}`,
                    "aria-pressed": String(s.done),
                    title: s.done ? "Re-solved. Click to undo." : `Re-solve ${s.overdue ? "overdue since" : "due"} ${fmtDay(s.due)}`,
                    onclick: () => {
                      const reviews = { ...(e.reviews || {}) };
                      if (reviews[s.offset]) delete reviews[s.offset];
                      else reviews[s.offset] = todayISO();
                      app.store.upsert("errors", { id: e.id, reviews });
                    },
                  },
                  s.done ? icon("check") : null,
                  h("b", { text: `+${s.offset}` }),
                  h("span", { text: fmtDay(s.due, "dm") })
                )
              )
            )
          );
        })
      )
    : empty(filter === "due" ? "Nothing due. Every miss you log gets re-solve dates at +1, +3, +7 and +21 days." : "No entries here yet.", "bug");

  return h(
    "div",
    { class: "tool-pane" },
    h("section", { class: "tool-card" }, h("h3", { class: "mini-title", text: "Log a miss" }), form),
    h(
      "div",
      { class: "tool-bar" },
      segmented(
        [
          ["due", `Due · ${counts.due}`],
          ["open", `Open · ${counts.open}`],
          ["cleared", `Cleared · ${counts.cleared}`],
          ["all", `All · ${counts.all}`],
        ],
        filter,
        (v) => {
          st.errFilter = v;
          app.ui.redrawTools();
        },
        "Filter entries"
      )
    ),
    list
  );
}

const MULT = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 };

function parseNum(v) {
  const s = String(v).trim().toLowerCase().replace(/[,_\s]/g, "");
  const m = /^(-?\d*\.?\d+(?:e[+-]?\d+)?)([kmbt]?)$/.exec(s);
  return m ? parseFloat(m[1]) * (MULT[m[2]] || 1) : NaN;
}

function fmtNum(n) {
  if (!isFinite(n)) return "—";
  const a = Math.abs(n);
  const units = [
    [1e12, "T"],
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ];
  for (const [v, u] of units) if (a >= v) return `${+(n / v).toPrecision(3)}${u}`;
  return `${+n.toPrecision(3)}`;
}

function fmtBytes(n) {
  if (!isFinite(n)) return "—";
  const units = ["B", "KB", "MB", "GB", "TB", "PB", "EB"];
  let i = 0;
  let v = n;
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000;
    i++;
  }
  return `${+v.toPrecision(3)} ${units[i]}`;
}

function fmtKiB(n) {
  if (!isFinite(n)) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${+v.toPrecision(3)} ${units[i]}`;
}

function calcCard(title, sub, inputs, compute, presets) {
  const out = h("dl", { class: "calc-out" });
  const vals = {};
  const controls = inputs.map(([key, label, def]) => {
    vals[key] = def;
    const inp = h("input", {
      class: "input input-num",
      value: String(def),
      inputmode: "decimal",
      "aria-label": label,
      oninput: (e) => {
        vals[key] = e.target.value;
        draw();
      },
    });
    return { key, el: field(label, inp), inp };
  });
  const draw = () => {
    const nums = Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, parseNum(v)]));
    out.replaceChildren(...compute(nums).flatMap(([k, v, strong]) => [h("dt", { text: k }), h("dd", { class: strong ? "is-strong" : null, text: v })]));
  };
  const presetRow = presets
    ? h(
        "div",
        { class: "quick" },
        presets.map(([label, values]) =>
          h("button", {
            class: "chip",
            type: "button",
            text: label,
            onclick: () => {
              for (const c of controls) {
                if (values[c.key] != null) {
                  c.inp.value = String(values[c.key]);
                  vals[c.key] = values[c.key];
                }
              }
              draw();
            },
          })
        )
      )
    : null;
  draw();
  return h("section", { class: "tool-card calc" }, h("h3", { class: "mini-title", text: title }), sub ? h("p", { class: "muted small", text: sub }) : null, presetRow, h("div", { class: "form-grid form-grid-3" }, controls.map((c) => c.el)), out);
}

const GPUS = {
  h100: { label: "H100 SXM", bw: 3.35e12, mem: 80e9 },
  a100: { label: "A100-80GB", bw: 2.0e12, mem: 80e9 },
  l4: { label: "L4", bw: 300e9, mem: 24e9 },
};

function numbersTab(app) {
  const rows = app.store.list("numbers");
  const save = debounce((rec) => app.store.upsert("numbers", rec, true), 300);

  const capacity = calcCard(
    "Capacity estimate",
    "Accepts 300M, 1.5K, 2e6.",
    [
      ["dau", "Daily active users", "300M"],
      ["req", "Requests / user / day", "10"],
      ["peak", "Peak ÷ average", "3"],
      ["items", "Stored items / user / day", "1"],
      ["bytes", "Bytes / item", "1K"],
      ["years", "Retention (years)", "5"],
    ],
    (n) => {
      const perDay = n.dau * n.req;
      const avg = perDay / 86400;
      const store = n.dau * n.items * n.bytes;
      return [
        ["Requests / day", fmtNum(perDay)],
        ["Average QPS", fmtNum(avg), true],
        ["Peak QPS", fmtNum(avg * n.peak), true],
        ["Storage / day", fmtBytes(store)],
        ["Storage over retention", fmtBytes(store * 365 * n.years), true],
      ];
    }
  );

  let gpu = "h100";
  const kvWrap = h("div");
  const drawKv = () =>
    kvWrap.replaceChildren(
      calcCard(
        "KV cache & decode ceiling",
        `KV/token = 2 × L × n_kv × d_head × bytes. Decode ceiling ≈ bandwidth ÷ weight bytes on ${GPUS[gpu].label}.`,
        [
          ["params", "Params (B)", "8"],
          ["layers", "Layers (L)", "32"],
          ["kv", "KV heads", "8"],
          ["dh", "Head dim", "128"],
          ["bytes", "Bytes / value", "2"],
          ["ctx", "Context tokens", "8192"],
          ["batch", "Concurrent sequences", "1"],
        ],
        (n) => {
          const perTok = 2 * n.layers * n.kv * n.dh * n.bytes;
          const kv = perTok * n.ctx * n.batch;
          const weights = n.params * 1e9 * n.bytes;
          const g = GPUS[gpu];
          const total = weights + kv;
          return [
            ["KV / token", fmtKiB(perTok), true],
            ["KV / sequence", fmtKiB(perTok * n.ctx)],
            ["KV total", fmtKiB(kv)],
            ["Weights", fmtBytes(weights)],
            ["Weights + KV", `${fmtBytes(total)} ${total <= g.mem ? "· fits one GPU" : `· needs ≥ ${Math.ceil(total / g.mem)} GPUs`}`, true],
            ["Decode ceiling (batch 1)", `≈ ${fmtNum(g.bw / weights)} tok/s`, true],
          ];
        },
        [
          ["Llama-3-8B", { params: 8, layers: 32, kv: 8, dh: 128 }],
          ["Llama-3-70B", { params: 70, layers: 80, kv: 8, dh: 128 }],
        ]
      )
    );
  drawKv();
  const gpuSeg = segmented(Object.entries(GPUS).map(([k, g]) => [k, g.label]), gpu, (v) => {
    gpu = v;
    drawKv();
  }, "GPU");

  const groups = [...new Set(rows.map((r) => r.group || "Other"))];
  const sheet = groups.map((g) =>
    h(
      "section",
      { class: "num-group" },
      h("h3", { class: "mini-title", text: g }),
      h(
        "div",
        { class: "num-rows" },
        rows
          .filter((r) => (r.group || "Other") === g)
          .map((r) => {
            const del = h("button", { class: "icon-btn icon-btn-sm", type: "button", "aria-label": `Delete ${r.label}`, title: "Delete row" }, icon("trash"));
            del.addEventListener("click", () => {
              const copy = { ...r };
              app.store.remove("numbers", r.id);
              toast("Row deleted", "ok", { label: "Undo", run: () => app.store.upsert("numbers", copy) });
            });
            const inp = (k, cls, ph) =>
              h("input", {
                class: `input input-cell ${cls}`,
                value: r[k] || "",
                placeholder: ph,
                "aria-label": `${r.label || "Row"} ${k}`,
                oninput: (e) => {
                  r[k] = e.target.value;
                  save({ id: r.id, [k]: e.target.value });
                },
              });
            return h("div", { class: "num-row" }, inp("label", "c-label", "What"), inp("value", "c-value", "Number"), inp("note", "c-note", "Note"), del);
          })
      )
    )
  );

  const nGroup = h("input", { class: "input", list: "num-groups", placeholder: "Group", value: groups[0] || "", "aria-label": "Group" });
  const nLabel = h("input", { class: "input", placeholder: "What (e.g. Kafka partition)", "aria-label": "What" });
  const nValue = h("input", { class: "input", placeholder: "Number (e.g. ≈ 10 MB/s)", "aria-label": "Number" });
  const add = h(
    "form",
    {
      class: "num-add",
      onsubmit: (e) => {
        e.preventDefault();
        if (!nLabel.value.trim()) {
          nLabel.focus();
          return;
        }
        app.store.upsert("numbers", { group: nGroup.value.trim() || "Other", label: nLabel.value.trim(), value: nValue.value.trim(), note: "" });
      },
    },
    nGroup,
    nLabel,
    nValue,
    h("button", { class: "btn btn-primary", type: "submit" }, icon("plus"), "Add"),
    h("datalist", { id: "num-groups" }, groups.map((g) => h("option", { value: g })))
  );
  const reset = armed(h("button", { class: "btn btn-ghost btn-sm", type: "button" }, icon("refresh"), "Restore defaults"), "Click again to replace the sheet", () => app.store.resetNumbers());

  return h(
    "div",
    { class: "tool-pane" },
    h("div", { class: "calc-grid" }, capacity, h("div", { class: "calc-kv" }, gpuSeg, kvWrap)),
    h("div", { class: "tool-bar" }, h("h3", { class: "mini-title", text: "Numbers sheet" }), h("span", { class: "muted small", text: "Edits save as you type. Re-derive from memory first, then check here." }), reset),
    sheet,
    add
  );
}

function storiesTab(app) {
  const stories = app.store.list("stories");
  const save = debounce((rec) => app.store.upsert("stories", rec, true), 300);
  const coverage = STORY_COLUMNS.map((_, i) => stories.filter((s) => s.tags && s.tags[i]).length);
  const covCells = [];

  const title = h("input", { class: "input", placeholder: "Story title, e.g. 'Cut agent latency 40% by routing'", "aria-label": "Story title" });
  const add = h(
    "form",
    {
      class: "num-add",
      onsubmit: (e) => {
        e.preventDefault();
        if (!title.value.trim()) {
          title.focus();
          return;
        }
        app.ui.openStory = null;
        app.store.upsert("stories", { title: title.value.trim(), situation: "", action: "", result: "", reflection: "", tags: {} });
        app.ui.openStory = app.store.list("stories")[0].id;
        app.ui.redrawTools();
      },
    },
    title,
    h("button", { class: "btn btn-primary", type: "submit" }, icon("plus"), "Add story")
  );

  const summary = h(
    "div",
    { class: "coverage" },
    STORY_COLUMNS.map((c, i) => {
      const cell = h("div", { class: `cov${coverage[i] ? "" : " is-gap"}` }, h("b", { text: coverage[i] }), h("span", { text: c }));
      covCells.push(cell);
      return cell;
    })
  );

  const toggleTag = (s, i, btn) => {
    const tags = { ...(s.tags || {}) };
    if (tags[i]) delete tags[i];
    else tags[i] = true;
    s.tags = tags;
    app.store.upsert("stories", { id: s.id, tags }, true);
    btn.setAttribute("aria-pressed", String(!!tags[i]));
    btn.classList.toggle("is-on", !!tags[i]);
    coverage[i] += tags[i] ? 1 : -1;
    covCells[i].querySelector("b").textContent = coverage[i];
    covCells[i].classList.toggle("is-gap", !coverage[i]);
    const label = countLabels.get(s.id);
    if (label) label.textContent = `${Object.keys(tags).length} of ${STORY_COLUMNS.length} columns`;
  };
  const countLabels = new Map();

  const matrix = stories.length
    ? h(
        "div",
        { class: "matrix-wrap" },
        h(
          "table",
          { class: "matrix" },
          h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Story" }), STORY_COLUMNS.map((c) => h("th", { scope: "col", title: c }, h("span", { text: c }))))),
          h(
            "tbody",
            {},
            stories.map((s) =>
              h(
                "tr",
                {},
                h("th", { scope: "row", text: s.title }),
                STORY_COLUMNS.map((c, i) => {
                  const on = !!(s.tags && s.tags[i]);
                  const b = h("button", { type: "button", class: `cell${on ? " is-on" : ""}`, "aria-pressed": String(on), "aria-label": `${s.title} covers ${c}` }, icon("check"));
                  b.addEventListener("click", () => toggleTag(s, i, b));
                  return h("td", {}, b);
                })
              )
            )
          )
        )
      )
    : empty("No stories yet. Add the 14 fact sheets here, then tag which company values each one proves.", "message");

  const FIELDS = [
    ["situation", "Situation & task", "Context, scope you owned, what was ambiguous"],
    ["action", "Action (in 'I')", "What you did, the decisions and the alternatives you rejected"],
    ["result", "Result & numbers", "Business metric; tag each number measured or estimate"],
    ["reflection", "Learning / mechanism left behind", "What you'd change; what still runs without you"],
  ];
  const cards = stories.map((s) => {
    const del = h("button", { class: "btn btn-ghost btn-sm", type: "button" }, icon("trash"), "Delete");
    del.addEventListener("click", () => {
      const copy = { ...s };
      app.store.remove("stories", s.id);
      toast("Story deleted", "ok", { label: "Undo", run: () => app.store.upsert("stories", copy) });
    });
    const countLabel = h("span", { class: "muted small", text: `${Object.keys(s.tags || {}).length} of ${STORY_COLUMNS.length} columns` });
    countLabels.set(s.id, countLabel);
    return h(
      "details",
      { class: "acc story", open: app.ui.openStory === s.id || null },
      h("summary", {}, icon("chevR", "acc-chev"), h("b", { text: s.title }), countLabel),
      h(
        "div",
        { class: "acc-body story-body" },
        h("input", {
          class: "input story-title",
          value: s.title,
          "aria-label": "Story title",
          oninput: (e) => {
            s.title = e.target.value;
            save({ id: s.id, title: e.target.value });
          },
        }),
        FIELDS.map(([k, label, ph]) =>
          field(
            label,
            h("textarea", {
              class: "textarea",
              rows: "3",
              placeholder: ph,
              value: s[k] || "",
              oninput: (e) => {
                s[k] = e.target.value;
                save({ id: s.id, [k]: e.target.value });
              },
            })
          )
        ),
        h("div", { class: "form-actions" }, del)
      )
    );
  });

  return h(
    "div",
    { class: "tool-pane" },
    h("section", { class: "tool-card" }, h("h3", { class: "mini-title", text: "Coverage" }), summary, h("p", { class: "muted small", text: "Red columns have no story yet. Gate 1 asks for all 8 covered." })),
    add,
    matrix,
    stories.length ? h("div", { class: "acc-list" }, cards) : null
  );
}

function guessKind(task) {
  if (!task) return null;
  const t = `${task.title} ${task.objective}`;
  if (task.track === "dsa") return "dsa";
  if (task.track === "lld") return "lld";
  if (task.track === "fde") return /\bdesign\b|RAG|agent/i.test(t) ? "genai" : "beh";
  if (task.track === "ml") return "ml";
  if (task.track === "genai") return "genai";
  if (/ML design|ML-design|recommend|ranking|fraud|harmful|feed ranking/i.test(t)) return "ml";
  if (/GenAI|RAG|agent|LLM|serving/i.test(t)) return "genai";
  return "hld";
}

function summarize(kind, scores, runs) {
  const k = SCORE_KINDS[kind];
  const vals = k.dims.map((d) => scores[d.name]).filter((v) => v != null);
  if (k.total) {
    const total = runs === false ? 0 : vals.reduce((a, b) => a + b, 0);
    const max = k.dims.reduce((a, d) => a + d.max, 0);
    return { text: `${total}/${max}`, value: total, tone: total >= 16 ? "good" : total >= 12 ? "ok" : "low", complete: vals.length === k.dims.length };
  }
  if (!vals.length) return { text: "—", value: null, tone: "low", complete: false };
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const hasOne = vals.some((v) => v <= 1);
  return { text: avg.toFixed(2), value: avg, tone: avg >= 3 && !hasOne ? "good" : avg >= 2.5 && !hasOne ? "ok" : "low", complete: vals.length === k.dims.length, hasOne };
}

function sparkline(points, max) {
  const NS = "http://www.w3.org/2000/svg";
  const W = 240;
  const H = 44;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "spark");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Trend: ${points.map((p) => p.toFixed(1)).join(", ")}`);
  const xs = points.map((_, i) => (points.length === 1 ? W / 2 : 4 + (i * (W - 8)) / (points.length - 1)));
  const ys = points.map((p) => H - 4 - (p / max) * (H - 8));
  const line = document.createElementNS(NS, "polyline");
  line.setAttribute("points", xs.map((x, i) => `${x},${ys[i]}`).join(" "));
  line.setAttribute("class", "spark-line");
  svg.append(line);
  xs.forEach((x, i) => {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", x);
    c.setAttribute("cy", ys[i]);
    c.setAttribute("r", "2.5");
    c.setAttribute("class", "spark-dot");
    svg.append(c);
  });
  return svg;
}

function scoresTab(app, ctx) {
  const st = app.ui.tools;
  const kind = st.scoreKind || guessKind(ctx.task) || "hld";
  st.scoreKind = kind;
  const k = SCORE_KINDS[kind];
  const scores = {};
  let runs = true;
  const liveTotal = h("span", { class: "score-live" });
  const paintLive = () => {
    const s = summarize(kind, scores, runs);
    liveTotal.className = `score-live tone-${s.tone}`;
    liveTotal.textContent = k.total ? `Total ${s.text}` : `Average ${s.text}${s.hasOne ? " · a dimension at 1" : ""}`;
  };

  const dimRows = k.dims.map((d) => {
    const opts = [];
    for (let v = k.min; v <= d.max; v++) opts.push([String(v), String(v)]);
    return h(
      "div",
      { class: "dim-row" },
      h("span", { class: "dim-name", text: d.name }),
      segmented(opts, null, (v) => {
        scores[d.name] = +v;
        paintLive();
      }, d.name)
    );
  });

  const title = h("input", { class: "input", placeholder: "What was scored (e.g. Rate limiter #1)", value: ctx.task ? ctx.task.title : "", "aria-label": "Title" });
  const date = h("input", { class: "input", type: "date", value: todayISO(), "aria-label": "Date" });
  const note = h("textarea", { class: "textarea", rows: "2", placeholder: "Lost points, the fix, what to redo", "aria-label": "Notes" });
  const runsBox = k.total
    ? h(
        "label",
        { class: "toggle" },
        h("input", {
          type: "checkbox",
          checked: true,
          onchange: (e) => {
            runs = e.target.checked;
            paintLive();
          },
        }),
        h("span", { text: "Runs end to end (otherwise the score is 0)" })
      )
    : null;

  const form = h(
    "form",
    {
      class: "tool-form",
      onsubmit: (e) => {
        e.preventDefault();
        const s = summarize(kind, scores, runs);
        if (!Object.keys(scores).length) {
          toast("Score at least one dimension", "err");
          return;
        }
        app.store.upsert("scores", { kind, title: title.value.trim() || k.label, date: date.value || todayISO(), scores: { ...scores }, runs, value: s.value, note: note.value.trim() });
        toast(`Saved · ${k.total ? s.text : `avg ${s.text}`}`);
      },
    },
    h("div", { class: "form-grid form-grid-2" }, field("Title", title), field("Date", date)),
    h("p", { class: "muted small hint", text: k.hint }),
    h("div", { class: "dims" }, dimRows),
    runsBox,
    field("Notes", note),
    h("div", { class: "form-actions" }, liveTotal, h("button", { class: "btn btn-primary", type: "submit" }, icon("check"), "Save score"))
  );
  paintLive();

  const history = app.store
    .list("scores")
    .filter((s) => s.kind === kind)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const maxVal = k.total ? k.dims.reduce((a, d) => a + d.max, 0) : 4;
  const trend = history.length > 1 ? h("div", { class: "trend" }, h("span", { class: "muted small", text: "Trend, oldest to newest" }), sparkline(history.map((s) => s.value || 0).reverse(), maxVal)) : null;

  const list = history.length
    ? h(
        "ul",
        { class: "score-list" },
        history.map((s) => {
          const sum = summarize(kind, s.scores || {}, s.runs);
          const del = h("button", { class: "icon-btn icon-btn-sm", type: "button", "aria-label": "Delete score", title: "Delete" }, icon("trash"));
          del.addEventListener("click", () => {
            const copy = { ...s };
            app.store.remove("scores", s.id);
            toast("Score deleted", "ok", { label: "Undo", run: () => app.store.upsert("scores", copy) });
          });
          return h(
            "li",
            { class: "score" },
            h("div", { class: "score-top" }, h("span", { class: `score-val tone-${sum.tone}`, text: sum.text }), h("b", { class: "score-title", text: s.title }), h("span", { class: "muted small", text: fmtDay(s.date) }), del),
            h(
              "div",
              { class: "score-dims" },
              k.dims.map((d) => {
                const v = (s.scores || {})[d.name];
                return h("span", { class: `dim-chip${v != null && v <= k.min && !k.total ? " is-low" : ""}`, title: d.name }, h("span", { text: d.name }), h("b", { text: v == null ? "–" : `${v}${k.total ? `/${d.max}` : ""}` }));
              })
            ),
            s.note ? h("p", { class: "err-note", text: s.note }) : null
          );
        })
      )
    : empty(`No ${k.label.toLowerCase()} scores yet.`, "gauge");

  return h(
    "div",
    { class: "tool-pane" },
    h(
      "div",
      { class: "tool-bar" },
      segmented(Object.entries(SCORE_KINDS).map(([id, x]) => [id, x.label]), kind, (v) => {
        st.scoreKind = v;
        app.ui.redrawTools();
      }, "Rubric")
    ),
    h("section", { class: "tool-card" }, h("h3", { class: "mini-title", text: `New score · ${k.label}` }), form),
    trend,
    list
  );
}

const VIEWS = { errors: errorsTab, numbers: numbersTab, stories: storiesTab, scores: scoresTab };

export function openTools(app, tab, ctx = {}) {
  const st = app.ui.tools;
  if (tab && VIEWS[tab]) st.tab = tab;
  if (ctx.task && tab === "scores") st.scoreKind = guessKind(ctx.task);
  let context = ctx;
  const body = h("div", { class: "tools-body" });
  const tabBtns = TABS.map((id) =>
    h(
      "button",
      {
        class: "tab",
        role: "tab",
        type: "button",
        dataset: { tab: id },
        onclick: () => {
          st.tab = id;
          context = {};
          draw();
        },
      },
      icon(TOOL_META[id].icon),
      h("span", { text: TOOL_META[id].label }),
      id === "errors" ? h("span", { class: "tab-badge", dataset: { stat: "due" } }) : null
    )
  );
  const draw = () => {
    for (const b of tabBtns) {
      const on = b.dataset.tab === st.tab;
      b.setAttribute("aria-selected", String(on));
      b.classList.toggle("is-on", on);
    }
    const scroll = body.scrollTop;
    body.replaceChildren(VIEWS[st.tab](app, context));
    body.scrollTop = scroll;
    app.paintStats();
  };
  app.ui.redrawTools = draw;
  let unsub = null;
  openLayer({
    kind: "drawer",
    label: "Tools",
    content: [panelHead("Tools", "Saved in this browser and included in backups"), h("div", { class: "tabs", role: "tablist", "aria-label": "Tools" }, tabBtns), body],
    onClose: () => {
      if (unsub) unsub();
      app.ui.redrawTools = () => {};
    },
    focus: ".tab.is-on",
  });
  unsub = app.store.subscribe((type, name) => {
    if (type === "external" || (type === "tools" && name === st.tab)) draw();
  });
  draw();
}
