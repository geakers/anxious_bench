// #/dive — seven open prompts, 25 seconds each. Any correct answer scores,
// but rarer correct answers score more, and points are shown as depth.
// Rounds repeat as often as you like; a prompt doesn't come back until the
// whole bank has been seen (or the part of it inside your Focus units).
// A round in progress is saved, so a reload resumes it on the same clock.
import { getCourse } from "../data.js";
import { getDraft, setDraft, getFilter } from "../store.js";
import { html, raw, esc, setHTML, $, $$, plural } from "../util.js";
import {
  TIERS, MISS_SYM, PROMPTS_PER_DIVE, SECONDS_PER_PROMPT, MAX_TRIES, M_PER_PT, MAX_DEPTH,
  ZONES, zoneFor, makeMatcher,
} from "../dive-match.js";

const READY_STEP_MS = 700;   // 3 · 2 · 1 before the clock starts
const DESCEND_MS = 1100;
const URGENT_S = 7;

let mainEl = null;
let gen = 0;          // bumps on every render; stale timers check it and stop
let tick = null;
let check = null;     // matcher for the live prompt
let shownDepth = 0;   // what the counters currently display

// ---------- state

const empty = () => ({ bag: [], history: [], best: 0, round: null });
const draft = () => ({ ...empty(), ...(getDraft("dive") ?? {}) });
const save = (d) => setDraft("dive", d);
const promptById = (id) => getCourse().dive.find((p) => p.id === id);
const pointsOf = (round) => round.results.reduce((s, x) => s + x.pts, 0);
const depthOf = (round) => pointsOf(round) * M_PER_PT;
const fmtM = (m) => `${Math.round(m).toLocaleString("en-US")} m`;
const alive = (g) => g === gen && location.hash.startsWith("#/dive");
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Prompts inside the Focus units (all prompts if no unit focus or too few). */
function pool() {
  const all = getCourse().dive;
  const units = getFilter().units;
  if (!units.length) return { ids: all.map((p) => p.id), focused: false, short: false };
  const ids = all.filter((p) => p.units.some((u) => units.includes(u))).map((p) => p.id);
  if (ids.length < PROMPTS_PER_DIVE) return { ids: all.map((p) => p.id), focused: false, short: true };
  return { ids, focused: true, short: false };
}

/** Take seven from the bag (unseen prompts first), refilling it when it runs dry. */
function draw(d) {
  const { ids } = pool();
  const inPool = new Set(ids);
  let bag = d.bag.filter((id) => promptById(id));
  const picked = [];
  const takeFromBag = () => {
    for (const id of [...bag]) {
      if (picked.length === PROMPTS_PER_DIVE) break;
      if (inPool.has(id) && !picked.includes(id)) { picked.push(id); bag.splice(bag.indexOf(id), 1); }
    }
  };
  takeFromBag();
  if (picked.length < PROMPTS_PER_DIVE) {
    bag = [...bag.filter((id) => !inPool.has(id)), ...shuffle(ids.filter((id) => !picked.includes(id)))];
    takeFromBag();
  }
  return { picked, bag };
}

// ---------- the sea

const STOPS = [
  [0, [33, 131, 184]], [900, [22, 98, 151]], [2200, [14, 66, 114]],
  [4000, [8, 40, 76]], [5600, [4, 21, 43]], [7000, [2, 8, 18]],
];
function seaColor(m) {
  m = Math.max(0, Math.min(MAX_DEPTH, m));
  let i = 0;
  while (i < STOPS.length - 2 && m > STOPS[i + 1][0]) i++;
  const [m0, c0] = STOPS[i], [m1, c1] = STOPS[i + 1];
  const t = (m - m0) / (m1 - m0);
  return `rgb(${c0.map((v, k) => Math.round(v + (c1[k] - v) * t)).join(" ")})`;
}

