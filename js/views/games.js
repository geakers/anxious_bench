// #/games — spectrum and sorting games.
//   order: drag items along a spectrum (traditional → progressive, etc.)
//   sort:  put each item in the right column
import { html, setHTML, $, $$ } from "../util.js";
import { enableDragSort } from "../quiz.js";

const GAMES = [
  {
    id: "reformers", kind: "order", title: "Reformers: conservative ↔ radical",
    blurb: "Arrange the reformers from most conservative (kept most of Catholicism) to most radical (start over).",
    ends: ["Conservative", "Radical"],
    items: [
      { id: "luther", label: "Martin Luther", why: "Kept the Real Presence and ties to princes; reform the church, don't replace it." },
      { id: "calvin", label: "John Calvin", why: "The middle: Christ spiritually present, predestination, Geneva's church discipline." },
      { id: "anabaptists", label: "Anabaptists / Menno Simons", why: "Believer's baptism, pacifism, separation from the state: start over." },
    ],
  },
  {
    id: "reformer-traits", kind: "sort", title: "Who taught it? Luther, Calvin or the Anabaptists",
    blurb: "Put each idea with the reformer or movement it belongs to.",
    columns: ["Luther", "Calvin", "Anabaptists"],
    items: [
      { label: "95 Theses against indulgences", col: "Luther" },
      { label: "Kept the Real Presence", col: "Luther" },
      { label: "Two Kingdoms; backed the landowners in the Peasants' War", col: "Luther" },
      { label: "“Don't worship the law!”", col: "Luther" },
      { label: "Institutes of the Christian Religion (1536)", col: "Calvin" },
      { label: "Christ spiritually, not physically, present in the Eucharist", col: "Calvin" },
      { label: "Geneva enforces church discipline", col: "Calvin" },
      { label: "“Don't worship false idols!” (the Reformed tradition)", col: "Calvin" },
      { label: "Believer's baptism for consenting adults", col: "Anabaptists" },
      { label: "Pacifism and separation from the state", col: "Anabaptists" },
      { label: "Hunted as treasonous by Catholics and Protestants alike", col: "Anabaptists" },
      { label: "“Don't worship the world!”", col: "Anabaptists" },
    ],
  },
  {
    id: "millennial", kind: "sort", title: "The three millennial views",
    blurb: "When does Christ return, and who held each view?",
    columns: ["Amillennial", "Postmillennial", "Premillennial"],
    items: [
      { label: "The millennium is symbolic; Christ reigns spiritually, not on earth", col: "Amillennial" },
      { label: "The Catholic Church and most Protestant reformers", col: "Amillennial" },
      { label: "Goes back to Augustine", col: "Amillennial" },
      { label: "Christ returns after Christians build a godly millennium", col: "Postmillennial" },
      { label: "Optimistic: most mid-19th-century Protestants", col: "Postmillennial" },
      { label: "Liberal Protestants and the Social Gospel", col: "Postmillennial" },
      { label: "Christ returns in the flesh, any moment; the world gets worse first", col: "Premillennial" },
      { label: "William Miller and the Great Disappointment (1844)", col: "Premillennial" },
      { label: "Darby's dispensationalism and the Rapture", col: "Premillennial" },
      { label: "Joseph Smith and many Puritans", col: "Premillennial" },
    ],
  },
  {
    id: "jewish", kind: "order", title: "Jewish movements: traditional → progressive",
    blurb: "Order the branches of American Judaism by how binding they hold traditional Jewish law.",
    ends: ["Traditional", "Progressive"],
    items: [
      { id: "orthodox", label: "Orthodox", why: "Traditional law (halakha) fully binding." },
      { id: "conservative", label: "Conservative", why: "Law binding but able to develop historically." },
      { id: "reform", label: "Reform", why: "Individual conscience over ritual law; began in 19th-century Germany and the US." },
      { id: "reconstructionist", label: "Reconstructionist", why: "Judaism as an evolving civilization (Mordecai Kaplan)." },
    ],
  },
  {
    id: "us-canada", kind: "sort", title: "US or Canada?",
    blurb: "Revolution vs. evolution: which country does each episode belong to?",
    columns: ["United States", "Canada"],
    items: [
      { label: "Virginia Statute for Religious Freedom (1786)", col: "United States" },
      { label: "Clergy reserves (1791)", col: "Canada" },
      { label: "1st Amendment (1791)", col: "United States" },
      { label: "Battle of Saint-Denis (1837)", col: "Canada" },
      { label: "Know-Nothings in Congress (1854)", col: "United States" },
      { label: "Manitoba Schools Question (1890)", col: "Canada" },
      { label: "Scopes Trial (1925)", col: "United States" },
      { label: "United Church formed (1925)", col: "Canada" },
      { label: "Tommy Douglas and medicare", col: "Canada" },
      { label: "Moral Majority (1979)", col: "United States" },
      { label: "Quiet Revolution (1960–66)", col: "Canada" },
      { label: "Engel v. Vitale (1962)", col: "United States" },
    ],
  },
];

const state = {}; // per game: { order: [...ids] | answers: {i: col}, checked }
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function fresh(g) {
  if (g.kind === "order") {
    let order = shuffle(g.items.map((i) => i.id));
    while (order.join() === g.items.map((i) => i.id).join()) order = shuffle(order); // never pre-solved
    state[g.id] = { order, checked: false };
  } else {
    state[g.id] = { deck: shuffle(g.items.map((_, i) => i)), answers: {}, checked: false };
  }
}

