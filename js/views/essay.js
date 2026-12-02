// #/essay — essay builder: prompt → 3 episodes (≥1 Canadian) → thesis formula
// → points, with an optional 60-minute timer. Drafts save as you type.
import { getCourse } from "../data.js";
import { getDraft, setDraft } from "../store.js";
import { openTermCard } from "../card.js";
import { html, setHTML, $, $$, download, today, COUNTRY_LABEL } from "../util.js";

const ANXIETIES = ["authority", "purity", "end times", "national identity"];
const EPISODE_TYPES = new Set(["event", "group", "person", "document", "court-case"]);
const LIMIT_MS = 60 * 60 * 1000;
const ui = { theme: "", q: "", tick: null };
let mainEl = null;

const store = () => getDraft("essays") ?? { list: [], current: null };
const saveStore = (st, quiet = true) => setDraft("essays", st, { quiet });
const current = () => { const st = store(); return st.list.find((d) => d.id === st.current) ?? null; };
const isCanadian = (t) => t.country === "Canada" || t.country === "Both";

function updateCurrent(patch, quiet = true) {
  const st = store();
  st.list = st.list.map((d) => (d.id === st.current ? { ...d, ...patch, updated: new Date().toISOString() } : d));
  saveStore(st, quiet);
}

function newDraft() {
  const st = store();
  const d = { id: `e${Date.now().toString(36)}`, prompt: getCourse().essay_prompts[0], episodes: [], anxiety: "authority", anxietyOther: "",
    divide: "", effect: "", points: {}, created: new Date().toISOString(), finished: false };
  saveStore({ list: [...st.list, d], current: d.id }, false);
}

function thesis(d) {
  const T = (id) => getCourse().termById.get(id)?.term ?? "[episode]";
  const [a, b, c] = [0, 1, 2].map((i) => (d.episodes[i] ? T(d.episodes[i]) : `[Episode ${"ABC"[i]}]`));
  const anx = d.anxiety === "other" ? (d.anxietyOther.trim() || "[shared anxiety]") : d.anxiety;
  return `${a}, ${b} and ${c} all reflect anxiety about ${anx}, but they split over ${d.divide.trim() || "[the dividing issue]"}. They mattered because ${d.effect.trim() || "[the lasting effect on North American religion]"}.`;
}

function missing(d) {
  const out = [];
  if (!d.prompt.trim()) out.push("a prompt");
  if (d.episodes.length < 3) out.push(`${3 - d.episodes.length} more episode${d.episodes.length === 2 ? "" : "s"}`);
  if (!d.episodes.some((id) => isCanadian(getCourse().termById.get(id)))) out.push("at least one Canadian episode");
  if (d.anxiety === "other" && !d.anxietyOther.trim()) out.push("the shared anxiety");
  if (!d.divide.trim()) out.push("what divided them");
  if (!d.effect.trim()) out.push("why they mattered");
  return out;
}

function outlineMarkdown(d) {
  const T = (id) => getCourse().termById.get(id);
  const lines = [`# Essay outline`, "", `**Prompt:** ${d.prompt}`, "", `**Thesis:** ${thesis(d)}`, ""];
  d.episodes.forEach((id, i) => {
    const t = T(id);
    lines.push(`## ${i + 1}. ${t.term} (${COUNTRY_LABEL[t.country]}, ${t.when})`, "", (d.points[id] ?? "").trim() || "_No notes yet._", "");
  });
  return lines.join("\n");
}

