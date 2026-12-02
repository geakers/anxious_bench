// #/backup — storage status, export progress as JSON, import with merge/replace.
import {
  STORAGE_KEY, storageStatus, exportJSON, parseBackup, summarize, getState,
  mergeIn, replaceWith, emptyProgress,
} from "../store.js";
import { confirmDialog } from "../confirm.js";
import { html, setHTML, $, download, today } from "../util.js";

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString() : "never");

function statsHTML(s) {
  return html`<ul class="stat-list">
    <li><strong>${s.weak}</strong> starred terms</li>
    <li><strong>${s.confident}</strong> confident</li>
    <li><strong>${s.touched}</strong> terms studied</li>
    <li><strong>${s.weakUnits}</strong> starred units</li>
  </ul>`;
}

export default {
  title: "Backup",
  render(main) {
    const st = storageStatus();
    const s = summarize(getState());
    setHTML(main, html`
      <div class="view-head"><h1>Backup</h1></div>
      <section class="panel">
        <h2>Saving</h2>
        ${st.ok
          ? html`<p>Progress saves automatically in this browser (<code>${STORAGE_KEY}</code>). Last saved: ${fmtDate(s.updated)}.</p>`
          : html`<p class="callout callout-warn"><strong>This browser isn't saving.</strong> Storage is blocked (private mode or site data turned off), so progress will be lost when you close the tab. Export a backup before you leave.</p>`}
        ${statsHTML(s)}
        <p class="muted small">Progress lives only in this browser on this device. To move it to your phone or another computer, export here and import there.</p>
      </section>

      <section class="panel">
        <h2>Export</h2>
        <p>Download everything (stars, grades, misses, notes, drafts, your focus filter) as a JSON file.</p>
        <button type="button" class="btn btn-primary" id="export-btn">Download backup</button>
      </section>

      <section class="panel">
        <h2>Import</h2>
        <p>Load a backup file. You'll choose whether to <strong>merge</strong> it with what's here or <strong>replace</strong> it.</p>
        <label class="btn file-btn">
          Choose backup file…
          <input type="file" id="import-file" accept="application/json,.json" class="visually-hidden">
        </label>
        <p class="import-msg" id="import-msg" role="status"></p>
      </section>

      <section class="panel">
        <h2>Start over</h2>
        <p>Clear all progress in this browser. Export first if you might want it back.</p>
        <button type="button" class="btn btn-danger" id="reset-btn">Clear all progress</button>
      </section>
    `);

    $("#export-btn", main).addEventListener("click", () => {
      download(`hist211-progress-${today()}.json`, exportJSON(), "application/json");
    });

    const msg = $("#import-msg", main);
    $("#import-file", main).addEventListener("change", async (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (!file) return;
      let incoming;
      try {
        incoming = parseBackup(await file.text());
      } catch (err) {
        msg.textContent = err.message;
        msg.className = "import-msg is-error";
        return;
      }
      const choice = await confirmDialog({
        title: "Import this backup?",
        body: html`
          <p><strong>${file.name}</strong>, saved ${fmtDate(incoming.updated)}</p>
          ${statsHTML(summarize(incoming))}
          <p><strong>Merge</strong> keeps both: for each item the more recent change wins, miss counts take the higher number, and different notes are both kept.</p>
          <p><strong>Replace</strong> throws away the progress in this browser and uses the backup instead.</p>`,
        actions: [
          { label: "Replace", value: "replace", danger: true },
          { label: "Merge", value: "merge", primary: true },
        ],
      });
      if (!choice) { msg.textContent = "Import cancelled."; msg.className = "import-msg"; return; }
      choice === "merge" ? mergeIn(incoming) : replaceWith(incoming);
      // The import re-rendered this view, so look the message element up again.
      const done = $("#import-msg", main);
      done.textContent = choice === "merge" ? "Backup merged." : "Progress replaced with the backup.";
      done.className = "import-msg is-ok";
    });

    $("#reset-btn", main).addEventListener("click", async () => {
      const choice = await confirmDialog({
        title: "Clear all progress?",
        body: html`<p>This removes every star, grade, note and draft in this browser. It can't be undone unless you have a backup.</p>`,
        actions: [{ label: "Clear everything", value: "reset", danger: true }],
      });
      if (choice === "reset") replaceWith(emptyProgress());
    });
  },
  update(main, change) {
    if (change.type === "import") this.render(main);
  },
};
