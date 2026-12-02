// Validate data/course.json. Node, no dependencies.
// Run: node scripts/validate.mjs   (exits 1 if any check fails)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { makeMatcher, TIERS } from "../js/dive-match.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const file = process.argv[2] ?? join(root, "data", "course.json");
const data = JSON.parse(readFileSync(file, "utf8"));

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

const TYPES = new Set(["person", "event", "concept", "group", "document", "place", "court-case"]);
const COUNTRIES = new Set(["US", "Canada", "Both", "Europe"]);
const LANES = new Set(["US", "Canada", "Both"]);
const SOURCES = new Set(["notes", "rebuilt"]);
const W_FIELDS = ["who_what", "when", "where", "why"];
const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;

const { units = [], themes = [], terms = [], events = [] } = data;

// --- ids are unique (units/themes within their lists; terms + events share one namespace)
const dupes = (list, label) => {
  const seen = new Set();
  for (const x of list) {
    if (seen.has(x.id)) err(`Duplicate ${label} id: ${x.id}`);
    seen.add(x.id);
  }
  return seen;
};
const unitIds = dupes(units, "unit");
const themeIds = dupes(themes, "theme");
const termIds = dupes(terms, "term");
const eventIds = dupes(events, "event");
for (const id of eventIds) if (termIds.has(id)) err(`Id used by both a term and an event: ${id}`);

for (let n = 1; n <= 11; n++) if (!unitIds.has(n)) err(`Missing unit ${n}`);
for (const u of units) {
  if (!u.title) err(`Unit ${u.id} has no title`);
  if (!Array.isArray(u.span) || u.span.length !== 2 || !(u.span[0] >= 1517 && u.span[1] <= 1979 && u.span[0] < u.span[1]))
    err(`Unit ${u.id} needs span [start, end] within 1517–1979`);
  if (!Array.isArray(u.takeaways) || u.takeaways.length === 0) warn(`Unit ${u.id} has no takeaways`);
}

// --- terms
for (const t of terms) {
  const where = `term "${t.id}"`;
  if (!ID_RE.test(t.id)) err(`${where}: id is not kebab-case`);
  if (!t.term) err(`${where}: missing "term"`);
  if (!TYPES.has(t.type)) err(`${where}: bad type "${t.type}"`);
  if (!unitIds.has(t.unit)) err(`${where}: unit ${t.unit} doesn't exist`);
  if (!COUNTRIES.has(t.country)) err(`${where}: bad country "${t.country}"`);
  for (const th of t.themes ?? []) if (!themeIds.has(th)) err(`${where}: unknown theme "${th}"`);
  if (!t.themes?.length) warn(`${where}: no themes (won't appear under any theme filter)`);
  for (const f of W_FIELDS) {
    if (typeof t[f] !== "string" || !t[f].trim()) err(`${where}: missing ${f}`);
  }
  if (typeof t.id_answer !== "string" || !t.id_answer.trim()) err(`${where}: missing id_answer`);
  else {
    const n = words(t.id_answer);
    if (n < 60 || n > 110) err(`${where}: id_answer is ${n} words (must be 60–110)`);
  }
  for (const r of t.related ?? []) {
    if (r === t.id) err(`${where}: relates to itself`);
    else if (!termIds.has(r)) err(`${where}: related "${r}" doesn't resolve`);
  }
  if (!SOURCES.has(t.source)) err(`${where}: bad source "${t.source}"`);
  if (t.notes_differ != null && (typeof t.notes_differ !== "string" || !t.notes_differ.trim()))
    err(`${where}: notes_differ must be a non-empty string or null`);
  if (typeof t.verified !== "boolean") err(`${where}: verified must be true/false`);
  if (t.verified === false && !t.verify_note) err(`${where}: unverified terms need a verify_note`);
}

// --- every unit has at least 8 terms
const perUnit = new Map();
for (const t of terms) perUnit.set(t.unit, (perUnit.get(t.unit) ?? 0) + 1);
for (let n = 1; n <= 11; n++) {
  const c = perUnit.get(n) ?? 0;
  if (c < 8) err(`Unit ${n} has only ${c} terms (needs ≥ 8)`);
}

