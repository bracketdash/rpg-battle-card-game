// RPG Battle Card Game: a game set up just so, for the tests.
const E = require("../engine.js");

let nextId = 1000;
/** A card object for the given key (ids outside the real deck range). */
function card(key) {
  return { id: nextId++, key };
}

/**
 * A 2-player game in the play phase with the given teams.
 * Hands are replaced with exactly the cards given (by key), so tests are
 * independent of the shuffle. Removed cards go to the discard pile so the
 * total card count stays 100.
 */
function battle({ teams = [["vex", "kalen", "anya"], ["thorne", "gideon", "mystra"]], hands = [[], []], current = 0, seed = 1, players } = {}) {
  let s = E.createGame({
    seed,
    players: players || teams.map((_, i) => ({ name: `P${i + 1}`, kind: "human" })),
  });
  const per = s.picksPerPlayer;
  for (let r = 0; r < per; r++) {
    for (let p = 0; p < teams.length; p++) s = E.dispatch(s, { type: "pick", key: teams[p][r] });
  }
  s = E.clone(s);
  s.players.forEach((pl, i) => {
    s.discard.push(...pl.hand.splice(0));
    const want = hands[i] || [];
    want.forEach((key) => {
      // pull a real card of that key from deck/discard so the count stays exact
      let idx = s.discard.findIndex((c) => c.key === key);
      if (idx >= 0) pl.hand.push(s.discard.splice(idx, 1)[0]);
      else {
        idx = s.deck.findIndex((c) => c.key === key);
        pl.hand.push(s.deck.splice(idx, 1)[0]);
      }
    });
  });
  s.current = current;
  s.actorPtr = 0;
  s.actor = 0;
  s.pending = null;
  s.log = [];
  return s;
}

function cardIn(s, p, key) {
  const c = s.players[p].hand.find((x) => x.key === key);
  if (!c) throw new Error(`no ${key} in hand of P${p + 1}`);
  return c.id;
}

module.exports = { E, card, battle, cardIn };
