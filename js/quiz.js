// Timeline quizzes: "Put these 5 in order" (drag to sort) and "Which came first?"
// Both draw from the events in the current focus. Missed items are offered for
// the weak list, and misses are counted on their term cards.
import { html, setHTML, $, $$ } from "./util.js";
import { isWeakEvent, setWeakEvent, toggleWeakEvent, recordEventMiss, yearLabel, eventById, openEvent } from "./events.js";

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Pick n events with distinct start years (ties can't be ordered). */
export function pickDistinctYears(events, n) {
  const seen = new Set();
  const out = [];
  for (const e of shuffle(events)) {
    if (seen.has(e.year)) continue;
    seen.add(e.year);
    out.push(e);
    if (out.length === n) break;
  }
  return out.length === n ? out : null;
}

/** Indices of a longest strictly increasing subsequence (the items that are "in place"). */
export function lisIndices(values) {
  const n = values.length;
  const len = Array(n).fill(1), prev = Array(n).fill(-1);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < i; j++)
      if (values[j] < values[i] && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prev[i] = j; }
  let best = 0;
  for (let i = 1; i < n; i++) if (len[i] > len[best]) best = i;
  const keep = new Set();
  for (let i = best; i !== -1; i = prev[i]) keep.add(i);
  return keep;
}

function missedPanel(missed, kind) {
  if (!missed.length) return "";
  const allWeak = missed.every(isWeakEvent);
  return html`
    <section class="quiz-missed" aria-label="Missed items">
      <h3 class="sc">${kind === "order" ? "Out of place" : "Missed"}: add to your weak list?</h3>
      <ul>
        ${missed.map((e) => html`<li>
          <button type="button" class="star${isWeakEvent(e) ? " on" : ""}" aria-pressed="${isWeakEvent(e)}" data-star-ev="${e.id}"
            aria-label="${isWeakEvent(e) ? "Remove from" : "Add to"} weak list: ${e.label}">${isWeakEvent(e) ? "★" : "☆"}</button>
          <span class="quiz-year">${yearLabel(e)}</span>
          <button type="button" class="link-btn quiz-open" data-open-ev="${e.id}">${e.label}</button>
        </li>`)}
      </ul>
      ${allWeak ? html`<p class="muted small">All on your weak list.</p>`
        : html`<button type="button" class="btn" data-star-all>★ Add all ${missed.length} to weak list</button>`}
    </section>`;
}

function wireMissed(root, missed) {
  $$("[data-star-ev]", root).forEach((b) => b.addEventListener("click", () => toggleWeakEvent(eventById(b.dataset.starEv))));
  $$("[data-open-ev]", root).forEach((b) => b.addEventListener("click", () => openEvent(eventById(b.dataset.openEv))));
  $("[data-star-all]", root)?.addEventListener("click", () => missed.forEach((e) => setWeakEvent(e, true)));
}

// ======================================================================
// Put these 5 in order

const order = { ids: null, checked: false, keep: null };

export function newOrderSet(events) {
  const picked = pickDistinctYears(events, 5);
  order.ids = picked ? picked.map((e) => e.id) : null;
  order.checked = false;
  order.keep = null;
}

