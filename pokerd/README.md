# pokerd ♠ — a no-limit hold'em trainer

A self-contained web app for getting better at **9-handed, 100bb, $1/$2-style cash games**. It grades the
*quality of your decisions* (not whether you won the hand), explains the math and the rule of thumb behind
each one, and walks you through the most common, most expensive situations first.

## Run it

```bash
python3 serve.py
```

That opens <http://localhost:8765> in your browser (`python3 serve.py 9000 --no-browser` for another
port). Any Python 3.7+ works; there are no dependencies and nothing to install. (A local server is needed
because browsers won't load JavaScript modules from `file://`.)

Your progress is saved in the browser's localStorage (per browser and per port). Reset it from **Progress →
Settings**.

### Put it on a website

It's a purely static site. Copy `index.html`, `css/` and `js/` into any folder on any static host (GitHub
Pages, Netlify, your blog's static-files folder…) and link to it. There's no server code and no build step,
and it works whether or not the host adds the trailing slash to the folder URL. Each visitor's progress stays
in their own browser.

## How to use it

| Tab | What it's for |
|---|---|
| 🎯 **Train** (default) | One decision ("spot") at a time, graded instantly: rating, EV of every option, key numbers, explanation, rules of thumb — then the hand is run out so you can see what happened. |
| 🃏 **Play** | Full hands at a 9-handed table of bots with persistent personalities. Each decision is graded live, and at the end of the hand you get a review with everyone's cards revealed. |
| 📖 **Learn** | Lessons for every module, preflop range charts for every spot, a poker-math cheat sheet, opponent profiles, and how grading works. |
| 📊 **Progress** | Level/XP, accuracy, mastery per module, detected leaks ("folding too much in BB defense"), and results-vs-EV (luck vs skill). |

Keyboard: `F` fold · `C` check/call · `R` bet/raise · `1`–`5` bet sizes · `Enter` next spot / next hand.

### The curriculum (80/20 order)

1. Opening the pot (raise or fold by position)
2. Facing limpers (isolate / over-limp / fold) — the live $1/$2 staple
3. Big blind defense
4. Facing a raise (3-bet / call / fold)
5. Flop: c-betting as the preflop raiser
6. Flop: facing a bet as the caller
7. Turn play
8. River play (value bets, bluffs, bluff-catching)
9. Facing a 3-bet
10. Multiway pots
11. Squeezes
12. Blind vs blind
13. 4-bet pots

Each module unlocks when you reach Bronze (★) in the previous one (or skip ahead any time).
**Smart Practice** mixes unlocked modules, weighted toward common spots where your accuracy is lowest.

### What a "spot" is

* **Preflop:** what happened in front of you (folded, limpers, a raise, raise + callers, a 3-bet) × your
  position, adjusted for **who** raised (a Nit's raise isn't a Maniac's raise) and **how big**.
* **Postflop:** street × your role (preflop raiser or caller) × heads-up or multiway, explained in terms of
  board texture, your hand class (value / medium / draw / air) and the opponent type.

### Opponents

Four archetypes common at live low stakes, each with distinct preflop ranges and postflop tendencies:
🐟 Calling Station (loose-passive), 🪨 Nit (tight-passive), 🦈 Solid Regular (close to baseline),
🔥 Maniac (loose-aggressive). The "right" play accounts for who you're up against.

## How grading works

* **Preflop** decisions are checked against baseline charts (solver-inspired, simplified for live 9-max
  100bb, ~3bb opens). Mixed-strategy hands accept either action. Errors are rated by how far your hand is
  from where that action is normal.
* **Postflop** decisions are graded by **estimated EV** of each option:
  1. every opponent's range is tracked through the hand (each action narrows it according to their type);
  2. your equity vs. every hand in that range is computed (exact on the river, simulated otherwise);
  3. their response to a bet/raise (fold/call/raise) comes from the same policy that drives the bots, so fold
     equity reflects that player's style;
  4. with cards to come, equity is scaled by an equity-realization factor (position, hand type, implied odds).

Ratings: ★ Best · ✓ Good (within ~5% of the pot, or a mixed spot) · ?! Inaccuracy · ? Mistake · ?? Blunder.

**Limits:** it's a teaching model, not a solver. The postflop model looks one street ahead and approximates
the rest; multiway spots are simplified further; stacks are always 100bb; no tournaments/ICM. Treat
"Good vs Best" as both fine and focus on Mistakes and Blunders.

## Project layout

```
index.html, css/style.css, serve.py
js/engine/     cards, hand evaluator (~20M hands/s), ranges, equity, game rules (side pots, min-raises)
js/strategy/   preflop charts, opponent profiles, preflop logic, postflop policy, analyzer (grading + text)
js/trainer/    hand runner (range tracking), spot generator, curriculum, progress/XP store
js/ui/         table, controls, feedback, Train / Play / Learn / Progress views
tests/         engine tests, runnable headlessly with macOS JavaScriptCore
```

Run the tests (macOS):

```bash
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
$JSC -m tests/engine_test.js && $JSC -m tests/game_test.js && $JSC -m tests/charts_test.js
$JSC -m tests/spots_test.js     # builds + analyzes sample spots for every module
```
