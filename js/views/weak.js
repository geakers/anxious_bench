// #/weak — the weak list, grouped by unit, with miss counts, notes and exports.
import { getCourse } from "../data.js";
import { focusLineHTML, clearFilter, filteredTerms } from "../filter.js";
import { setTermWeak, toggleUnitWeak, toggleEventWeak, setTermNote } from "../store.js";
import { weakItems, weakEvents, starredUnits, missedNotStarred, focusItems } from "../weaklist.js";
import { toMarkdown, toPlainText, toAnki, toCSV } from "../exporters.js";
import { isTermWeak } from "../store.js";
import { openTermCard } from "../card.js";
import { openEvent, yearLabel } from "../events.js";
import { html, setHTML, $, $$, download, today } from "../util.js";

const ui = { includeUnitTerms: true, scope: "weak", openNotes: new Set(), status: "" };

function exportSet() {
  const { units, themeById } = getCourse();
  const weak = ui.scope === "weak";
  const items = weak ? weakItems({ includeUnitTerms: ui.includeUnitTerms }) : focusItems();
  const ctx = {
    units, themesById: themeById,
    title: weak ? "HIST 211 weak list" : "HIST 211 study terms",
    scopeLabel: weak ? "Weak list" : "Current focus",
    starredUnits: weak ? starredUnits() : [],
    events: weak ? weakEvents() : [],
  };
  return { items, ctx, slug: weak ? "weak-list" : "focus" };
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers/contexts without the async clipboard API.
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:-1000px;opacity:0";
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch {}
    ta.remove();
    return ok;
  }
}

