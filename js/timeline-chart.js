// Horizontal timeline (desktop/tablet): three lanes, unit shading, era zoom.
import { getCourse } from "./data.js";
import { html, setHTML, $, $$ } from "./util.js";
import { isWeakEvent, yearLabel, LANE_LABEL } from "./events.js";

export const START = 1510;
export const END = 1985;
export const ERAS = [
  { id: "all", label: "All", start: START, end: END },
  { id: "e1", label: "1517–1700", title: "Reformation and colonies", start: 1510, end: 1705 },
  { id: "e2", label: "1700–1800", title: "Awakening and revolution", start: 1695, end: 1805 },
  { id: "e3", label: "1800–1865", title: "Revivals, new faiths, war", start: 1795, end: 1870 },
  { id: "e4", label: "1865–1920", title: "Expansion and modernity", start: 1860, end: 1925 },
  { id: "e5", label: "1920–1979", title: "Depression to Moral Majority", start: 1915, end: 1985 },
];
const LANES = ["US", "Canada", "Both"];
const X0 = 132;          // room for the sticky lane labels
const RIGHT_PAD = 48;
const LEVEL_H = 30;
const MAX_LEVELS = 5;    // beyond this, events show as dots with hover labels
const BAND_H = 24;
const AXIS_H = 30;

let measureCtx;
function measure(text, font) {
  measureCtx ??= document.createElement("canvas").getContext("2d");
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}

export function fitPpy(viewWidth, start = START, end = END) {
  return Math.max(0.5, (viewWidth - X0 - RIGHT_PAD) / (end - start));
}

function tickStep(ppy) {
  return [5, 10, 25, 50, 100].find((s) => s * ppy >= 64) ?? 100;
}

/** Greedy row packing for unit bands. */
function packBands(units) {
  const rowsEnd = [];
  return [...units].sort((a, b) => a.span[0] - b.span[0]).map((u) => {
    let row = rowsEnd.findIndex((end) => end <= u.span[0]);
    if (row === -1) { row = rowsEnd.length; rowsEnd.push(0); }
    rowsEnd[row] = u.span[1];
    return { u, row };
  });
}

/**
 * Render the chart into `root` (a scroll container).
 * opts: { events, ppy, activeUnits: number[] }
 */