function paint() {
  const main = mainEl;
  if (!main) return;
  clearInterval(ui.tick);
  const st = store();
  const d = current();
  const { termById, themes, us_canada_contrasts, essay_prompts, thesis_formula } = getCourse();

  if (!d) {
    setHTML(main, html`
      <div class="view-head"><h1>Essay builder</h1></div>
      <p class="lede">Part 1 of the final: two essays, each with a clear thesis and 3+ substantial points, and <strong>every essay needs Canadian content</strong>. Build one here: pick a prompt, choose three episodes, and fill in the thesis formula.</p>
      <p class="formula muted"><em>${thesis_formula}</em></p>
      <button type="button" class="btn btn-primary" data-new>Start a new essay</button>
      ${st.list.length ? html`<section class="panel draft-list"><h2>Your drafts</h2><ul>
        ${[...st.list].reverse().map((x) => html`<li>
          <button type="button" class="link-btn" data-open-draft="${x.id}">${x.episodes.map((id) => termById.get(id)?.term).filter(Boolean).join(" · ") || "Untitled draft"}</button>
          <span class="muted small">${x.finished ? "finished" : "in progress"} · ${new Date(x.updated ?? x.created).toLocaleDateString()}</span>
          <button type="button" class="link-btn muted" data-delete-draft="${x.id}" aria-label="Delete draft">Delete</button>
        </li>`)}</ul></section>` : ""}`);
    $("[data-new]", main).addEventListener("click", newDraft);
    $$("[data-open-draft]", main).forEach((b) => b.addEventListener("click", () => saveStore({ ...store(), current: b.dataset.openDraft }, false)));
    $$("[data-delete-draft]", main).forEach((b) => b.addEventListener("click", () => {
      const s2 = store();
      saveStore({ list: s2.list.filter((x) => x.id !== b.dataset.deleteDraft), current: null }, false);
    }));
    return;
  }

  const chosen = d.episodes.map((id) => termById.get(id));
  const hasCanada = chosen.some(isCanadian);
  const q = ui.q.trim().toLowerCase();
  const candidates = getCourse().terms
    .filter((t) => EPISODE_TYPES.has(t.type) && !d.episodes.includes(t.id))
    .filter((t) => !ui.theme || t.themes.includes(ui.theme))
    .filter((t) => !q || `${t.term} ${t.when}`.toLowerCase().includes(q))
    .slice(0, 40);
  const todo = missing(d);
  const timerOn = !!d.timerStart;

  setHTML(main, html`
    <div class="exam-bar">
      <h1 class="exam-title">Essay builder</h1>
      ${timerOn ? html`<span class="exam-timer" id="essay-timer">${fmtLeft(d.timerStart)}</span>
        <button type="button" class="btn btn-ghost" data-timer-stop>Stop timer</button>`
        : html`<button type="button" class="btn btn-ghost" data-timer-start>Start 60:00 timer</button>`}
      <button type="button" class="btn btn-ghost" data-close-draft>All drafts</button>
    </div>

    <section class="essay-step">
      <h2><span class="step-num">1</span> Prompt</h2>
      <select class="essay-select" data-prompt-pick aria-label="Choose a prompt">
        ${essay_prompts.map((p) => html`<option value="${p}" ${p === d.prompt ? "selected" : ""}>${p.slice(0, 90)}…</option>`)}
        <option value="__own" ${essay_prompts.includes(d.prompt) ? "" : "selected"}>Write my own prompt…</option>
      </select>
      <textarea rows="3" class="essay-text" data-field="prompt" aria-label="Prompt">${d.prompt}</textarea>
    </section>

    <section class="essay-step">
      <h2><span class="step-num">2</span> Three episodes</h2>
      <ol class="episode-slots">
        ${[0, 1, 2].map((i) => {
          const t = chosen[i];
          return t ? html`<li class="episode is-filled">
              <button type="button" class="link-btn episode-name" data-open="${t.id}">${t.term}</button>
              <span class="muted small">${t.when} · ${COUNTRY_LABEL[t.country]}</span>
              ${isCanadian(t) ? html`<span class="mini mini-ca">Canada</span>` : ""}
              <button type="button" class="icon-btn" data-remove-ep="${t.id}" aria-label="Remove ${t.term}">✕</button>
            </li>`
            : html`<li class="episode"><span class="muted">Episode ${"ABC"[i]}: choose below</span></li>`;
        })}
      </ol>
      <p class="canada-check ${hasCanada ? "is-ok" : "is-missing"}" role="status">${hasCanada
        ? html`✓ Includes Canadian content (${chosen.filter(isCanadian).map((t) => t.term).join(", ")})`
        : "Every essay needs Canadian content: include at least one Canadian episode."}</p>
      ${d.episodes.length < 3 ? html`
        <div class="episode-picker">
          <div class="chips" role="group" aria-label="Filter by theme">
            <button type="button" class="chip" aria-pressed="${!ui.theme}" data-theme="">All themes</button>
            ${themes.map((th) => html`<button type="button" class="chip" aria-pressed="${ui.theme === th.id}" data-theme="${th.id}">${th.title.split(":")[0]}</button>`)}
          </div>
          <label class="search"><span class="visually-hidden">Search episodes</span>
            <input type="search" data-ep-search placeholder="Search episodes…" value="${ui.q}"></label>
          <ul class="episode-list">
            ${candidates.map((t) => html`<li><button type="button" class="episode-add" data-add-ep="${t.id}">
              <span>${t.term}</span><span class="muted small">Unit ${t.unit} · ${t.when}</span>
              ${isCanadian(t) ? html`<span class="mini mini-ca">${t.country === "Canada" ? "Canada" : "US+CA"}</span>` : ""}
            </button></li>`)}
          </ul>
        </div>` : ""}
    </section>

    <section class="essay-step">
      <h2><span class="step-num">3</span> Thesis</h2>
      <div class="thesis-form">
        <label>Shared anxiety
          <select data-field="anxiety">
            ${ANXIETIES.map((a) => html`<option value="${a}" ${d.anxiety === a ? "selected" : ""}>${a}</option>`)}
            <option value="other" ${d.anxiety === "other" ? "selected" : ""}>something else…</option>
          </select></label>
        ${d.anxiety === "other" ? html`<label>Anxiety about… <input type="text" data-field="anxietyOther" value="${d.anxietyOther}"></label>` : ""}
        <label>…but they split over <input type="text" data-field="divide" value="${d.divide}" placeholder="e.g. who holds religious authority"></label>
        <label>They mattered because <input type="text" data-field="effect" value="${d.effect}" placeholder="the lasting effect on North American religion"></label>
      </div>
      <p class="thesis-preview" id="thesis-preview">${thesis(d)}</p>
    </section>

    <section class="essay-step">
      <h2><span class="step-num">4</span> Points</h2>
      <p class="muted small">For each episode: the ideas and anxieties it shares with the others, what divides it from them, and why it mattered. Use lectures <em>and</em> readings.</p>
      ${chosen.length ? chosen.map((t) => html`<label class="point-field"><strong>${t.term}</strong>
        <span class="muted small">Card says: ${t.why}</span>
        <textarea rows="4" data-point="${t.id}" placeholder="Shared… divided… mattered because…">${d.points[t.id] ?? ""}</textarea></label>`)
        : html`<p class="muted">Choose episodes first.</p>`}
      <details class="contrasts"><summary>Reliable US–Canada contrasts</summary><ul>${us_canada_contrasts.map((c) => html`<li>${c}</li>`)}</ul></details>
    </section>

    <div class="essay-finish">
      ${todo.length ? html`<p class="muted">To finish, add: ${todo.join(", ")}.</p>` : html`<p>Ready.</p>`}
      <button type="button" class="btn btn-primary" data-finish ${todo.length ? "disabled" : ""}>Finish and view outline</button>
      ${d.finished ? html`<button type="button" class="btn" data-copy-outline>Copy outline as Markdown</button>` : ""}
    </div>
    ${d.finished ? html`<section class="panel outline"><h2>Outline</h2>
      <p><strong>Thesis:</strong> ${thesis(d)}</p>
      <ol>${chosen.map((t) => html`<li><strong>${t.term}</strong> <span class="muted">(${COUNTRY_LABEL[t.country]})</span><p>${d.points[t.id] || ""}</p></li>`)}</ol>
    </section>` : ""}
  `);

  // wiring
  $("[data-close-draft]", main).addEventListener("click", () => saveStore({ ...store(), current: null }, false));
  $("[data-timer-start]", main)?.addEventListener("click", () => updateCurrent({ timerStart: Date.now() }, false));
  $("[data-timer-stop]", main)?.addEventListener("click", () => updateCurrent({ timerStart: null }, false));
  $("[data-prompt-pick]", main).addEventListener("change", (e) => {
    if (e.target.value !== "__own") updateCurrent({ prompt: e.target.value }, false);
    else $("[data-field='prompt']", main).focus();
  });
  $$("[data-field]", main).forEach((el) => el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => {
    const loud = el.tagName === "SELECT"; // the "other" option adds a field
    updateCurrent({ [el.dataset.field]: el.value }, !loud);
    const preview = $("#thesis-preview", main);
    if (preview) preview.textContent = thesis(current());
    refreshFinish();
  }));
  function refreshFinish() {
    const m = missing(current());
    const btn = $("[data-finish]", main);
    if (btn) btn.disabled = m.length > 0;
    const p = $(".essay-finish p", main);
    if (p) p.textContent = m.length ? `To finish, add: ${m.join(", ")}.` : "Ready.";
  }
  $$("[data-point]", main).forEach((ta) => ta.addEventListener("input", () => updateCurrent({ points: { ...current().points, [ta.dataset.point]: ta.value } })));
  $$("[data-theme]", main).forEach((b) => b.addEventListener("click", () => { ui.theme = b.dataset.theme; paint(); }));
  $("[data-ep-search]", main)?.addEventListener("input", (e) => {
    ui.q = e.target.value;
    paint();
    const inp = $("[data-ep-search]", main);
    inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
  });
  $$("[data-add-ep]", main).forEach((b) => b.addEventListener("click", () => updateCurrent({ episodes: [...current().episodes, b.dataset.addEp].slice(0, 3) }, false)));
  $$("[data-remove-ep]", main).forEach((b) => b.addEventListener("click", () => updateCurrent({ episodes: current().episodes.filter((x) => x !== b.dataset.removeEp), finished: false }, false)));
  $$("[data-open]", main).forEach((b) => b.addEventListener("click", () => openTermCard(b.dataset.open)));
  $("[data-finish]", main).addEventListener("click", () => {
    // Re-check: fields typed since the last repaint aren't reflected in `todo`.
    if (missing(current()).length) { paint(); return; }
    updateCurrent({ finished: true }, false);
  });
  $("[data-copy-outline]", main)?.addEventListener("click", async (e) => {
    const md = outlineMarkdown(current());
    try { await navigator.clipboard.writeText(md); e.target.textContent = "Copied ✓"; }
    catch { download(`essay-outline-${today()}.md`, md); }
  });
  if (timerOn) {
    const el = $("#essay-timer", main);
    ui.tick = setInterval(() => {
      if (!el.isConnected) { clearInterval(ui.tick); return; }
      el.textContent = fmtLeft(current()?.timerStart);
      el.classList.toggle("is-low", LIMIT_MS - (Date.now() - current()?.timerStart) < 5 * 60 * 1000);
    }, 1000);
  }
}

function fmtLeft(start) {
  const ms = Math.max(0, LIMIT_MS - (Date.now() - start));
  const t = Math.ceil(ms / 1000);
  return ms <= 0 ? "Time's up" : `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export default {
  title: "Essay builder",
  render(main) { mainEl = main; paint(); },
  update(main, change) {
    if (change.quiet) return;
    paint();
  },
};