export function renderOrderQuiz(root, events) {
  if (!order.ids || order.ids.some((id) => !eventById(id))) newOrderSet(events);
  if (!order.ids) {
    setHTML(root, html`<div class="empty"><p>Your focus has fewer than 5 events with different years.</p><p><a href="#/focus">Widen your focus</a> to play.</p></div>`);
    return;
  }
  const items = order.ids.map(eventById);
  const keep = order.keep;
  const sorted = [...items].sort((a, b) => a.year - b.year);
  const missed = order.checked ? items.filter((_, i) => !keep.has(i)) : [];
  const right = order.checked ? keep.size : 0;

  setHTML(root, html`
    <div class="quiz">
      <p class="quiz-prompt">${order.checked
        ? html`<strong>${right} of 5</strong> <em>in the right place.</em>`
        : html`Drag these into order, <em>earliest at the top</em>. On a keyboard, use the arrow buttons.`}</p>
      <ol class="order-list${order.checked ? " is-checked" : ""}" id="order-list">
        ${items.map((e, i) => html`
          <li class="order-item${order.checked ? (keep.has(i) ? " is-right" : " is-wrong") : ""}" data-id="${e.id}">
            ${order.checked ? "" : html`<span class="order-handle" aria-hidden="true">⠿</span>`}
            <span class="order-text">
              ${order.checked ? html`<span class="quiz-year">${yearLabel(e)}</span> ` : ""}${e.label}
            </span>
            ${order.checked
              ? html`<span class="order-mark" aria-label="${keep.has(i) ? "in place" : "out of place"}">${keep.has(i) ? "✓" : "✗"}</span>`
              : html`<span class="order-move">
                  <button type="button" class="icon-btn" data-move="-1" aria-label="Move ${e.label} up" ${i === 0 ? "disabled" : ""}>↑</button>
                  <button type="button" class="icon-btn" data-move="1" aria-label="Move ${e.label} down" ${i === items.length - 1 ? "disabled" : ""}>↓</button>
                </span>`}
          </li>`)}
      </ol>
      ${order.checked && right < 5 ? html`
        <div class="quiz-answer">
          <h3 class="sc">Correct order</h3>
          <ol>${sorted.map((e) => html`<li><span class="quiz-year">${yearLabel(e)}</span> ${e.label}</li>`)}</ol>
        </div>` : ""}
      ${missedPanel(missed, "order")}
      <div class="quiz-actions">
        ${order.checked
          ? html`<button type="button" class="btn btn-primary" data-new>New set</button>`
          : html`<button type="button" class="btn btn-primary" data-check>Check order</button>
                 <button type="button" class="btn btn-ghost" data-new>Shuffle a new set</button>`}
      </div>
    </div>`);

  const list = $("#order-list", root);
  const syncIds = () => { order.ids = $$(".order-item", list).map((li) => li.dataset.id); };

  $$("[data-move]", root).forEach((b) => b.addEventListener("click", () => {
    const li = b.closest(".order-item");
    const dir = Number(b.dataset.move);
    const sib = dir < 0 ? li.previousElementSibling : li.nextElementSibling;
    if (!sib) return;
    dir < 0 ? list.insertBefore(li, sib) : list.insertBefore(sib, li);
    syncIds();
    renderOrderQuiz(root, events);
    $(`.order-item[data-id="${li.dataset.id}"] [data-move="${dir}"]`, root)?.focus()
      || $(`.order-item[data-id="${li.dataset.id}"] [data-move="${-dir}"]`, root)?.focus();
  }));

  if (!order.checked) enableDragSort(list, () => { syncIds(); renderOrderQuiz(root, events); });

  $("[data-check]", root)?.addEventListener("click", () => {
    const years = order.ids.map((id) => eventById(id).year);
    order.keep = lisIndices(years);
    order.checked = true;
    order.ids.forEach((id, i) => { if (!order.keep.has(i)) recordEventMiss(eventById(id)); });
    renderOrderQuiz(root, events);
  });
  $$("[data-new]", root).forEach((b) => b.addEventListener("click", () => { newOrderSet(events); renderOrderQuiz(root, events); }));
  wireMissed(root, missed);
}

