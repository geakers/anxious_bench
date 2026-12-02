# HIST 211 Study Tool — Build Spec

A static study site for one student's HIST 211 final, hosted on **GitHub Pages**. It has no backend, no accounts, and no build step. It opens fast on a laptop or phone.

## The exam it prepares for
- **Part 1: Essays (120 min).** Answer 2 prompts, each with a thesis and 3+ points. **Every essay needs Canadian content.**
- **Part 2: Term IDs (60 min).** Pick 5 of 8 terms. For each: who/what, when, where, why it matters. If a term has several dates, pick one and justify it.
- Sample prompt: *Compare and contrast 3 revivals, rebellions, and/or religious controversies in North American religious history. What ideas and anxieties did the people involved share? What divided them? Why were they so important?*

## Source material (in `notes/`)
| File | Role |
|---|---|
| `course_note_sheet.md` | **Source of truth.** Already corrected, organized into 11 units + a timeline + essay themes |
| `HIST211_errata.md` | Errors found in the raw notes. The note sheet already applies these. Never reintroduce them |
| `HIST211_notes_p1/p2_transcript.md`, `Brians_notes_transcript.md` | Raw transcripts. Use only for extra detail the note sheet left out, and check any such detail against the errata |

**Accuracy rules.** Don't add facts that aren't in the note sheet or transcripts. If something needs a fact from outside them, set `"verified": false` on the item and leave a TODO comment. The Vatican II / Quiet Revolution section was rebuilt from general knowledge (that notebook page was unreadable), so mark those items `"source": "rebuilt"`.

> **Update (Dec 1, owner):** accuracy beats fidelity to the notes. Cards may add well-established facts (dates, places, names) and must correct errors in the notes. When a card departs from what the lecture notes say, its `notes_differ` field explains how, so the student knows what the lecture said. `verified: false` now means "still uncertain after checking," not "not in the notes."

---

## Must-have features (owner's priorities)

### 1. Timeline (explicitly requested)
- Two **lanes: United States and Canada**, plus an "Both / Europe" lane for the Reformation era.
- Spans 1517–1979. Scroll and zoom by era. **Units shade the background** so the course structure is visible.
- Click an event to open its term card (same card as flashcards), with a **★ Weak** toggle.
- **Quiz mode:** "Put these 5 in order" (drag to sort; pulls events from the current filter). Also "Which came first?" pairs. Missed items get offered for the weak list.
- Respects the global filter (below).

### 2. Mark weak topics → a weak list that can be exported
- Every term card, timeline event and unit has a **★ Weak** toggle.
- Flashcards self-grade with **Got it / Shaky / Missed**. Shaky or Missed asks "Add to weak list?" (one tap). Missing the same card twice adds it automatically.
- A **Weak List page** groups items by unit and shows how often each was missed. Each item can be removed or noted.
- **Export options:**
  - **Copy as Markdown.** Headings per unit, each term with who/what/when/where/why, ready to paste into Google Docs/Notion and reformat.
  - **Copy plain text.** The same content with no markup.
  - **Download Anki file (.txt, tab-separated).** Start with the header lines `#separator:tab`, `#html:true`, `#tags column:3`. Columns: Front = term, Back = the ID paragraph plus the who/what/when/where/why fields as HTML, Tags = `hist211 unit-N theme-x`. One file covers either the weak list or the current filter.
  - **Download CSV** as a generic fallback.

### 3. Focus by unit or topic
- A **global filter bar** that persists across modes: **Unit** (multi-select, 1–11), **Theme** (multi-select, from the essay themes), **Country** (US / Canada / Both), and a **Weak only** toggle.
- Every mode uses the filter. Show a count, e.g. "42 terms in focus."
- Unit chips show progress, e.g. "Unit 5: 18/24 confident."

### 4. Saving + backup
- Progress lives in `localStorage` under one key (`hist211.progress.v1`) with a schema version.
- Show a **"Saved ✓"** indicator. If storage throws an error (private mode, blocked), show a clear warning banner.
- **Export / Import progress** as a JSON backup. Import merges into existing progress or replaces it, after a confirmation.