export function renderChart(root, { events, ppy, activeUnits }) {
  const { units } = getCourse();
  const x = (year) => X0 + (year - START) * ppy;
  const width = Math.ceil(x(END) + RIGHT_PAD);
  const font = getComputedStyle(document.body).fontFamily;
  const labelFont = `15px ${font}`;
  const yearFont = `italic 13px ${font}`;

  // Unit bands
  const bands = packBands(units);
  const bandRows = Math.max(...bands.map((b) => b.row)) + 1;
  const stripH = bandRows * BAND_H + 6;

  // Lanes: pack labels into levels so they don't overlap
  // Each level holds non-overlapping label intervals. Labels near the right
  // edge flip to the left of their dot. Events that fit nowhere go to a
  // dot-only row under the labeled rows (label on hover/focus).
  const lanes = LANES.map((lane) => {
    const evs = events.filter((e) => e.lane === lane).sort((a, b) => a.year - b.year);
    const levels = [];
    const free = (lvl, a, b) => lvl.every(([s, t]) => b + 6 <= s || a >= t + 6);
    const placed = evs.map((e) => {
      const ex = x(e.year);
      const w = measure(e.label, labelFont) + measure(yearLabel(e), yearFont) + 30;
      const flip = ex + w > width - 4;
      const [a, b] = flip ? [ex - w, ex + 6] : [ex - 6, ex + w];
      let level = levels.findIndex((lvl) => free(lvl, a, b));
      if (level === -1 && levels.length < MAX_LEVELS) { level = levels.length; levels.push([]); }
      if (level === -1) return { e, ex, dot: true };
      levels[level].push([a, b]);
      return { e, ex, level, flip, dot: false };
    });
    const nLevels = Math.max(1, levels.length);
    const hasDots = placed.some((p) => p.dot);
    for (const p of placed) if (p.dot) p.level = nLevels;
    return { lane, placed, height: (nLevels + (hasDots ? 1 : 0)) * LEVEL_H + 22 };
  });
  const lanesH = lanes.reduce((s, l) => s + l.height, 0);

  const step = tickStep(ppy);
  const ticks = [];
  for (let y = Math.ceil(START / step) * step; y <= END; y += step) ticks.push(y);

  const unitDim = (id) => activeUnits.length && !activeUnits.includes(id);

  setHTML(root, html`
    <div class="tl-canvas" style="width:${width}px">
      <div class="tl-axis" style="height:${AXIS_H}px">
        ${ticks.map((y) => html`<span class="tl-tick" style="left:${x(y)}px">${y}</span>`)}
      </div>
      <div class="tl-strip" style="height:${stripH}px" aria-label="Course units">
        ${bands.map(({ u, row }) => html`<div class="tl-band${unitDim(u.id) ? " is-dim" : ""}" data-unit="${u.id}" tabindex="0"
          style="left:${x(u.span[0])}px; width:${(u.span[1] - u.span[0]) * ppy}px; top:${row * BAND_H + 3}px"
          title="Unit ${u.id}: ${u.title} (${u.span[0]}–${u.span[1]})"><span>Unit ${u.id} · ${u.title}</span></div>`)}
      </div>
      <div class="tl-body" style="height:${lanesH}px">
        ${ticks.map((y) => html`<span class="tl-grid" style="left:${x(y)}px"></span>`)}
        ${units.map((u) => html`<span class="tl-shade${u.id % 2 ? "" : " alt"}${unitDim(u.id) ? " is-dim" : ""}" data-unit="${u.id}"
          style="left:${x(u.span[0])}px; width:${(u.span[1] - u.span[0]) * ppy}px"></span>`)}
        ${lanes.map((l) => html`
          <div class="tl-lane" data-lane="${l.lane}" style="height:${l.height}px">
            <div class="tl-lane-label">${LANE_LABEL[l.lane]}</div>
            ${l.placed.map(({ e, ex, level, dot, flip }) => html`
              <button type="button" class="tl-ev${dot ? " is-dot" : ""}${flip ? " is-flip" : ""}${isWeakEvent(e) ? " is-weak" : ""}" data-ev="${e.id}" data-unit="${e.unit}"
                style="left:${ex}px; top:${level * LEVEL_H + 11}px"
                aria-label="${yearLabel(e)}: ${e.label} (${LANE_LABEL[e.lane]})">
                ${e.year_end ? html`<span class="tl-range" style="width:${Math.max(2, (e.year_end - e.year) * ppy)}px"></span>` : ""}
                <span class="tl-dot"></span>
                <span class="tl-label"><span class="tl-year">${yearLabel(e)}</span> ${e.label}<span class="tl-star" aria-hidden="true"> ★</span></span>
              </button>`)}
          </div>`)}
      </div>
    </div>
  `);

  // Hovering or focusing a unit band highlights its shading and its events.
  const canvas = $(".tl-canvas", root);
  const setHl = (id) => {
    canvas.classList.toggle("has-hl", id != null);
    $$("[data-unit]", canvas).forEach((el) => el.classList.toggle("is-hl", id != null && Number(el.dataset.unit) === id));
  };
  $$(".tl-band", canvas).forEach((b) => {
    const id = Number(b.dataset.unit);
    b.addEventListener("mouseenter", () => setHl(id));
    b.addEventListener("mouseleave", () => setHl(null));
    b.addEventListener("focus", () => setHl(id));
    b.addEventListener("blur", () => setHl(null));
  });

  return { x, width };
}

export const CHART_X0 = X0;
