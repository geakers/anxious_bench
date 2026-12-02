# Feature Spec: "Krillion-style" Rare-Answer Dive

> **For Claude Code:** This document describes *what* to build and how it should *feel*. It does not tell you how to build it. Pick the architecture, data format, storage, and component structure that fit the existing codebase. Anything marked **MUST** is what makes this recognizably Krillion. Anything marked **SHOULD** or **COULD** is up to you. Before you write code, read the existing app and tell me how you plan to fit this in: where it lives, what data it needs, and what you'd cut for a first version.

---

## 1. The one-sentence idea

A short daily game with seven open-ended prompts. Each prompt has many correct answers. **Being right only gets you on the board. The less obvious your correct answer, the more points you get.** Points are shown as depth: every point takes you 10 metres deeper into the ocean, and a perfect run reaches the trench floor.

The tension that makes it fun: your first thought is usually what everyone else thinks too. You have about 20–25 seconds to think past it and land on something rarer that you're still sure is correct.

---

## 2. What makes it Krillion (non-negotiables)

If any of these is missing, it isn't Krillion anymore:

1. **Open answers, not multiple choice.** The player types a free-text answer. No options are ever shown before they answer.
2. **Many valid answers per prompt**, each with a **fixed rarity tier** set ahead of time. The same answer scores the same for every player on a given day. Scores are never based on live popularity, and speed never earns points.
3. **Wrong answers score zero, however obscure they are.** An answer that breaks any condition in the prompt is rejected.
4. **Seven prompts per run.** A run is called a "dive."
5. **A short timer on every prompt** (about 20–25 seconds).
6. **Ocean depth stands in for score.** 1 point = 10 m. The deeper you go, the rarer your answers were.
7. **A daily dive that's the same for everyone**, with **one attempt per day**.
8. **After the dive you see the answers.** The player gets to look at what the rare answers were. That's half the fun.

---

## 3. The core loop (one dive)

```
Start screen → "descending…" transition
  → Prompt 1 of 7 (timer running)
      player types answer → submit
        ├─ rejected → short reason shown, input stays, timer keeps running, may retry
        └─ accepted → tier revealed with a flourish, points added, depth animates deeper
      (or timer hits 0 / player skips → 0 points)
  → Prompt 2 … Prompt 7
  → Results screen (final depth, per-prompt breakdown, answer reveal, share)
```

### 3.1 Prompt screen: must show
- Progress: which prompt this is out of seven (e.g. `03 / 07`)
- Running score and running depth (e.g. `240 pts · 2,400 m`)
- The current **depth zone** name (see §6)
- The prompt text, large and clear, with every condition easy to see
- A countdown timer that's easy to read and gets more urgent near the end
- One text input that's **autofocused**. Enter submits.
- A **skip** action

### 3.2 Before each prompt
A short "get ready" moment, such as a 3-2-1 count or a short beat, so the timer doesn't start before the player has read the screen. Exact behavior is up to you.

---

## 4. Prompts

