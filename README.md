# RPG Battle Card Game

1. Go here: https://bracketdash.github.io/rpg-battle-card-game/
2. A game starts at once: you play P1 (blue) against the AI as P2 (orange). Pick who plays each side in the rows beside the battle: Manual (a person), or the AI at Low, Mid or High. You can change them at any time, even mid-turn, so two people can share a screen, or you can watch the AI play itself.
3. **Draft:** tap a champion to add them to your party, taking turns until each side has three. P2 picks last, so P2 moves first.
4. **Your turn:** your champions act left to right, the one acting lifted and ringed. Tap a card (the number on it is what it would do for that champion), then tap the enemy or ally it goes to; a card with no target plays from the Play button or a second tap. Skip passes that champion. Trade swaps 2 cards for 1 from the deck. Undo takes back your moves this turn, but not past an attack the other side had a chance to answer.
5. **Under attack:** when the attacked champion's side is played by a person holding a Dodge or Counter, the battle waits for an answer: Dodge, Counter, or Take the hit.
6. **New game** chooses how the champions are picked: drafted in turns, or three each at random. **Options** has the speed (Normal, Fast or Instant: how long the AI takes and whether damage numbers rise off the champions).
7. Keys: 1 to 9 pick a card, Enter plays it (if it needs no target), S skips, T trades, D, C or N answer an attack, Z or Ctrl+Z undoes, Esc lets a card go.

The game is saved as you go, with who plays each side and the options, so a reload carries on where you were. Tap any champion to read their ability.

## How it works

RPG Battle Card Game is one of my own games. This version keeps the rules and AI of the first one, for two players, and the same 100-card deck but with five Revives and three Heals traded for attacks (17 Attack, 13 Attack II and 9 Attack III; 3 Heal and 2 Heal II; 4 Revive and 1 Revive II), so fewer hands are all healing and revival with nothing to attack with. The first version's title screen, three- and four-player games, sound, battle log and toasts are left out (they're still in this repo's history); the results are a table of each champion's damage, healing and knockouts.

`engine.js` holds the rules, with no page: the eight champions and their abilities, the deck, the draft, playing and reacting, Absorb, trading, drawing up and winning. Every action gives back a new state, so Undo is just the state before. Its shuffles are seeded, with the next seed kept in the state, so a saved game carries on exactly. `ai.js` is the AI: it tries each card it could play on a copy of the game and keeps the one that leaves the battle best for it (HP on both sides, knockouts, the cards in hand), trades only when the acting champion has nothing to play, and answers an attack with a Dodge or Counter when the hit is worth it. At Low it adds a lot of noise, sometimes plays a card at random, never trades and ignores half the attacks it could answer; at Mid it adds a little noise, and at High none.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window and the light / dark / system switch, and its games parts give the player rows (worded and drawn like [MinnieMax](https://bracketdash.github.io/minnie-max/)'s control bar), the facts line, the two-tap New game button and the speeds. Its utils plugin saves the game and gives the seeded random numbers and shuffles the rules and the AI use. All of it loads from jsDelivr, so the folder is just the page, `app.js` (the page's code), `engine.js` (the rules), `ai.js` (the AI) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/engine.test.js` checks the rules (the deck, champions against the original rules, the draft, attacks and STR, Dodge and Counter, Attack All, heals and MAG, Revive, Absorb, the trick cards, turn order, drawing up, trading, reshuffling, winning, each champion's ability, that the same seed makes the same game and that no action changes the state it was given; also the original's three- and four-player rules, which this page doesn't offer), and `tests/ai.test.js` checks the AI (finishing off a nearly beaten champion, dodging a fatal hit, an Absorb that never knocks out its own actor, trading its weakest cards but never a Dodge or Counter, and Mid beating Low more often than not); both build positions with `tests/helpers.js`.
