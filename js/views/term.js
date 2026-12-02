// #/term/:id — a term card as a full page (deep links, "Open as page").
import { getCourse } from "../data.js";
import { cardHTML, wireCard, syncWeakButtons } from "../card.js";
import { html, setHTML } from "../util.js";

let currentId = null;

export default {
  title: "Term",
  render(main, [id]) {
    currentId = id;
    const t = getCourse().termById.get(id);
    if (!t) {
      setHTML(main, html`<div class="empty"><h1>Term not found</h1><p><a href="#/terms">Back to all terms</a></p></div>`);
      return;
    }
    this.title = t.term;
    setHTML(main, html`
      <p class="crumbs"><a href="#/terms">← All terms</a></p>
      <div class="card-page">${cardHTML(t, { headingTag: "h1" })}</div>
    `);
    wireCard(main);
  },
  update(main, change) {
    if (change.type === "term" && change.id === currentId) syncWeakButtons(main, currentId);
    else if (change.type === "import") this.render(main, [currentId]);
    // filter changes don't affect a single card
  },
};
