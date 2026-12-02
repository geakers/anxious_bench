// End-to-end smoke test: drives headless Chrome over the DevTools protocol.
// No dependencies. Needs Google Chrome and the site served on :8765:
//   python3 -m http.server 8765      (in the repo root, separate terminal)
//   node scripts/e2e.mjs [screenshot-dir]
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OUT = process.argv[2] ?? join(tmpdir(), "hist211-e2e");
mkdirSync(OUT, { recursive: true });
const BASE = "http://localhost:8765/";
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const port = 9333;
const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}/prof-${Date.now()}`, "--no-first-run", "about:blank"], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0;
const pending = new Map();
const errors = [];
const results = [];

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
    } catch {}
    await sleep(200);
  }
  await new Promise((r) => ws.addEventListener("open", r));
  ws.addEventListener("message", (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
    if (msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type))
      errors.push(`console.${msg.params.type}: ` + msg.params.args.map((a) => a.value ?? a.description).join(" "));
    if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") errors.push("log: " + msg.params.entry.text + " " + (msg.params.entry.url ?? ""));
  });
}
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
async function ev(expr) {
  const r = await send("Runtime.evaluate", { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? JSON.stringify(r.result.exceptionDetails));
  return r.result.result.value;
}
function check(name, cond, detail = "") { results.push(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); }
async function go(hash) { await send("Page.navigate", { url: BASE + hash }); await sleep(900); }
async function shot(name) {
  const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64"));
}
const viewport = (w, h, mobile = false) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });

try {
  await connect();
  await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
  await viewport(1280, 900);

  // --- terms list + filter
  await go("#/terms");
  await ev(`localStorage.clear()`); await go("#/terms");
  check("terms list renders 233 rows", (await ev(`return document.querySelectorAll(".term-row").length`)) === 233);
  check("no focus line when nothing is filtered", await ev(`return !document.querySelector(".focus-line")`));
  check("brand shows Anxious Bench + bench icon", await ev(`return document.querySelector(".brand-name").textContent === "Anxious Bench" && !!document.querySelector(".brand svg")`));
  check("brand sits top-left, icon first", await ev(`const b=document.querySelector(".brand"); const r=b.getBoundingClientRect(); return r.left < 200 && r.top < 30 && b.firstElementChild.tagName.toLowerCase()==="svg"`));
  check("no filter bar under the header", await ev(`return !document.querySelector("#filter-bar")`));
  check("focus tab badge hidden when unfiltered", await ev(`return document.querySelector("#focus-count").hidden`));
  await shot("01-terms-desktop");

  await ev(`document.querySelector("[data-star]").click()`); await sleep(500);
  const saved = await ev(`return document.querySelector("#save-status").textContent`);
  check("star shows Saved ✓", saved.includes("Saved"), saved);
  const stored = await ev(`return JSON.parse(localStorage.getItem("hist211.progress.v1"))`);
  const starredId = Object.keys(stored.terms)[0];
  check("star persisted under hist211.progress.v1 with schema", stored.schema === 1 && stored.terms[starredId]?.weak === true, starredId);

  // --- Focus tab
  await go("#/focus");
  check("Focus tab is current + shows controls", await ev(`return document.querySelector('[data-route="focus"]').getAttribute("aria-current")==="page" && !!document.querySelector("#filter-panel")`));
  check("unit chip shows title + progress", (await ev(`return document.querySelector('[data-unit="5"]').textContent.replace(/\\s+/g," ").trim()`)) === "Unit 5 The Second Great Awakening 0/21 confident");
  await shot("02-focus-tab");
  const focusCount = () => ev(`return Number(document.querySelector(".focus-status strong").textContent)`);
  await ev(`const b=document.querySelector('[data-unit="5"]'); b.focus(); b.click()`); await sleep(100);
  check("Unit 5 → 21 in focus", (await focusCount()) === 21);
  check("focus stays on the chip after re-render", await ev(`return document.activeElement?.dataset.unit === "5"`));
  check("tab badge shows 21", await ev(`const b=document.querySelector("#focus-count"); return !b.hidden && b.textContent === "21"`));
  await go("#/terms");
  check("terms list follows focus (21 rows)", (await ev(`return document.querySelectorAll(".term-row").length`)) === 21);
  check("terms page focus line", (await ev(`return document.querySelector(".focus-line").textContent.replace(/\\s+/g," ")`)).includes("21 of 233 terms in focus · Unit 5"));
  await go("#/focus");
  await ev(`document.querySelector('[data-unit="5"]').click(); document.querySelector('[data-country="Canada"]').click()`); await sleep(100);
  const caCount = await focusCount();
  check("Canada filter narrows", caCount > 30 && caCount < 120, `${caCount} terms`);
  await ev(`document.querySelector('[data-country="all"]').click(); const w=document.querySelector('[data-weak]'); w.checked=true; w.dispatchEvent(new Event("change"))`); await sleep(100);
  check("Weak only → just the starred term", (await focusCount()) === 1);
  await go("#/units"); await go("#/terms");
  check("filter persists across routes", (await ev(`return document.querySelectorAll(".term-row").length`)) === 1);
  await ev(`document.querySelector("[data-clear-focus]").click()`); await sleep(100);
  check("Clear (from terms page) resets filter", (await ev(`return document.querySelectorAll(".term-row").length`)) === 233);
  check("badge hides after clear", await ev(`return document.querySelector("#focus-count").hidden`));

  // search
  await ev(`const i=document.querySelector("#term-search"); i.value="riel"; i.dispatchEvent(new Event("input"))`); await sleep(100);
  check("search 'riel' finds Riel", (await ev(`return [...document.querySelectorAll(".term-name")].map(e=>e.textContent)`)).includes("Louis Riel"));
  await ev(`const i=document.querySelector("#term-search"); i.value=""; i.dispatchEvent(new Event("input"))`);

  // --- card dialog
  await ev(`document.querySelector('[data-open="anne-hutchinson"]').click()`); await sleep(200);
  check("dialog opens with card", await ev(`return document.querySelector("#card-dialog").open && document.querySelector("#card-dialog-title").textContent === "Anne Hutchinson"`));
  await shot("03-card-dialog");
  await ev(`document.querySelector('#card-dialog [data-open-term="roger-williams"]').click()`); await sleep(150);
  check("related link swaps card + shows Back", await ev(`return document.querySelector("#card-dialog-title").textContent === "Roger Williams" && !!document.querySelector("[data-back]")`));
  await ev(`document.querySelector("#card-dialog [data-weak-term]").click()`); await sleep(400);
  check("weak toggle in dialog updates", await ev(`return document.querySelector("#card-dialog [data-weak-term]").getAttribute("aria-pressed") === "true"`));
  await ev(`document.querySelector("[data-back]").click()`); await sleep(100);
  check("Back returns to Hutchinson", await ev(`return document.querySelector("#card-dialog-title").textContent === "Anne Hutchinson"`));
  await ev(`const t=document.querySelector("#card-dialog textarea"); t.value="trial 1637 not 1650s"; t.dispatchEvent(new Event("input"))`); await sleep(500);
  check("note saved", (await ev(`return JSON.parse(localStorage.getItem("hist211.progress.v1")).terms["anne-hutchinson"].note`)) === "trial 1637 not 1650s");
  await ev(`document.querySelector("[data-close]").click()`); await sleep(100);
  check("dialog closes", await ev(`return !document.querySelector("#card-dialog").open`));
  check("list star reflects dialog toggle", await ev(`return document.querySelector('[data-star="roger-williams"]').getAttribute("aria-pressed") === "true"`));

  // --- card page with notes_differ + unverified
  await go("#/term/john-calvin");
  check("term page renders h1 + differs callout", await ev(`return document.querySelector("h1.card-title")?.textContent === "John Calvin" && !!document.querySelector(".callout-differ")`));
  await go("#/term/john-cotton");
  check("unverified badge + note on Cotton", await ev(`return document.querySelector(".badge-warn")?.textContent.includes("Unverified") && !!document.querySelector(".callout-warn")`));
  await shot("04-term-page");
  await go("#/term/nope");
  check("unknown term shows not-found", await ev(`return document.body.textContent.includes("Term not found")`));

  // --- units
  await go("#/units");
  check("11 unit cards", (await ev(`return document.querySelectorAll(".unit-card").length`)) === 11);
  await ev(`document.querySelector('[data-weak-unit="7"]').click()`); await sleep(400);
  check("unit weak toggle persists", (await ev(`return JSON.parse(localStorage.getItem("hist211.progress.v1")).units["7"].weak`)) === true);
  await shot("05-units");

  // --- backup: export, merge, replace via module API + confirm dialog
  await go("#/backup");
  await shot("06-backup");
  const exported = await ev(`const m = await import("/js/store.js"); return m.exportJSON()`);
  const exp = JSON.parse(exported);
  check("export JSON has schema + terms", exp.schema === 1 && exp.terms["anne-hutchinson"].note.length > 0);
  const mergeRes = await ev(`
    const m = await import("/js/store.js");
    const inc = m.parseBackup(JSON.stringify({ schema: 1, terms: {
      "anne-hutchinson": { weak: false, misses: 3, note: "from phone", updated: "2099-01-01T00:00:00Z" },
      "louis-riel": { weak: true, misses: 1, note: "", updated: "2020-01-01T00:00:00Z" } }, units: {}, events: {} }));
    m.mergeIn(inc);
    const s = m.getState();
    return { ah: s.terms["anne-hutchinson"], riel: s.terms["louis-riel"], rw: s.terms["roger-williams"] };`);
  check("merge: newer wins, misses max, notes kept", mergeRes.ah.weak === false && mergeRes.ah.misses === 3 && mergeRes.ah.note.includes("trial 1637") && mergeRes.ah.note.includes("from phone"));
  check("merge: adds new + keeps local-only", mergeRes.riel?.weak === true && mergeRes.rw?.weak === true);
  let bad = ""; try { await ev(`const m = await import("/js/store.js"); m.parseBackup('{"foo":1}')`); } catch (e) { bad = e.message; }
  check("bad backup rejected with message", bad.includes("doesn't look like"), bad.split("\n")[0]);
  // confirm dialog flow (reset)
  await ev(`document.querySelector("#reset-btn").click()`); await sleep(150);
  check("confirm dialog opens", await ev(`return document.querySelector("#confirm-dialog").open`));
  await shot("07-confirm");
  await ev(`[...document.querySelectorAll("#confirm-dialog button")].find(b=>b.value==="reset").click()`); await sleep(300);
  check("reset clears progress", (await ev(`return Object.keys(JSON.parse(localStorage.getItem("hist211.progress.v1")).terms).length`)) === 0);

  // --- timeline chart
  const course = await (await fetch(BASE + "data/course.json")).json();
  const yearOf = Object.fromEntries(course.events.map((e) => [e.id, e.year]));
  await go("#/timeline"); await sleep(400);
  check("timeline renders + nav current", await ev(`return document.querySelector("h1").textContent==="Timeline" && document.querySelector('[data-route="timeline"]').getAttribute("aria-current")==="page"`));
  check("all 80 events drawn in 3 lanes", (await ev(`return document.querySelectorAll(".tl-ev").length`)) === 80 && (await ev(`return document.querySelectorAll(".tl-lane").length`)) === 3);
  check("11 unit bands + shading", (await ev(`return document.querySelectorAll(".tl-band").length + "/" + document.querySelectorAll(".tl-shade").length`)) === "11/11");
  check("timeline has no focus line when unfiltered", await ev(`return !document.querySelector(".focus-line")`));
  await shot("13-timeline-all");
  await ev(`document.querySelector('[data-era="e3"]').click()`); await sleep(200);
  const sl = await ev(`return document.querySelector(".tl-scroll").scrollLeft`);
  check("era zoom scrolls to 1800–1865", sl > 500, `scrollLeft ${sl}`);
  check("era zoom leaves few dot-only events", (await ev(`return document.querySelectorAll(".tl-ev.is-dot").length`)) < 15, String(await ev(`return document.querySelectorAll(".tl-ev.is-dot").length`)));
  await shot("14-timeline-era3");
  await ev(`document.querySelector(".tl-band[data-unit='5']").dispatchEvent(new MouseEvent("mouseenter"))`); await sleep(100);
  check("hovering a unit band highlights its shading", await ev(`return document.querySelector(".tl-canvas").classList.contains("has-hl") && document.querySelector(".tl-shade[data-unit='5']").classList.contains("is-hl")`));
  await shot("15-timeline-unit-hl");
  await ev(`document.querySelector(".tl-band[data-unit='5']").dispatchEvent(new MouseEvent("mouseleave"))`);
  await ev(`document.querySelector('[data-ev="e-1837-upper-and-lower-canada-rebellions-saint"]').click()`); await sleep(200);
  check("clicking event opens its term card", await ev(`return document.querySelector("#card-dialog").open && document.querySelector("#card-dialog-title").textContent.startsWith("1837 Rebellions")`));
  await ev(`document.querySelector("#card-dialog [data-weak-term]").click()`); await sleep(300);
  await ev(`document.querySelector("[data-close]").click()`); await sleep(100);
  check("star from card shows on timeline without redraw", await ev(`return document.querySelector('[data-ev="e-1837-upper-and-lower-canada-rebellions-saint"]').classList.contains("is-weak") && document.querySelector(".tl-scroll").scrollLeft > 500`));
  await ev(`document.querySelector('[data-era="e3"]').click(); document.querySelector('[data-ev="e-1848-seneca-falls-convention"]').click()`); await sleep(200);
  check("termless event opens event card", await ev(`return document.querySelector("#card-dialog-title")?.textContent === "Seneca Falls Convention" && !!document.querySelector("[data-weak-event]")`));
  await ev(`document.querySelector("[data-weak-event]").click()`); await sleep(300);
  check("event weak toggle persists", (await ev(`return JSON.parse(localStorage.getItem("hist211.progress.v1")).events["e-1848-seneca-falls-convention"]?.weak`)) === true);
  await ev(`document.querySelector("[data-close]").click()`);
  await go("#/terms"); await go("#/timeline?event=e-1970-october-crisis-flq"); await sleep(400);
  check("?event= jumps to the event", await ev(`const el=document.querySelector('[data-ev="e-1970-october-crisis-flq"]'); const r=el.getBoundingClientRect(); return el.classList.contains("is-target") && r.left > 0 && r.right < innerWidth`));
  check("?event= picks the matching era", await ev(`return document.querySelector('[data-era="e5"]').getAttribute("aria-pressed") === "true"`));
  // filter applies
  await ev(`const m = await import("/js/store.js"); m.setFilter({ units: [7] })`); await sleep(200);
  const u7 = course.events.filter((e) => e.unit === 7).length;
  check("timeline follows focus (Unit 7)", (await ev(`return document.querySelectorAll(".tl-ev").length`)) === u7, `${u7} events`);
  check("other unit bands dimmed", await ev(`return document.querySelector('.tl-band[data-unit="2"]').classList.contains("is-dim") && !document.querySelector('.tl-band[data-unit="7"]').classList.contains("is-dim")`));
  await ev(`const m = await import("/js/store.js"); m.setFilter({ units: [] })`); await sleep(200);

  // --- order quiz
  await go("#/timeline?mode=order"); await sleep(200);
  check("order quiz deals 5 items", (await ev(`return document.querySelectorAll(".order-item").length`)) === 5);
  await shot("16-quiz-order");
  // Sort into the right order with the ↑/↓ buttons (bubble sort via the UI).
  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < 4; i++) {
      const ids = await ev(`return [...document.querySelectorAll(".order-item")].map(li => li.dataset.id)`);
      if (yearOf[ids[i]] > yearOf[ids[i + 1]])
        await ev(`document.querySelectorAll(".order-item")[${i}].querySelector('[data-move="1"]').click()`);
    }
  }
  await ev(`document.querySelector("[data-check]").click()`); await sleep(200);
  check("correct order scores 5 of 5", (await ev(`return document.querySelector(".quiz-prompt").textContent`)).includes("5 of 5"));
  await ev(`document.querySelector("[data-new]").click()`); await sleep(100);
  // Reverse-sort to force misses.
  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < 4; i++) {
      const ids = await ev(`return [...document.querySelectorAll(".order-item")].map(li => li.dataset.id)`);
      if (yearOf[ids[i]] < yearOf[ids[i + 1]])
        await ev(`document.querySelectorAll(".order-item")[${i}].querySelector('[data-move="1"]').click()`);
    }
  }
  await ev(`document.querySelector("[data-check]").click()`); await sleep(200);
  check("reversed order scores 1 of 5", (await ev(`return document.querySelector(".quiz-prompt").textContent`)).includes("1 of 5"));
  check("4 misplaced offered for weak list", (await ev(`return document.querySelectorAll(".quiz-missed li").length`)) === 4);
  check("correct order shown", (await ev(`return document.querySelectorAll(".quiz-answer li").length`)) === 5);
  await shot("17-quiz-order-checked");
  await ev(`document.querySelector("[data-star-all]").click()`); await sleep(300);
  check("star all marks them weak", await ev(`return [...document.querySelectorAll(".quiz-missed [data-star-ev]")].every(b => b.getAttribute("aria-pressed") === "true")`));
  // drag sort with pointer events
  await ev(`document.querySelector("[data-new]").click()`); await sleep(100);
  const before = await ev(`return [...document.querySelectorAll(".order-item")].map(li => li.dataset.id)`);
  const dragged = await ev(`
    const list = document.querySelector(".order-list"); const items = list.querySelectorAll(".order-item");
    const a = items[0].querySelector(".order-text").getBoundingClientRect(), last = items[4].getBoundingClientRect();
    const opts = (y) => ({ bubbles: true, clientX: a.left + 10, clientY: y, pointerId: 1, pointerType: "mouse", button: 0 });
    items[0].querySelector(".order-text").dispatchEvent(new PointerEvent("pointerdown", opts(a.top + 5)));
    for (let y = a.top + 5; y <= last.bottom - 4; y += 8) list.dispatchEvent(new PointerEvent("pointermove", opts(y)));
    list.dispatchEvent(new PointerEvent("pointerup", opts(last.bottom - 4)));
    return [...document.querySelectorAll(".order-item")].map(li => li.dataset.id);`);
  check("drag moves first item to the bottom", dragged[4] === before[0] && dragged[0] === before[1], dragged.join(","));

  // --- pairs quiz
  await go("#/timeline?mode=pairs"); await sleep(200);
  check("pairs quiz shows two choices", (await ev(`return document.querySelectorAll(".pair-choice").length`)) === 2);
  await shot("18-quiz-pairs");
  let wrongOnPurpose = true;
  for (let r = 0; r < 10; r++) {
    const ids = await ev(`return [...document.querySelectorAll(".pair-choice")].map(b => b.dataset.choose)`);
    const first = yearOf[ids[0]] < yearOf[ids[1]] ? 0 : 1;
    const pick = wrongOnPurpose ? 1 - first : first;
    wrongOnPurpose = false; // miss only the first round
    await ev(`document.querySelectorAll(".pair-choice")[${pick}].click()`); await sleep(50);
    if (r === 0) check("feedback after answering", (await ev(`return document.querySelector(".pair-feedback").textContent`)).includes("Not quite"));
    await ev(`document.querySelector("[data-next]").click()`); await sleep(50);
  }
  check("pairs result 9 of 10", (await ev(`return document.querySelector(".quiz-prompt").textContent`)).includes("9 of 10"));
  check("missed pair offered (2 events)", (await ev(`return document.querySelectorAll(".quiz-missed li").length`)) === 2);
  await shot("19-quiz-pairs-done");

  // --- name the year
  await go("#/timeline?mode=years"); await sleep(200);
  const yearByLabel = Object.fromEntries(course.events.map((e) => [e.label.replace(/["']/g, ""), e]));
  const evForPrompt = async () => yearByLabel[(await ev(`return document.querySelector(".year-event").textContent`)).replace(/[“”‘’"']/g, "")];
  let e1 = await evForPrompt();
  check("year quiz shows an event", !!e1);
  await ev(`const i=document.querySelector("#year-input"); i.value="${e1.year}"; i.form.requestSubmit()`); await sleep(100);
  check("exact year → Exactly right", (await ev(`return document.querySelector(".year-feedback").textContent`)).includes("Exactly right"));
  await shot("23-quiz-years");
  await ev(`document.querySelector("[data-next]").click()`); await sleep(100);
  e1 = await evForPrompt();
  await ev(`const i=document.querySelector("#year-input"); i.value="${(e1.year_end ?? e1.year) + 60}"; i.form.requestSubmit()`); await sleep(100);
  check("60 years off → Not quite + offered card", (await ev(`return document.querySelector(".year-feedback").textContent`)).includes("Not quite"));
  await ev(`document.querySelector('[data-tol="10"]').click()`); await sleep(50);
  check("tolerance switch", await ev(`return document.querySelector('[data-tol="10"]').getAttribute("aria-checked") === "true"`));

  // ===================== Step 4: weak list + exports
  await go("#/weak");
  await ev(`
    const m = await import("/js/store.js");
    m.replaceWith(m.emptyProgress());
    m.setTermWeak("anne-hutchinson", true); m.setTermWeak("louis-riel", true);
    m.toggleUnitWeak(7); m.toggleEventWeak("e-1848-seneca-falls-convention");
    m.recordMiss("anne-hutchinson"); m.recordMiss("anne-hutchinson");
    m.recordMiss("richard-allen");
    m.setTermNote("anne-hutchinson", "Trial 1637, not the 1650s");`); await sleep(300);
  const u7terms = course.terms.filter((t) => t.unit === 7).length;
  check("weak list: starred + unit terms listed", (await ev(`return document.querySelectorAll(".weak-unit .weak-item").length`)) === 1 + u7terms + 1, `${1 + u7terms} terms + 1 event`);
  check("weak list: summary counts", (await ev(`return document.querySelector(".weak-summary").textContent.replace(/\\s+/g," ")`)).includes("2 starred terms · 1 starred unit · 1 timeline event"));
  check("weak list: miss count + note shown", await ev(`return document.body.textContent.includes("missed 2×") && document.querySelector(".weak-note").textContent.includes("Trial 1637")`));
  check("weak list: whole-unit star row", await ev(`return document.querySelector(".weak-unit-star")?.textContent.includes("Whole unit starred")`));
  check("weak list: missed-not-starred suggestion", await ev(`return [...document.querySelectorAll(".weak-suggest .term-name")].some(e => e.textContent === "Richard Allen")`));
  await shot("24-weak-list");
  await ev(`document.querySelector("[data-include-units]").click()`); await sleep(100);
  check("toggle off unit terms → 2 terms + event", (await ev(`return document.querySelectorAll(".weak-unit .weak-item").length`)) === 3);
  // Capture clipboard + downloads.
  await ev(`
    window.__clip = null; window.__dl = [];
    navigator.clipboard.writeText = async (t) => { window.__clip = t; };
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) { const name = this.download; fetch(this.href).then(r => r.text()).then(text => window.__dl.push({ name, text })); return; }
      return orig.call(this);
    };`);
  await ev(`document.querySelector('[data-export="md"]').click()`); await sleep(200);
  const clip = await ev(`return window.__clip`);
  check("copy Markdown → clipboard", clip?.startsWith("# HIST 211 weak list") && clip.includes("### Anne Hutchinson") && clip.includes("**My note:** Trial 1637"), (clip ?? "").slice(0, 40));
  check("status says copied", (await ev(`return document.querySelector("#export-status").textContent`)).includes("Copied Markdown"));
  await ev(`document.querySelector('[data-export="txt"]').click()`); await sleep(200);
  check("copy plain text → clipboard", (await ev(`return window.__clip`)).startsWith("HIST 211 WEAK LIST"));
  await ev(`document.querySelector('[data-export="anki"]').click()`); await sleep(300);
  let dl = await ev(`return window.__dl.at(-1)`);
  check("Anki download: name + headers + 2 cards", /anxious-bench-weak-list-\\d{4}-\\d{2}-\\d{2}-anki\\.txt/.test(dl?.name) && dl.text.startsWith("#separator:tab\\n#html:true\\n#tags column:3\\n") && dl.text.trim().split("\\n").length === 5, dl?.name);
  await ev(`document.querySelector('[data-export="csv"]').click()`); await sleep(300);
  dl = await ev(`return window.__dl.at(-1)`);
  check("CSV download with BOM + header", dl?.name.endsWith(".csv") && dl.text.startsWith("\\uFEFFunit,unit_title,term"));
  await ev(`document.querySelector('[data-scope="focus"]').click()`); await sleep(100);
  await ev(`document.querySelector('[data-export="anki"]').click()`); await sleep(300);
  dl = await ev(`return window.__dl.at(-1)`);
  check("Anki for current focus = all 233 cards", dl.name.includes("-focus-") && dl.text.trim().split("\\n").length === 236);
  await ev(`document.querySelector('[data-scope="weak"]').click()`); await sleep(100);
  await ev(`document.querySelector('[data-note-toggle="louis-riel"]').click()`); await sleep(100);
  await ev(`const t=document.querySelector('[data-note="louis-riel"]'); t.value="Manitoba Act 1870"; t.dispatchEvent(new Event("input"))`); await sleep(400);
  check("note from weak list saved", (await ev(`return JSON.parse(localStorage.getItem("hist211.progress.v1")).terms["louis-riel"].note`)) === "Manitoba Act 1870");
  await ev(`document.querySelector('[data-remove="anne-hutchinson"]').click()`); await sleep(150);
  check("Remove takes it off the list", await ev(`return !document.querySelector('[data-remove="anne-hutchinson"]') && !!document.querySelector('.weak-suggest [data-star="anne-hutchinson"]')`));

  // ===================== Step 5: flashcards
  await go("#/cards"); await sleep(150);
  check("flashcard front shows a term", await ev(`return !!document.querySelector(".flash-term")?.textContent`));
  await shot("25-cards-front");
  const key = (k) => ev(`document.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(k)}, code: ${JSON.stringify(k === " " ? "Space" : "Digit" + k)}, bubbles: true }))`);
  await key(" "); await sleep(100);
  check("Space flips to the card back", await ev(`return !!document.querySelector(".flash-back .term-card") && document.querySelectorAll("[data-grade]").length === 3`));
  await shot("26-cards-back");
  const firstCard = await ev(`return document.querySelector(".flash-back [data-term-id]").dataset.termId`);
  const firstWeak = await ev(`const m = await import("/js/store.js"); return m.isTermWeak(${JSON.stringify(firstCard)})`);
  await key("3"); await sleep(150);
  check("3 = Missed → next card + weak prompt", await ev(`return !!document.querySelector(".flash-front") && !!document.querySelector(".grade-prompt")`) );
  if (!firstWeak) {
    await ev(`document.querySelector("[data-add-weak]").click()`); await sleep(150);
    check("one tap adds missed card to weak list", await ev(`const m = await import("/js/store.js"); return m.isTermWeak(${JSON.stringify(firstCard)})`));
  }
  await key("1"); await sleep(100); // 1 before flipping just flips
  check("1 before flipping flips first", await ev(`return !!document.querySelector(".flash-back")`));
  const gotCard = await ev(`return document.querySelector(".flash-back [data-term-id]").dataset.termId`);
  await key("1"); await sleep(150);
  check("Got it moves card to box 2 + counts as confident", await ev(`const r = JSON.parse(localStorage.getItem("hist211.progress.v1")).terms[${JSON.stringify(gotCard)}]; return r.box === 2 && r.lastGrade === "got"`));
  const auto = await ev(`const m = await import("/js/store.js"); m.gradeCard("nat-turner","missed"); return m.gradeCard("nat-turner","missed").autoAdded && m.isTermWeak("nat-turner")`);
  check("missing a card twice adds it automatically", auto === true);
  check("missed card returns within a few reviews", await ev(`const s = JSON.parse(localStorage.getItem("hist211.progress.v1")); return s.terms["nat-turner"].due - s.reviews === 3`));

  // ===================== Step 6: exam mode
  await ev(`const m = await import("/js/store.js"); m.setFilter({ units: [5] })`);
  await go("#/exam"); await sleep(150);
  await ev(`document.querySelector("[data-deal]").click()`); await sleep(150);
  check("deal 8 from focus", (await ev(`return document.querySelectorAll("[data-pick]").length`)) === 8 && (await ev(`const m = await import("/js/data.js"); return [...document.querySelectorAll("[data-pick]")].every(b => m.getCourse().termById.get(b.dataset.pick).unit === 5)`)));
  for (let i = 0; i < 6; i++) { await ev(`document.querySelectorAll("[data-pick]")[${i}].click()`); await sleep(40); }
  check("can't pick more than 5", (await ev(`return document.querySelectorAll('[data-pick][aria-pressed="true"]').length`)) === 5 && (await ev(`return !document.querySelector("[data-begin]").disabled`)));
  await shot("27-exam-pick");
  await ev(`document.querySelector("[data-begin]").click()`); await sleep(1200);
  check("writing: 5 boxes + timer running", (await ev(`return document.querySelectorAll("[data-answer]").length`)) === 5 && /^(60:00|59:5\\d)$/.test(await ev(`return document.querySelector("#exam-timer").textContent`)));
  await ev(`const t=document.querySelector("[data-answer]"); t.value="Cane Ridge was a huge 1801 camp meeting in Kentucky."; t.dispatchEvent(new Event("input"))`); await sleep(400);
  await send("Page.reload"); await sleep(1200);
  check("answer + phase survive a reload", (await ev(`return document.querySelector("[data-answer]")?.value`))?.includes("Cane Ridge"));
  await shot("28-exam-write");
  await ev(`document.querySelector("[data-finish]").click()`); await sleep(200);
  check("hand in → 5 review items with model answers", (await ev(`return document.querySelectorAll(".review-item").length`)) === 5 && (await ev(`return !!document.querySelector(".review-model")`)));
  await ev(`[...document.querySelectorAll(".review-item")[0].querySelectorAll("[data-check]")].slice(0,3).forEach(c => c.click())`); await sleep(200);
  check("checklist ticks score the answer", (await ev(`return document.querySelector(".review-item .review-score").textContent`)) === "3/4");
  await shot("29-exam-review");
  await ev(`document.querySelector("[data-save]").click()`); await sleep(200);
  check("result saved to history", (await ev(`return JSON.parse(localStorage.getItem("hist211.progress.v1")).exams.length`)) === 1 && (await ev(`return !!document.querySelector(".exam-history")`)));
  await ev(`const m = await import("/js/store.js"); m.setFilter({ units: [] })`);

  // ===================== Step 6: essay builder
  await go("#/essay"); await sleep(150);
  await ev(`document.querySelector("[data-new]").click()`); await sleep(150);
  const addEp = async (q, id) => {
    await ev(`const i=document.querySelector("[data-ep-search]"); i.value=${JSON.stringify(q)}; i.dispatchEvent(new Event("input"))`); await sleep(100);
    await ev(`document.querySelector('[data-add-ep="${id}"]').click()`); await sleep(150);
  };
  await addEp("great awakening", "first-great-awakening");
  await addEp("cane", "cane-ridge");
  await ev(`const i=document.querySelector("[data-ep-search]"); i.value="azusa"; i.dispatchEvent(new Event("input"))`); await sleep(100);
  check("Canadian requirement flagged", await ev(`return document.querySelector(".canada-check").classList.contains("is-missing")`));
  await ev(`document.querySelector('[data-remove-ep="cane-ridge"]').click()`); await sleep(150);
  await addEp("alline", "henry-alline");
  await addEp("azusa", "azusa-street");
  check("3 episodes incl. Canadian", await ev(`return document.querySelectorAll(".episode.is-filled").length === 3 && document.querySelector(".canada-check").classList.contains("is-ok")`));
  check("finish disabled until thesis filled", await ev(`return document.querySelector("[data-finish]").disabled`));
  await ev(`for (const [f,v] of [["divide","whether emotion or order should rule worship"],["effect","they made revival the engine of North American evangelicalism"]]) { const el=document.querySelector('[data-field="'+f+'"]'); el.value=v; el.dispatchEvent(new Event("input")); }`); await sleep(400);
  check("thesis preview fills in", (await ev(`return document.querySelector("#thesis-preview").textContent`)).startsWith("First Great Awakening, Henry Alline and Azusa Street Revival all reflect anxiety about authority, but they split over whether emotion"));
  check("finish enabled once complete", await ev(`return !document.querySelector("[data-finish]").disabled`));
  await ev(`document.querySelector("[data-finish]").click()`); await sleep(200);
  check("outline shown", await ev(`return !!document.querySelector(".outline")`));
  await shot("30-essay");
  await go("#/terms"); await go("#/essay"); await sleep(150);
  check("draft persists across pages", (await ev(`return document.querySelectorAll(".episode.is-filled").length`)) === 3);

  // ===================== Nice-to-haves: games + aid sheet
  await go("#/games/jewish"); await sleep(150);
  for (let pass = 0; pass < 4; pass++) for (let i = 0; i < 3; i++) {
    const order = ["orthodox", "conservative", "reform", "reconstructionist"];
    const ids = await ev(`return [...document.querySelectorAll(".order-item")].map(li => li.dataset.id)`);
    if (order.indexOf(ids[i]) > order.indexOf(ids[i + 1])) await ev(`document.querySelectorAll(".order-item")[${i}].querySelector('[data-move="1"]').click()`);
  }
  await ev(`document.querySelector("[data-check]").click()`); await sleep(100);
  check("Jewish movements spectrum: 4 of 4", (await ev(`return document.querySelector(".quiz-prompt").textContent`)).includes("4 of 4"));
  await go("#/games/millennial"); await sleep(150);
  await ev(`
    const { GAMES } = await import("/js/views/games.js");
    const g = GAMES.find(x => x.id === "millennial");
    for (let k = 0; k < g.items.length; k++) {
      const li = document.querySelectorAll(".sort-item")[k];
      const it = g.items.find(x => x.label === li.querySelector(".sort-label").textContent);
      li.querySelector('[data-col="' + it.col + '"]').click();
    }`); await sleep(100);
  await ev(`document.querySelector("[data-check]").click()`); await sleep(100);
  check("Millennial sort: all correct", (await ev(`return document.querySelector(".quiz-prompt").textContent`)).includes("10 of 10"));
  await shot("31-games");
  await go("#/aid"); await sleep(400);
  check("aid sheet preselects weak list + fits", (await ev(`return document.querySelector("#aid-fit").textContent`)).startsWith("Fits on one page"));
  await shot("32-aid");
  await ev(`const m = await import("/js/store.js"); const d = await import("/js/data.js"); m.setDraft("aid", { selected: d.getCourse().terms.map(t => t.id), font: 9, cols: 2, who: true, where: true, why: true }, { quiet: false })`); await sleep(300);
  check("overfull sheet warns", await ev(`return document.querySelector("#aid-fit").classList.contains("is-over")`));
  await ev(`const m = await import("/js/store.js"); const d = await import("/js/data.js"); m.setDraft("aid", { selected: d.getCourse().terms.filter(t => t.unit === 4).map(t => t.id), font: 7.5, cols: 3, who: true, where: true, why: false }, { quiet: false })`); await sleep(300);
  await ev(`document.body.classList.add("print-aid")`);
  const pdf = await send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true });
  const pdfText = Buffer.from(pdf.result.data, "base64").toString("latin1");
  const pages = (pdfText.match(/\/Type\s*\/Page[^s]/g) || []).length;
  writeFileSync(`${OUT}/33-aid-sheet.pdf`, Buffer.from(pdf.result.data, "base64"));
  check("aid sheet prints as exactly 1 page", pages === 1, `${pages} pages`);
  await ev(`document.body.classList.remove("print-aid")`);

  await go("#/garbage");
  check("unknown route → terms", await ev(`return location.hash === "#/terms"`));

  // --- phone + dark
  await viewport(390, 844, true);
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
  await go("#/terms");
  check("no horizontal scroll on phone", await ev(`return document.documentElement.scrollWidth <= 390`), String(await ev(`return document.documentElement.scrollWidth`)));
  check("body text ≥16px", await ev(`return parseFloat(getComputedStyle(document.body).fontSize) >= 16`));
  check("phone: brand at top-left", await ev(`const b=document.querySelector(".brand").getBoundingClientRect(); return b.left < 40 && b.top < 40`));
  await shot("08-phone-dark-terms");
  await go("#/focus");
  await shot("09-phone-dark-focus");
  check("no horizontal scroll on Focus tab", await ev(`return document.documentElement.scrollWidth <= 390`));
  await go("#/terms");
  await ev(`document.querySelector('[data-open="louis-riel"]').click()`); await sleep(200);
  await shot("10-phone-dark-card");
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
  await go("#/term/quiet-revolution");
  await shot("11-phone-light-card");
  await go("#/timeline"); await sleep(300);
  check("phone timeline uses vertical list", (await ev(`return document.querySelectorAll(".tlv-row").length`)) === 80 && (await ev(`return !document.querySelector(".tl-scroll")`)));
  check("no horizontal scroll on phone timeline", await ev(`return document.documentElement.scrollWidth <= 390`));
  await shot("20-phone-timeline");
  await ev(`window.scrollTo(0, 2600)`); await sleep(100);
  await shot("21-phone-timeline-mid");
  await go("#/timeline?mode=order"); await sleep(200);
  check("no horizontal scroll on phone quiz", await ev(`return document.documentElement.scrollWidth <= 390`));
  await shot("22-phone-quiz");

  // --- storage blocked → banner
  await viewport(1280, 900);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } });` });
  await go("#/terms"); await send("Page.reload"); await sleep(1200);
  check("blocked storage shows banner", await ev(`return !document.querySelector("#storage-banner").hidden`));
  check("app still works without storage", (await ev(`return document.querySelectorAll(".term-row").length`)) === 233);
  await ev(`document.querySelector("[data-star]").click()`); await sleep(400);
  check("save status shows Not saved", (await ev(`return document.querySelector("#save-status").textContent`)) === "Not saved");
  await shot("12-storage-blocked");
} catch (e) {
  results.push("CRASH " + e.message);
} finally {
  console.log(results.join("\n"));
  console.log(errors.length ? "\nPAGE ERRORS:\n" + errors.join("\n") : "\nNo page errors.");
  console.log(`Screenshots: ${OUT}`);
  ws?.close(); proc.kill();
  process.exit(results.some((r) => !r.startsWith("PASS")) || errors.length ? 1 : 0);
}
