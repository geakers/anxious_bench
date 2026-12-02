// What's on the weak list, within the current focus (the Weak-only switch is
// ignored here, since this *is* the weak list). Shared by the Weak List page,
// exports, flashcards and the aid sheet.
import { getCourse } from "./data.js";
import { getFilter, isTermWeak, isUnitWeak, isEventWeak, termRecord } from "./store.js";
import { termMatches, filteredTerms } from "./filter.js";

const focusNoWeak = () => ({ ...getFilter(), weakOnly: false });

/** Terms on the weak list. includeUnitTerms adds every term of a starred unit. */
export function weakItems({ includeUnitTerms = true } = {}) {
  const f = focusNoWeak();
  return getCourse().terms
    .filter((t) => termMatches(t, f))
    .filter((t) => isTermWeak(t.id) || (includeUnitTerms && isUnitWeak(t.unit)))
    .map((t) => toItem(t));
}

export function toItem(t) {
  const rec = termRecord(t.id);
  return { term: t, misses: rec?.misses ?? 0, note: rec?.note ?? "", viaUnit: !isTermWeak(t.id) && isUnitWeak(t.unit) };
}

/** All terms in the current focus (for "Current focus" exports). */
export const focusItems = () => filteredTerms().map(toItem);

/** Starred timeline events that have no term card. */
export function weakEvents() {
  const f = focusNoWeak();
  return getCourse().events.filter((e) => !e.term && isEventWeak(e.id) && (!f.units.length || f.units.includes(e.unit)));
}

export function starredUnits() {
  const f = focusNoWeak();
  return getCourse().units.filter((u) => isUnitWeak(u.id) && (!f.units.length || f.units.includes(u.id))).map((u) => u.id);
}

/** Missed in a quiz or flashcard but not starred: candidates for the list. */
export function missedNotStarred() {
  const f = focusNoWeak();
  return getCourse().terms
    .filter((t) => termMatches(t, f) && !isTermWeak(t.id) && (termRecord(t.id)?.misses ?? 0) > 0)
    .map(toItem)
    .sort((a, b) => b.misses - a.misses);
}
