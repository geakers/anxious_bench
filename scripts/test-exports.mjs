// Checks the four export formats against data/course.json, in Node.
// The Anki file is also parsed with Python's csv module (tab-delimited,
// standard quoting), which reads quoted fields the way Anki's importer does.
// Run: node scripts/test-exports.mjs
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { toMarkdown, toPlainText, toAnki, toCSV, CSV_COLUMNS } from "../js/exporters.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const course = JSON.parse(readFileSync(join(root, "data", "course.json"), "utf8"));
const results = [];
const check = (name, ok, detail = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);

const byId = Object.fromEntries(course.terms.map((t) => [t.id, t]));
// A mix with quotes, ampersands-free names, accents, dashes, a note with a tab and newline.
const pick = ["anne-hutchinson", "city-on-a-hill", "laicite", "louis-riel", "the-way-of-holiness", "richard-rubenstein"];
const items = pick.map((id, i) => ({ term: byId[id], misses: i % 3, note: i === 0 ? 'Trial 1637\tnot "1650s"\nremember Cotton' : "", viaUnit: false }));
const ctx = { units: course.units, title: "HIST 211 weak list", scopeLabel: "Weak list", starredUnits: [7],
  events: course.events.filter((e) => e.id === "e-1848-seneca-falls-convention") };

// ---------------- Markdown
const md = toMarkdown(items, ctx, new Date("2026-12-01T12:00:00Z"));
check("markdown: title + per-unit headings", md.startsWith("# HIST 211 weak list") && md.includes("## Unit 2: English colonies") && md.includes("## Unit 7: Civil War and civil religion ★"));
check("markdown: each term has the four W's", items.every(({ term }) => md.includes(`### ${term.term}`)) && (md.match(/\*\*Why it matters:\*\*/g) || []).length === items.length);
check("markdown: starred unit lists takeaways", md.includes("_Whole unit starred. Takeaways:_"));
check("markdown: timeline event included", md.includes("Seneca Falls Convention _(timeline event)_"));
check("markdown: note flattened to one line", md.includes("**My note:** Trial 1637\tnot \"1650s\" / remember Cotton"));
check("markdown: misses shown", md.includes("**Missed:** 1×"));

// ---------------- Plain text
const txt = toPlainText(items, ctx, new Date("2026-12-01T12:00:00Z"));
check("plain text: no markdown markup", !/[#*_]{1,3}\S/.test(txt.replace(/U\d/g, "")) && !txt.includes("**"));
check("plain text: unit headings + W fields", txt.includes("UNIT 2: English colonies") && txt.includes("  When: "));

// ---------------- Anki
const anki = toAnki(items);
const lines = anki.trimEnd().split("\n");
check("anki: three header lines first", lines[0] === "#separator:tab" && lines[1] === "#html:true" && lines[2] === "#tags column:3");
check("anki: one line per card", lines.length === 3 + items.length, `${lines.length - 3} cards`);
check("anki: no raw newlines inside fields", lines.slice(3).every((l) => !l.includes("\r")));
const dir = mkdtempSync(join(tmpdir(), "ab-anki-"));
const ankiPath = join(dir, "anki.txt");
writeFileSync(ankiPath, anki);
const parsed = JSON.parse(execFileSync("python3", ["-I", "-c", `
import csv, json, sys
rows = [r for r in csv.reader(open(sys.argv[1], encoding="utf-8"), delimiter="\\t") if r and not r[0].startswith("#")]
print(json.dumps(rows))`, ankiPath]).toString());
check("anki: every row parses to exactly 3 fields", parsed.length === items.length && parsed.every((r) => r.length === 3), parsed.map((r) => r.length).join(","));
check("anki: front is the term", parsed[0][0] === byId["anne-hutchinson"].term && parsed[1][0] === byId["city-on-a-hill"].term);
check("anki: back has ID answer + W fields as HTML", parsed[0][1].startsWith("<p>") && parsed[0][1].includes("<b>Who/what:</b>") && parsed[0][1].includes("<b>Why it matters:</b>") && parsed[0][1].includes(byId["anne-hutchinson"].id_answer.slice(0, 40)));
check("anki: quotes survive round trip", parsed[0][1].includes('not "1650s"'));
check("anki: tags = hist211 unit-N theme-x", parsed[0][2] === "hist211 unit-2 theme-authority" && parsed[3][2].startsWith("hist211 unit-7 theme-"));
check("anki: accents intact", parsed[2][0] === "Laïcité");

// Full deck: every term must parse cleanly.
const all = course.terms.map((t) => ({ term: t, misses: 0, note: "", viaUnit: false }));
writeFileSync(ankiPath, toAnki(all));
const allRows = JSON.parse(execFileSync("python3", ["-I", "-c", `
import csv, json, sys
rows = [r for r in csv.reader(open(sys.argv[1], encoding="utf-8"), delimiter="\\t") if r and not r[0].startswith("#")]
print(json.dumps([len(r) for r in rows]))`, ankiPath]).toString());
check("anki: all 233 terms parse to 3 fields", allRows.length === course.terms.length && allRows.every((n) => n === 3));

// ---------------- CSV
const csv = toCSV(items, ctx, (id) => id === "anne-hutchinson");
const csvPath = join(dir, "out.csv");
writeFileSync(csvPath, csv);
const csvRows = JSON.parse(execFileSync("python3", ["-I", "-c", `
import csv, json, sys
print(json.dumps(list(csv.reader(open(sys.argv[1], encoding="utf-8-sig", newline="")))))`, csvPath]).toString());
check("csv: BOM + header row", csv.startsWith("﻿") && csvRows[0].join() === CSV_COLUMNS.join());
check("csv: one row per item, all columns", csvRows.length === items.length + 1 && csvRows.every((r) => r.length === CSV_COLUMNS.length));
check("csv: multi-line note round-trips", csvRows[1][CSV_COLUMNS.indexOf("note")] === items[0].note && csvRows[1][CSV_COLUMNS.indexOf("starred")] === "yes");

console.log(results.join("\n"));
const failed = results.filter((r) => !r.startsWith("PASS")).length;
console.log(failed ? `\n✗ ${failed} failed` : "\n✓ All export checks passed.");
process.exit(failed ? 1 : 0);
