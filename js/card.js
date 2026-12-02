// The term card: one component used in the dialog, on #/term/:id, and later by
// the timeline and flashcards.
import { getCourse } from "./data.js";
import { isTermWeak, toggleTermWeak, termRecord, setTermNote, subscribe, isEventWeak, toggleEventWeak } from "./store.js";
import { html, raw, esc, setHTML, $, COUNTRY_LABEL, TYPE_LABEL } from "./util.js";

const fmtYears = (e) => (e.year_end ? `${e.year}–${e.year_end}` : `${e.year}`);

export function cardHTML(t, { headingId = "", headingTag = "h2", showNote = true } = {}) {
  const { unitById, themeById, termById, eventsByTerm } = getCourse();
  const unit = unitById.get(t.unit);
  const weak = isTermWeak(t.id);
  const rec = termRecord(t.id);
  const events = eventsByTerm.get(t.id) ?? [];
  const H = raw(headingTag);

  return html`
  <article class="term-card" data-term-id="${t.id}">
    <header class="card-head">
      <div class="card-meta">
        <span class="badge">Unit ${t.unit}</span>
        <span class="badge badge-country" data-country="${t.country}">${COUNTRY_LABEL[t.country]}</span>
        <span class="badge badge-quiet">${TYPE_LABEL[t.type]}</span>
        ${t.source === "rebuilt" ? html`<span class="badge badge-warn" title="The notebook page for this section was unreadable; the note sheet rebuilt it from standard sources.">Rebuilt section</span>` : ""}
        ${!t.verified ? html`<span class="badge badge-warn" title="${t.verify_note}">Unverified · from notes</span>` : ""}
      </div>
      <div class="card-title-row">
        <${H} class="card-title" ${headingId ? raw(`id="${esc(headingId)}"`) : ""}>${t.term}</${H}>
        <button type="button" class="weak-toggle" aria-pressed="${weak}" data-weak-term="${t.id}">
          <span aria-hidden="true">${weak ? "★" : "☆"}</span> Weak
        </button>
      </div>
      <p class="card-unit muted">${unit.title}${rec?.misses ? html` · missed ${rec.misses}×` : ""}</p>
    </header>

    <dl class="w-grid">
      <div><dt>Who / what</dt><dd>${t.who_what}</dd></div>
      <div><dt>When</dt><dd>${t.when}</dd></div>
      <div><dt>Where</dt><dd>${t.where}</dd></div>
      <div><dt>Why it matters</dt><dd>${t.why}</dd></div>
    </dl>

    ${t.date_pick_note ? html`<p class="date-pick"><strong>Date to pick:</strong> ${t.date_pick_note}</p>` : ""}

    <section class="id-answer" aria-label="Model ID answer">
      <h3>Model ID answer</h3>
      <p>${t.id_answer}</p>
    </section>

    ${t.notes_differ ? html`<aside class="callout callout-differ"><strong>Differs from the lecture notes.</strong> ${t.notes_differ}</aside>` : ""}
    ${!t.verified ? html`<aside class="callout callout-warn"><strong>Unverified.</strong> ${t.verify_note}</aside>` : ""}

    <footer class="card-foot">
      ${t.themes.length ? html`<p class="tag-row"><span class="muted">Themes:</span> ${t.themes.map((th) => html`<span class="tag">${themeById.get(th).title.split(":")[0]}</span>`)}</p>` : ""}
      ${events.length ? html`<p class="tag-row"><span class="muted">Timeline:</span> ${events.map((e) => html`<a class="tag tag-link" href="#/timeline?event=${e.id}">${fmtYears(e)} · ${e.label}</a>`)}</p>` : ""}
      ${t.related.length ? html`<p class="tag-row"><span class="muted">Related:</span> ${t.related.map((r) => {
        const rt = termById.get(r);
        return rt ? html`<a class="tag tag-link" href="#/term/${r}" data-open-term="${r}">${rt.term}</a>` : "";
      })}</p>` : ""}
      ${showNote ? html`
      <label class="note-field">
        <span class="muted">Your note</span>
        <textarea rows="2" data-note-term="${t.id}" placeholder="Mnemonic, what you keep mixing up…">${rec?.note ?? ""}</textarea>
      </label>` : ""}
    </footer>
  </article>`;
}

