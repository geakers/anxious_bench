// #/exam — ID drill in the exam's format: deal 8, pick 5, 60:00, type a
// paragraph for each, then grade yourself against the model answer with a
// who/what/when/where/why checklist. The whole attempt is a saved draft, so a
// reload doesn't lose it (the timer keeps running from its start time).
import { getCourse } from "../data.js";
import { filteredTerms, focusLineHTML, clearFilter } from "../filter.js";
import { getDraft, setDraft, addExamResult, getState, setTermWeak, isTermWeak, recordMiss } from "../store.js";
import { openTermCard } from "../card.js";
import { html, setHTML, $, $$ } from "../util.js";

const LIMIT_MS = 60 * 60 * 1000;
const CHECKS = [["who_what", "Who / what"], ["when", "When"], ["where", "Where"], ["why", "Why it matters"]];
let mainEl = null;
let tick = null;

const draft = () => getDraft("exam");
const save = (d, opts) => setDraft("exam", d, opts);
const words = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);
const fmt = (ms) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function deal() {
  const pool = filteredTerms();
  save({ phase: "pick", dealt: shuffle(pool).slice(0, 8).map((t) => t.id), picked: [] }, { quiet: false });
}

function paint() {
  const main = mainEl;
  if (!main) return;
  clearInterval(tick);
  const d = draft();
  const phase = d?.phase ?? "start";
  const T = (id) => getCourse().termById.get(id);

  if (phase === "start") {
    const n = filteredTerms().length;
    const past = (getState().exams ?? []).slice(-5).reverse();
    setHTML(main, html`
      <div class="view-head"><h1>Exam mode</h1></div>
      ${focusLineHTML()}
      <div class="exam-intro">
        <p class="lede">Part 2 of the final: <strong>pick 5 of 8 terms</strong> in <strong>60 minutes</strong>. For each, write one paragraph: who or what, when, where, and why it matters. If a term has several dates, pick one and say why.</p>
        ${n >= 8
          ? html`<button type="button" class="btn btn-primary" data-deal>Deal 8 terms</button> <span class="muted small">from ${n} terms in your focus</span>`
          : html`<p class="callout">Your focus has only ${n} ${n === 1 ? "term" : "terms"}; the drill needs at least 8. <a href="#/focus">Widen your focus</a>.</p>`}
      </div>
      ${past.length ? html`<section class="panel exam-history"><h2>Recent attempts</h2><ul>
        ${past.map((x) => html`<li><span class="muted">${new Date(x.date).toLocaleDateString()}</span> · ${x.terms.reduce((a, b) => a + b.score, 0)}/${x.terms.length * 4} checklist points ·
          ${x.terms.map((r, i) => html`${i ? ", " : ""}${T(r.id)?.term ?? r.id} (${r.score}/4)`)}</li>`)}
      </ul></section>` : ""}
    `);
    $("[data-clear-focus]", main)?.addEventListener("click", clearFilter);
    $("[data-deal]", main)?.addEventListener("click", deal);
    return;
  }

  if (phase === "pick") {
    const picked = new Set(d.picked);
    setHTML(main, html`
      <div class="view-head"><h1>Pick 5 of 8</h1></div>
      <p class="lede">Choose the five you can write about best. The clock starts when you begin.</p>
      <div class="pick-grid">
        ${d.dealt.map((id) => html`<button type="button" class="pick-card" aria-pressed="${picked.has(id)}" data-pick="${id}">
          <span class="pick-check" aria-hidden="true">${picked.has(id) ? "✓" : ""}</span>${T(id).term}<span class="muted small">Unit ${T(id).unit}</span></button>`)}
      </div>
      <div class="quiz-actions">
        <button type="button" class="btn btn-primary" data-begin ${picked.size === 5 ? "" : "disabled"}>Begin · 60:00</button>
        <span class="muted">${picked.size} of 5 picked</span>
        <button type="button" class="btn btn-ghost" data-redeal>Deal again</button>
      </div>`);
    $$("[data-pick]", main).forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.pick;
      picked.has(id) ? picked.delete(id) : picked.size < 5 && picked.add(id);
      save({ ...d, picked: [...picked] }, { quiet: false });
    }));
    $("[data-begin]", main).addEventListener("click", () =>
      save({ ...d, phase: "write", startedAt: Date.now(), answers: Object.fromEntries(d.picked.map((id) => [id, ""])) }, { quiet: false }));
    $("[data-redeal]", main).addEventListener("click", deal);
    return;
  }

  if (phase === "write") {
    const left = () => LIMIT_MS - (Date.now() - d.startedAt);
    if (left() <= 0) { finish(d, true); return; }
    setHTML(main, html`
      <div class="exam-bar">
        <h1 class="exam-title">Term IDs</h1>
        <span class="exam-timer" id="exam-timer" role="timer" aria-live="off">${fmt(left())}</span>
        <button type="button" class="btn" data-finish>Hand in</button>
      </div>
      <p class="muted small">Who/what · when · where · why it matters. Your answers save as you type.</p>
      ${d.picked.map((id, i) => html`
        <section class="exam-answer">
          <label for="ans-${id}"><span class="muted">${i + 1}.</span> <strong>${T(id).term}</strong></label>
          <textarea id="ans-${id}" rows="6" data-answer="${id}" placeholder="One substantive paragraph…">${d.answers[id] ?? ""}</textarea>
          <span class="muted small word-count" data-wc="${id}">${words(d.answers[id] ?? "")} words</span>
        </section>`)}
      <div class="quiz-actions"><button type="button" class="btn btn-primary" data-finish>Hand in and grade</button></div>`);
    $$("[data-answer]", main).forEach((ta) => ta.addEventListener("input", () => {
      const cur = draft();
      save({ ...cur, answers: { ...cur.answers, [ta.dataset.answer]: ta.value } });
      $(`[data-wc="${CSS.escape(ta.dataset.answer)}"]`, main).textContent = `${words(ta.value)} words`;
    }));
    $$("[data-finish]", main).forEach((b) => b.addEventListener("click", () => finish(draft(), false)));
    const timerEl = $("#exam-timer", main);
    tick = setInterval(() => {
      if (!timerEl.isConnected) { clearInterval(tick); return; }
      const ms = left();
      timerEl.textContent = fmt(ms);
      timerEl.classList.toggle("is-low", ms < 5 * 60 * 1000);
      if (ms <= 0) { clearInterval(tick); finish(draft(), true); }
    }, 1000);
    return;
  }

  // phase === "review"
  const total = d.picked.reduce((a, id) => a + (d.checks?.[id]?.length ?? 0), 0);
  setHTML(main, html`
    <div class="view-head"><h1>Grade yourself</h1><p class="muted">${d.timedOut ? "Time ran out. " : ""}Used ${fmt(d.elapsed)} of 60:00</p></div>
    <p class="lede">For each term, tick what your paragraph actually covered. Be strict: a vague “important” doesn't count as why it matters.</p>
    ${d.picked.map((id) => {
      const t = T(id);
      const checks = new Set(d.checks?.[id] ?? []);
      return html`<section class="review-item">
        <h2>${t.term} <span class="review-score">${checks.size}/4</span></h2>
        <div class="review-cols">
          <div><h3 class="sc">Your answer</h3><p class="review-yours">${d.answers[id]?.trim() || html`<em class="muted">(blank)</em>`}</p>
            <p class="muted small">${words(d.answers[id] ?? "")} words</p></div>
          <div><h3 class="sc">Model answer</h3><p class="review-model">${t.id_answer}</p>
            ${t.date_pick_note ? html`<p class="muted small"><strong>Date to pick:</strong> ${t.date_pick_note}</p>` : ""}</div>
        </div>
        <fieldset class="checklist"><legend class="visually-hidden">Checklist for ${t.term}</legend>
          ${CHECKS.map(([k, label]) => html`<label class="check"><input type="checkbox" data-check="${id}" value="${k}" ${checks.has(k) ? "checked" : ""}>
            <span><strong>${label}</strong> <span class="muted">${t[k]}</span></span></label>`)}
        </fieldset>
        <p class="review-actions">
          <button type="button" class="link-btn" data-open="${id}">Open card</button> ·
          ${isTermWeak(id) ? html`<span class="muted">★ on weak list</span>` : html`<button type="button" class="link-btn" data-weak="${id}">☆ Add to weak list</button>`}
        </p>
      </section>`;
    })}
    <div class="quiz-actions">
      <span><strong>${total}</strong> <em>of ${d.picked.length * 4} checklist points</em></span>
      <button type="button" class="btn btn-primary" data-save>Save result and finish</button>
    </div>`);
  $$("[data-check]", main).forEach((cb) => cb.addEventListener("change", () => {
    const cur = draft();
    const set = new Set(cur.checks?.[cb.dataset.check] ?? []);
    cb.checked ? set.add(cb.value) : set.delete(cb.value);
    save({ ...cur, checks: { ...cur.checks, [cb.dataset.check]: [...set] } }, { quiet: false });
  }));
  $$("[data-open]", main).forEach((b) => b.addEventListener("click", () => openTermCard(b.dataset.open)));
  $$("[data-weak]", main).forEach((b) => b.addEventListener("click", () => setTermWeak(b.dataset.weak, true)));
  $("[data-save]", main).addEventListener("click", () => {
    const cur = draft();
    const terms = cur.picked.map((id) => ({ id, score: cur.checks?.[id]?.length ?? 0 }));
    // A weak answer (2 or fewer of 4) counts as a miss on that term.
    terms.filter((r) => r.score <= 2).forEach((r) => recordMiss(r.id));
    addExamResult({ date: new Date().toISOString(), terms });
    save(undefined, { quiet: false });
  });
}

function finish(d, timedOut) {
  save({ ...d, phase: "review", timedOut, elapsed: Math.min(LIMIT_MS, Date.now() - d.startedAt), checks: {} }, { quiet: false });
}

export default {
  title: "Exam mode",
  render(main) { mainEl = main; paint(); },
  update(main, change) {
    if (change.quiet) return;
    // Don't redraw mid-writing for unrelated changes (would reset the cursor).
    if (draft()?.phase === "write" && change.type !== "draft" && change.type !== "import") return;
    paint();
  },
};
