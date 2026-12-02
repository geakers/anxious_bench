// #/timeline — chart (wide screens) or vertical list (phones), plus quizzes.
//   #/timeline              chart
//   #/timeline?event=<id>   chart, scrolled to and highlighting that event
//   #/timeline?mode=order   "Put these 5 in order"
//   #/timeline?mode=pairs   "Which came first?"
import { getCourse } from "../data.js";
import { filteredEvents, focusSummary, clearFilter, filterIsActive } from "../filter.js";
import { getFilter } from "../store.js";
import { renderChart, fitPpy, ERAS, START, END, CHART_X0 } from "../timeline-chart.js";
import { renderOrderQuiz, renderPairsQuiz, renderYearQuiz } from "../quiz.js";
import { isWeakEvent, openEvent, eventById, yearLabel, LANE_LABEL } from "../events.js";
import { html, setHTML, $, $$ } from "../util.js";

const narrowMQ = window.matchMedia("(max-width: 720px)");
const view = { era: "all", ppy: null, scrollLeft: 0 };
let currentMode = "chart";
let mainEl = null;

const MODES = [
  { id: "chart", label: "Timeline", href: "#/timeline" },
  { id: "order", label: "Put 5 in order", href: "#/timeline?mode=order" },
  { id: "pairs", label: "Which came first?", href: "#/timeline?mode=pairs" },
  { id: "years", label: "Name the year", href: "#/timeline?mode=years" },
];

/** Only shown while a focus is set, so it's clear why events are missing. */
function eventsLine() {
  const s = focusSummary();
  if (!s.active) return "";
  return html`<p class="focus-line"><strong>${filteredEvents().length}</strong> <em>of ${getCourse().events.length} events in focus</em> · ${s.text} · <button type="button" class="link-btn" data-clear-focus>Clear</button></p>`;
}

const timelineView = {
  title: "Timeline",
  render(main, _params, query) {
    mainEl = main;
    currentMode = MODES.some((m) => m.id === query.get("mode")) ? query.get("mode") : "chart";
    setHTML(main, html`
      <div class="view-head">
        <h1>Timeline</h1>
        <nav class="mode-tabs" aria-label="Timeline modes">
          ${MODES.map((m) => html`<a href="${m.href}" ${m.id === currentMode ? 'aria-current="page"' : ""}>${m.label}</a>`)}
        </nav>
      </div>
      <div id="tl-line"></div>
      <div id="tl-body"></div>
    `);
    this.paint(query.get("event"));
  },

  paint(targetId) {
    const main = mainEl;
    const line = $("#tl-line", main);
    setHTML(line, eventsLine());
    $("[data-clear-focus]", line)?.addEventListener("click", clearFilter);
    const body = $("#tl-body", main);
    const events = filteredEvents();
    if (currentMode === "order") return renderOrderQuiz(body, events);
    if (currentMode === "pairs") return renderPairsQuiz(body, events);
    if (currentMode === "years") return renderYearQuiz(body, events);
    if (narrowMQ.matches) renderVertical(body, events, targetId);
    else renderHorizontal(body, events, targetId);
  },

  update(main, change) {
    if (change.quiet) return;
    // Weak toggles only flip a class on the chart, so scroll position survives.
    if (currentMode === "chart" && (change.type === "term" || change.type === "event")) {
      $$("[data-ev]", main).forEach((el) => el.classList.toggle("is-weak", isWeakEvent(eventById(el.dataset.ev))));
      return;
    }
    const sc = $(".tl-scroll", main);
    if (sc) view.scrollLeft = sc.scrollLeft;
    this.paint();
  },
};

export default timelineView;

narrowMQ.addEventListener("change", () => {
  if (mainEl?.isConnected && location.hash.startsWith("#/timeline")) {
    const sc = $(".tl-scroll", mainEl);
    if (sc) view.scrollLeft = sc.scrollLeft;
    timelineView.paint();
  }
});

// ---------------------------------------------------------------- chart

