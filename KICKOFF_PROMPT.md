Paste this into Claude Code from inside the `hist211-study-tool` folder:

---

I'm building a study website for a friend's HIST 211 final (North American religious history, US + Canada). It'll be hosted on GitHub Pages.

Read `BUILD_SPEC.md` first. It has the exam format, the feature list in priority order, the data model, tech constraints, and the build order. The course content is in `notes/`. `notes/course_note_sheet.md` is the source of truth and is already corrected, and `notes/HIST211_errata.md` lists errors that must never come back.

Start with step 1 only: generate `data/course.json` from the note sheet, write `scripts/validate.mjs`, and run it. Then show me 10 sample terms and 10 sample events so I can check accuracy and the tone of the ID answers before you build any UI. Don't invent facts. Anything not in the notes gets `"verified": false`.

After I approve the data, work through the rest of the build order one step at a time, checking in after each.
