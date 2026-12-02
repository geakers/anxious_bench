// #/terms — every term in the current focus, grouped by unit, with search.
import { getCourse } from "../data.js";
import { filteredTerms, filterIsActive, focusLineHTML, clearFilter } from "../filter.js";
import { isTermWeak, toggleTermWeak, isConfident, termRecord } from "../store.js";
import { openTermCard } from "../card.js";
import { html, setHTML, $, $$, COUNTRY_LABEL } from "../util.js";

let query = "";

const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');

function matchesQuery(t, q) {
  if (!q) return true;
  return norm(`${t.term} ${t.who_what} ${t.when} ${t.where}`).includes(q);
}

export default {
  title: "Terms",
  render(main) {
    setHTML(main, html`
      <div class="view-head">
        <h1>Terms</h1>
        <label class="search">
          <span class="visually-hidden">Search terms</span>
          <input type="search" id="term-search" placeholder="Search names, dates, places…" value="${query}" autocomplete="off">
        </label>
      </div>
      <div id="focus-line"></div>
      <div id="term-list"></div>
    `);
    const input = $("#term-search", main);
    input.addEventListener("input", () => { query = input.value; this.update(main); });
    this.update(main);
  },
  update(main) {
    const list = $("#term-list", main);
    if (!list) return;
    const line = $("#focus-line", main);
    setHTML(line, focusLineHTML());
    $("[data-clear-focus]", line)?.addEventListener("click", clearFilter);
    const { units } = getCourse();
    const q = norm(query.trim());
    const terms = filteredTerms().filter((t) => matchesQuery(t, q));
    if (!terms.length) {
      setHTML(list, html`<div class="empty">
        <p>No terms match${q ? html` “${query}”` : ""}${filterIsActive() ? " in this focus" : ""}.</p>
        ${filterIsActive() ? html`<p class="muted"><a href="#/focus">Widen your focus</a> to see more.</p>` : ""}
      </div>`);
      return;
    }
    const byUnit = new Map();
    for (const t of terms) {
      if (!byUnit.has(t.unit)) byUnit.set(t.unit, []);
      byUnit.get(t.unit).push(t);
    }
    setHTML(list, html`${units.filter((u) => byUnit.has(u.id)).map((u) => html`
      <section class="unit-group" aria-labelledby="ug-${u.id}">
        <h2 id="ug-${u.id}" class="unit-heading"><span class="unit-num">Unit ${u.id}</span> ${u.title}</h2>
        <ul class="term-list">
          ${byUnit.get(u.id).map((t) => {
            const weak = isTermWeak(t.id);
            const rec = termRecord(t.id);
            return html`<li class="term-row">
              <button type="button" class="star${weak ? " on" : ""}" aria-pressed="${weak}" data-star="${t.id}" aria-label="${weak ? "Remove" : "Mark"} ${t.term} ${weak ? "from" : "as"} weak">${weak ? "★" : "☆"}</button>
              <a class="term-link" href="#/term/${t.id}" data-open="${t.id}">
                <span class="term-name">${t.term}</span>
                <span class="term-when">${t.when}</span>
              </a>
              <span class="row-badges">
                ${t.country === "Canada" || t.country === "Both" ? html`<span class="mini mini-${t.country === "Canada" ? "ca" : "both"}" title="${COUNTRY_LABEL[t.country]}">${t.country === "Canada" ? "CA" : "US+CA"}</span>` : ""}
                ${isConfident(t.id) ? html`<span class="mini mini-ok" title="Last graded: got it">✓</span>` : ""}
                ${rec?.misses ? html`<span class="mini mini-miss" title="Missed ${rec.misses}×">${rec.misses}×</span>` : ""}
              </span>
            </li>`;
          })}
        </ul>
      </section>`)}`);

    $$("[data-open]", list).forEach((a) => a.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      openTermCard(a.dataset.open);
    }));
    $$("[data-star]", list).forEach((b) => b.addEventListener("click", () => toggleTermWeak(b.dataset.star)));
  },
};