function renderHorizontal(body, events, targetId) {
  setHTML(body, html`
    <div class="tl-controls">
      <div class="era-chips" role="group" aria-label="Zoom to era">
        ${ERAS.map((e) => html`<button type="button" class="chip" data-era="${e.id}" aria-pressed="${view.era === e.id}" title="${e.title ?? "The whole course, 1517–1979"}">${e.label}</button>`)}
      </div>
      <div class="zoom-btns" role="group" aria-label="Zoom">
        <button type="button" class="icon-btn" data-zoom="-1" aria-label="Zoom out">−</button>
        <button type="button" class="icon-btn" data-zoom="1" aria-label="Zoom in">+</button>
      </div>
    </div>
    ${events.length ? "" : html`<p class="empty">No events in this focus. <a href="#/focus">Widen it</a>.</p>`}
    <div class="tl-scroll" tabindex="0" aria-label="Timeline, scroll sideways"></div>
    <p class="muted small tl-hint">Click an event for its card. Hover a unit band to see its span. Dots without labels are crowded; hover or tab to them.</p>
  `);
  const sc = $(".tl-scroll", body);
  const viewW = () => sc.clientWidth || body.clientWidth;

  const era = ERAS.find((e) => e.id === view.era);
  if (!view.ppy || view.era !== "custom") view.ppy = fitPpy(viewW(), era?.start ?? START, era?.end ?? END);

  const draw = () => {
    renderChart(sc, { events, ppy: view.ppy, activeUnits: getFilter().units });
    $$("[data-ev]", sc).forEach((b) => b.addEventListener("click", () => openEvent(eventById(b.dataset.ev))));
  };
  draw();
  sc.scrollLeft = view.scrollLeft;

  const xOf = (year) => CHART_X0 + (year - START) * view.ppy;
  const scrollToYear = (year) => { sc.scrollLeft = Math.max(0, xOf(year) - CHART_X0); };

  $$("[data-era]", body).forEach((b) => b.addEventListener("click", () => {
    const e = ERAS.find((x) => x.id === b.dataset.era);
    view.era = e.id;
    view.ppy = fitPpy(viewW(), e.start, e.end);
    draw();
    scrollToYear(e.start);
    view.scrollLeft = sc.scrollLeft;
    $$("[data-era]", body).forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
  }));

  $$("[data-zoom]", body).forEach((b) => b.addEventListener("click", () => {
    const centerYear = START + (sc.scrollLeft + viewW() / 2 - CHART_X0) / view.ppy;
    const factor = Number(b.dataset.zoom) > 0 ? 1.5 : 1 / 1.5;
    view.ppy = Math.min(40, Math.max(fitPpy(viewW()), view.ppy * factor));
    view.era = "custom";
    draw();
    sc.scrollLeft = Math.max(0, CHART_X0 + (centerYear - START) * view.ppy - viewW() / 2);
    view.scrollLeft = sc.scrollLeft;
    $$("[data-era]", body).forEach((c) => c.setAttribute("aria-pressed", "false"));
  }));

  sc.addEventListener("scroll", () => { view.scrollLeft = sc.scrollLeft; }, { passive: true });

  if (targetId) focusTarget(targetId, body, () => {
    const ev = eventById(targetId);
    const e = ERAS.slice(1).find((x) => ev.year >= x.start && ev.year <= x.end) ?? ERAS[0];
    view.era = e.id;
    view.ppy = fitPpy(viewW(), e.start, e.end);
    draw();
    sc.scrollLeft = Math.max(0, xOf(ev.year) - viewW() / 2);
    $$("[data-era]", body).forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.era === e.id)));
    return $(`[data-ev="${CSS.escape(targetId)}"]`, sc);
  });

  // Label widths depend on the web font: if it wasn't loaded yet, re-pack once it is.
  if (document.fonts && document.fonts.status !== "loaded") {
    document.fonts.ready.then(() => {
      if (!sc.isConnected) return;
      const left = sc.scrollLeft;
      draw();
      sc.scrollLeft = left;
      if (targetId) $(`[data-ev="${CSS.escape(targetId)}"]`, sc)?.classList.add("is-target");
    });
  }
}

// ---------------------------------------------------------------- phone list

function renderVertical(body, events, targetId) {
  const { unitById } = getCourse();
  const eras = ERAS.slice(1);
  const sorted = [...events].sort((a, b) => a.year - b.year);
  const groups = eras.map((era, i) => ({
    era,
    items: sorted.filter((e) => e.year >= (i === 0 ? START : era.start + 5) && e.year < (i === eras.length - 1 ? END + 1 : eras[i + 1].start + 5)),
  })).filter((g) => g.items.length);

  setHTML(body, html`
    ${events.length ? "" : html`<p class="empty">No events in this focus. <a href="#/focus">Widen it</a>.</p>`}
    <div class="tlv-legend" aria-hidden="true"><span>United States</span><span>Both / Europe</span><span>Canada</span></div>
    <div class="tlv">
      ${groups.map(({ era, items }) => html`
        <section class="tlv-era" aria-label="${era.label}: ${era.title}">
          <h2 class="tlv-era-head"><span class="sc">${era.label}</span> ${era.title}</h2>
          <ol class="tlv-list">
            ${items.map((e) => html`
              <li class="tlv-row lane-${e.lane}${e.unit % 2 ? "" : " alt"}">
                <span class="tlv-year">${yearLabel(e)}<span class="tlv-unit">Unit ${e.unit}</span></span>
                <button type="button" class="tlv-ev${isWeakEvent(e) ? " is-weak" : ""}" data-ev="${e.id}"
                  aria-label="${yearLabel(e)}: ${e.label} (${LANE_LABEL[e.lane]}, Unit ${e.unit}: ${unitById.get(e.unit).title})">
                  ${e.label}<span class="tl-star" aria-hidden="true"> ★</span>
                </button>
              </li>`)}
          </ol>
        </section>`)}
    </div>
  `);
  $$("[data-ev]", body).forEach((b) => b.addEventListener("click", () => openEvent(eventById(b.dataset.ev))));
  if (targetId) focusTarget(targetId, body, () => $(`[data-ev="${CSS.escape(targetId)}"]`, body));
}

/** Scroll to and flash the event from ?event=, or explain why it's hidden. */
function focusTarget(id, body, locate) {
  const ev = eventById(id);
  if (!ev) return;
  const visible = filteredEvents().some((e) => e.id === id);
  if (!visible) {
    const note = document.createElement("p");
    note.className = "callout";
    setHTML(note, html`<strong>${yearLabel(ev)} · ${ev.label}</strong> is outside your current focus. ${filterIsActive() ? html`<button type="button" class="link-btn" data-clear-target>Clear focus</button> to see it.` : ""}`);
    body.prepend(note);
    $("[data-clear-target]", note)?.addEventListener("click", clearFilter);
    return;
  }
  const el = locate();
  if (!el) return;
  el.scrollIntoView({ block: "center", inline: "center" });
  el.classList.add("is-target");
  el.focus({ preventScroll: true });
  setTimeout(() => el.classList.remove("is-target"), 2400);
}
