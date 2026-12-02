# Anxious Bench

Anxious Bench is a static study site for the HIST 211 final (North American religious history, US + Canada). Plain HTML/CSS/JS, no build step, hosted on GitHub Pages.

**Live site:** https://geakers.github.io/anxious_bench/

## How to use
1. Use the **Focus** tab to narrow everything to the units, themes and country you're studying.
2. Tap a term to open its card (who/what, when, where, why, model ID answer) and press **☆ Weak** on anything shaky.
3. Progress saves in this browser automatically. Use **Backup** to export it or move it to another device.

## Run locally
```sh
python3 -m http.server 8765
# open http://localhost:8765
```
Opening `index.html` directly won't work, because the browser blocks `fetch()` of the data file.

## Editing the course data
The editable source is `data/src/*.mjs` (one file per unit, plus `events.mjs` and `meta.mjs`). After editing:
```sh
node scripts/build-data.mjs   # writes data/course.json
node scripts/validate.mjs     # ids, references, 4 W's, word counts, errata guard
```
A card that departs from the lecture notes says how in `notes_differ`. `verified: false` (with a `verify_note`) marks a claim that's in the notes but couldn't be confirmed.

## Tests
```sh
python3 -m http.server 8765 &   # or in a second terminal
node scripts/e2e.mjs            # headless-Chrome smoke test, saves screenshots
```