// --- events
for (const ev of events) {
  const where = `event "${ev.id}"`;
  if (!Number.isInteger(ev.year)) err(`${where}: missing or non-integer year`);
  else if (ev.year < 1517 || ev.year > 1979) err(`${where}: year ${ev.year} outside 1517–1979`);
  if (ev.year_end != null && !(Number.isInteger(ev.year_end) && ev.year_end >= ev.year))
    err(`${where}: year_end must be an integer ≥ year`);
  if (!LANES.has(ev.lane)) err(`${where}: missing or bad lane "${ev.lane}"`);
  if (!ev.label) err(`${where}: missing label`);
  if (!unitIds.has(ev.unit)) err(`${where}: unit ${ev.unit} doesn't exist`);
  if (ev.term != null && !termIds.has(ev.term)) err(`${where}: term "${ev.term}" doesn't resolve`);
  if (ev.term == null) warn(`${where}: no linked term card`);
}

// --- errata guard: errors from notes/HIST211_errata.md must never come back.
// A hit is ignored when "not"/"never" appears in or just before the match
// (e.g. a date note saying "1816, not 1814").
const ERRATA = [
  [/\bSwedish\b/i, "Zwingli was Swiss, not Swedish"],
  [/\b1556\b/, "Luther's new church: 1526, not 1556"],
  [/\b1814\b/, "AME Church: 1816, not 1814"],
  [/born (in |at )?Palmyra/i, "Joseph Smith was born in Sharon, Vermont"],
  [/44\s*(of|\/)\s*50/, "FDR 1932: 42 of 48 states"],
  [/100,000\+?\s*members/i, "Second KKK: about 4–5 million members"],
  [/(?<!John )\bPaul II\b/, "Vatican II pope: Paul VI"],
  [/72,000/, "Megachurch = 2,000+ weekly attendance"],
  [/2,000\+?\s*denominations/i, "Federal Council of Churches: about 32 denominations"],
  [/Charles (8th|VIII)/i, "Henry VIII, not Charles"],
  [/Methodist (revival|camp meeting) in Kentucky/i, "Cane Ridge was Presbyterian-led and multi-denominational"],
  [/French priest|Maurin, a (French )?priest/i, "Peter Maurin was a layman"],
  [/Distributivis/i, "The term is Distributism"],
  [/marri(ed|es)[^.]{0,30}Olcott/i, "Blavatsky met Olcott; they never married"],
  [/Irish (tradition|custom)[^.]{0,30}cross/i, "Cross burning: a Scottish custom"],
  [/color doesn't matter/i, "Turner declared \"God is a Negro\""],
  [/President of Ottawa/i, "The Canadian government bought Rupert's Land"],
  [/Wovoka[^.]{0,30}1836/, "Wovoka: c. 1856–1932"],
  [/1850'?s[^.]{0,40}fraud|fraud[^.]{0,40}1850'?s/i, "Spiritualist fraud exposures were mostly 1880s"],
  [/Mississippi (district|federal) court/i, "Green v. Connally: D.C. district court"],
  [/Hutchinson[^.]{0,60}\b1650/, "Hutchinson: 1637"],
  [/18th[- ]century (missionary|revivalist)/i, "Finney: early 19th-century revivalist"],
  [/must be Christian to/i, "NC bars those who deny \"the being of Almighty God\""],
  [/\bConstitution\b[^.;]{0,25}\b1791\b/, "Constitution 1788; Bill of Rights 1791"],
  [/Baptist (preacher|minister) in Connecticut/i, "Backus's church was in Middleborough, Massachusetts"],
  [/stability in France/i, "Religion helped keep Canada stable"],
  [/African Episcopal Methodist/i, "African Methodist Episcopal"],
  // corrections made in the accuracy pass (Dec 1)
  [/eve of (his )?ordination/i, "Calvin was never ordained"],
  [/saves? babies automatically/i, "Calvin: elect infants are saved, not all infants"],
  [/(early|mid) 1840s[^.]{0,40}famine|famine[^.]{0,40}early 1840s/i, "Irish Famine: 1845–52"],
  [/(died out|faded) after (Blavatsky|her death)/i, "Theosophy outlived Blavatsky"],
  [/stop(ped)? Ottawa/i, "Red River ended in the negotiated Manitoba Act (1870)"],
  [/book,? The Shorter Way|The Shorter Way \(/i, "Palmer's book is The Way of Holiness (1843)"],
  [/10% (of people )?(attended|attendance)/i, "1776 church adherence ≈ 17% (Finke & Stark)"],
];
const negated = (text, m) => /\b(not|never)\b/i.test(text.slice(Math.max(0, m.index - 20), m.index) + m[0]);

const scan = (obj, where) => {
  for (const [k, v] of Object.entries(obj)) {
    // notes_differ deliberately quotes what the notes got wrong
    if (typeof v !== "string" || k === "notes_differ") continue;
    for (const [re, fix] of ERRATA) {
      const m = re.exec(v);
      if (m && !negated(v, m)) err(`${where}.${k}: errata hit "${m[0]}" (${fix})`);
    }
  }
};
terms.forEach((t) => scan(t, `term "${t.id}"`));
events.forEach((ev) => scan(ev, `event "${ev.id}"`));
units.forEach((u) => u.takeaways?.forEach((s, i) => scan({ [`takeaways[${i}]`]: s }, `unit ${u.id}`)));

// Errata the patterns above can't express cleanly:
const byId = Object.fromEntries(terms.map((t) => [t.id, t]));
const text = (id) => (byId[id] ? W_FIELDS.concat("id_answer").map((f) => byId[id][f]).join(" ") : "");
if (byId["richard-rubenstein"] && !/reject/i.test(text("richard-rubenstein")))
  err(`term "richard-rubenstein": must say he REJECTED the punishment view`);
if (/(didn't|did not) believe in predestination/i.test(text("george-whitefield")))
  err(`term "george-whitefield": Whitefield DID believe in predestination`);
if (byId["anne-hutchinson"] && !/1637/.test(byId["anne-hutchinson"].when))
  err(`term "anne-hutchinson": when must be 1637`);

// --- the Dive: structure, tiers, and every written alias resolves to its own answer
const { dive = [] } = data;
{
  const course = { ...data, termById: new Map(terms.map((t) => [t.id, t])) };
  const seen = new Set();
  for (const pr of dive) {
    const where = `dive "${pr.id}"`;
    if (seen.has(pr.id)) err(`${where}: duplicate id`);
    seen.add(pr.id);
    if (!pr.text?.trim()) err(`${where}: no text`);
    if (!/\*[^*]+\*/.test(pr.text)) warn(`${where}: no *condition* marked in the text`);
    if (pr.answers.length < 5) err(`${where}: only ${pr.answers.length} answers (needs ≥ 5)`);
    const tiers = new Set(pr.answers.map((a) => a.tier));
    for (const a of pr.answers) if (!TIERS[a.tier]) err(`${where}: "${a.name}" has bad tier ${a.tier}`);
    if (!tiers.has(1)) warn(`${where}: no Plankton (tier 1) answer`);
    if (Math.max(...tiers) < 5) err(`${where}: needs at least one Deep Cut or Leviathan`);
    for (const a of [...pr.answers, ...pr.wrong]) if (a.term && !termIds.has(a.term)) err(`${where}: term "${a.term}" doesn't resolve`);
    const check = makeMatcher(pr, course);
    for (const a of pr.answers) {
      for (const s of [a.name, ...a.aliases]) {
        const r = check(s);
        if (r.status !== "accept" || r.answer !== a) err(`${where}: "${s}" should score "${a.name}" but got ${r.status === "accept" ? `"${r.answer.name}"` : `rejected (${r.reason})`}`);
      }
    }
    for (const w of pr.wrong) {
      for (const s of [w.name, ...w.aliases].filter(Boolean)) {
        const r = check(s);
        if (r.status !== "reject" || !r.reason.endsWith(w.reason)) err(`${where}: wrong answer "${s}" should be rejected with its reason`);
      }
    }
  }
}

// --- report
const vFalse = terms.filter((t) => !t.verified).length;
const rebuilt = terms.filter((t) => t.source === "rebuilt").length;
console.log(`course.json: ${terms.length} terms, ${events.length} events, ${units.length} units, ${themes.length} themes`);
console.log(`  terms per unit: ${[...Array(11)].map((_, i) => `${i + 1}:${perUnit.get(i + 1) ?? 0}`).join("  ")}`);
console.log(`  dive prompts: ${dive.length} · answers: ${dive.reduce((n, p) => n + p.answers.length, 0)}`);
console.log(`  verified:false ${vFalse} · source:rebuilt ${rebuilt}`);
const wc = terms.map((t) => words(t.id_answer ?? ""));
console.log(`  id_answer words: min ${Math.min(...wc)}, max ${Math.max(...wc)}, avg ${Math.round(wc.reduce((a, b) => a + b, 0) / wc.length)}`);
for (const w of warnings) console.log(`  warn: ${w}`);
if (errors.length) {
  console.error(`\n✗ ${errors.length} error(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log("\n✓ All checks passed.");
