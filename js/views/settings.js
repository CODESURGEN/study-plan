import { h, icon, todayISO, fmtRange } from "../dom.js";
import { describe } from "../sync.js";
import { openLayer, panelHead, segmented, toast, armed, downloadJSON } from "./ui.js";

export const SHORTCUTS = [
  [["←", "→"], "Previous / next day (week on week pages)"],
  [["T"], "Jump to today"],
  [["/"], "Search"],
  [["⌘", "K"], "Search (Ctrl K on Windows/Linux)"],
  [["E"], "Tools: error log, numbers, stories, scores"],
  [["["], "Show / hide the sidebar"],
  [["?"], "This list"],
  [["Esc"], "Close the open panel"],
  [["↑", "↓", "↵"], "Move through and open search results"],
];

function shortcutList() {
  return h(
    "dl",
    { class: "keys" },
    SHORTCUTS.flatMap(([keys, label]) => [h("dt", {}, keys.map((k) => h("kbd", { text: k }))), h("dd", { text: label })]),
    h("dt", {}, h("span", { class: "muted small", text: "Swipe" })),
    h("dd", { text: "On a phone, swipe left or right on a day to move between days" })
  );
}

export function openHelp() {
  openLayer({ kind: "modal", label: "Keyboard shortcuts", content: [panelHead("Keyboard shortcuts"), h("div", { class: "modal-body" }, shortcutList())] });
}

function sizeOf(obj) {
  try {
    return new Blob([JSON.stringify(obj)]).size;
  } catch {
    return 0;
  }
}

function syncSection(sync) {
  const el = h("section", { class: "set-sec set-sync" });
  let error = "";

  const keyForm = (label) => {
    const input = h("input", { class: "input sync-key", type: "password", placeholder: "Sync key", "aria-label": "Sync key", autocomplete: "off", spellcheck: "false" });
    const btn = h("button", { class: "btn btn-primary", type: "submit" }, icon("cloud"), label);
    return h(
      "form",
      {
        class: "sync-form",
        onsubmit: async (e) => {
          e.preventDefault();
          if (btn.disabled) return;
          btn.disabled = true;
          btn.lastChild.textContent = "Connecting…";
          const res = await sync.connect(input.value);
          error = res.ok ? "" : res.message;
          if (res.ok) toast("Sync connected");
          draw();
        },
      },
      input,
      btn
    );
  };

  function draw() {
    const st = sync.status;
    const connected = sync.connected();
    const head = h("div", { class: "set-row" }, h("h3", { class: "mini-title", text: "Sync" }), connected ? h("span", { class: "sync-state", dataset: { state: st.state }, text: describe(st) }) : null);
    const kids = connected
      ? [
          head,
          h("p", { class: "muted small", text: "This browser syncs ticks, notes and tool logs through your Redis. Theme and layout stay per device." }),
          st.state === "auth" ? keyForm("Use new key") : null,
          h(
            "div",
            { class: "set-actions" },
            h("button", { class: "btn", type: "button", disabled: st.state === "syncing", onclick: () => sync.syncNow() }, icon("refresh"), "Sync now"),
            h(
              "button",
              {
                class: "btn btn-ghost",
                type: "button",
                onclick: () => {
                  sync.disconnect();
                  toast("Sync disconnected. Data stays in this browser");
                },
              },
              icon("x"),
              "Disconnect"
            )
          ),
        ]
      : [
          head,
          h("p", { class: "muted small", text: "Keep ticks, notes and tool logs the same in every browser. Paste the SYNC_KEY you set in Vercel. Theme and layout stay per device." }),
          keyForm("Connect"),
          error ? h("p", { class: "sync-msg", role: "alert", text: error }) : null,
        ];
    el.replaceChildren(...kids.filter(Boolean));
  }

  draw();
  return { el, off: sync.subscribe(draw) };
}

