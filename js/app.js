// Entry point: load data, restore progress, hash router, header status.
import { loadCourse } from "./data.js";
import { initStore, subscribe, onSaveStatus, storageStatus, saveNow } from "./store.js";
import { focusSummary } from "./filter.js";
import { initCardDialog, openTermCard } from "./card.js";
import { html, setHTML, $, $$ } from "./util.js";
import termsView from "./views/terms.js";
import termView from "./views/term.js";
import focusView from "./views/focus.js";
import timelineView from "./views/timeline.js";
import unitsView from "./views/units.js";
import backupView from "./views/backup.js";
import weakView from "./views/weak.js";
import cardsView from "./views/cards.js";
import examView from "./views/exam.js";
import essayView from "./views/essay.js";
import gamesView from "./views/games.js";
import aidView from "./views/aid.js";
import diveView from "./views/dive.js";

const ROUTES = {
  terms: termsView,
  term: termView,
  focus: focusView,
  units: unitsView,
  backup: backupView,
  timeline: timelineView,
  weak: weakView,
  cards: cardsView,
  exam: examView,
  essay: essayView,
  games: gamesView,
  aid: aidView,
  dive: diveView,
};
const main = $("#main");
let current = { name: null, view: null, params: [], query: new URLSearchParams() };

function parseHash() {
  const h = location.hash.replace(/^#\/?/, "");
  const [path, qs = ""] = h.split("?");
  const [name = "terms", ...params] = path.split("/").filter(Boolean).map(decodeURIComponent);
  return { name, params, query: new URLSearchParams(qs) };
}

function route() {
  const { name, params, query } = parseHash();
  const view = ROUTES[name];
  if (!view) { location.replace("#/terms"); return; }
  const dlg = $("#card-dialog");
  if (dlg.open) dlg.close();

  current = { name, view, params, query };
  document.body.dataset.view = name; // lets a view restyle the page (the Dive goes full-bleed)
  $$(".site-nav a, .backup-link").forEach((a) => {
    const on = a.dataset.route === name || (name === "term" && a.dataset.route === "terms");
    on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  });
  view.render(main, params, query);
  document.title = `${view.title} · Anxious Bench`;
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function onChange(change) {
  if (change.quiet) return; // e.g. typing a note
  updateFocusBadge();
  const { view, params, query } = current;
  if (!view) return;
  if (view.update) view.update(main, change, params, query);
  else view.render(main, params, query);
}

/** The Focus tab shows the in-focus count whenever a filter is set. */
function updateFocusBadge() {
  const badge = $("#focus-count");
  const s = focusSummary();
  badge.hidden = !s.active;
  badge.textContent = s.active ? String(s.count) : "";
  badge.parentElement.title = s.active ? `${s.count} of ${s.total} terms in focus: ${s.text}` : "Narrow what you study";
}

// ---------- header status + storage banner

function initStatus() {
  const el = $("#save-status");
  const banner = $("#storage-banner");
  let hideTimer;
  const showBanner = () => {
    banner.hidden = false;
    setHTML(banner, html`<strong>Progress isn't being saved.</strong> This browser is blocking storage (private window or site data turned off). Your stars and grades will disappear when you close the tab. <a href="#/backup">Export a backup</a> to keep them.`);
  };
  if (!storageStatus().ok) showBanner();
  onSaveStatus((s) => {
    clearTimeout(hideTimer);
    if (s === "saving") { el.textContent = "Saving…"; el.className = "save-status is-saving"; }
    if (s === "saved") {
      el.textContent = "Saved ✓"; el.className = "save-status is-saved";
      banner.hidden = true;
      hideTimer = setTimeout(() => { el.className = "save-status is-idle"; }, 2500);
    }
    if (s === "error") { el.textContent = "Not saved"; el.className = "save-status is-error"; showBanner(); }
  });
  // Flush a pending debounced save if the tab is closed or hidden.
  addEventListener("pagehide", saveNow);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveNow(); });
}

// ---------- boot

async function boot() {
  initStore();
  initStatus();
  try {
    await loadCourse();
  } catch (err) {
    setHTML(main, html`<div class="empty"><h1>Couldn't load the course data</h1>
      <p>${err.message}</p>
      <p class="muted">If you opened index.html by double-clicking it, run <code>python3 -m http.server</code> in this folder and visit <code>http://localhost:8000</code> instead.</p></div>`);
    return;
  }
  initCardDialog();
  subscribe(onChange);
  addEventListener("hashchange", route);
  // Let other modules open a card by dispatching an event.
  addEventListener("open-term", (e) => openTermCard(e.detail));
  updateFocusBadge();
  route();
}

boot();
