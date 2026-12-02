// Global focus filter: Unit, Theme, Country, Weak only. Persists in progress
// state so every mode sees the same focus. Edited on the Focus tab (#/focus).
import { getCourse } from "./data.js";
import { getFilter, setFilter, isTermWeak, isConfident, isUnitWeak, isEventWeak } from "./store.js";
import { html, setHTML, $, $$ } from "./util.js";

// Country filter semantics:
//   US     = US + shared (Both) items
//   Canada = Canada + shared (Both) items
//   Both   = items that span both countries, plus Europe background
export const COUNTRY_OPTIONS = [
  { id: "all", label: "All" },
  { id: "US", label: "US" },
  { id: "Canada", label: "Canada" },
  { id: "Both", label: "Shared" },
];
const COUNTRY_MATCH = {
  all: () => true,
  US: (c) => c === "US" || c === "Both",
  Canada: (c) => c === "Canada" || c === "Both",
  Both: (c) => c === "Both" || c === "Europe",
};
const LANE_MATCH = {
  all: () => true,
  US: (l) => l === "US" || l === "Both",
  Canada: (l) => l === "Canada" || l === "Both",
  Both: (l) => l === "Both",
};

export function termMatches(t, f = getFilter()) {
  if (f.units.length && !f.units.includes(t.unit)) return false;
  if (f.themes.length && !t.themes.some((th) => f.themes.includes(th))) return false;
  if (!COUNTRY_MATCH[f.country](t.country)) return false;
  if (f.weakOnly && !(isTermWeak(t.id) || isUnitWeak(t.unit))) return false;
  return true;
}

export function filteredTerms(f = getFilter()) {
  return getCourse().terms.filter((t) => termMatches(t, f));
}

/** Events follow the filter too; theme matching uses the linked term's themes. */
export function filteredEvents(f = getFilter()) {
  const { events, termById } = getCourse();
  return events.filter((e) => {
    if (f.units.length && !f.units.includes(e.unit)) return false;
    if (!LANE_MATCH[f.country](e.lane)) return false;
    const t = e.term ? termById.get(e.term) : null;
    if (f.themes.length && !(t && t.themes.some((th) => f.themes.includes(th)))) return false;
    if (f.weakOnly && !(t ? isTermWeak(t.id) : isEventWeak(e.id)) && !isUnitWeak(e.unit)) return false;
    return true;
  });
}

export const filterIsActive = (f = getFilter()) =>
  f.units.length > 0 || f.themes.length > 0 || f.country !== "all" || f.weakOnly;

export function unitProgress(unitId) {
  const terms = getCourse().termsByUnit.get(unitId) ?? [];
  return { confident: terms.filter((t) => isConfident(t.id)).length, total: terms.length };
}

// ---------- summary (nav badge + the line on filtered pages)

export function focusSummary(f = getFilter()) {
  const { themeById, terms } = getCourse();
  const bits = [];
  if (f.units.length) bits.push(`${f.units.length === 1 ? "Unit" : "Units"} ${[...f.units].sort((a, b) => a - b).join(", ")}`);
  if (f.themes.length) bits.push(f.themes.length === 1 ? themeById.get(f.themes[0]).title.split(":")[0] : `${f.themes.length} themes`);
  if (f.country !== "all") bits.push(COUNTRY_OPTIONS.find((o) => o.id === f.country).label);
  if (f.weakOnly) bits.push("★ Weak only");
  return { text: bits.join(" · "), count: filteredTerms(f).length, total: terms.length, active: bits.length > 0 };
}

export const clearFilter = () => setFilter({ units: [], themes: [], country: "all", weakOnly: false });

// ---------- Focus tab controls

export function renderFocusControls(root) {
  const { units, themes } = getCourse();
  const f = getFilter();
  const sum = focusSummary(f);

  setHTML(root, html`
    <p class="focus-status" aria-live="polite">
      <strong>${sum.count}</strong> <em>of ${sum.total} terms in focus</em>${sum.active ? html`<span class="focus-text"> · ${sum.text}</span>` : ""}
      ${sum.active ? html`<button type="button" class="link-btn" data-clear>Clear</button>` : ""}
    </p>
    <div class="filter-panel" id="filter-panel">
      <fieldset class="filter-group">
        <legend>Unit</legend>
        <div class="unit-chips">
          ${units.map((u) => {
            const p = unitProgress(u.id);
            const on = f.units.includes(u.id);
            return html`<button type="button" class="chip unit-chip${isUnitWeak(u.id) ? " is-weak" : ""}" aria-pressed="${on}" data-unit="${u.id}">
              <span class="chip-main">Unit ${u.id}</span>
              <span class="chip-title">${u.title}</span>
              <span class="chip-sub">${p.confident}/${p.total} confident</span>
            </button>`;
          })}
        </div>
      </fieldset>
      <fieldset class="filter-group">
        <legend>Theme</legend>
        <div class="chips">
          ${themes.map((t) => html`<button type="button" class="chip" aria-pressed="${f.themes.includes(t.id)}" data-theme="${t.id}" title="${t.title}">${t.title.split(":")[0]}</button>`)}
        </div>
      </fieldset>
      <div class="filter-row">
        <fieldset class="filter-group">
          <legend>Country</legend>
          <div class="segmented" role="radiogroup" aria-label="Country">
            ${COUNTRY_OPTIONS.map((o) => html`<button type="button" role="radio" aria-checked="${f.country === o.id}" data-country="${o.id}"
              title="${o.id === "Both" ? "Items spanning both countries, plus European background" : o.id === "all" ? "All items" : `${o.label} items plus shared US–Canada items`}">${o.label}</button>`)}
          </div>
        </fieldset>
        <label class="switch">
          <input type="checkbox" data-weak ${f.weakOnly ? "checked" : ""}>
          <span>★ Weak only</span>
        </label>
      </div>
    </div>
  `);

  $("[data-clear]", root)?.addEventListener("click", clearFilter);
  $$("[data-unit]", root).forEach((b) => b.addEventListener("click", () => {
    const id = Number(b.dataset.unit);
    const set = new Set(getFilter().units);
    set.has(id) ? set.delete(id) : set.add(id);
    setFilter({ units: [...set] });
  }));
  $$("[data-theme]", root).forEach((b) => b.addEventListener("click", () => {
    const set = new Set(getFilter().themes);
    set.has(b.dataset.theme) ? set.delete(b.dataset.theme) : set.add(b.dataset.theme);
    setFilter({ themes: [...set] });
  }));
  $$("[data-country]", root).forEach((b) => b.addEventListener("click", () => setFilter({ country: b.dataset.country })));
  $("[data-weak]", root).addEventListener("change", (e) => setFilter({ weakOnly: e.target.checked }));
}

/** Keep focus on the control the user just used after a re-render. */
export function rememberFocus(root) {
  const a = document.activeElement;
  if (!root.contains(a)) return () => {};
  const key = ["data-unit", "data-theme", "data-country", "data-weak", "data-clear"].find((k) => a.hasAttribute(k));
  if (!key) return () => {};
  const val = a.getAttribute(key);
  return () => root.querySelector(`[${key}="${CSS.escape(val)}"]`)?.focus();
}

/** One quiet line, only while a focus is set: "21 of 233 terms in focus · Unit 5 · Clear". */
export function focusLineHTML(noun = "terms") {
  const s = focusSummary();
  if (!s.active) return "";
  return html`<p class="focus-line"><strong>${s.count}</strong> <em>of ${s.total} ${noun} in focus</em> · ${s.text} · <button type="button" class="link-btn" data-clear-focus>Clear</button></p>`;
}
