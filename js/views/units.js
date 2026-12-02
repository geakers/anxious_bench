// #/units — unit overview: takeaways, progress, ★ Weak toggle, focus shortcut.
import { getCourse } from "../data.js";
import { unitProgress } from "../filter.js";
import { isUnitWeak, toggleUnitWeak, setFilter, isTermWeak } from "../store.js";
import { html, setHTML, $$ } from "../util.js";

export default {
  title: "Units",
  render(main) {
    const { units, termsByUnit } = getCourse();
    setHTML(main, html`
      <div class="view-head"><h1>Units</h1></div>
      <p class="lede">Star a whole unit to put all of its terms on your weak list view. “Confident” counts cards you last graded <em>Got it</em> in Flashcards.</p>
      <div class="unit-grid">
        ${units.map((u) => {
          const p = unitProgress(u.id);
          const weak = isUnitWeak(u.id);
          const weakTerms = termsByUnit.get(u.id).filter((t) => isTermWeak(t.id)).length;
          const pct = p.total ? Math.round((p.confident / p.total) * 100) : 0;
          return html`<article class="unit-card${weak ? " is-weak" : ""}">
            <header>
              <p class="muted unit-dates">Unit ${u.id}${u.dates ? ` · ${u.dates}` : ""}</p>
              <div class="card-title-row">
                <h2>${u.title}</h2>
                <button type="button" class="weak-toggle" aria-pressed="${weak}" data-weak-unit="${u.id}"><span aria-hidden="true">${weak ? "★" : "☆"}</span> Weak</button>
              </div>
            </header>
            <div class="meter" role="img" aria-label="${p.confident} of ${p.total} confident"><span style="width:${pct}%"></span></div>
            <p class="muted small">${p.confident}/${p.total} confident · ${weakTerms} starred</p>
            <ul class="takeaways">${u.takeaways.map((k) => html`<li>${k}</li>`)}</ul>
            <button type="button" class="btn btn-ghost" data-focus-unit="${u.id}">Focus on this unit →</button>
          </article>`;
        })}
      </div>
    `);
    $$("[data-weak-unit]", main).forEach((b) => b.addEventListener("click", () => toggleUnitWeak(Number(b.dataset.weakUnit))));
    $$("[data-focus-unit]", main).forEach((b) => b.addEventListener("click", () => {
      setFilter({ units: [Number(b.dataset.focusUnit)] });
      location.hash = "#/terms";
    }));
  },
};