export default {
  title: "Weak list",
  render(main) {
    const items = weakItems({ includeUnitTerms: ui.includeUnitTerms });
    const events = weakEvents();
    const starred = starredUnits();
    const suggestions = missedNotStarred();
    const { units } = getCourse();
    const ownCount = items.filter((i) => !i.viaUnit).length;
    const viaCount = items.length - ownCount;
    const focusCount = filteredTerms().length;
    const empty = !items.length && !events.length && !starred.length;

    const groups = units.map((u) => ({
      u,
      items: items.filter((i) => i.term.unit === u.id),
      events: events.filter((e) => e.unit === u.id),
      starred: starred.includes(u.id),
    })).filter((g) => g.items.length || g.events.length || g.starred);

    setHTML(main, html`
      <div class="view-head"><h1>Weak list</h1></div>
      ${focusLineHTML()}
      ${empty ? html`<div class="empty">
          <p>Nothing on your weak list${focusLineHTML() ? " in this focus" : ""} yet.</p>
          <p class="muted">Star ☆ terms in the Terms list or on their cards, star whole units on the Units page, or add misses from the quizzes.</p>
        </div>` : html`
        <p class="weak-summary">
          <strong>${ownCount}</strong> <em>starred ${ownCount === 1 ? "term" : "terms"}</em>
          ${starred.length ? html` · <strong>${starred.length}</strong> <em>starred ${starred.length === 1 ? "unit" : "units"}</em>` : ""}
          ${events.length ? html` · <strong>${events.length}</strong> <em>timeline ${events.length === 1 ? "event" : "events"}</em>` : ""}
        </p>
        ${starred.length ? html`<label class="switch small"><input type="checkbox" data-include-units ${ui.includeUnitTerms ? "checked" : ""}>
          <span>Include every term in starred units${viaCount ? ` (+${viaCount})` : ""}</span></label>` : ""}`}

      <section class="panel export-panel" aria-labelledby="export-h">
        <h2 id="export-h">Export</h2>
        <div class="export-scope segmented" role="radiogroup" aria-label="What to export">
          <button type="button" role="radio" aria-checked="${ui.scope === "weak"}" data-scope="weak">Weak list (${items.length})</button>
          <button type="button" role="radio" aria-checked="${ui.scope === "focus"}" data-scope="focus">Current focus (${focusCount})</button>
        </div>
        <div class="export-btns">
          <button type="button" class="btn" data-export="md">Copy as Markdown</button>
          <button type="button" class="btn" data-export="txt">Copy plain text</button>
          <button type="button" class="btn" data-export="anki">Download Anki file</button>
          <button type="button" class="btn" data-export="csv">Download CSV</button>
        </div>
        <p class="export-status" id="export-status" role="status">${ui.status}</p>
        <p class="muted small">Markdown pastes cleanly into Google Docs or Notion. The Anki file imports with <em>File → Import</em>: front is the term, back is the model answer plus who/what/when/where/why, and tags are <code>hist211 unit-N theme-…</code>.</p>
      </section>

      ${groups.map((g) => html`
        <section class="weak-unit" aria-labelledby="wu-${g.u.id}">
          <h2 id="wu-${g.u.id}" class="unit-heading"><span class="unit-num">Unit ${g.u.id}</span> ${g.u.title}</h2>
          ${g.starred ? html`<p class="weak-unit-star">★ Whole unit starred <button type="button" class="link-btn" data-unstar-unit="${g.u.id}">Unstar</button></p>` : ""}
          <ul class="weak-items">
            ${g.items.map(({ term: t, misses, note, viaUnit }) => html`
              <li class="weak-item${viaUnit ? " is-via" : ""}">
                <div class="weak-main">
                  <a class="term-link" href="#/term/${t.id}" data-open="${t.id}">
                    <span class="term-name">${t.term}</span>
                    <span class="term-when">${t.when}</span>
                  </a>
                  <span class="weak-meta">
                    ${misses ? html`<span class="mini mini-miss" title="Missed ${misses} times">missed ${misses}×</span>` : ""}
                    ${viaUnit ? html`<span class="mini">via unit</span>` : ""}
                  </span>
                  <span class="weak-actions">
                    <button type="button" class="link-btn" data-note-toggle="${t.id}" aria-expanded="${ui.openNotes.has(t.id)}">${note ? "Note" : "Add note"}</button>
                    ${viaUnit
                      ? html`<button type="button" class="link-btn" data-star="${t.id}">Star</button>`
                      : html`<button type="button" class="link-btn" data-remove="${t.id}" aria-label="Remove ${t.term} from weak list">Remove</button>`}
                  </span>
                </div>
                ${note && !ui.openNotes.has(t.id) ? html`<p class="weak-note">${note}</p>` : ""}
                ${ui.openNotes.has(t.id) ? html`<textarea class="weak-note-edit" rows="2" data-note="${t.id}" placeholder="What to remember…">${note}</textarea>` : ""}
              </li>`)}
            ${g.events.map((e) => html`
              <li class="weak-item">
                <div class="weak-main">
                  <button type="button" class="term-link link-like" data-open-event="${e.id}">
                    <span class="term-name">${e.label}</span><span class="term-when">${yearLabel(e)} · timeline event</span>
                  </button>
                  <span class="weak-actions"><button type="button" class="link-btn" data-remove-event="${e.id}">Remove</button></span>
                </div>
              </li>`)}
          </ul>
        </section>`)}

      ${suggestions.length ? html`
        <section class="weak-suggest" aria-labelledby="ws-h">
          <h2 id="ws-h" class="sc">Missed but not on the list</h2>
          <ul class="weak-items">
            ${suggestions.map(({ term: t, misses }) => html`<li class="weak-item"><div class="weak-main">
              <a class="term-link" href="#/term/${t.id}" data-open="${t.id}"><span class="term-name">${t.term}</span><span class="term-when">Unit ${t.unit} · ${t.when}</span></a>
              <span class="weak-meta"><span class="mini mini-miss">missed ${misses}×</span></span>
              <span class="weak-actions"><button type="button" class="link-btn" data-star="${t.id}">☆ Add</button></span>
            </div></li>`)}
          </ul>
        </section>` : ""}
    `);

    $("[data-clear-focus]", main)?.addEventListener("click", clearFilter);
    $("[data-include-units]", main)?.addEventListener("change", (e) => { ui.includeUnitTerms = e.target.checked; this.render(main); });
    $$("[data-scope]", main).forEach((b) => b.addEventListener("click", () => { ui.scope = b.dataset.scope; ui.status = ""; this.render(main); }));
    $$("[data-open]", main).forEach((a) => a.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); openTermCard(a.dataset.open);
    }));
    $$("[data-open-event]", main).forEach((b) => b.addEventListener("click", () => openEvent(getCourse().events.find((e) => e.id === b.dataset.openEvent))));
    $$("[data-remove]", main).forEach((b) => b.addEventListener("click", () => setTermWeak(b.dataset.remove, false)));
    $$("[data-star]", main).forEach((b) => b.addEventListener("click", () => setTermWeak(b.dataset.star, true)));
    $$("[data-remove-event]", main).forEach((b) => b.addEventListener("click", () => toggleEventWeak(b.dataset.removeEvent)));
    $$("[data-unstar-unit]", main).forEach((b) => b.addEventListener("click", () => toggleUnitWeak(Number(b.dataset.unstarUnit))));
    $$("[data-note-toggle]", main).forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.noteToggle;
      ui.openNotes.has(id) ? ui.openNotes.delete(id) : ui.openNotes.add(id);
      this.render(main);
      $(`[data-note="${CSS.escape(id)}"]`, main)?.focus();
    }));
    $$("[data-note]", main).forEach((ta) => ta.addEventListener("input", () => setTermNote(ta.dataset.note, ta.value)));

    $$("[data-export]", main).forEach((b) => b.addEventListener("click", async () => {
      const { items: list, ctx, slug } = exportSet();
      const status = $("#export-status", main);
      if (!list.length && !ctx.events.length) { status.textContent = "Nothing to export in this scope."; return; }
      const kind = b.dataset.export;
      const name = `anxious-bench-${slug}-${today()}`;
      if (kind === "md" || kind === "txt") {
        const text = kind === "md" ? toMarkdown(list, ctx) : toPlainText(list, ctx);
        const ok = await copyText(text);
        ui.status = ok ? `Copied ${kind === "md" ? "Markdown" : "plain text"} ✓ (${list.length} terms)` : "Couldn't reach the clipboard. Downloaded a file instead.";
        if (!ok) download(`${name}.${kind === "md" ? "md" : "txt"}`, text);
      } else if (kind === "anki") {
        download(`${name}-anki.txt`, toAnki(list));
        ui.status = `Downloaded Anki file ✓ (${list.length} cards)`;
      } else {
        download(`${name}.csv`, toCSV(list, ctx, isTermWeak), "text/csv");
        ui.status = `Downloaded CSV ✓ (${list.length} rows)`;
      }
      status.textContent = ui.status;
    }));
  },
  update(main, change) {
    if (change.quiet) return; // typing a note
    this.render(main);
  },
};
