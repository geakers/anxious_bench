// The Dive: tiers, depth zones and answer matching. Pure functions, no DOM,
// so the validator and tests can import this in Node.

export const TIERS = [
  null,
  { n: 1, name: "Plankton",   pts: 10,  sym: "🫧", blurb: "the first answer almost everyone gives" },
  { n: 2, name: "Too Clever", pts: 15,  sym: "🐡", blurb: "the “obscure” pick everyone else reached for too" },
  { n: 3, name: "Schooler",   pts: 30,  sym: "🐟", blurb: "common, but not the first thing people say" },
  { n: 4, name: "Rare",       pts: 60,  sym: "🐙", blurb: "uncommon but recognizable" },
  { n: 5, name: "Deep Cut",   pts: 85,  sym: "🦑", blurb: "few people would think of it" },
  { n: 6, name: "Leviathan",  pts: 100, sym: "🐋", blurb: "the rarest answers on the sheet" },
];
export const MISS_SYM = "🌊"; // stayed at the surface
export const PROMPTS_PER_DIVE = 7;
export const SECONDS_PER_PROMPT = 25;
export const MAX_TRIES = 3;
export const M_PER_PT = 10;
export const MAX_DEPTH = PROMPTS_PER_DIVE * TIERS[6].pts * M_PER_PT; // 7,000 m

export const ZONES = [
  { id: "sunlit",   name: "sunlit zone",   from: 0 },
  { id: "twilight", name: "twilight zone", from: 600 },
  { id: "midnight", name: "midnight zone", from: 2000 },
  { id: "abyss",    name: "abyssal zone",  from: 4000 },
  { id: "trench",   name: "the trench",    from: 6000 },
];
export const zoneFor = (m) => ZONES.reduce((z, x) => (m >= x.from ? x : z), ZONES[0]);

// ---------- normalizing

const WORD_MAP = { st: "saint", vs: "v", versus: "v", "1st": "first", "2nd": "second", "3rd": "third", jr: "", sr: "" };

function singular(w) {
  if (w.length <= 3) return w;
  if (/ies$/.test(w)) return w.slice(0, -3) + "y";
  if (/(ch|sh|ss|x)es$/.test(w)) return w.slice(0, -2);
  if (/[^su]s$/.test(w)) return w.slice(0, -1);
  return w;
}

/** Case, accents, punctuation, leading article, plurals, "St."/"vs." all ignored. */
export function norm(s) {
  const words = String(s ?? "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’‘`"“”]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .map((w) => (w in WORD_MAP ? WORD_MAP[w] : w))
    .filter(Boolean);
  if (words.length > 1 && ["the", "a", "an"].includes(words[0])) words.shift();
  return words.map(singular).join(" ");
}

/** Optimal string alignment distance, giving up once it passes `max`. */
export function distance(a, b, max = Infinity) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

/** How many typos an alias of this length forgives. */
export const allowance = (len) => (len <= 4 ? 0 : len <= 7 ? 1 : len <= 12 ? 2 : 3);

// ---------- aliases

const lastWord = (s) => s.trim().split(/\s+/).at(-1);

/** Display name for a course term: first "/" part, no parenthetical. */
export function shortName(term) {
  return term.term.split(/\s+\/\s+/)[0].replace(/\s*\([^)]*\)/g, "").replace(/^"|"$/g, "").trim();
}

/**
 * Names a course term should answer to, derived from its title:
 * each "/" part, the part without its parenthetical, a parenthetical with
 * no digits ("Pilgrims"), text before a comma ("JFK"), a person's surname,
 * and each party of a court case. Returns [alias, primary].
 */
export function termAliasStrings(term) {
  const out = [[term.term, true], [shortName(term), true]];
  const parts = term.term.replace(/["“”]/g, "").split(/\s+\/\s+/);
  parts.forEach((part, i) => {
    const bare = part.replace(/\s*\([^)]*\)/g, "").trim();
    out.push([bare, i === 0]);
    for (const m of part.matchAll(/\(([^)]*)\)/g)) if (!/\d/.test(m[1])) out.push([m[1], false]);
    if (bare.includes(",")) out.push([bare.split(",")[0], false]);
    if (term.type === "court-case" && /\sv\.\s/.test(bare)) {
      for (const side of bare.split(/\s+v\.\s+/)) if (!/^united states$/i.test(side)) out.push([side, false]);
    }
  });
  if (term.type === "person") {
    const first = parts[0].replace(/\s*\([^)]*\)/g, "").trim();
    if (first.split(/\s+/).length >= 2) out.push([lastWord(first), false]);
  }
  return out;
}

const indexCache = new WeakMap();
/**
 * Map termId → normalized aliases for every course term. An alias that two
 * terms would share goes to the term whose own name it is, or to neither.
 */