/** Move the whole stage to a depth: color, light, gauge, counters. */
function setDepth(m, { animate = false } = {}) {
  const stage = $(".dive-stage", mainEl);
  if (!stage) return;
  stage.style.setProperty("--sea", seaColor(m));
  stage.style.setProperty("--light", String(Math.max(0, 1 - m / 2600).toFixed(3)));
  const marker = $("[data-gauge-marker]", stage);
  if (marker) marker.style.top = `${(Math.min(m, MAX_DEPTH) / MAX_DEPTH) * 100}%`;
  const z = zoneFor(m);
  $$("[data-zone]", stage).forEach((el) => { el.textContent = z.name; });
  $$("[data-gauge-zone]", stage).forEach((el) => el.classList.toggle("is-here", el.dataset.gaugeZone === z.id));

  const from = shownDepth;
  shownDepth = m;
  const paintNums = (v) => {
    $$("[data-depth]", stage).forEach((el) => { el.textContent = fmtM(v); });
    $$("[data-pts]", stage).forEach((el) => { el.textContent = String(Math.round(v / M_PER_PT)); });
  };
  if (!animate || from === m || matchMedia("(prefers-reduced-motion: reduce)").matches) { paintNums(m); return; }
  const g = gen, t0 = performance.now(), dur = 1100;
  const step = (now) => {
    if (g !== gen) return;
    const k = Math.min(1, (now - t0) / dur);
    paintNums(from + (m - from) * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const gaugeHTML = () => html`
  <div class="dive-gauge" aria-hidden="true">
    <div class="dive-gauge-rail"><span class="dive-gauge-marker" data-gauge-marker></span></div>
    ${ZONES.map((z) => html`<span class="dive-gauge-zone" data-gauge-zone="${z.id}" style="top:${(z.from / MAX_DEPTH) * 100}%">${z.name.replace(/ zone$/, "")}</span>`)}
    <span class="dive-gauge-floor">${fmtM(MAX_DEPTH)}</span>
  </div>`;

const promptHTML = (text) => raw(esc(text).replace(/\*([^*]+)\*/g, "<strong>$1</strong>"));
const topBarHTML = (i) => html`
  <div class="dive-top">
    <span class="dive-count">${String(i + 1).padStart(2, "0")} / ${String(PROMPTS_PER_DIVE).padStart(2, "0")}</span>
    <span class="dive-zone" data-zone></span>
    <span class="dive-score"><span data-pts>0</span> pts · <span data-depth>0 m</span></span>
  </div>`;

// ---------- screens

function paint() {
  clearInterval(tick);
  const d = draft();
  const r = d.round;
  if (!r) return paintStart(d);
  if (r.phase === "done") return paintResults(d);
  if (r.phase === "reveal") return paintReveal(d, false);
  if (r.phase === "live") {
    if (Date.now() >= r.deadline) return finish(d, { how: "timeout", text: "" });
    return paintLive(d, false);
  }
  return beginPrompt(d); // "ready" or "descend"
}

function inner(content) {
  setHTML($(".dive-inner", mainEl), content);
}

function paintStart(d) {
  const p = pool();
  const units = getFilter().units;
  const last = d.history.at(-1);
  const left = d.bag.filter((id) => p.ids.includes(id)).length || p.ids.length;
  setDepth(0);
  inner(html`
    <div class="dive-start">
      <p class="dive-eyebrow">hist 211 · the dive</p>
      <h1 class="dive-title">How deep can you go?</h1>
      <p class="dive-lede">Seven prompts from the course. ${SECONDS_PER_PROMPT} seconds each. Any right answer counts, but
        <em>obvious ones float</em> and <em>rare ones sink you deeper</em>.</p>
      <button class="dive-go" type="button" data-start>dive ↓</button>
      <p class="dive-meta">
        ${p.focused ? `drawing from your focus: unit${units.length > 1 ? "s" : ""} ${units.join(", ")}` : p.short ? "your focus has too few prompts, so this draws from every unit" : "drawing from every unit"}
        · ${plural(left, "prompt")} left before any repeat
      </p>
      <dl class="dive-tiers">
        ${TIERS.slice(1).map((t) => html`<div class="dive-tier t${t.n}">
          <dt><span class="dive-sym" aria-hidden="true">${t.sym}</span> ${t.name}</dt>
          <dd><strong>${t.pts}</strong> pts · ${fmtM(t.pts * M_PER_PT)}</dd>
          <dd class="dive-tier-blurb">${t.blurb}</dd>
        </div>`)}
      </dl>
      <ul class="dive-rules">
        <li>type the answer: no options, no hints</li>
        <li>wrong answers cost only time; ${MAX_TRIES} tries per prompt</li>
        <li>small typos, accents and capitals don't matter</li>
        <li>you see every answer, rare ones included, at the end</li>
      </ul>
      ${d.history.length ? html`<p class="dive-stats">
        ${plural(d.history.length, "dive")} · best ${fmtM(d.best)}${last ? html` · last ${fmtM(last.depth)} <span class="dive-syms">${last.tiers.map((n) => (n ? TIERS[n].sym : MISS_SYM)).join("")}</span>` : ""}
      </p>` : ""}
    </div>`);
  $("[data-start]", mainEl).focus({ preventScroll: true });
}

function startRound() {
  const d = draft();
  const { picked, bag } = draw(d);
  d.bag = bag;
  d.round = { ids: picked, i: 0, results: [], phase: "descend", started: new Date().toISOString() };
  save(d);
  const g = gen;
  setDepth(0);
  inner(html`<div class="dive-descend" role="status"><span>descending…</span></div>`);
  setTimeout(() => { if (alive(g)) beginPrompt(draft()); }, DESCEND_MS);
}

/** Show the prompt with a 3-2-1 beat; the clock starts after it. */
function beginPrompt(d) {
  const r = d.round;
  r.phase = "ready";
  r.tries = [];
  save(d);
  paintLive(d, true);
  const g = gen;
  let n = 3;
  const ready = $("[data-ready]", mainEl);
  const stepReady = () => {
    if (!alive(g)) return;
    if (n === 0) {
      const dd = draft();
      dd.round.phase = "live";
      dd.round.deadline = Date.now() + SECONDS_PER_PROMPT * 1000;
      save(dd);
      goLive(dd);
      return;
    }
    if (ready) ready.textContent = String(n);
    n--;
    setTimeout(stepReady, READY_STEP_MS);
  };
  stepReady();
}

function paintLive(d, readying) {
  const r = d.round;
  const p = promptById(r.ids[r.i]);
  check = makeMatcher(p, getCourse());
  const used = r.tries?.length ?? 0;
  inner(html`
    ${topBarHTML(r.i)}
    <div class="dive-live${readying ? " is-ready" : ""}">
      <h1 class="dive-prompt" id="dive-prompt">${promptHTML(p.text)}</h1>
      <div class="dive-clock" data-clock>
        <span class="dive-ready" data-ready aria-live="polite">${readying ? "get ready" : ""}</span>
        <span class="dive-secs" data-secs>${SECONDS_PER_PROMPT}</span>
        <div class="dive-bar"><span data-bar></span></div>
      </div>
      <form class="dive-form" data-form autocomplete="off">
        <input class="dive-input" data-input type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"
          enterkeyhint="go" aria-labelledby="dive-prompt" placeholder="type your answer" ${readying ? "disabled" : ""}>
        <button class="dive-enter" type="submit" ${readying ? "disabled" : ""}>enter ↵</button>
      </form>
      <div class="dive-under">
        <span class="dive-tries" data-tries title="tries left" aria-label="${MAX_TRIES - used} of ${MAX_TRIES} tries left">${[...Array(MAX_TRIES)].map((_, k) => html`<i class="${k < used ? "is-used" : ""}"></i>`)}</span>
        <p class="dive-feedback" data-feedback role="status" aria-live="polite">${r.tries?.length ? r.tries.at(-1).reason : ""}</p>
        <button class="dive-skip" type="button" data-skip ${readying ? "disabled" : ""}>skip</button>
      </div>
    </div>`);
  setDepth(depthOf(r));
  if (!readying) goLive(d);
}

function goLive(d) {
  const live = $(".dive-live", mainEl);
  if (!live) return;
  live.classList.remove("is-ready");
  $$("[data-input], .dive-enter, [data-skip]", live).forEach((el) => { el.disabled = false; });
  $("[data-ready]", live).textContent = "";
  const input = $("[data-input]", live);
  input.focus({ preventScroll: true });
  const g = gen;
  const deadline = d.round.deadline;
  const secs = $("[data-secs]", live), bar = $("[data-bar]", live), clock = $("[data-clock]", live);
  const paintClock = () => {
    const left = Math.max(0, deadline - Date.now());
    secs.textContent = String(Math.ceil(left / 1000));
    bar.style.transform = `scaleX(${left / (SECONDS_PER_PROMPT * 1000)})`;
    clock.classList.toggle("is-urgent", left <= URGENT_S * 1000);
    return left;
  };
  paintClock();
  clearInterval(tick);
  tick = setInterval(() => {
    if (!alive(g)) { clearInterval(tick); return; }
    if (paintClock() <= 0) {
      clearInterval(tick);
      timeUp();
    }
  }, 100);
}

function submit(text) {
  const d = draft();
  const r = d.round;
  if (r?.phase !== "live") return;
  if (Date.now() >= r.deadline) return timeUp();
  const res = check(text);
  if (res.status === "empty") return;
  if (res.status === "accept") return finish(d, { how: "ok", text, answer: res.answer });
  r.tries = [...(r.tries ?? []), { text, reason: res.reason }];
  save(d);
  if (r.tries.length >= MAX_TRIES) return finish(d, { how: "out", text });
  const live = $(".dive-live", mainEl);
  $("[data-feedback]", live).textContent = res.reason;
  $$("[data-tries] i", live).forEach((el, k) => el.classList.toggle("is-used", k < r.tries.length));
  $("[data-tries]", live).setAttribute("aria-label", `${MAX_TRIES - r.tries.length} of ${MAX_TRIES} tries left`);
  const input = $("[data-input]", live);
  input.classList.remove("is-shake");
  void input.offsetWidth;
  input.classList.add("is-shake");
  input.select();
}

/** The clock ran out: whatever is still typed counts as a last try. */
function timeUp() {
  const d = draft();
  if (d.round?.phase !== "live") return;
  const text = $("[data-input]", mainEl)?.value ?? "";
  const res = text.trim() && check ? check(text) : null;
  if (res?.status === "accept") return finish(d, { how: "ok", text, answer: res.answer });
  finish(d, { how: "timeout", text });
}

function finish(d, { how, text, answer = null }) {
  clearInterval(tick);
  const r = d.round;
  const tier = answer ? answer.tier : 0;
  r.results.push({
    pid: r.ids[r.i], how, text: text ?? "",
    key: answer?.key ?? null, name: answer?.name ?? null,
    tier, pts: tier ? TIERS[tier].pts : 0,
  });
  r.phase = "reveal";
  delete r.deadline;
  save(d);
  paintReveal(d, true);
}

function paintReveal(d, fresh) {
  const r = d.round;
  const res = r.results.at(-1);
  const before = depthOf(r) - res.pts * M_PER_PT;
  const t = TIERS[res.tier];
  const lastOne = r.i === PROMPTS_PER_DIVE - 1;
  const MISS = { timeout: "time's up", skip: "skipped", out: "out of tries" };
  inner(html`
    ${topBarHTML(r.i)}
    <div class="dive-reveal ${t ? `t${t.n}` : "is-miss"}" role="status">
      <h1 class="dive-prompt is-small">${promptHTML(promptById(res.pid).text)}</h1>
      ${t ? html`
        <p class="dive-answer">${res.name}</p>
        <p class="dive-tier-big"><span class="dive-sym" aria-hidden="true">${t.sym}</span> ${t.name}</p>
        <p class="dive-gain">+${t.pts} pts · +${fmtM(t.pts * M_PER_PT)}</p>
        <p class="dive-tier-blurb">${t.blurb}</p>`
      : html`
        <p class="dive-tier-big">${MISS[res.how]}</p>
        <p class="dive-gain">+0 m${res.text.trim() ? html` · “${res.text.trim()}” wasn't on the sheet` : ""}</p>
        <p class="dive-tier-blurb">you'll see what would have worked at the end</p>`}
      <button class="dive-go" type="button" data-next>${lastOne ? "surface ↑ see results" : "keep diving ↓"}</button>
    </div>`);
  // Start from the old depth, then sink to the new one.
  if (fresh) {
    setDepth(before);
    requestAnimationFrame(() => setDepth(depthOf(r), { animate: true }));
  } else setDepth(depthOf(r));
  $("[data-next]", mainEl).focus({ preventScroll: true });
}

function next() {
  const d = draft();
  const r = d.round;
  if (r?.phase !== "reveal") return;
  if (r.i < PROMPTS_PER_DIVE - 1) {
    r.i++;
    return beginPrompt(d);
  }
  r.phase = "done";
  const depth = depthOf(r);
  d.history = [...d.history, { date: new Date().toISOString(), pts: pointsOf(r), depth, tiers: r.results.map((x) => x.tier), ids: r.ids }].slice(-60);
  r.newBest = depth > (d.best ?? 0);
  d.best = Math.max(d.best ?? 0, depth);
  r.number = d.history.length;
  save(d);
  paintResults(d);
}

function shareText(r) {
  const depth = depthOf(r);
  return [
    `Anxious Bench · dive #${r.number}`,
    r.results.map((x) => (x.tier ? TIERS[x.tier].sym : MISS_SYM)).join(""),
    `${fmtM(depth)} · ${zoneFor(depth).name}`,
  ].join("\n");
}

function answerName(a) {
  return a.term
    ? html`<button type="button" class="dive-term" data-term="${a.term}">${a.name}</button>`
    : html`<span>${a.name}</span>`;
}

function paintResults(d) {
  const r = d.round;
  const depth = depthOf(r);
  const z = zoneFor(depth);
  const MISS = { timeout: "timed out", skip: "skipped", out: "out of tries" };
  inner(html`
    <div class="dive-results">
      <p class="dive-eyebrow">dive #${r.number ?? d.history.length} · surfaced</p>
      <h1 class="dive-title">You reached ${z.id === "trench" ? "the trench" : `the ${z.name}`}</h1>
      <p class="dive-final"><span data-depth>${fmtM(depth)}</span> · ${pointsOf(r)} pts${r.newBest ? html` · <strong>new best</strong>` : ""}</p>
      <p class="dive-syms is-big" aria-label="tiers per prompt">${r.results.map((x) => (x.tier ? TIERS[x.tier].sym : MISS_SYM)).join("")}</p>
      <div class="dive-actions">
        <button class="dive-go" type="button" data-again>dive again ↓</button>
        <button class="dive-ghost" type="button" data-share>copy result</button>
        <span class="dive-copied" data-copied role="status" aria-live="polite"></span>
      </div>
      <ol class="dive-sheet">
        ${r.results.map((res) => {
          const p = promptById(res.pid);
          if (!p) return "";
          const t = TIERS[res.tier];
          const byTier = [6, 5, 4, 3, 2, 1].map((n) => [n, p.answers.filter((a) => a.tier === n)]).filter(([, list]) => list.length);
          const rare = p.answers.filter((a) => a.tier >= 5 && a.key !== res.key);
          return html`<li class="dive-row ${t ? `t${t.n}` : "is-miss"}">
            <div class="dive-row-head">
              <span class="dive-sym" aria-hidden="true">${t ? t.sym : MISS_SYM}</span>
              <span class="dive-row-q">${promptHTML(p.text)}</span>
              <span class="dive-row-pts">${t ? `+${t.pts}` : "0"}</span>
            </div>
            <p class="dive-row-you">${t ? html`you said <strong>${res.name}</strong> · ${t.name}` : html`${MISS[res.how]}${res.text.trim() ? html` (“${res.text.trim()}”)` : ""}`}</p>
            ${rare.length ? html`<p class="dive-row-rare"><span class="dive-row-label">down deep:</span> ${rare.map((a, k) => html`${k ? ", " : ""}${answerName(a)}`)}</p>` : ""}
            <details class="dive-all">
              <summary>every answer (${p.answers.length})</summary>
              <dl>${byTier.map(([n, list]) => html`<div class="dive-all-tier t${n}"><dt><span aria-hidden="true">${TIERS[n].sym}</span> ${TIERS[n].name} · ${TIERS[n].pts}</dt>
                <dd>${list.map((a, k) => html`${k ? ", " : ""}${a.key === res.key ? html`<mark>${answerName(a)}</mark>` : answerName(a)}`)}</dd></div>`)}</dl>
            </details>
          </li>`;
        })}
      </ol>
      <p class="dive-meta">${plural(d.history.length, "dive")} · best ${fmtM(d.best)} · blue names open the term card</p>
    </div>`);
  setDepth(depth);
  $("[data-again]", mainEl).focus({ preventScroll: true });
}

async function copyShare() {
  const text = shareText(draft().round);
  const out = $("[data-copied]", mainEl);
  try {
    await navigator.clipboard.writeText(text);
    out.textContent = "copied, spoiler-free";
  } catch {
    out.textContent = text; // clipboard blocked: show it so it can be copied by hand
  }
}

// ---------- wiring

function wire(main) {
  main.addEventListener("click", (e) => {
    if (!location.hash.startsWith("#/dive")) return;
    if (e.target.closest("[data-start], [data-again]")) startRound();
    else if (e.target.closest("[data-skip]")) { const d = draft(); if (d.round?.phase === "live") finish(d, { how: "skip", text: "" }); }
    else if (e.target.closest("[data-next]")) next();
    else if (e.target.closest("[data-share]")) copyShare();
    else {
      const term = e.target.closest("[data-term]");
      if (term) dispatchEvent(new CustomEvent("open-term", { detail: term.dataset.term }));
    }
  });
  main.addEventListener("submit", (e) => {
    if (!e.target.matches("[data-form]")) return;
    e.preventDefault();
    submit($("[data-input]", e.target).value);
  });
  main.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && e.target.matches("[data-input]")) {
      e.preventDefault();
      const d = draft();
      if (d.round?.phase === "live") finish(d, { how: "skip", text: "" });
    }
  });
}

const wired = new WeakSet();

export default {
  title: "Dive",
  render(main) {
    mainEl = main;
    gen++;
    clearInterval(tick);
    if (!wired.has(main)) { wire(main); wired.add(main); }
    shownDepth = 0;
    setHTML(main, html`<section class="dive-stage" aria-label="The dive">
      <div class="dive-light" aria-hidden="true"></div>
      ${gaugeHTML()}
      <div class="dive-inner"></div>
    </section>`);
    paint();
  },
  update(main, change) {
    if (change.type === "import") this.render(main);
  },
};
