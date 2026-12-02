// Compile data/src/*.mjs into data/course.json (the file the site loads).
// The JS sources are the editable form; they can hold TODO comments next to
// unverified items, which JSON can't. Run: node scripts/build-data.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { units, themes, essay_prompts, thesis_formula, us_canada_contrasts } from "../data/src/meta.mjs";
import events from "../data/src/events.mjs";
import divePrompts from "../data/src/dive.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const unitFiles = Array.from({ length: 11 }, (_, i) => `u${String(i + 1).padStart(2, "0")}.mjs`);

const terms = [];
for (const f of unitFiles) {
  const mod = await import(`../data/src/${f}`);
  for (const t of mod.default) {
    // Fixed key order + defaults so course.json diffs stay readable.
    terms.push({
      id: t.id,
      term: t.term,
      type: t.type,
      unit: t.unit,
      themes: t.themes ?? [],
      country: t.country,
      who_what: t.who_what,
      when: t.when,
      where: t.where,
      why: t.why,
      id_answer: t.id_answer,
      related: t.related ?? [],
      date_pick_note: t.date_pick_note ?? null,
      notes_differ: t.notes_differ ?? null,
      verify_note: t.verify_note ?? null,
      source: t.source ?? "notes",
      verified: t.verified ?? true,
    });
  }
}

// The Dive: resolve answer names from term cards and tag each prompt with
// the units its answers come from (used by the Focus filter).
const termById = new Map(terms.map((t) => [t.id, t]));
const dive = divePrompts.map((pr) => {
  const resolve = (a) => {
    const t = a.term ? termById.get(a.term) : null;
    if (a.term && !t) throw new Error(`dive prompt "${pr.id}": unknown term "${a.term}"`);
    return { ...a, name: a.name ?? t.term };
  };
  const answers = pr.answers.map((a, i) => {
    const r = resolve(a);
    return { key: `a${i}`, name: r.name, tier: r.tier, term: r.term, aliases: r.aliases, ...(r.person ? { person: true } : {}) };
  });
  const units = [...new Set(answers.filter((a) => a.term).map((a) => termById.get(a.term).unit))].sort((a, b) => a - b);
  return {
    id: pr.id,
    text: pr.text,
    conds: pr.conds ?? {},
    units,
    answers,
    wrong: (pr.wrong ?? []).map((w) => { resolve(w); return { name: w.name, term: w.term, aliases: w.aliases, reason: w.reason }; }),
  };
});

const course = {
  schema_version: 1,
  generated_from: "notes/course_note_sheet.md (edit data/src/*.mjs, then run scripts/build-data.mjs)",
  units,
  themes,
  terms,
  events: [...events].sort((a, b) => a.year - b.year || (a.year_end ?? a.year) - (b.year_end ?? b.year)),
  essay_prompts,
  thesis_formula,
  us_canada_contrasts,
  dive,
};

const out = join(root, "data", "course.json");
writeFileSync(out, JSON.stringify(course, null, 2) + "\n");
console.log(`Wrote ${out}: ${terms.length} terms, ${course.events.length} events, ${units.length} units, ${dive.length} dive prompts.`);
