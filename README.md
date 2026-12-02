# Anxious Bench

Anxious Bench is a static study site for the HIST 211 final (North American religious history, US + Canada). Plain HTML/CSS/JS, no build step, hosted on GitHub Pages.

**Live site:** https://geakers.github.io/anxious_bench/

## How to use
1. Use the **Focus** tab to narrow everything to the units, themes and country you're studying.
2. Tap a term to open its card (who/what, when, where, why, model ID answer) and press **☆ Weak** on anything shaky.
3. Progress saves in this browser automatically. Use **Backup** to export it or move it to another device.
4. **Dive** is a recall game: seven open prompts ("Name a preacher of the First Great Awakening"), 25 seconds each. Any right answer counts, but rarer right answers score more, shown as depth (1 pt = 10 m, 7,000 m max). The results list every answer, rare ones included. Rounds repeat as often as you like; a prompt doesn't come back until you've seen the whole bank (or the part of it in your Focus units).

## Run locally
```sh
python3 -m http.server 8765
# open http://localhost:8765
```
Opening `index.html` directly won't work, because the browser blocks `fetch()` of the data file.

## Editing the course data
The editable source is `data/src/*.mjs` (one file per unit, plus `events.mjs`, `meta.mjs` and `dive.mjs` for the Dive's prompts and tiered answers). After editing:
```sh
node scripts/build-data.mjs   # writes data/course.json
node scripts/validate.mjs     # ids, references, 4 W's, word counts, errata guard,
                              # and that every Dive alias scores its own answer
```
A card that departs from the lecture notes says how in `notes_differ`. `verified: false` (with a `verify_note`) marks a claim that's in the notes but couldn't be confirmed.

## Tests
```sh
node scripts/test-dive.mjs      # Dive answer matching: typos, accents, rejection reasons
node scripts/test-exports.mjs   # the four weak-list export formats
python3 -m http.server 8765 &   # or in a second terminal
node scripts/e2e.mjs            # headless-Chrome smoke test, saves screenshots
```