function renderGame(root, g) {
  if (!state[g.id]) fresh(g);
  const st = state[g.id];
  if (g.kind === "order") {
    const byId = Object.fromEntries(g.items.map((i) => [i.id, i]));
    const correct = g.items.map((i) => i.id);
    const right = st.checked ? st.order.filter((id, i) => correct[i] === id).length : 0;
    setHTML(root, html`
      <p class="lede">${g.blurb}</p>
      <div class="spectrum-ends" aria-hidden="true"><span>${g.ends[0]}</span><span>${g.ends[1]}</span></div>
      <ol class="order-list${st.checked ? " is-checked" : ""}">
        ${st.order.map((id, i) => html`<li class="order-item${st.checked ? (correct[i] === id ? " is-right" : " is-wrong") : ""}" data-id="${id}">
          ${st.checked ? "" : html`<span class="order-handle" aria-hidden="true">⠿</span>`}
          <span class="order-text">${byId[id].label}${st.checked ? html`<span class="muted small game-why">${byId[id].why}</span>` : ""}</span>
          ${st.checked ? html`<span class="order-mark">${correct[i] === id ? "✓" : "✗"}</span>`
            : html`<span class="order-move">
              <button type="button" class="icon-btn" data-move="-1" aria-label="Move ${byId[id].label} toward ${g.ends[0]}" ${i === 0 ? "disabled" : ""}>↑</button>
              <button type="button" class="icon-btn" data-move="1" aria-label="Move ${byId[id].label} toward ${g.ends[1]}" ${i === st.order.length - 1 ? "disabled" : ""}>↓</button></span>`}
        </li>`)}
      </ol>
      ${st.checked ? html`<p class="quiz-prompt"><strong>${right} of ${correct.length}</strong> <em>in the right place.</em>${right < correct.length ? html` Correct order: ${correct.map((id) => byId[id].label).join(" → ")}.` : ""}</p>` : ""}
      <div class="quiz-actions">${st.checked
        ? html`<button type="button" class="btn btn-primary" data-again>Play again</button>`
        : html`<button type="button" class="btn btn-primary" data-check>Check</button>`}</div>`);
    const list = $(".order-list", root);
    const sync = () => { st.order = $$(".order-item", list).map((li) => li.dataset.id); renderGame(root, g); };
    $$("[data-move]", root).forEach((b) => b.addEventListener("click", () => {
      const li = b.closest(".order-item");
      const sib = Number(b.dataset.move) < 0 ? li.previousElementSibling : li.nextElementSibling;
      if (!sib) return;
      Number(b.dataset.move) < 0 ? list.insertBefore(li, sib) : list.insertBefore(sib, li);
      sync();
    }));
    if (!st.checked) enableDragSort(list, sync);
  } else {
    const answered = Object.keys(st.answers).length;
    const score = st.checked ? st.deck.filter((i) => st.answers[i] === g.items[i].col).length : 0;
    setHTML(root, html`
      <p class="lede">${g.blurb}</p>
      <ul class="sort-list">
        ${st.deck.map((i) => {
          const it = g.items[i];
          const a = st.answers[i];
          const verdict = st.checked ? (a === it.col ? "is-right" : "is-wrong") : "";
          return html`<li class="sort-item ${verdict}">
            <span class="sort-label">${it.label}</span>
            <span class="segmented sort-choices" role="radiogroup" aria-label="${it.label}">
              ${g.columns.map((c) => html`<button type="button" role="radio" aria-checked="${a === c}" data-answer="${i}" data-col="${c}" ${st.checked ? "disabled" : ""}>${c}</button>`)}
            </span>
            ${st.checked && a !== it.col ? html`<span class="muted small sort-fix">→ ${it.col}</span>` : ""}
          </li>`;
        })}
      </ul>
      ${st.checked ? html`<p class="quiz-prompt"><strong>${score} of ${g.items.length}</strong> <em>correct.</em></p>` : ""}
      <div class="quiz-actions">${st.checked
        ? html`<button type="button" class="btn btn-primary" data-again>Play again</button>`
        : html`<button type="button" class="btn btn-primary" data-check ${answered === g.items.length ? "" : "disabled"}>Check</button>
               <span class="muted small">${answered} of ${g.items.length} placed</span>`}</div>`);
    $$("[data-answer]", root).forEach((b) => b.addEventListener("click", () => {
      st.answers[b.dataset.answer] = b.dataset.col;
      renderGame(root, g);
      $(`[data-answer="${b.dataset.answer}"][data-col="${CSS.escape(b.dataset.col)}"]`, root)?.focus();
    }));
  }
  $("[data-check]", root)?.addEventListener("click", () => { st.checked = true; renderGame(root, g); });
  $("[data-again]", root)?.addEventListener("click", () => { fresh(g); renderGame(root, g); });
}

export default {
  title: "Games",
  render(main, [gameId]) {
    const g = GAMES.find((x) => x.id === gameId) ?? GAMES[0];
    this.title = g.title;
    setHTML(main, html`
      <div class="view-head"><h1>Games</h1></div>
      <nav class="mode-tabs game-tabs" aria-label="Games">
        ${GAMES.map((x) => html`<a href="#/games/${x.id}" ${x.id === g.id ? 'aria-current="page"' : ""}>${x.title.split(":")[0]}</a>`)}
      </nav>
      <h2 class="game-title">${g.title}</h2>
      <div id="game" class="quiz"></div>`);
    renderGame($("#game", main), g);
  },
  update() {},
};

export { GAMES };
