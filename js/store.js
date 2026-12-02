// Progress state: one localStorage key, a schema version, debounced saves,
// a "Saved ✓" signal, and JSON export/import with merge or replace.

export const STORAGE_KEY = "hist211.progress.v1";
export const SCHEMA_VERSION = 1;

const listeners = new Set();
const statusListeners = new Set();

export function emptyProgress() {
  return {
    schema: SCHEMA_VERSION,
    updated: null,
    filter: { units: [], themes: [], country: "all", weakOnly: false },
    // Per-term study record. Missing entry = never touched.
    // { weak, misses, note, lastGrade: "got"|"shaky"|"missed"|null, box, seen, updated }
    terms: {},
    events: {}, // { [eventId]: { weak, updated } } — only for events with no term card
    units: {},  // { [unitId]: { weak, note, updated } }
    drafts: {}, // { exam, essays: {id: draft}, aid } — free-form per mode
    reviews: 0, // flashcard review clock (spacing is measured in reviews)
    exams: [],  // finished exam results [{ date, terms: [{id, score}] }]
  };
}

let state = emptyProgress();
let storageOk = true;
let storageError = null;
let saveTimer = null;

// ---------- load / save

function storage() {
  // Accessing localStorage itself can throw (blocked cookies, some private modes).
  return window.localStorage;
}

export function initStore() {
  try {
    const s = storage();
    const probe = "hist211.__probe";
    s.setItem(probe, "1");
    s.removeItem(probe);
    const rawValue = s.getItem(STORAGE_KEY);
    if (rawValue) state = normalize(JSON.parse(rawValue));
  } catch (e) {
    storageOk = false;
    storageError = e;
  }
  return { ok: storageOk, error: storageError };
}

export const storageStatus = () => ({ ok: storageOk, error: storageError });

function scheduleSave() {
  clearTimeout(saveTimer);
  emitStatus("saving");
  saveTimer = setTimeout(saveNow, 250);
}

export function saveNow() {
  clearTimeout(saveTimer);
  state.updated = new Date().toISOString();
  try {
    storage().setItem(STORAGE_KEY, JSON.stringify(state));
    if (!storageOk) { storageOk = true; storageError = null; }
    emitStatus("saved");
  } catch (e) {
    storageOk = false;
    storageError = e;
    emitStatus("error");
  }
}

// ---------- subscriptions

/** Called after any change to progress (UI re-renders). */
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
/** Called with "saving" | "saved" | "error". */
export function onSaveStatus(fn) { statusListeners.add(fn); return () => statusListeners.delete(fn); }
function emit(change) { for (const fn of listeners) fn(change); }
function emitStatus(s) { for (const fn of statusListeners) fn(s, storageError); }

function commit(change) {
  scheduleSave();
  emit(change);
}

// ---------- reads

export const getState = () => state;
export const getFilter = () => state.filter;
export const termRecord = (id) => state.terms[id] ?? null;
export const isTermWeak = (id) => !!state.terms[id]?.weak;
export const isEventWeak = (id) => !!state.events[id]?.weak;
export const isUnitWeak = (id) => !!state.units[id]?.weak;
/** "Confident" = the last flashcard self-grade was "Got it". */
export const isConfident = (id) => state.terms[id]?.lastGrade === "got";

// ---------- writes

const stamp = () => new Date().toISOString();

function touchTerm(id) {
  const rec = state.terms[id] ?? { weak: false, misses: 0, note: "", lastGrade: null, box: 1, seen: 0 };
  state.terms[id] = rec;
  rec.updated = stamp();
  return rec;
}

export function setFilter(patch) {
  state.filter = { ...state.filter, ...patch };
  commit({ type: "filter" });
}

export function setTermWeak(id, weak) {
  touchTerm(id).weak = weak;
  commit({ type: "term", id });
}
export const toggleTermWeak = (id) => setTermWeak(id, !isTermWeak(id));

export function setTermNote(id, note) {
  touchTerm(id).note = note;
  commit({ type: "term", id, quiet: true });
}

export function recordMiss(id) {
  const rec = touchTerm(id);
  rec.misses = (rec.misses ?? 0) + 1;
  commit({ type: "term", id });
  return rec.misses;
}

export function setTermFields(id, fields) {
  Object.assign(touchTerm(id), fields);
  commit({ type: "term", id });
}

export function toggleEventWeak(id) {
  const rec = state.events[id] ?? { weak: false };
  rec.weak = !rec.weak;
  rec.updated = stamp();
  state.events[id] = rec;
  commit({ type: "event", id });
}

export function toggleUnitWeak(id) {
  const rec = state.units[id] ?? { weak: false, note: "" };
  rec.weak = !rec.weak;
  rec.updated = stamp();
  state.units[id] = rec;
  commit({ type: "unit", id });
}

// ---------- flashcards (Leitner boxes, measured in reviews)

/** Reviews until a card in box 1–5 comes back. */
export const BOX_INTERVAL = [0, 3, 10, 30, 80, 200];

/**
 * Record a self-grade. Got it → next box; Shaky → same box, back soon;
 * Missed → box 1, back in 3 cards. Missing a card twice stars it.
 * Returns { autoAdded }.
 */