export function courseIndex(course) {
  if (indexCache.has(course)) return indexCache.get(course);
  const claims = new Map(); // alias → [{id, primary}]
  for (const t of course.terms) {
    for (const [a, primary] of termAliasStrings(t)) {
      const k = norm(a);
      if (!k) continue;
      if (!claims.has(k)) claims.set(k, []);
      const list = claims.get(k);
      const have = list.find((c) => c.id === t.id);
      if (have) have.primary ||= primary;
      else list.push({ id: t.id, primary });
    }
  }
  const idx = new Map(course.terms.map((t) => [t.id, []]));
  for (const [k, list] of claims) {
    const owners = list.length === 1 ? list : list.filter((c) => c.primary);
    if (owners.length === 1) idx.get(owners[0].id).push(k);
  }
  indexCache.set(course, idx);
  return idx;
}

// ---------- rejection reasons

const TYPE_WORD = {
  person: "a person", event: "an event", concept: "a concept", group: "a group",
  document: "a document", place: "a place", "court-case": "a court case",
};
const COUNTRY_WORD = { US: "American", Canada: "Canadian", Europe: "European", Both: "US and Canada" };
const orList = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}`);

export function condReason(term, conds = {}, course) {
  const nm = shortName(term);
  if (conds.types && !conds.types.includes(term.type))
    return `${nm} is ${TYPE_WORD[term.type]}; this wants ${orList(conds.types.map((x) => TYPE_WORD[x]))}`;
  if (conds.units && !conds.units.includes(term.unit)) {
    const u = course.units.find((x) => x.id === term.unit);
    return `${nm} is unit ${term.unit}${u ? ` (${u.title})` : ""}`;
  }
  if (conds.countries && !conds.countries.includes(term.country))
    return `${nm} is ${COUNTRY_WORD[term.country] === "US and Canada" ? "about the US and Canada" : COUNTRY_WORD[term.country]}`;
  return `${nm} is on the course, but it isn't an answer to this one`;
}

// ---------- matching

const KIND_RANK = { answer: 0, wrong: 1, course: 2 };

/**
 * Build a checker for one prompt. check(text) returns
 *   { status: "accept", answer, fuzzy }   — answer is the prompt's answer object
 *   { status: "reject", reason }
 *   { status: "empty" }
 */
export function makeMatcher(prompt, course) {
  const idx = courseIndex(course);
  const termById = course.termById ?? new Map(course.terms.map((t) => [t.id, t]));
  const cands = [];
  const add = (strings, kind, ref, derived) => {
    for (const s of strings) {
      const k = norm(s);
      if (k) cands.push({ k, kind, ref, derived });
    }
  };
  const used = new Set();
  for (const a of prompt.answers) {
    add([a.name, ...a.aliases], "answer", a, false);
    if (a.term) { used.add(a.term); add(idx.get(a.term) ?? [], "answer", a, true); }
    if (a.person) add([lastWord(a.name)], "answer", a, true);
  }
  for (const w of prompt.wrong ?? []) {
    add([w.name, ...w.aliases], "wrong", w, false);
    if (w.term) { used.add(w.term); add(idx.get(w.term) ?? [], "wrong", w, true); }
  }
  for (const t of course.terms) if (!used.has(t.id)) add(idx.get(t.id), "course", t, true);

  // Derived aliases (surnames, title parts) that collide with another
  // target are dropped; an author-written alias always beats a derived one.
  const byKey = new Map();
  for (const c of cands) {
    if (!byKey.has(c.k)) byKey.set(c.k, []);
    byKey.get(c.k).push(c);
  }
  const kept = [];
  for (const list of byKey.values()) {
    const refs = new Set(list.map((c) => c.ref));
    if (refs.size === 1) { kept.push(list[0]); continue; }
    const written = list.filter((c) => !c.derived);
    const pool = written.length ? written : list;
    const best = Math.min(...pool.map((c) => KIND_RANK[c.kind]));
    const top = pool.filter((c) => KIND_RANK[c.kind] === best);
    if (new Set(top.map((c) => c.ref)).size === 1) kept.push(top[0]);
  }

  const verdict = (c, fuzzy) => {
    if (c.kind === "answer") return { status: "accept", answer: c.ref, fuzzy };
    if (c.kind === "wrong") {
      const nm = c.ref.name ?? shortName(termById.get(c.ref.term));
      return { status: "reject", reason: `${nm}: ${c.ref.reason}` };
    }
    return { status: "reject", reason: condReason(c.ref, prompt.conds, course) };
  };

  return function check(text) {
    const q = norm(text);
    if (!q) return { status: "empty" };
    const exact = kept.find((c) => c.k === q);
    if (exact) return verdict(exact, false);

    let bestD = Infinity;
    let best = [];
    for (const c of kept) {
      const allow = allowance(c.k.length);
      if (allow === 0) continue;
      const d = distance(q, c.k, allow);
      if (d > allow) continue;
      if (d < bestD) { bestD = d; best = [c]; }
      else if (d === bestD) best.push(c);
    }
    if (!best.length) return { status: "reject", reason: "not on our list" };
    if (new Set(best.map((c) => c.ref)).size > 1) return { status: "reject", reason: "too close to more than one answer: check the spelling" };
    return verdict(best[0], true);
  };
}