export function openSettings(app) {
  const { store, model, sync } = app;
  const s = store.state;
  const stats = [
    [Object.keys(s.done).length, "checklist items ticked"],
    [Object.keys(s.notes).length, "day notes"],
    [s.errors.length, "error-log entries"],
    [s.stories.length, "stories"],
    [s.scores.length, "scores"],
  ];

  const fileInput = h("input", {
    type: "file",
    accept: "application/json,.json",
    class: "visually-hidden",
    "aria-label": "Import backup file",
    onchange: async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        const res = store.importData(JSON.parse(await f.text()));
        if (res.ok) toast(`Imported ${res.kind}`);
        else toast("That file isn't a backup from this app", "err");
      } catch {
        toast("Couldn't read that file as JSON", "err");
      }
      e.target.value = "";
    },
  });

  const resetProgress = armed(h("button", { class: "btn btn-danger", type: "button" }, icon("refresh"), "Reset checklist progress"), "Click again to clear all ticks", () => {
    store.resetProgress();
    toast("Checklist progress cleared");
  });
  const resetAll = armed(h("button", { class: "btn btn-danger", type: "button" }, icon("trash"), "Erase everything"), "Click again to erase all data", () => {
    store.resetAll();
    toast("All data erased");
  });

  const syncSec = syncSection(sync);
  const body = h(
    "div",
    { class: "modal-body settings" },
    h(
      "section",
      { class: "set-sec" },
      h("h3", { class: "mini-title", text: "Appearance" }),
      h(
        "div",
        { class: "set-row" },
        h("span", { text: "Theme" }),
        segmented(
          [
            ["dark", "Dark"],
            ["light", "Light"],
            ["system", "System"],
          ],
          store.pref("theme") || "dark",
          (v) => store.setPref("theme", v),
          "Theme"
        )
      ),
      h(
        "label",
        { class: "set-row toggle" },
        h("span", { text: "Open “How to approach” notes by default" }),
        h("input", { type: "checkbox", checked: !!store.pref("protoOpen"), onchange: (e) => store.setPref("protoOpen", e.target.checked) })
      )
    ),
    syncSec.el,
    h(
      "section",
      { class: "set-sec" },
      h("h3", { class: "mini-title", text: "Backup" }),
      h("p", { class: "muted small", text: "Everything is saved in this browser, and in your Redis when sync is on. Export a JSON backup to keep a copy or to move progress between sites. Backups from the old version of this site also import." }),
      h("ul", { class: "set-stats" }, stats.map(([n, l]) => h("li", {}, h("b", { text: n }), h("span", { text: l })))),
      h(
        "div",
        { class: "set-actions" },
        h(
          "button",
          {
            class: "btn btn-primary",
            type: "button",
            onclick: () => {
              downloadJSON(`l2-prep-backup-${todayISO()}.json`, store.exportData());
              toast("Backup downloaded");
            },
          },
          icon("download"),
          "Export JSON"
        ),
        h("button", { class: "btn", type: "button", onclick: () => fileInput.click() }, icon("upload"), "Import JSON"),
        fileInput
      ),
      h("p", { class: "muted small", text: `About ${Math.max(1, Math.round(sizeOf(s) / 1024))} KB stored.${store.healthy ? "" : " Storage is full or blocked: export a backup now."}` })
    ),
    h("section", { class: "set-sec" }, h("h3", { class: "mini-title", text: "Keyboard" }), shortcutList()),
    h(
      "section",
      { class: "set-sec set-danger" },
      h("h3", { class: "mini-title", text: "Danger zone" }),
      sync.connected() ? h("p", { class: "muted small", text: "Sync is on, so these also clear every synced browser." }) : null,
      h("div", { class: "set-actions" }, resetProgress, resetAll)
    ),
    h("p", { class: "muted small", text: `Plan ${fmtRange(model.first, model.last)} · ${model.data.weeks.length} weeks · ${model.tasks.length} sessions.` })
  );

  openLayer({ kind: "modal", label: "Settings", cls: "settings-panel", content: [panelHead("Settings", "Theme, sync, backup and shortcuts"), body], onClose: syncSec.off });
}