export function gradeCard(id, grade) {
  const rec = touchTerm(id);
  state.reviews = (state.reviews ?? 0) + 1;
  const now = state.reviews;
  rec.seen = (rec.seen ?? 0) + 1;
  rec.lastGrade = grade;
  let autoAdded = false;
  if (grade === "got") {
    rec.box = Math.min(5, (rec.box ?? 1) + 1);
    rec.due = now + BOX_INTERVAL[rec.box];
  } else if (grade === "shaky") {
    rec.box = Math.max(1, rec.box ?? 1);
    rec.due = now + 6;
  } else {
    rec.box = 1;
    rec.due = now + BOX_INTERVAL[1];
    rec.misses = (rec.misses ?? 0) + 1;
    if (rec.misses >= 2 && !rec.weak) { rec.weak = true; autoAdded = true; }
  }
  commit({ type: "term", id });
  return { autoAdded };
}

export function resetSpacing(ids) {
  for (const id of ids) {
    const rec = state.terms[id];
    if (!rec) continue;
    delete rec.due;
    rec.box = 1;
    rec.lastGrade = null;
    rec.updated = stamp();
  }
  commit({ type: "import" });
}

// ---------- drafts and exam results

export const getDraft = (key) => state.drafts[key];
export function setDraft(key, value, { quiet = true } = {}) {
  if (value === undefined) delete state.drafts[key];
  else state.drafts[key] = { ...value, updated: stamp() };
  commit({ type: "draft", key, quiet });
}
export function addExamResult(result) {
  state.exams = [...(state.exams ?? []), result].slice(-30);
  commit({ type: "exam" });
}

// ---------- backup

export function exportJSON() {
  saveNow();
  return JSON.stringify({ app: "hist211-study", exported: stamp(), ...state }, null, 2);
}

/** Parse and sanity-check a backup file. Throws with a readable message. */
export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("That file isn't valid JSON."); }
  if (!data || typeof data !== "object") throw new Error("That file isn't a progress backup.");
  if (data.schema == null || typeof data.terms !== "object")
    throw new Error("That file doesn't look like a HIST 211 progress backup.");
  if (data.schema > SCHEMA_VERSION)
    throw new Error(`That backup is from a newer version of the app (schema ${data.schema}).`);
  return normalize(data);
}

export function summarize(p) {
  const terms = Object.values(p.terms);
  return {
    touched: terms.length,
    weak: terms.filter((t) => t.weak).length,
    confident: terms.filter((t) => t.lastGrade === "got").length,
    weakUnits: Object.values(p.units).filter((u) => u.weak).length,
    updated: p.updated,
  };
}

export function replaceWith(incoming) {
  state = normalize(incoming);
  saveNow();
  emit({ type: "import" });
}

/**
 * Merge rules, per item: the more recently updated record wins, except
 * misses (take the max) and notes (keep both if they differ).
 */
export function mergeIn(incoming) {
  const inc = normalize(incoming);
  const mergeMap = (a, b, extra) => {
    const out = { ...a };
    for (const [id, rb] of Object.entries(b)) {
      const ra = a[id];
      if (!ra) { out[id] = rb; continue; }
      const newer = (rb.updated ?? "") > (ra.updated ?? "") ? rb : ra;
      out[id] = { ...newer, ...(extra ? extra(ra, rb) : {}) };
    }
    return out;
  };
  const notes = (a, b) => {
    const na = (a.note ?? "").trim(), nb = (b.note ?? "").trim();
    if (!na || !nb || na === nb) return { note: na || nb };
    return { note: `${na}\n---\n${nb}` };
  };
  state.terms = mergeMap(state.terms, inc.terms, (a, b) => ({
    misses: Math.max(a.misses ?? 0, b.misses ?? 0), ...notes(a, b),
  }));
  state.events = mergeMap(state.events, inc.events);
  state.units = mergeMap(state.units, inc.units, notes);
  state.drafts = mergeMap(state.drafts, inc.drafts);
  state.reviews = Math.max(state.reviews ?? 0, inc.reviews ?? 0);
  const seen = new Set((state.exams ?? []).map((x) => x.date));
  state.exams = [...(state.exams ?? []), ...(inc.exams ?? []).filter((x) => !seen.has(x.date))].sort((a, b) => (a.date > b.date ? 1 : -1)).slice(-30);
  saveNow();
  emit({ type: "import" });
}

/** Fill in missing fields so older or partial saves never crash the UI. */
function normalize(p) {
  const base = emptyProgress();
  const out = {
    ...base,
    ...p,
    schema: SCHEMA_VERSION,
    filter: { ...base.filter, ...(p.filter ?? {}) },
    terms: { ...(p.terms ?? {}) },
    events: { ...(p.events ?? {}) },
    units: { ...(p.units ?? {}) },
    drafts: { ...(p.drafts ?? {}) },
  };
  delete out.app;
  delete out.exported;
  if (!Number.isFinite(out.reviews)) out.reviews = 0;
  if (!Array.isArray(out.exams)) out.exams = [];
  if (!Array.isArray(out.filter.units)) out.filter.units = [];
  if (!Array.isArray(out.filter.themes)) out.filter.themes = [];
  if (!["all", "US", "Canada", "Both"].includes(out.filter.country)) out.filter.country = "all";
  return out;
}
