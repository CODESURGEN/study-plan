export const REF_PAGES = [
  { id: "overview", icon: "grid", label: "Overview" },
  { id: "tracks", icon: "layers", label: "Tracks & exit criteria" },
  { id: "mocks", icon: "target", label: "Mock schedule" },
  { id: "questions", icon: "help", label: "Question bank" },
  { id: "traps", icon: "alert", label: "Traps" },
  { id: "library", icon: "library", label: "Library" },
];

const REF_IDS = new Set(REF_PAGES.map((p) => p.id));

export function parseRoute(hash) {
  const raw = (hash || "").replace(/^#\/?/, "");
  const [path, qs = ""] = raw.split("?");
  const parts = path.split("/").filter(Boolean);
  const q = new URLSearchParams(qs);
  const num = (k) => (q.has(k) && /^\d+$/.test(q.get(k)) ? +q.get(k) : null);
  if (parts[0] === "d" && /^\d{4}-\d{2}-\d{2}$/.test(parts[1] || "")) return { name: "day", date: parts[1], task: num("t") };
  if (parts[0] === "w" && /^\d{1,2}$/.test(parts[1] || "")) return { name: "week", n: +parts[1], item: num("i") };
  if (REF_IDS.has(parts[0])) return { name: "ref", page: parts[0], q, focus: num("q") };
  return { name: "home" };
}

export const dayHref = (date, t) => `#/d/${date}${t != null ? `?t=${t}` : ""}`;
export const weekHref = (n, i) => `#/w/${n}${i != null ? `?i=${i}` : ""}`;
export const refHref = (page, focus) => `#/${page}${focus != null ? `?q=${focus}` : ""}`;
