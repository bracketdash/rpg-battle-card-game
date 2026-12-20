# ⚔ RPG Battle Card Game

Draft a party of champions, then battle with a 100-card deck of attacks, heals, revives and dirty tricks. The last player with a champion standing wins.

A browser version of a tabletop card game (full rules in [RULES.md](RULES.md)). It has no build step and no server requirement.

- **2–4 seats, human or CPU.** Play solo against CPU opponents (Easy / Normal / Hard), pass one device around for hot-seat play with friends, or mix both.
- **Eight champions, eight abilities.** Sera forces enemies to fight through her, Anya's arrows can't be dodged, Thorne gets stronger as he bleeds, and so on. Every champion wins 47–52% of simulated duels.
- **The real rules.** Covers the character draft, left-to-right turns, and *Dodge* and *Counter* as quick actions you play when attacked.
- **No dead hands.** On your turn you can trade 2 cards for 1 from the deck as often as you like, without using up a champion's action.
- **Juicy feedback.** Damage numbers, KO stamps, card showcases, screen shake, synthesized sound effects, a battle log and an end-of-game MVP.
- **Never lose a game.** Battles auto-save to your browser (pick them up with Continue on the title screen), and you can undo/redo your moves.
- **One look with Michael's other games.** Built on the shared [Hatch Games design system](https://github.com/bracketdash/hatch-games-design): the same title screen, setup, top bar, menu, settings and windows. Desktop first, and works on a phone.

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
| `T` | Trade: pick 2 cards to discard, then `Enter` to draw 1 (free, any time on your turn) |
| `Esc` | Close a window or the log, cancel, or open the menu |
| `D` / `C` / `N` | When attacked: Dodge / Counter / take the hit |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `L` · `M` · `?` | Battle log · sound on or off · how to play (Speed is the gauge button on the top bar) |

## Project layout

```
index.html          page shell
hg/                 the Hatch Games design system (copied in; don't edit here)
css/styles.css      the game's own styling, on top of hg/hatch-games.css
js/engine.js        rules engine: pure, deterministic (seeded RNG), runs in Node and the browser
js/ai.js            CPU opponent: one-step look-ahead using the engine
js/sound.js         Web Audio sound effects (no asset files)
js/ui.js            rendering, input, animations, hot-seat, save/undo
test/               node:test suites: rules, AI, and an end-to-end jsdom game
scripts/serve.js    tiny static server for `npm start`
scripts/simulate.js CPU difficulty / seat report
scripts/balance.js  champion balance lab (TUNE='{"chars":{...},"tuning":{...}}' to experiment)
RULES.md            canonical rules + digital-edition clarifications
```

The engine is the single source of truth. `dispatch(state, action)` returns a new state and never mutates its input. Randomness lives in the state, so games replay exactly, undo can't be used to re-roll draws, and the AI can simulate moves safely.

## Develop

```bash
npm install          # only needed for the jsdom UI test
npm test             # all tests (rules, AI, end-to-end UI)
npm run test:rules   # engine + AI only, no dependencies
npm run simulate     # CPU difficulty matchups and game length
npm run balance      # champion win rates with random drafts (args: games, players)
```

When you change a rule, update `RULES.md`, `js/engine.js` and `test/engine.test.js` together. Ability numbers live in `TUNING` in `js/engine.js`. Run `npm run balance` after changing them.