/** Pointer-based drag sorting (mouse, pen and touch via the handle). */
export function enableDragSort(list, onDrop) {
  let drag = null;
  list.addEventListener("pointerdown", (e) => {
    const li = e.target.closest(".order-item");
    if (!li || e.target.closest("button")) return;
    if (e.pointerType === "touch" && !e.target.closest(".order-handle")) return; // let touch scroll the page
    e.preventDefault();
    li.setPointerCapture(e.pointerId);
    drag = { li, startY: e.clientY, top: li.offsetTop };
    li.classList.add("is-dragging");
  });
  list.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const { li } = drag;
    const prev = li.previousElementSibling, next = li.nextElementSibling;
    if (next && e.clientY > next.getBoundingClientRect().top + next.offsetHeight / 2) list.insertBefore(next, li);
    else if (prev && e.clientY < prev.getBoundingClientRect().top + prev.offsetHeight / 2) list.insertBefore(li, prev);
    // Keep the item under the pointer even after the DOM moved it.
    const newTop = li.offsetTop;
    drag.startY += newTop - drag.top;
    drag.top = newTop;
    li.style.transform = `translateY(${e.clientY - drag.startY}px)`;
  });
  const end = () => {
    if (!drag) return;
    drag.li.classList.remove("is-dragging");
    drag.li.style.transform = "";
    drag = null;
    onDrop();
  };
  list.addEventListener("pointerup", end);
  list.addEventListener("pointercancel", end);
}

// ======================================================================
// Which came first?

const ROUNDS = 10;
const pairs = { round: 0, score: 0, pair: null, answer: null, missed: [], seen: new Set() };

export function resetPairs() {
  Object.assign(pairs, { round: 0, score: 0, pair: null, answer: null, missed: [], seen: new Set() });
}

function nextPair(events) {
  for (let tries = 0; tries < 60; tries++) {
    const a = events[Math.floor(Math.random() * events.length)];
    // Prefer close calls: within 40 years, but never a tie.
    let pool = events.filter((e) => e.year !== a.year && Math.abs(e.year - a.year) <= 40);
    if (!pool.length) pool = events.filter((e) => e.year !== a.year);
    if (!pool.length) return null;
    const b = pool[Math.floor(Math.random() * pool.length)];
    const key = [a.id, b.id].sort().join("|");
    if (pairs.seen.has(key) && tries < 50) continue;
    pairs.seen.add(key);
    return Math.random() < 0.5 ? [a.id, b.id] : [b.id, a.id];
  }
  return null;
}

export function renderPairsQuiz(root, events) {
  const distinct = new Set(events.map((e) => e.year)).size;
  if (distinct < 2) {
    setHTML(root, html`<div class="empty"><p>Your focus needs at least two events from different years.</p><p><a href="#/focus">Widen your focus</a> to play.</p></div>`);
    return;
  }
  if (pairs.round >= ROUNDS) {
    const missedEvents = [...new Map(pairs.missed.flat().map((id) => [id, eventById(id)])).values()].filter(Boolean);
    setHTML(root, html`
      <div class="quiz">
        <p class="quiz-prompt"><strong>${pairs.score} of ${ROUNDS}</strong> <em>correct.</em></p>
        ${pairs.missed.length ? html`<div class="quiz-answer"><h3 class="sc">The ones you missed</h3><ul>
          ${pairs.missed.map(([a, b]) => {
            const [first, second] = [eventById(a), eventById(b)].sort((x, y) => x.year - y.year);
            return html`<li><span class="quiz-year">${yearLabel(first)}</span> ${first.label} <em class="muted">came before</em> <span class="quiz-year">${yearLabel(second)}</span> ${second.label}</li>`;
          })}</ul></div>` : html`<p>A perfect round.</p>`}
        ${missedPanel(missedEvents, "pairs")}
        <div class="quiz-actions"><button type="button" class="btn btn-primary" data-again>Play again</button></div>
      </div>`);
    $("[data-again]", root).addEventListener("click", () => { resetPairs(); renderPairsQuiz(root, events); });
    wireMissed(root, missedEvents);
    return;
  }
  if (!pairs.pair || pairs.pair.some((id) => !eventById(id))) pairs.pair = nextPair(events);
  const [a, b] = pairs.pair.map(eventById);
  const ans = pairs.answer;
  const firstId = a.year < b.year ? a.id : b.id;

  setHTML(root, html`
    <div class="quiz">
      <p class="quiz-prompt">Which came first? <span class="muted">Round ${pairs.round + 1} of ${ROUNDS} · ${pairs.score} right so far</span></p>
      <div class="pair">
        ${[a, b].map((e) => {
          const state = !ans ? "" : e.id === firstId ? " is-right" : e.id === ans.chosen ? " is-wrong" : "";
          return html`<button type="button" class="pair-choice${state}" data-choose="${e.id}" ${ans ? "disabled" : ""}>
            <span class="pair-label">${e.label}</span>
            ${ans ? html`<span class="quiz-year">${yearLabel(e)}</span>` : ""}
          </button>`;
        })}
      </div>
      ${ans ? html`<p class="pair-feedback">${ans.correct ? html`<strong>Right.</strong>` : html`<strong>Not quite.</strong>`}
        <em>${a.year < b.year ? a.label : b.label}</em> came ${Math.abs(a.year - b.year)} ${Math.abs(a.year - b.year) === 1 ? "year" : "years"} earlier.</p>` : ""}
      <div class="quiz-actions">
        ${ans ? html`<button type="button" class="btn btn-primary" data-next>${pairs.round + 1 >= ROUNDS ? "See results" : "Next pair"}</button>` : ""}
        <button type="button" class="btn btn-ghost" data-restart>Restart</button>
      </div>
    </div>`);

  $$("[data-choose]", root).forEach((btn) => btn.addEventListener("click", () => {
    const correct = btn.dataset.choose === firstId;
    pairs.answer = { chosen: btn.dataset.choose, correct };
    if (correct) pairs.score++;
    else { pairs.missed.push([a.id, b.id]); recordEventMiss(a); recordEventMiss(b); }
    renderPairsQuiz(root, events);
    $("[data-next]", root)?.focus();
  }));
  $("[data-next]", root)?.addEventListener("click", () => {
    pairs.round++;
    pairs.pair = null;
    pairs.answer = null;
    renderPairsQuiz(root, events);
    $("[data-choose]", root)?.focus();
  });
  $("[data-restart]", root).addEventListener("click", () => { resetPairs(); renderPairsQuiz(root, events); });
}

