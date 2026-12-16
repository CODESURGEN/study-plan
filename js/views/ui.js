import { h, icon, ring, $, $$ } from "../dom.js";
import { TRACKS, TRACK_IDS } from "../model.js";

let current = null;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export const bar = (ref, cls = "") => h("div", { class: `bar ${cls}`.trim(), dataset: { pg: ref } }, h("i"));
export const pgText = (ref, fmt, cls = "") => h("span", { class: cls || null, dataset: { pt: ref, fmt } });
export const miniRing = (ref, cls = "") => h("span", { class: `mring ${cls}`.trim(), dataset: { pg: ref } }, ring());

export function layerOpen() {
  return current ? current.kind : null;
}

function removeNow(c) {
  c.el.remove();
  if (c.onClose) c.onClose();
}

export function closeLayer() {
  if (!current) return false;
  const c = current;
  current = null;
  document.body.classList.remove("has-layer");
  c.el.classList.remove("is-open");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) removeNow(c);
  else setTimeout(() => removeNow(c), 170);
  if (c.restore && document.contains(c.restore)) c.restore.focus({ preventScroll: true });
  return true;
}

function trap(e) {
  if (e.key !== "Tab" || !current) return;
  const items = $$(FOCUSABLE, current.panel).filter((x) => x.offsetParent !== null);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

export function openLayer({ kind = "modal", label, cls = "", content, onClose, focus }) {
  let restore = document.activeElement;
  if (current) {
    restore = current.restore;
    const c = current;
    current = null;
    removeNow(c);
  }
  const panel = h("div", { class: `layer-panel ${kind}-panel ${cls}`.trim(), role: "dialog", "aria-modal": "true", "aria-label": label, tabindex: "-1" }, content);
  const el = h("div", { class: `layer layer-${kind}` }, h("div", { class: "layer-scrim", onclick: closeLayer }), panel);
  panel.addEventListener("keydown", trap);
  document.body.append(el);
  document.body.classList.add("has-layer");
  current = { el, panel, kind, onClose, restore };
  requestAnimationFrame(() => {
    el.classList.add("is-open");
    const target = typeof focus === "string" ? $(focus, panel) : focus;
    (target || panel).focus({ preventScroll: true });
  });
  return { el, panel, close: closeLayer };
}

export function panelHead(title, sub, ...extra) {
  return h(
    "div",
    { class: "panel-head" },
    h("div", { class: "panel-titles" }, h("h2", { class: "panel-title", text: title }), sub ? h("p", { class: "panel-sub", text: sub }) : null),
    ...extra,
    h("button", { class: "icon-btn", type: "button", "aria-label": "Close", title: "Close (Esc)", onclick: closeLayer }, icon("x"))
  );
}

export function toast(msg, kind = "ok", action) {
  const host = $("#toasts");
  if (!host) return;
  const t = h("div", { class: `toast toast-${kind}`, role: "status" }, icon(kind === "err" ? "alert" : "check"), h("span", { text: msg }));
  const dismiss = () => {
    t.classList.remove("is-in");
    setTimeout(() => t.remove(), 260);
  };
  if (action) {
    t.append(
      h("button", {
        class: "toast-action",
        type: "button",
        text: action.label,
        onclick: () => {
          action.run();
          dismiss();
        },
      })
    );
  }
  host.append(t);
  requestAnimationFrame(() => t.classList.add("is-in"));
  setTimeout(dismiss, action ? 6000 : 2800);
}

export function armed(btn, confirmLabel, run) {
  let timer = null;
  const label = btn.innerHTML;
  btn.addEventListener("click", () => {
    if (btn.classList.contains("is-armed")) {
      clearTimeout(timer);
      btn.classList.remove("is-armed");
      btn.innerHTML = label;
      run();
      return;
    }
    btn.classList.add("is-armed");
    btn.textContent = confirmLabel;
    timer = setTimeout(() => {
      btn.classList.remove("is-armed");
      btn.innerHTML = label;
    }, 4000);
  });
  return btn;
}

export function segmented(options, value, onChange, label) {
  const wrap = h("div", { class: "seg", role: "radiogroup", "aria-label": label });
  const paint = (v) => {
    for (const b of wrap.children) {
      const on = b.dataset.v === v;
      b.setAttribute("aria-checked", String(on));
      b.classList.toggle("is-on", on);
    }
  };
  for (const [v, text] of options) {
    wrap.append(
      h("button", {
        type: "button",
        role: "radio",
        class: "seg-btn",
        dataset: { v },
        text,
        onclick: () => {
          paint(v);
          onChange(v);
        },
      })
    );
  }
  paint(value);
  return wrap;
}

export function trackPills(selected, onChange, ids = TRACK_IDS) {
  const wrap = h("div", { class: "pills", role: "group", "aria-label": "Filter by track" });
  const paint = () => {
    for (const b of wrap.children) {
      const on = selected.has(b.dataset.t);
      b.setAttribute("aria-pressed", String(on));
      b.classList.toggle("is-on", on);
    }
  };
  for (const id of ids) {
    wrap.append(
      h(
        "button",
        {
          type: "button",
          class: `pill tr-${id}`,
          dataset: { t: id },
          onclick: () => {
            if (selected.has(id)) selected.delete(id);
            else selected.add(id);
            paint();
            onChange(selected);
          },
        },
        h("span", { class: "pill-dot" }),
        TRACKS[id].label
      )
    );
  }
  paint();
  return wrap;
}

export function trackBadge(id) {
  return h("span", { class: `track-badge tr-${id}`, text: TRACKS[id] ? TRACKS[id].label : id });
}

export function section(title, iconName, ...kids) {
  return h("section", { class: "sec" }, h("h2", { class: "sec-title" }, iconName ? icon(iconName) : null, h("span", { text: title })), ...kids);
}

export function empty(text, iconName = "spark") {
  return h("div", { class: "empty" }, icon(iconName), h("p", { text }));
}

export function downloadJSON(name, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 1)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