### 4.1 What a good prompt looks like
Every prompt asks the player to **name one specific thing from a large, well-defined set**. Examples of the shape (write your own; don't copy these):

- "Name a country that borders exactly two other countries"
- "Name a type of bread"
- "Name a chemical element whose symbol doesn't start with the same letter as its name"
- "Name a word that contains a double 'o'"
- "Name a U.S. state capital that is not the state's largest city"

A good prompt has:
- **One obvious answer cluster** that most people reach for first
- **A long tail** of answers that are still clearly correct but less likely to come to mind
- **Checkable conditions**: starting letter, length, time period, region, category, spelling rule, and so on
- **One answer type**: a person, place, title, word, or similar. An answer of the wrong type is rejected. Naming a film's director when the prompt asks for a film doesn't count.
- **One specific member, not the category.** "Dogs" is not a breed.

Mix prompt types within a dive: general knowledge, geography, wordplay and spelling rules, pop culture, science, and so on.

### 4.2 Each prompt's answer pool (the data)
Each prompt comes with an **answer list graded from common to rare**. For every accepted answer:
- The **canonical display name**
- **Aliases and alternate spellings** that should match it
- Its **rarity tier**

How rarity gets decided is up to you. Some options:
- **Curated by hand.** An author assigns the tiers.
- **Frequency-based.** Rank by how familiar the word or name is, using word-frequency data or how often it shows up in general text. Rarer in the corpus means a rarer tier.
- **Hybrid.** Start from frequency, then adjust by hand.
- **From play data later.** Re-tier using real player answer distributions. Tiers must still stay fixed within a given day.

---

## 5. Answers, validation, and retries

### 5.1 Matching should be forgiving
Matching **SHOULD** ignore:
- Capitalization
- Accents and diacritics
- Leading articles ("the", "a")
- Simple plural vs. singular
- Extra whitespace and punctuation
- **Small typos.** Use some kind of fuzzy match. Be careful that a typo doesn't turn into a *different* valid answer. When two candidates are close, prefer the exact match.

Aliases **MUST** resolve to the canonical answer. Credit and display always use the canonical name.

### 5.2 Rejections
- A rejected answer **costs only time**. Nothing is subtracted.
- Show a **short, specific reason** when you can: "not a country," "doesn't start with B," "not on our list," "already used" (in modes where that applies).
- Keep the player's text in the input so they can fix a typo quickly.
- Allow **up to 3 tries per prompt** while there's still time.

### 5.3 Valid answers that aren't on the list (COULD)
Sometimes a player gives a correct answer the list doesn't have. Krillion handles this with an automatic "referee." If the referee agrees the answer is valid, it scores in a high tier, since an answer nobody listed is rare almost by definition. Options include an LLM check, a reference lookup, or flagging it for manual review. A plain rejection is also fine for a first version.

### 5.4 Timeout
- If the timer runs out with text still in the box, **SHOULD** check that text as a final submission.
- An empty box or a skip scores **0**. The dive still continues to the next prompt.

---

## 6. Scoring: the six rarity tiers

Every accepted answer falls into exactly one of six tiers with **fixed point values**. The names should have an ocean or krill flavor. These are the reference values, and the tier count and point values **MUST** stay as given:

| # | Tier (reference name) | Points | Depth | Meaning |
|---|---|---|---|---|
| 1 | **Plankton** | 10 | 100 m | The first answer almost everyone gives |
| 2 | **Too Clever** | 15 | 150 m | The "obscure" pick people reach for to seem different. Everyone else had the same idea, so it's barely better than the obvious answer. |
| 3 | **Schooler** | 30 | 300 m | Common, but not the top cluster. Moves with the school. |
| 4 | **Rare** | 60 | 600 m | Uncommon but still recognizable. Seven of these is a great day. |
| 5 | **Deep Cut** | 85 | 850 m | Something few people would think of |
| 6 | **One in a Krillion** | 100 | 1,000 m | The top-tier, specially chosen answers |

- Max score: **7 × 100 = 700 points = 7,000 m**, which is the trench floor.
- **The "Too Clever" tier is a key part of the design.** It punishes the predictable kind of contrarian thinking and is a big reason the game feels smart. Keep it.
- A player only sees an answer's tier **after it's accepted**. Never show tiers or answer lists while a prompt is live.

---

## 7. The depth / ocean theme

This is the game's personality, not decoration.

- Score always appears **as both points and metres**.
- After each accepted answer, the **depth counter animates downward** to the new value.
- The background **gets darker and moves through ocean zones** as the player goes deeper, from sunlit surface blues down to near-black trench. Use names based on real ocean layers, roughly:
  - **Sunlit** (shallow) → **Twilight** → **Midnight** → **Abyss** → **Trench** (at or near 7,000 m)
- The final result is named after the zone where the player ended ("you reached the Midnight Zone · 3,450 m").
- **Tone:** light and a little dry. Lowercase microcopy works well ("descending…", "obvious ones float", "rare answers sink you deeper"). A small krill mascot or bubble particles **COULD** add charm. Don't let decoration slow down the input. Speed of play comes first.

---

## 8. The Daily Dive (main mode)

- **Same seven prompts for everyone** on a given day. Select them deterministically from the date. How you do that is up to you (seeded selection, a pre-built schedule, etc.).
- **Fixed daily reset time** in one time zone for everyone. Pick it and document it.
- **One attempt per day.** Once a dive is finished or abandoned, the player can't replay that day's dive. Save this locally at minimum.
- If the player reloads mid-dive, **SHOULD** resume where they were, or count the interrupted prompt as 0. Either way, refreshing must not give them a do-over.
- If the reset time passes during an unfinished dive, handle it sensibly. Let them finish the old dive or prompt them to start the new one, and don't corrupt either.
- Show a countdown to the next dive after finishing.

---

## 9. Results screen

**MUST:**
- Final **score + depth + zone reached**
- **Per-prompt breakdown**: the prompt, the player's answer (or "skipped" / "timed out"), its tier, and its points
- An **answer sheet reveal** for each prompt, showing example answers at each tier, especially the Deep Cuts and One in a Krillions. This "oh, I should have said that" moment is central to the experience.

**SHOULD:**
- **Shareable, spoiler-free summary text** that copies to the clipboard. It should have the dive number or date, the depth, and one tier symbol per prompt, so friends can compare without seeing any answers. For example, a row of seven tier emoji, each symbol standing for a tier (exact symbols are up to you), followed by the total depth.
- **Streak tracking** (consecutive days played) and best depth
- Countdown to tomorrow's dive

---

## 10. Other modes (COULD; build after the Daily Dive works)

- **Unlimited / Practice:** fresh seven-prompt dives with no daily limit, from a separate prompt pool so they don't spoil the daily dive
- **Endless:** keep going until you run out of "air." For example, an air meter that drains on misses and low tiers and refills on rare answers. The exact rules are up to you.
- **Themed packs:** dives built around one topic
- **Archive:** play past daily dives, clearly marked as not counting toward streaks
- **Duel:** challenge a friend with a link. Both players get the same seven prompts, and the challenger picks 15 or 25 seconds per prompt. **If both players give the same answer to a prompt, both of their scores for that prompt are halved.** This rewards guessing how your opponent will think, not just how the crowd will.
- **Reverse mode:** the most *common* answers score highest, so the player tries to think like everyone else. It uses the same data with the tiers flipped.

---

## 11. Explicitly NOT part of it

- No multiple choice, hints, or answer lists shown during a live prompt
- No points for speed
- No penalty for wrong guesses beyond the time they cost
- No live or real-time popularity scoring (tiers are fixed in advance)
- No account required to play the daily dive (accounts or sync are optional extras)

---

## 12. Acceptance checklist (first version)

- [ ] I can start today's dive and get seven prompts, the same ones a second browser or profile gets today
- [ ] Each prompt has a visible timer around 20–25s with a "get ready" beat before it starts
- [ ] Typing a correct answer with different caps, a missing accent, or a small typo is accepted and credited to the canonical answer
- [ ] An answer that breaks a condition is rejected with a short reason, and I can retry up to 3 times while time remains
- [ ] Accepted answers show their tier name and points, and the depth animates deeper
- [ ] Six tiers with 10/15/30/60/85/100 points; 1 pt = 10 m; max 7,000 m
- [ ] Background and zone label change as depth increases
- [ ] Skip or timeout scores 0 and moves on
- [ ] Results screen shows total depth, zone, per-prompt breakdown, and the rare answers I missed
- [ ] Share button copies a spoiler-free summary
- [ ] I can't replay today's daily dive after finishing it, even after a refresh
- [ ] Ships with a starter bank of enough prompts (with tiered answer lists) for at least a couple of weeks of dailies plus some practice dives

---

## 13. Fitting it into this app

<!-- Grant: fill in or delete before handing to Claude Code -->
- Where it should live (new page/tab, menu item, etc.): ___
- Should prompts come from the app's own content (e.g. course material) instead of, or in addition to, general trivia? ___
- Visual style to match or deliberately contrast with: ___
- Anything to skip for v1: ___