/** Wire up buttons inside a rendered card. onOpenTerm(id) handles related links. */
export function wireCard(root, { onOpenTerm } = {}) {
  root.querySelectorAll("[data-weak-term]").forEach((b) =>
    b.addEventListener("click", () => toggleTermWeak(b.dataset.weakTerm)));
  root.querySelectorAll("[data-note-term]").forEach((ta) => {
    ta.addEventListener("input", () => setTermNote(ta.dataset.noteTerm, ta.value));
  });
  if (onOpenTerm) {
    root.querySelectorAll("[data-open-term]").forEach((a) =>
      a.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return; // let new-tab clicks through
        e.preventDefault();
        onOpenTerm(a.dataset.openTerm);
      }));
  }
}

/** Refresh just the weak button(s) for a term without re-rendering (keeps textarea focus). */
export function syncWeakButtons(root, id) {
  root.querySelectorAll(`[data-weak-term="${CSS.escape(id)}"]`).forEach((b) => {
    const weak = isTermWeak(id);
    b.setAttribute("aria-pressed", String(weak));
    b.firstElementChild.textContent = weak ? "★" : "☆";
  });
}

// ---------- dialog

let dialog;
let currentId = null;
const history = [];

export function initCardDialog() {
  dialog = $("#card-dialog");
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close(); // backdrop click
  });
  dialog.addEventListener("close", () => { currentId = null; history.length = 0; });
  subscribe((change) => {
    if (!currentId || !dialog.open) return;
    if (change.type === "term" && change.id === currentId) syncWeakButtons(dialog, currentId);
    if (change.type === "import") renderDialog(currentId);
  });
}

export function openTermCard(id, { push = false } = {}) {
  if (!getCourse().termById.has(id)) return;
  if (push && currentId) history.push(currentId);
  renderDialog(id);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

/** Small card for timeline events that have no term card (e.g. Seneca Falls). */
export function openEventCard(ev) {
  currentId = null;
  history.length = 0;
  const unit = getCourse().unitById.get(ev.unit);
  const render = () => {
    const weak = isEventWeak(ev.id);
    setHTML(dialog, html`
      <div class="dialog-bar"><span></span><span></span>
        <button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
      <article class="term-card">
        <header class="card-head">
          <div class="card-meta"><span class="badge">Unit ${ev.unit}</span><span class="badge">${LANE_LABEL[ev.lane]}</span><span class="badge">Timeline event</span></div>
          <div class="card-title-row">
            <h2 class="card-title" id="card-dialog-title">${ev.label}</h2>
            <button type="button" class="weak-toggle" aria-pressed="${weak}" data-weak-event><span aria-hidden="true">${weak ? "★" : "☆"}</span> Weak</button>
          </div>
          <p class="card-unit muted">${ev.year_end ? `${ev.year}–${ev.year_end}` : ev.year} · ${unit.title}</p>
        </header>
        <p class="muted">This event is on the course timeline but has no term card of its own.</p>
      </article>`);
    $("[data-close]", dialog).addEventListener("click", () => dialog.close());
    $("[data-weak-event]", dialog).addEventListener("click", () => { toggleEventWeak(ev.id); render(); });
  };
  render();
  if (!dialog.open) dialog.showModal();
}

const LANE_LABEL = { US: "United States", Canada: "Canada", Both: "Both / Europe" };

function renderDialog(id) {
  currentId = id;
  const t = getCourse().termById.get(id);
  setHTML(dialog, html`
    <div class="dialog-bar">
      ${history.length ? html`<button type="button" class="icon-btn" data-back aria-label="Back to previous card">← Back</button>` : html`<span></span>`}
      <a class="link-btn" href="#/term/${id}" data-permalink>Open as page</a>
      <button type="button" class="icon-btn" data-close aria-label="Close card">✕</button>
    </div>
    ${cardHTML(t, { headingId: "card-dialog-title" })}
  `);
  wireCard(dialog, { onOpenTerm: (rid) => openTermCard(rid, { push: true }) });
  $("[data-close]", dialog).addEventListener("click", () => dialog.close());
  $("[data-permalink]", dialog).addEventListener("click", () => dialog.close());
  $("[data-back]", dialog)?.addEventListener("click", () => renderDialog(history.pop()));
}
