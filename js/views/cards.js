// #/cards — flashcards with Leitner spacing and self-grading.
// Keys: Space flips; 1 Got it · 2 Shaky · 3 Missed; S stars.
import { getCourse } from "../data.js";
import { filteredTerms, focusLineHTML, clearFilter } from "../filter.js";
import { getState, termRecord, gradeCard, isTermWeak, setTermWeak, toggleTermWeak, resetSpacing } from "../store.js";
import { cardHTML, wireCard } from "../card.js";
import { html, setHTML, $, $$, TYPE_LABEL } from "../util.js";

const s = { id: null, flipped: false, tally: { got: 0, shaky: 0, missed: 0 }, prompt: null, lastId: null };
let mainEl = null;

const rec = (t) => termRecord(t.id);

function deckStats(deck) {
  const now = getState().reviews ?? 0;
  let due = 0, fresh = 0, confident = 0;
  for (const t of deck) {
    const r = rec(t);
    if (!r?.seen) fresh++;
    else if ((r.due ?? 0) <= now) due++;
    if (r?.lastGrade === "got") confident++;
  }
  return { due, fresh, confident };
}

// While unseen cards remain, at least one card in NEW_EVERY is new. Without this,
// due reviews (back in 3–10 cards) always win and the deck never grows past ~25.
const NEW_EVERY = 3;

export function nextCard(deck, excludeId) {
  const now = getState().reviews ?? 0;
  const pool = deck.length > 1 ? deck.filter((t) => t.id !== excludeId) : deck;
  const fresh = pool.filter((t) => !rec(t)?.seen);
  const pickFresh = () => fresh[Math.floor(Math.random() * fresh.length)];
  if (fresh.length && now % NEW_EVERY === NEW_EVERY - 1) return pickFresh();
  const due = pool.filter((t) => rec(t)?.seen && (rec(t).due ?? 0) <= now).sort((a, b) => (rec(a).due ?? 0) - (rec(b).due ?? 0));
  if (due.length) return due[0];
  if (fresh.length) return pickFresh();
  return [...pool].sort((a, b) => (rec(a)?.due ?? 0) - (rec(b)?.due ?? 0))[0];
}

function grade(g) {
  const t = getCourse().termById.get(s.id);
  if (!t || !s.flipped) return;
  s.tally[g]++;
  const wasWeak = isTermWeak(t.id);
  s.lastId = t.id;
  s.id = null;
  s.flipped = false;
  s.prompt = null;
  const { autoAdded } = gradeCard(t.id, g); // re-paints via the store subscription
  s.prompt = g === "got" ? null : { id: t.id, term: t.term, grade: g, autoAdded, wasWeak };
  paint();
}

function flip() {
  if (!s.id) return;
  s.flipped = !s.flipped;
  paint();
}

function onKey(e) {
  if (!location.hash.startsWith("#/cards") || !mainEl?.isConnected) return;
  const tgt = e.target instanceof Element ? e.target : null;
  if (tgt?.closest("input, textarea, select, [contenteditable]") || document.querySelector("dialog[open]")) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === " " || e.code === "Space") { e.preventDefault(); flip(); }
  else if (["1", "2", "3"].includes(e.key)) {
    e.preventDefault();
    if (!s.flipped) { flip(); return; }
    grade({ 1: "got", 2: "shaky", 3: "missed" }[e.key]);
  } else if (e.key.toLowerCase() === "s" && s.id) { toggleTermWeak(s.id); }
}
document.addEventListener("keydown", onKey);

