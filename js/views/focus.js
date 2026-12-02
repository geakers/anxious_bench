// #/focus — the global filter, as its own tab.
import { renderFocusControls, rememberFocus } from "../filter.js";
import { html, setHTML, $ } from "../util.js";

export default {
  title: "Focus",
  render(main) {
    setHTML(main, html`
      <div class="view-head"><h1>Focus</h1></div>
      <p class="lede">Narrow what you study. The focus applies everywhere: terms, timeline, flashcards, exports and the exam.</p>
      <div id="focus-controls"></div>
      <p class="focus-go"><a class="btn btn-primary" href="#/terms">Show these terms →</a></p>
    `);
    renderFocusControls($("#focus-controls", main));
  },
  update(main, change) {
    const root = $("#focus-controls", main);
    if (!root || change.quiet) return;
    const restore = rememberFocus(root);
    renderFocusControls(root);
    restore();
  },
};
