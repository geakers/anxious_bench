// Export builders. Pure functions (no DOM), so scripts/test-exports.mjs can
// run them in Node against data/course.json.
//
// items: [{ term, misses, note, viaUnit }]   (term = a course.json term)
// ctx:   { units: [{id,title,takeaways}], themesById: Map, title, scopeLabel,
//          starredUnits: number[], events: [{ label, year, year_end, unit }] }

const W = [
  ["who_what", "Who/what"],
  ["when", "When"],
  ["where", "Where"],
  ["why", "Why it matters"],
];
const years = (e) => (e.year_end ? `${e.year}–${e.year_end}` : String(e.year));
const dateStr = (d) => d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });

function groupByUnit(items, ctx) {
  return ctx.units
    .map((u) => ({
      unit: u,
      items: items.filter((i) => i.term.unit === u.id),
      events: (ctx.events ?? []).filter((e) => e.unit === u.id),
      starred: (ctx.starredUnits ?? []).includes(u.id),
    }))
    .filter((g) => g.items.length || g.events.length || g.starred);
}

const countLine = (items, ctx) =>
  `${items.length} ${items.length === 1 ? "term" : "terms"}${ctx.events?.length ? ` · ${ctx.events.length} timeline ${ctx.events.length === 1 ? "event" : "events"}` : ""}`;

// ---------------------------------------------------------------- Markdown

export function toMarkdown(items, ctx, now = new Date()) {
  const out = [`# ${ctx.title}`, "", `_${ctx.scopeLabel} · ${countLine(items, ctx)} · exported ${dateStr(now)}_`, ""];
  for (const g of groupByUnit(items, ctx)) {
    out.push(`## Unit ${g.unit.id}: ${g.unit.title}${g.starred ? " ★" : ""}`, "");
    if (g.starred) {
      out.push("_Whole unit starred. Takeaways:_", "");
      for (const k of g.unit.takeaways) out.push(`- ${k}`);
      out.push("");
    }
    for (const { term: t, misses, note, viaUnit } of g.items) {
      out.push(`### ${t.term}${viaUnit ? " _(via starred unit)_" : ""}`, "");
      for (const [k, label] of W) out.push(`- **${label}:** ${t[k]}`);
      if (t.date_pick_note) out.push(`- **Date to pick:** ${t.date_pick_note}`);
      if (misses) out.push(`- **Missed:** ${misses}×`);
      if (note?.trim()) out.push(`- **My note:** ${note.trim().replace(/\n+/g, " / ")}`);
      out.push("");
    }
    for (const e of g.events) out.push(`- **${years(e)}:** ${e.label} _(timeline event)_`);
    if (g.events.length) out.push("");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

// ---------------------------------------------------------------- Plain text

export function toPlainText(items, ctx, now = new Date()) {
  const out = [ctx.title.toUpperCase(), `${ctx.scopeLabel} · ${countLine(items, ctx)} · exported ${dateStr(now)}`, ""];
  for (const g of groupByUnit(items, ctx)) {
    const head = `UNIT ${g.unit.id}: ${g.unit.title}${g.starred ? " (whole unit starred)" : ""}`;
    out.push(head, "=".repeat(Math.min(head.length, 72)), "");
    if (g.starred) {
      for (const k of g.unit.takeaways) out.push(`  • ${k}`);
      out.push("");
    }
    for (const { term: t, misses, note, viaUnit } of g.items) {
      out.push(`${t.term}${viaUnit ? " (via starred unit)" : ""}`);
      for (const [k, label] of W) out.push(`  ${label}: ${t[k]}`);
      if (t.date_pick_note) out.push(`  Date to pick: ${t.date_pick_note}`);
      if (misses) out.push(`  Missed: ${misses}×`);
      if (note?.trim()) out.push(`  My note: ${note.trim().replace(/\n+/g, " / ")}`);
      out.push("");
    }
    for (const e of g.events) out.push(`${years(e)}: ${e.label} (timeline event)`);
    if (g.events.length) out.push("");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

// ---------------------------------------------------------------- Anki

const escHTML = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** One field: no tabs or newlines, wrapped in quotes with inner quotes doubled. */
const ankiField = (s) => `"${String(s).replace(/[\t\r\n]+/g, " ").replace(/"/g, '""')}"`;
const tagSafe = (s) => String(s).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");

export function ankiBack(t, note) {
  const rows = W.map(([k, label]) => `<b>${label}:</b> ${escHTML(t[k])}`);
  if (t.date_pick_note) rows.push(`<b>Date to pick:</b> ${escHTML(t.date_pick_note)}`);
  let back = `<p>${escHTML(t.id_answer)}</p><p>${rows.join("<br>")}</p>`;
  if (note?.trim()) back += `<p><i>My note:</i> ${escHTML(note.trim()).replace(/\n+/g, "<br>")}</p>`;
  return back;
}

export function ankiTags(t) {
  return ["hist211", `unit-${t.unit}`, ...t.themes.map((th) => `theme-${tagSafe(th)}`)].join(" ");
}

/** Tab-separated Anki import file. Columns: Front, Back (HTML), Tags. */
export function toAnki(items) {
  const lines = ["#separator:tab", "#html:true", "#tags column:3"];
  for (const { term: t, note } of items) {
    lines.push([ankiField(escHTML(t.term)), ankiField(ankiBack(t, note)), ankiField(ankiTags(t))].join("\t"));
  }
  return lines.join("\n") + "\n";
}

// ---------------------------------------------------------------- CSV

const csvCell = (v) => {
  const s = String(v ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const CSV_COLUMNS = ["unit", "unit_title", "term", "type", "country", "who_what", "when", "where", "why",
  "id_answer", "date_pick_note", "themes", "starred", "misses", "note"];

export function toCSV(items, ctx, isStarred = () => false) {
  const unitTitle = new Map(ctx.units.map((u) => [u.id, u.title]));
  const rows = [CSV_COLUMNS];
  for (const { term: t, misses, note } of items) {
    rows.push([t.unit, unitTitle.get(t.unit), t.term, t.type, t.country, t.who_what, t.when, t.where, t.why,
      t.id_answer, t.date_pick_note ?? "", t.themes.join(" "), isStarred(t.id) ? "yes" : "", misses || "", note ?? ""]);
  }
  // BOM so Excel opens UTF-8 (dashes, accents) correctly; CRLF per RFC 4180.
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
