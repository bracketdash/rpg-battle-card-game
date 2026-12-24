# RPG Battle Card Game

1. Go here: https://bracketdash.github.io/rpg-battle-card-game/
2. Choose how to play. The **Gauntlet** is one hero against six rivals, with three hearts to lose. A **Duel** is two heroes of your choice, against a friend on the same screen or the AI.
3. Get your cards. Every hero has four of their own. In the Gauntlet you add two from a choice of six, then one more card or charm after each win. In a Duel you take turns drafting from ten, four each.
4. **The number on a card is how many beats it takes.** Play a 3 on beat 5 and it lands on beat 8, and you can't do anything else until then. Whoever is ready first acts next.
5. Tap a card to see where it would land on the timeline and what it would do. Tap it again to play it. A green mark means it lands before the other side can answer.
6. Played cards are spent. **Catch your breath** (3 beats) picks them all up, but hits on you meanwhile do 2 more.
7. Tap the other side's cards to read them: nothing is hidden. Bring them to 0 health to win.
8. In a Duel, Undo takes back your last move and Hint shows the move the AI would make at High. The Gauntlet has neither.
9. The AI can play for you. Under **You** (Gauntlet) or **P1** and **P2** (Duel), choose Manual or the AI at Low, Mid or High, on the first screen or at any time later. It picks the cards too, so you can watch a whole Gauntlet or a duel between two AIs, or take over halfway.
10. Keys: 1 to 9 pick a card, B catches your breath, Enter plays, Esc lets a card go, Z undoes, H gives a hint.

The game is saved as you go. Heroes who have won the Gauntlet get a star (red for Hard), and the first win lets you play as Orrin. A run the AI played any part of doesn't count.

## How it works

RPG Battle Card Game is one of my own games. This is its third version, and a new game from the ground up. In the one before it, parties of three traded attacks from a shared deck of 100 cards. When I had the AI play it against itself, looking harder at the game won only half the time, and one champion's side won 78% of its battles. The cards you drew decided it.

So here there's no luck once a duel begins, and time is the only thing you spend. A big hit is announced long before it lands, which gives the other side the chance to jab first, brace for it, dodge it or push it back. Most of the game is in seeing which of those they still have cards for.

- `cards.js` has the heroes, cards and charms, and turns each card into words. Change a number there and the game, its help and the AI all follow.
- `game.js` has the rules: the timeline, what happens on a beat and in what order, the draft and the Gauntlet. Each move gives back a new state and a list of what happened, which the page plays as an animation. A saved duel is only its start and its moves.
- `ai.js` is the AI. It tries every line of play a few choices ahead and keeps the best. Low looks one choice ahead and misjudges a lot, Mid three with small slips, and High six with none. The Gauntlet also has Sharp, between Mid and High. It sees only what you can see.

The cards were balanced by having the AI play tens of thousands of duels against itself. With the numbers as they are:

- Each hero wins 44% to 57% of duels, though everyone has good and bad match-ups.
- The side holding any one card from the pool wins 45% to 59%. The defenses are the strongest cards to draft.
- Mid beats Low about four times in five, and High beats Mid about as often.
- Whoever acts first in a drafted duel wins half the time.

Those are the AI's results, not people's, so they can't say what's fun, or how the cards do in the hands of someone who plays differently.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window, the light / dark / system switch, the player rows and the two-tap New game button. Its utils plugin saves the game. The button for how fast moves are shown is shared with the other apps in [Hatchlings](https://bracketdash.github.io/hatchlings/). Playset loads from jsDelivr, so the folder is just the page, `app.js` (the page's code), `art.js` (the portraits and icons), `styles.css` and the three files above. Open `index.html` straight from disk, or see it live.

After changing one of those files, run `npm run stamp`. It updates the `?v=` codes in `index.html`, so nobody's browser mixes the new page with an old file it had saved.

Tests: `npm test` (there's nothing to install). `tests/game.test.js` checks the rules: what lands when, breath, every kind of card, each hero's trait, how a duel ends, the draft and the Gauntlet, and that 2,000 random duels all finish with no card lost. `tests/ai.test.js` checks that the AI's search agrees with a plain one that skips nothing, and that each level beats the one below. `tests/page.test.js` checks that the `?v=` codes are up to date.
