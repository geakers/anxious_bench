// In-page confirmation dialog (no window.confirm). Resolves to the chosen
// action's value, or null if cancelled.
import { html, setHTML, $, $$ } from "./util.js";

export function confirmDialog({ title, body, actions }) {
  const dlg = $("#confirm-dialog");
  return new Promise((resolve) => {
    setHTML(dlg, html`
      <form method="dialog" class="confirm-body">
        <h2>${title}</h2>
        <div class="confirm-text">${body}</div>
        <div class="confirm-actions">
          <button type="submit" value="" class="btn btn-ghost">Cancel</button>
          ${actions.map((a) => html`<button type="submit" value="${a.value}" class="btn ${a.danger ? "btn-danger" : a.primary ? "btn-primary" : ""}">${a.label}</button>`)}
        </div>
      </form>`);
    const done = () => {
      dlg.removeEventListener("close", done);
      resolve(dlg.returnValue || null);
    };
    dlg.returnValue = "";
    dlg.addEventListener("close", done);
    dlg.showModal();
    $$(".confirm-actions .btn", dlg).at(-1)?.focus();
  });
}