// ======================================================================
// Name the year: type the year of an event; scored within a tolerance.

const YEAR_ROUNDS = 10;
const TOLERANCES = [0, 2, 5, 10];
const yq = { round: 0, score: 0, id: null, answer: null, missed: [], seen: new Set(), tol: 2 };
const LANE = { US: "United States", Canada: "Canada", Both: "Both / Europe" };

export function resetYearQuiz() {
  Object.assign(yq, { round: 0, score: 0, id: null, answer: null, missed: [], seen: new Set() });
}

/** Distance from a guess to an event's date; anything inside a range counts as 0. */
export function yearDiff(e, guess) {
  if (e.year_end && guess >= e.year && guess <= e.year_end) return 0;
  return Math.min(Math.abs(guess - e.year), e.year_end ? Math.abs(guess - e.year_end) : Infinity);
}

function nextYearEvent(events) {
  const fresh = events.filter((e) => !yq.seen.has(e.id));
  const pool = fresh.length ? fresh : events;
  const e = pool[Math.floor(Math.random() * pool.length)];
  yq.seen.add(e.id);
  return e.id;
}

export function renderYearQuiz(root, events) {
  if (!events.length) {
    setHTML(root, html`<div class="empty"><p>No events in this focus. <a href="#/focus">Widen it</a> to play.</p></div>`);
    return;
  }
  if (yq.round >= YEAR_ROUNDS) {
    const missed = yq.missed.map(eventById).filter(Boolean);
    setHTML(root, html`
      <div class="quiz">
        <p class="quiz-prompt"><strong>${yq.score} of ${YEAR_ROUNDS}</strong> <em>within ${yq.tol ? `±${yq.tol} years` : "the exact year"}.</em></p>
        ${missed.length ? html`<div class="quiz-answer"><h3 class="sc">The dates to learn</h3><ul>
          ${missed.map((e) => html`<li><span class="quiz-year">${yearLabel(e)}</span> ${e.label}</li>`)}</ul></div>` : html`<p>Every date right.</p>`}
        ${missedPanel(missed, "years")}
        <div class="quiz-actions"><button type="button" class="btn btn-primary" data-again>Play again</button></div>
      </div>`);
    $("[data-again]", root).addEventListener("click", () => { resetYearQuiz(); renderYearQuiz(root, events); });
    wireMissed(root, missed);
    return;
  }
  if (!yq.id || !eventById(yq.id)) yq.id = nextYearEvent(events);
  const e = eventById(yq.id);
  const ans = yq.answer;
  const verdict = !ans ? null : ans.diff <= yq.tol ? (ans.diff === 0 ? "exact" : "right") : ans.diff <= yq.tol + 10 ? "close" : "missed";

  setHTML(root, html`
    <div class="quiz">
      <div class="quiz-toolbar">
        <p class="quiz-prompt">Name the year. <span class="muted">Round ${yq.round + 1} of ${YEAR_ROUNDS} · ${yq.score} right so far</span></p>
        <div class="segmented" role="radiogroup" aria-label="How close counts as right">
          ${TOLERANCES.map((t) => html`<button type="button" role="radio" aria-checked="${yq.tol === t}" data-tol="${t}">${t ? `±${t}` : "Exact"}</button>`)}
        </div>
      </div>
      <div class="year-card">
        <p class="year-event">${e.label}</p>
        <p class="muted small">${LANE[e.lane]} · Unit ${e.unit}${e.year_end ? " · a span of years; any year inside it counts" : ""}</p>
        <form class="year-form" data-year-form>
          <label class="visually-hidden" for="year-input">Year</label>
          <input id="year-input" class="year-input" type="number" inputmode="numeric" min="1400" max="2025" placeholder="Year"
            value="${ans ? ans.guess : ""}" ${ans ? "disabled" : ""} required>
          ${ans ? "" : html`<button type="submit" class="btn btn-primary">Check</button>`}
        </form>
        ${ans ? html`<p class="year-feedback is-${verdict}">
          ${verdict === "exact" ? html`<strong>Exactly right.</strong>`
            : verdict === "right" ? html`<strong>Right.</strong> Off by ${ans.diff}; it was <span class="quiz-year">${yearLabel(e)}</span>.`
            : verdict === "close" ? html`<strong>Close.</strong> Off by ${ans.diff}; it was <span class="quiz-year">${yearLabel(e)}</span>.`
            : html`<strong>Not quite.</strong> It was <span class="quiz-year">${yearLabel(e)}</span>, ${ans.diff} ${ans.diff === 1 ? "year" : "years"} from your answer.`}
          <button type="button" class="link-btn" data-open-ev="${e.id}">Open card</button>
        </p>` : ""}
      </div>
      <div class="quiz-actions">
        ${ans ? html`<button type="button" class="btn btn-primary" data-next>${yq.round + 1 >= YEAR_ROUNDS ? "See results" : "Next event"}</button>` : ""}
        <button type="button" class="btn btn-ghost" data-restart>Restart</button>
      </div>
    </div>`);

  const input = $("#year-input", root);
  $("[data-year-form]", root).addEventListener("submit", (ev) => {
    ev.preventDefault();
    const guess = Number(input.value);
    if (!Number.isInteger(guess)) return;
    const diff = yearDiff(e, guess);
    yq.answer = { guess, diff };
    if (diff <= yq.tol) yq.score++;
    else { yq.missed.push(e.id); recordEventMiss(e); }
    renderYearQuiz(root, events);
    $("[data-next]", root)?.focus();
  });
  $$("[data-tol]", root).forEach((b) => b.addEventListener("click", () => { yq.tol = Number(b.dataset.tol); renderYearQuiz(root, events); }));
  $("[data-open-ev]", root)?.addEventListener("click", () => openEvent(e));
  $("[data-next]", root)?.addEventListener("click", () => {
    yq.round++;
    yq.id = null;
    yq.answer = null;
    renderYearQuiz(root, events);
    $("#year-input", root)?.focus();
  });
  $("[data-restart]", root).addEventListener("click", () => { resetYearQuiz(); renderYearQuiz(root, events); });
  if (!ans) input.focus({ preventScroll: true });
}
