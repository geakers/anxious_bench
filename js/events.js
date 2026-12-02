// Helpers for timeline events. An event's ★ Weak mark lives on its term card
// when it has one; events without a term keep their own mark.
import { getCourse } from "./data.js";
import { isTermWeak, setTermWeak, isEventWeak, toggleEventWeak, recordMiss } from "./store.js";
import { openTermCard, openEventCard } from "./card.js";

export const yearLabel = (e) => (e.year_end ? `${e.year}–${e.year_end}` : String(e.year));
export const LANE_LABEL = { US: "United States", Canada: "Canada", Both: "Both / Europe" };

export const isWeakEvent = (e) => (e.term ? isTermWeak(e.term) : isEventWeak(e.id));

export function setWeakEvent(e, weak) {
  if (e.term) setTermWeak(e.term, weak);
  else if (isEventWeak(e.id) !== weak) toggleEventWeak(e.id);
}

export const toggleWeakEvent = (e) => setWeakEvent(e, !isWeakEvent(e));

export function openEvent(e) {
  if (e.term) openTermCard(e.term);
  else openEventCard(e);
}

/** Count a quiz miss on the linked term so the weak list can show "missed N×". */
export function recordEventMiss(e) {
  if (e.term) recordMiss(e.term);
}

export const eventById = (id) => getCourse().events.find((e) => e.id === id);
