// Loads data/course.json once and builds lookup tables.

let course = null;

export async function loadCourse() {
  if (course) return course;
  const res = await fetch("data/course.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(`Couldn't load data/course.json (HTTP ${res.status})`);
  const data = await res.json();

  // Typographic quotes for display (the source keeps straight quotes so the
  // validator's errata patterns stay simple).
  const TERM_TEXT = ["term", "who_what", "when", "where", "why", "id_answer", "date_pick_note", "notes_differ", "verify_note"];
  for (const t of data.terms) for (const k of TERM_TEXT) if (t[k]) t[k] = smartQuotes(t[k]);
  for (const u of data.units) { u.title = smartQuotes(u.title); u.takeaways = u.takeaways.map(smartQuotes); }
  for (const e of data.events) e.label = smartQuotes(e.label);

  data.termById = new Map(data.terms.map((t) => [t.id, t]));
  data.unitById = new Map(data.units.map((u) => [u.id, u]));
  data.themeById = new Map(data.themes.map((t) => [t.id, t]));
  data.termsByUnit = new Map(data.units.map((u) => [u.id, []]));
  for (const t of data.terms) data.termsByUnit.get(t.unit)?.push(t);
  // Events that point at each term, for "on the timeline" links in the card.
  data.eventsByTerm = new Map();
  for (const e of data.events) {
    if (!e.term) continue;
    if (!data.eventsByTerm.has(e.term)) data.eventsByTerm.set(e.term, []);
    data.eventsByTerm.get(e.term).push(e);
  }
  course = data;
  return data;
}

export const getCourse = () => course;

export function smartQuotes(s) {
  return s
    .replace(/(^|[\s(\[\u2014\u2013-])"/g, "$1\u201C") // opening double
    .replace(/"/g, "\u201D")                      // closing double
    .replace(/(^|[\s(\[\u201C\u2014\u2013-])'/g, "$1\u2018") // opening single
    .replace(/'/g, "\u2019");                     // apostrophe / closing single
}
