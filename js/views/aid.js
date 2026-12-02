// #/aid — exam aid sheet builder: 1 side of 1 page, no essay outlines.
// Pick items (starred terms are preselected), lay them out densely on a
// letter-size page, check it fits, and print just the sheet.
import { getCourse } from "../data.js";
import { getDraft, setDraft, isTermWeak } from "../store.js";
import { weakItems } from "../weaklist.js";
import { filteredTerms } from "../filter.js";
import { html, setHTML, $, $$ } from "../util.js";

let mainEl = null;
let q = "";

function settings() {
  const d = getDraft("aid");
  return {
    selected: d?.selected ?? weakItems().map((i) => i.term.id),
    font: d?.font ?? 7.5,
    cols: d?.cols ?? 3,
    who: d?.who ?? true,
    where: d?.where ?? true,
    why: d?.why ?? false,
  };
}
const save = (patch, quiet = false) => setDraft("aid", { ...settings(), ...patch }, { quiet });
const firstSentence = (s) => (s.match(/^.*?[.!?](\s|$)/)?.[0] ?? s).trim();

function sheetHTML(st) {
  const { units, termById } = getCourse();
  const chosen = st.selected.map((id) => termById.get(id)).filter(Boolean);
  const groups = units.map((u) => ({ u, terms: chosen.filter((t) => t.unit === u.id) })).filter((g) => g.terms.length);
  return html`
    <div class="aid-page" style="--aid-font:${st.font}pt; --aid-cols:${st.cols}">
      <div class="aid-inner" id="aid-inner">
        ${groups.map(({ u, terms }) => html`
          <section class="aid-unit">
            <h3>U${u.id} · ${u.title}</h3>
            ${terms.map((t) => html`<p class="aid-term"><b>${t.term}</b> · <i>${t.when}</i>${st.where ? html` · ${t.where}` : ""}${st.who ? html`. ${firstSentence(t.who_what)}` : ""}${st.why ? html` <span class="aid-why">Why: ${firstSentence(t.why)}</span>` : ""}</p>`)}
          </section>`)}
      </div>
    </div>`;
}

function paint() {
  const main = mainEl;
  const st = settings();
  const sel = new Set(st.selected);
  const nq = q.trim().toLowerCase();
  const pool = filteredTerms().filter((t) => !nq || `${t.term} ${t.when}`.toLowerCase().includes(nq));
  const weakCount = weakItems().length;

  setHTML(main, html`
    <div class="view-head"><h1>Aid sheet</h1></div>
    <p class="lede">The exam allows <strong>one side of one page</strong>, and <strong>no essay outlines</strong>. This builds a dense fact sheet from the terms you pick; your starred terms are picked to start.</p>
    <div class="aid-layout">
      <div class="aid-controls">
        <fieldset class="filter-group"><legend>Layout</legend>
          <label class="aid-row">Text size
            <select data-set="font">${[6.5, 7, 7.5, 8, 9].map((v) => html`<option value="${v}" ${st.font === v ? "selected" : ""}>${v} pt</option>`)}</select></label>
          <label class="aid-row">Columns
            <select data-set="cols">${[2, 3, 4].map((v) => html`<option value="${v}" ${st.cols === v ? "selected" : ""}>${v}</option>`)}</select></label>
          <label class="switch"><input type="checkbox" data-toggle="where" ${st.where ? "checked" : ""}><span>Where</span></label>
          <label class="switch"><input type="checkbox" data-toggle="who" ${st.who ? "checked" : ""}><span>Who/what (first sentence)</span></label>
          <label class="switch"><input type="checkbox" data-toggle="why" ${st.why ? "checked" : ""}><span>Why it matters (first sentence)</span></label>
        </fieldset>
        <fieldset class="filter-group"><legend>Terms (${sel.size} picked)</legend>
          <p class="aid-quick">
            <button type="button" class="link-btn" data-pick-weak>Use my weak list (${weakCount})</button> ·
            <button type="button" class="link-btn" data-pick-none>Clear</button>
          </p>
          <label class="search"><span class="visually-hidden">Search terms</span><input type="search" data-aid-search placeholder="Search…" value="${q}"></label>
          <ul class="aid-pick">
            ${pool.map((t) => html`<li><label><input type="checkbox" data-pick="${t.id}" ${sel.has(t.id) ? "checked" : ""}>
              <span>${t.term}${isTermWeak(t.id) ? " ★" : ""}</span> <span class="muted small">U${t.unit}</span></label></li>`)}
          </ul>
        </fieldset>
      </div>
      <div class="aid-preview">
        <p class="aid-fit" id="aid-fit" role="status"></p>
        <div class="aid-scale">${sheetHTML(st)}</div>
        <button type="button" class="btn btn-primary" data-print>Print sheet</button>
        <span class="muted small">Prints only the sheet, letter size. Choose “Save as PDF” to keep a copy.</span>
      </div>
    </div>`);

  checkFit();
  $$("[data-set]", main).forEach((el) => el.addEventListener("change", () => save({ [el.dataset.set]: Number(el.value) })));
  $$("[data-toggle]", main).forEach((el) => el.addEventListener("change", () => save({ [el.dataset.toggle]: el.checked })));
  $$("[data-pick]", main).forEach((cb) => cb.addEventListener("change", () => {
    const s = new Set(settings().selected);
    cb.checked ? s.add(cb.dataset.pick) : s.delete(cb.dataset.pick);
    // Keep course order on the sheet.
    save({ selected: getCourse().terms.map((t) => t.id).filter((id) => s.has(id)) });
  }));
  $("[data-pick-weak]", main).addEventListener("click", () => save({ selected: weakItems().map((i) => i.term.id) }));
  $("[data-pick-none]", main).addEventListener("click", () => save({ selected: [] }));
  $("[data-aid-search]", main).addEventListener("input", (e) => {
    q = e.target.value;
    paint();
    const inp = $("[data-aid-search]", main);
    inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
  });
  $("[data-print]", main).addEventListener("click", () => {
    document.body.classList.add("print-aid");
    window.print();
  });
}

function checkFit() {
  const inner = $("#aid-inner", mainEl);
  const fit = $("#aid-fit", mainEl);
  if (!inner || !fit) return;
  const n = settings().selected.length;
  // Multi-column overflow spills into extra columns to the right.
  const over = inner.scrollWidth > inner.clientWidth + 2 || inner.scrollHeight > inner.clientHeight + 2;
  fit.className = `aid-fit ${over ? "is-over" : "is-ok"}`;
  fit.textContent = !n ? "Pick some terms to fill the sheet."
    : over ? `Doesn't fit on one page (${n} terms). Remove some, turn off a field, add a column or shrink the text.`
    : `Fits on one page · ${n} terms.`;
}

addEventListener("afterprint", () => document.body.classList.remove("print-aid"));

export default {
  title: "Aid sheet",
  render(main) {
    mainEl = main;
    paint();
    document.fonts?.ready.then(() => mainEl?.isConnected && checkFit());
  },
  update(main, change) { if (!change.quiet) paint(); },
};