function paint() {
  const main = mainEl;
  if (!main) return;
  const deck = filteredTerms();
  if (!deck.length) {
    setHTML(main, html`<div class="view-head"><h1>Flashcards</h1></div>${focusLineHTML()}
      <div class="empty"><p>No terms in this focus.</p><p class="muted"><a href="#/focus">Widen your focus</a> to study.</p></div>`);
    $("[data-clear-focus]", main)?.addEventListener("click", clearFilter);
    return;
  }
  if (!s.id || !deck.some((t) => t.id === s.id)) { s.id = nextCard(deck, s.lastId).id; s.flipped = false; }
  const t = getCourse().termById.get(s.id);
  const st = deckStats(deck);
  const r = rec(t);
  const reviewed = s.tally.got + s.tally.shaky + s.tally.missed;
  const p = s.prompt;

  setHTML(main, html`
    <div class="view-head">
      <h1>Flashcards</h1>
      <p class="deck-stats muted"><span><strong>${deck.length}</strong> in deck</span> · <span><strong>${st.due}</strong> due</span> · <span><strong>${st.fresh}</strong> new</span> · <span><strong>${st.confident}</strong> confident</span></p>
    </div>
    ${focusLineHTML()}
    ${p ? html`<div class="grade-prompt" role="status">
      ${p.autoAdded
        ? html`<span><strong>${p.term}</strong>: missed twice, so it's on your weak list ★</span> <button type="button" class="link-btn" data-undo-auto="${p.id}">Undo</button>`
        : p.wasWeak || isTermWeak(p.id)
          ? html`<span><strong>${p.term}</strong> marked ${p.grade === "shaky" ? "Shaky" : "Missed"} · already on your weak list ★</span>`
          : html`<span><strong>${p.term}</strong> marked ${p.grade === "shaky" ? "Shaky" : "Missed"}. Add to weak list?</span> <button type="button" class="btn btn-primary btn-sm" data-add-weak="${p.id}">★ Add</button>`}
    </div>` : ""}

    <div class="flash${s.flipped ? " is-flipped" : ""}">
      ${s.flipped
        ? html`<div class="flash-back">${cardHTML(t, { headingTag: "h2", showNote: false })}</div>`
        : html`<button type="button" class="flash-front" data-flip aria-label="Show answer for ${t.term}">
            <span class="flash-meta">Unit ${t.unit} · ${TYPE_LABEL[t.type]}${isTermWeak(t.id) ? " · ★ weak" : ""}${r?.box ? ` · box ${r.box}` : ""}</span>
            <span class="flash-term">${t.term}</span>
            <span class="flash-hint">Who/what, when, where, why? Say it, then flip.</span>
          </button>`}
    </div>

    <div class="flash-controls">
      ${s.flipped
        ? html`<div class="grade-btns" role="group" aria-label="How did you do?">
            <button type="button" class="btn grade-got" data-grade="got"><kbd>1</kbd> Got it</button>
            <button type="button" class="btn grade-shaky" data-grade="shaky"><kbd>2</kbd> Shaky</button>
            <button type="button" class="btn grade-missed" data-grade="missed"><kbd>3</kbd> Missed</button>
          </div>`
        : html`<button type="button" class="btn btn-primary" data-flip><kbd>Space</kbd> Show answer</button>`}
    </div>
    <p class="muted small flash-foot">
      This session: ${reviewed} reviewed${reviewed ? html` · ${s.tally.got} got · ${s.tally.shaky} shaky · ${s.tally.missed} missed` : ""}.
      Missed cards come back within a few cards; ones you know move to higher boxes and return less often.
      Keys: <kbd>Space</kbd> flip · <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> grade · <kbd>S</kbd> star.
      <button type="button" class="link-btn" data-reset>Reset spacing for this deck</button>
    </p>
  `);

  $("[data-clear-focus]", main)?.addEventListener("click", clearFilter);
  $$("[data-flip]", main).forEach((b) => b.addEventListener("click", flip));
  $$("[data-grade]", main).forEach((b) => b.addEventListener("click", () => grade(b.dataset.grade)));
  $("[data-add-weak]", main)?.addEventListener("click", (e) => { setTermWeak(e.target.dataset.addWeak, true); });
  $("[data-undo-auto]", main)?.addEventListener("click", (e) => { setTermWeak(e.target.dataset.undoAuto, false); s.prompt = null; paint(); });
  $("[data-reset]", main).addEventListener("click", () => { resetSpacing(deck.map((x) => x.id)); s.id = null; paint(); });
  if (s.flipped) wireCard(main);
}

export default {
  title: "Flashcards",
  render(main) {
    mainEl = main;
    paint();
    $("[data-flip]", main)?.focus({ preventScroll: true });
  },
  update(main, change) {
    if (change.quiet) return;
    paint();
  },
};