## Should-have (build after the must-haves work)
5. **ID drill / Exam mode.** Deal 8 terms from the filter, pick 5, run a 60:00 timer, type a paragraph per term. Then reveal the model answer next to a who/what/when/where/why checklist the student ticks off to grade himself.
6. **Essay builder.** Pick a prompt, choose 3 episode cards; it **won't finish until ≥1 Canadian episode is included**. Fill in the thesis formula (in the note sheet). Optional 60-min timer. Drafts save.
7. **Flashcards with spacing.** Missed cards come back sooner (a simple Leitner box is enough).

## Nice-to-have
8. **Spectrum games:** reformers conservative ↔ radical; the three millennial views; Jewish movements traditional → progressive.
9. **Aid sheet builder.** The student is allowed 1 side of 1 page, no essay outlines. Pick starred items and lay them out on a printable one-page sheet (print CSS).

---

## Data model (`data/course.json`)
```jsonc
{
  "units": [
    { "id": 1, "title": "The Reformation", "dates": "Aug 20", "takeaways": ["..."] }
  ],
  "themes": [
    { "id": "authority", "title": "Authority: individual vs. institution" }
  ],
  "terms": [
    {
      "id": "anne-hutchinson",
      "term": "Anne Hutchinson",
      "type": "person",            // person | event | concept | group | document | place | court-case
      "unit": 2,
      "themes": ["authority", "dissent"],
      "country": "US",             // US | Canada | Both | Europe
      "who_what": "Puritan midwife who held theology meetings in Boston...",
      "when": "Tried 1637",
      "where": "Massachusetts Bay Colony (Boston)",
      "why": "Antinomian challenge to clerical authority; shows Puritan limits on dissent...",
      "id_answer": "A model 4–6 sentence ID paragraph in the exam's format.",
      "related": ["roger-williams", "mary-dyer", "antinomianism"],
      "date_pick_note": "Use 1637 (trial), not her death in 1643, since the trial is what made her significant.",
      "source": "notes",           // notes | rebuilt
      "verified": true
    }
  ],
  "events": [
    { "id": "e-1637-hutchinson", "year": 1637, "year_end": null, "label": "Anne Hutchinson tried and banished",
      "lane": "US", "unit": 2, "term": "anne-hutchinson" }
  ],
  "essay_prompts": ["Compare and contrast 3 revivals, rebellions, and/or religious controversies..."]
}
```
- Expect roughly **150–200 terms** and **60–80 events**. Every bolded name or term in the note sheet becomes a term. Every row of the Master timeline becomes an event.
- Keep `id_answer` to **60–110 words**, written the way a strong student would answer under time pressure.
- Add a small `scripts/validate.mjs` (Node, no dependencies). It checks that every id is unique, every `related`/`term` reference resolves, every term has all four W fields, every unit 1–11 has at least 8 terms, and every event has a year and lane.

## Tech constraints
- **Plain HTML/CSS/JS** (ES modules). No framework, no bundler, no npm runtime dependencies. Files: `index.html`, `css/styles.css`, `js/*.js`, `data/course.json`.
- Load data with `fetch('data/course.json')`. This works on GitHub Pages. For local testing, use `python3 -m http.server`, not double-click.
- Responsive. The timeline must be usable on a phone (vertical layout on narrow screens is fine).
- Hash routing (`#/timeline`, `#/weak`, `#/cards`, …) so Pages needs no server config.
- Keyboard shortcuts on flashcards (space = flip, 1/2/3 = grade).
- Clean, calm, readable design (body text ≥16px), dark mode via `prefers-color-scheme`.

## Deploy
- Repo root serves the site, with a GitHub Pages source of `main` / root. Include a README with the live URL and a 3-line "how to use."
- GitHub Pages on a **free personal account requires a public repo**. That's fine here since it's course notes. With GitHub Pro (free through the GitHub Student Developer Pack) the repo can be private and still publish.

## Build order (stop and show the owner after each)
1. Generate `data/course.json` from the note sheet and run the validator. **Show a sample of 10 terms and 10 events for review before building UI.**
2. App shell, global filter bar, term card, saving + backup.
3. Timeline (lanes, unit shading, click → card, quiz mode).
4. Weak list page + all four exports. Test the Anki file by importing it into Anki.
5. Flashcards with self-grade → weak-list hook.
6. Exam mode, essay builder, then nice-to-haves if time allows.
7. Push to GitHub, enable Pages, and confirm the live URL works on desktop and phone.
