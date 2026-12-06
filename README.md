# ⚔ RPG Battle Card Game

Draft a party of champions, then battle with a 100-card deck of attacks, heals, revives and dirty tricks. The last player with a champion standing wins.

A browser version of a tabletop card game (full rules in [RULES.md](RULES.md)). It has no build step and no server requirement.

- **2–4 seats, human or CPU.** Play solo against CPU opponents (Easy / Normal / Hard), pass one device around for hot-seat play with friends, or mix both.
- **The real rules.** Covers the character draft, left-to-right turns, and *Dodge* and *Counter* as quick actions you play when attacked.
- **Juicy feedback.** Damage numbers, KO stamps, card showcases, screen shake, synthesized sound effects, a battle log and an end-of-game MVP.
- **Never lose a game.** Battles auto-save to your browser, and you can undo/redo your moves.

## Play

Open `index.html` in a modern browser. That's it.

Or serve it locally:

```bash
npm start            # → http://localhost:8000
```

### Controls

| | |
|---|---|
| Play a card | Click it, then click a highlighted target (or **Play**) |
| `1`–`9` | Select a card |
| `Enter` / `Space` | Play the selected card |
| `S` | Skip the acting character |
| `Esc` | Cancel |
| `D` / `C` / `N` | When attacked: Dodge / Counter / take the hit |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `L` · `M` · `?` | Battle log · mute · rules |

## Project layout

```
index.html          page shell
css/styles.css      all styling
js/engine.js        rules engine: pure, deterministic (seeded RNG), runs in Node and the browser
js/ai.js            CPU opponent: one-step look-ahead using the engine
js/sound.js         Web Audio sound effects (no asset files)
js/ui.js            rendering, input, animations, hot-seat, save/undo
test/               node:test suites: rules, AI, and an end-to-end jsdom game
scripts/serve.js    tiny static server for `npm start`
scripts/simulate.js CPU-vs-CPU balance report
RULES.md            canonical rules + digital-edition clarifications
```

The engine is the single source of truth. `dispatch(state, action)` returns a new state and never mutates its input. Randomness lives in the state, so games replay exactly, undo can't be used to re-roll draws, and the AI can simulate moves safely.

## Develop

```bash
npm install          # only needed for the jsdom UI test
npm test             # all tests (rules, AI, end-to-end UI)
npm run test:rules   # engine + AI only, no dependencies
npm run simulate     # win rates and game length across many CPU games
```

When you change a rule, update `RULES.md`, `js/engine.js` and `test/engine.test.js` together.
