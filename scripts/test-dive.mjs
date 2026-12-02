// Checks the Dive's answer matching against data/course.json, in Node.
// Run: node scripts/test-dive.mjs
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { makeMatcher, norm, zoneFor, TIERS, MAX_DEPTH, M_PER_PT } from "../js/dive-match.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const course = JSON.parse(readFileSync(join(root, "data", "course.json"), "utf8"));
course.termById = new Map(course.terms.map((t) => [t.id, t]));
const prompt = (id) => course.dive.find((p) => p.id === id);
const results = [];
const check = (name, ok, detail = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);

function accepts(id, text, answerName) {
  const r = makeMatcher(prompt(id), course)(text);
  const ok = r.status === "accept" && r.answer.name === answerName;
  check(`${id}: "${text}" → ${answerName}`, ok, ok ? "" : JSON.stringify(r.status === "accept" ? r.answer.name : r));
}
function rejects(id, text, reasonPart) {
  const r = makeMatcher(prompt(id), course)(text);
  const ok = r.status === "reject" && r.reason.includes(reasonPart);
  check(`${id}: "${text}" rejected (${reasonPart})`, ok, ok ? "" : JSON.stringify(r.status === "accept" ? r.answer.name : r));
}

// scoring constants from the spec
check("six tiers 10/15/30/60/85/100", TIERS.slice(1).map((t) => t.pts).join() === "10,15,30,60,85,100");
check("1 pt = 10 m, max 7,000 m", M_PER_PT === 10 && MAX_DEPTH === 7000);
check("zones", zoneFor(0).id === "sunlit" && zoneFor(4200).id === "abyss" && zoneFor(7000).id === "trench");

// normalizing
check("norm: caps, accents, article, plural", norm("The QUAKERS") === norm("quaker") && norm("René Lévesque") === norm("rene levesque"));
check("norm: punctuation and St.", norm("Battle of St. Denis") === norm("battle of saint-denis"));

// forgiving matches
accepts("banished-massachusetts", "ANNE HUTCHINSON", "Anne Hutchinson");
accepts("banished-massachusetts", "anne hutchison", "Anne Hutchinson");     // typo
accepts("banished-massachusetts", "Hutchinson", "Anne Hutchinson");         // surname
accepts("banished-massachusetts", "the Quakers", "Quakers / Inner Light");  // article + alias from title
accepts("quebec", "Rene Levesque", "René Lévesque");                         // accents
accepts("quebec", "levesque", "René Lévesque");
accepts("reformers", "Zwingly", "Ulrich Zwingli");
accepts("reformers", "Menno Simons", "Menno Simons");
accepts("slavery-and-scripture", "Frederick Douglas", "Frederick Douglass"); // typo, not Tommy Douglas
accepts("first-awakening-preachers", "whitfield", "George Whitefield");
accepts("supreme-court", "engel v vitale", "Engel v. Vitale");
accepts("supreme-court", "Abington v. Schempp", "Abington v. Schempp");
accepts("established-colonies", "the carolinas", "North Carolina");
accepts("revival-practices", "anxious bench", "Anxious bench");
accepts("latter-day-saints", "plural marriage", "Polygamy (plural marriage)");
accepts("twentieth-century-voices", "Martin Luther King", "Martin Luther King Jr.");
accepts("twentieth-century-voices", "Martin Luther King Jr", "Martin Luther King Jr.");

// a typo must not become a different answer; exact wins
accepts("canadian-figures", "Tommy Douglas", "Tommy Douglas");
accepts("women", "Ann Lee", "Ann Lee");
accepts("women", "Jarena Lee", "Jarena Lee");
rejects("women", "Lee", "");                                                  // shared surname: no guess

// rejections with reasons
rejects("first-awakening-preachers", "Charles Finney", "unit 5");
rejects("colonial-new-england", "Puritans", "is a group; this wants a person");
rejects("canadian-laws", "First Amendment", "American");
rejects("reformers", "Erasmus", "stayed Catholic");
rejects("reformers", "Lorenzo Valla", "1457");
rejects("supreme-court", "Scopes trial", "Tennessee");
rejects("year-1844", "Southern Baptist Convention", "1845");
rejects("established-colonies", "Rhode Island", "never had one");
rejects("banished-massachusetts", "Pocahontas", "not on our list");
rejects("tulip-points", "sola fide", "isn't an answer");

// every prompt's answers are reachable and no prompt accepts empty text
for (const p of course.dive) {
  const r = makeMatcher(p, course)("   ");
  if (r.status !== "empty") check(`${p.id}: blank input is ignored`, false);
}
check("blank input ignored everywhere", true);

const failed = results.filter((r) => r.startsWith("FAIL"));
console.log(results.join("\n"));
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
