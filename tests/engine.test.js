// RPG Battle Card Game: tests for the rules. Run with: npm test, or node tests/engine.test.js (or npm test).
const assert = require("assert").strict;
const { check: test, done } = require("./check.js").suite();
const { E, battle, cardIn } = require("./helpers.js");

// Default teams (see helpers.js):
//   P1: Vex 14/4/4, Kalen 17/3/3, Anya 23/3/2
//   P2: Thorne 25/3/1, Gideon 18/4/2, Mystra 18/2/4
const hp = (s, p, c) => s.players[p].chars[c].hp;

// ------------------------------------------------------------- data ---

// The original's 100 cards, with five Revives and three Heals traded for attacks (fewer hands with nothing to attack with).
test("deck: 100 cards with the listed quantities", () => {
  const total = E.CARDS.reduce((a, c) => a + c.count, 0);
  assert.equal(total, 100);
  const byName = Object.fromEntries(E.CARDS.map((c) => [c.name, c.count]));
  assert.equal(byName["Attack"], 17);
  assert.equal(byName["Attack II"], 13);
  assert.equal(byName["Heal"], 3);
  assert.equal(byName["Heal II"], 2);
  assert.equal(byName["Attack III"], 9);
  assert.equal(byName["Dodge"], 7);
  assert.equal(byName["Counter"], 3);
  assert.equal(byName["Revive"], 4);
  assert.equal(byName["Revive II"], 1);
});

test("champions match RULES.md", () => {
  const table = {
    vex: [14, 4, 4], kalen: [17, 3, 3], anya: [23, 3, 2], sera: [30, 2, 1],
    gideon: [18, 4, 2], mystra: [18, 2, 4], sybil: [21, 1, 3], thorne: [25, 3, 1],
  };
  assert.equal(E.CHARACTERS.length, 8);
  E.CHARACTERS.forEach((c) => {
    assert.deepEqual([c.hp, c.str, c.mag], table[c.key], c.name);
    assert.ok(E.ABILITIES[c.key].name && E.ABILITIES[c.key].text(2).length > 20, `${c.name} has an ability`);
  });
});

test("describe() gives every card text", () => {
  E.CARDS.forEach((c) => assert.ok(E.describe(c).length > 10, c.key));
});

// ------------------------------------------------------------ setup ---

test("draft: players alternate, picks per player depend on player count, last drafter starts", () => {
  assert.equal(E.picksPerPlayer(2), 3);
  assert.equal(E.picksPerPlayer(3), 2);
  assert.equal(E.picksPerPlayer(4), 2);
  let s = E.createGame({ seed: 5 });
  assert.equal(E.drafter(s), 0);
  s = E.dispatch(s, { type: "pick", key: "vex" });
  assert.equal(E.drafter(s), 1);
  assert.throws(() => E.dispatch(s, { type: "pick", key: "vex" }), /not available/);
  for (const k of ["sera", "kalen", "gideon", "anya", "mystra"]) s = E.dispatch(s, { type: "pick", key: k });
  assert.equal(s.phase, "play");
  assert.deepEqual(s.players[0].chars.map((c) => c.name), ["Vex", "Kalen", "Anya"]);
  assert.deepEqual(s.players[1].chars.map((c) => c.name), ["Sera", "Gideon", "Mystra"]);
  assert.equal(s.current, 1, "the player who drafted last goes first");
  assert.equal(s.players[0].hand.length, 5);
  assert.equal(s.players[1].hand.length, 5);
  assert.equal(E.cardCount(s), 100);
});

test("4 players draft 2 champions each, using all 8", () => {
  let s = E.createGame({ seed: 2, players: [1, 2, 3, 4].map((i) => ({ name: `P${i}` })) });
  E.CHARACTERS.forEach((c) => (s = E.dispatch(s, { type: "pick", key: c.key })));
  assert.equal(s.phase, "play");
  s.players.forEach((p) => assert.equal(p.chars.length, 2));
});

test("free-for-all champions get bonus HP", () => {
  let s = E.createGame({ seed: 2, players: [{}, {}, {}] });
  s = E.dispatch(s, { type: "pick", key: "vex" });
  assert.equal(s.players[0].chars[0].maxHP, 14 + E.TUNING.ffaHpBonus);
  assert.equal(E.startingHP("vex", 2), 14);
});

test("same seed, same game", () => {
  const go = () => {
    let s = E.createGame({ seed: 42 });
    for (const k of ["vex", "sera", "kalen", "gideon", "anya", "mystra"]) s = E.dispatch(s, { type: "pick", key: k });
    return s.players.map((p) => p.hand.map((c) => c.id));
  };
  assert.deepEqual(go(), go());
});

// ---------------------------------------------------------- actions ---

test("attack deals STR × mult damage to the chosen enemy", () => {
  let s = battle({ hands: [["attack3"], []] });
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack3"), target: { p: 1, c: 0 } });
  assert.equal(hp(s, 1, 0), 25 - 12);
  assert.equal(s.actor, 1, "next character acts");
  assert.equal(E.cardCount(s), 100);
});

test("cannot attack allies, KO'd characters, or play quick actions on your turn", () => {
  let s = battle({ hands: [["attack1", "dodge", "counter"], []] });
  assert.throws(() => E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack1"), target: { p: 0, c: 1 } }), /Invalid target/);
  assert.throws(() => E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "dodge") }), /can't be played/);
  assert.equal(E.isPlayable(s, s.players[0].hand.find((c) => c.key === "counter")), false);
  s.players[1].chars[0].isKO = true;
  s.players[1].chars[0].hp = 0;
  assert.throws(() => E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack1"), target: { p: 1, c: 0 } }), /Invalid target/);
});

test("defender with a quick action gets a reaction prompt; Dodge negates the hit", () => {
  let s = battle({ hands: [["attack2"], ["dodge"]] });
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack2"), target: { p: 1, c: 1 } });
  assert.deepEqual(s.pending.awaiting, { p: 1, c: 1 });
  assert.equal(E.whoseDecision(s), 1);
  assert.throws(() => E.dispatch(s, { type: "pass" }), /Nothing to pass/);
  assert.throws(() => E.dispatch(s, { type: "react", choice: "counter" }), /No counter/);
  s = E.dispatch(s, { type: "react", choice: "dodge" });
  assert.equal(hp(s, 1, 1), 18);
  assert.equal(s.players[1].hand.length, 0, "dodge card was spent");
  assert.equal(s.pending, null);
  assert.equal(s.actor, 1);
  assert.equal(E.cardCount(s), 100);
});

test("declining to react takes the damage and keeps the card", () => {
  let s = battle({ hands: [["attack1"], ["dodge"]] });
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack1"), target: { p: 1, c: 1 } });
  s = E.dispatch(s, { type: "react", choice: "none" });
  assert.equal(hp(s, 1, 1), 14);
  assert.equal(s.players[1].hand.length, 1);
});

test("Counter reverses the attack onto the attacker and can KO them", () => {
  let s = battle({ hands: [["attack3"], ["counter"]] });
  s.players[0].chars[0].hp = 10;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack3"), target: { p: 1, c: 0 } });
  s = E.dispatch(s, { type: "react", choice: "counter" });
  assert.equal(hp(s, 1, 0), 25, "Thorne untouched");
  assert.equal(hp(s, 0, 0), 0, "Vex (10 HP) takes 12 and is KO'd");
  assert.equal(s.players[0].chars[0].isKO, true);
  assert.equal(s.actor, 1, "turn continues with the next character");
});

test("Attack All hits every opposing character and asks each one for a reaction", () => {
  let s = battle({ hands: [["attackAll2"], ["dodge", "counter"]] });
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attackAll2") });
  assert.deepEqual(s.pending.awaiting, { p: 1, c: 0 });
  s = E.dispatch(s, { type: "react", choice: "none" }); // Thorne takes 8
  assert.deepEqual(s.pending.awaiting, { p: 1, c: 1 });
  s = E.dispatch(s, { type: "react", choice: "dodge" }); // Gideon dodges
  assert.deepEqual(s.pending.awaiting, { p: 1, c: 2 });
  s = E.dispatch(s, { type: "react", choice: "counter" }); // Mystra counters 8 onto Vex
  assert.deepEqual([hp(s, 1, 0), hp(s, 1, 1), hp(s, 1, 2)], [17, 18, 18]);
  assert.equal(hp(s, 0, 0), 6);
  assert.equal(s.pending, null);
});

test("Attack All without reactions resolves immediately", () => {
  let s = battle({ hands: [["attackAll1"], ["heal1"]] });
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attackAll1") });
  assert.equal(s.pending, null);
  assert.deepEqual(s.players[1].chars.map((c) => c.hp), [21, 14, 14]);
});

test("Heal removes MAG × mult damage, capped at max HP; needs a damaged ally", () => {
  let s = battle({ hands: [["heal2", "heal1"], []] });
  assert.equal(E.isPlayable(s, s.players[0].hand[0]), false, "nobody is hurt");
  s.players[0].chars[2].hp = 10; // Anya 10/23
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "heal2"), target: { p: 0, c: 2 } }); // Vex MAG 4 ×2
  assert.equal(hp(s, 0, 2), 18);
  s.players[0].chars[2].hp = 22;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "heal1"), target: { p: 0, c: 2 } }); // Kalen MAG 3
  assert.equal(hp(s, 0, 2), 23);
});

test("Heal All heals standing allies only", () => {
  let s = battle({ hands: [["healAll2"], []] });
  s.players[0].chars[0].hp = 10;
  s.players[0].chars[1].hp = 5;
  s.players[0].chars[2].hp = 0;
  s.players[0].chars[2].isKO = true;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "healAll2") });
  assert.deepEqual([hp(s, 0, 0), hp(s, 0, 1), hp(s, 0, 2)], [14, 13, 0]);
});

test("Revive brings back a KO'd ally with MAG × mult HP, and they can act later this turn", () => {
  let s = battle({ hands: [["revive2"], []] });
  assert.equal(E.isPlayable(s, s.players[0].hand[0]), false);
  s.players[0].chars[2].hp = 0;
  s.players[0].chars[2].isKO = true;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "revive2"), target: { p: 0, c: 2 } });
  assert.equal(hp(s, 0, 2), 8);
  assert.equal(s.players[0].chars[2].isKO, false);
  s = E.dispatch(s, { type: "pass" }); // Kalen
  assert.equal(s.actor, 2, "revived Anya (to the right) still gets her action");
});

test("Absorb moves damage from allies onto the actor, within the cap", () => {
  let s = battle({ teams: [["sera", "vex", "kalen"], ["anya", "gideon", "mystra"]], hands: [["absorb3"], []] });
  s.players[0].chars[1].hp = 5; // Vex 9 damage
  s.players[0].chars[2].hp = 15; // Kalen 2 damage
  const id = cardIn(s, 0, "absorb3"); // Sera MAG 1 ×3 = cap 3
  assert.throws(() => E.dispatch(s, { type: "play", cardId: id, donors: [{ c: 1, amt: 4 }] }), /at most 3/);
  assert.throws(() => E.dispatch(s, { type: "play", cardId: id, donors: [{ c: 2, amt: 3 }] }), /Too much/);
  assert.throws(() => E.dispatch(s, { type: "play", cardId: id, donors: [{ c: 0, amt: 1 }] }), /Invalid donor/);
  assert.throws(() => E.dispatch(s, { type: "play", cardId: id, donors: [] }), /Choose/);
  s = E.dispatch(s, { type: "play", cardId: id, donors: [{ c: 1, amt: 2 }, { c: 2, amt: 1 }] });
  assert.deepEqual([hp(s, 0, 0), hp(s, 0, 1), hp(s, 0, 2)], [27, 7, 16]);
});

test("Absorb can knock out the actor", () => {
  let s = battle({ teams: [["vex", "sera", "kalen"], ["anya", "gideon", "mystra"]], hands: [["absorb2"], []] });
  s.players[0].chars[0].hp = 3;
  s.players[0].chars[1].hp = 10;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "absorb2"), donors: [{ c: 1, amt: 8 }] });
  assert.equal(s.players[0].chars[0].isKO, true);
  assert.equal(hp(s, 0, 1), 18);
});

test("Discard, Steal and Draw move cards and keep the total at 100", () => {
  let s = battle({ hands: [["discard2", "steal", "draw2"], ["heal1", "heal2", "heal3"]] });
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "discard2") });
  assert.equal(s.players[1].hand.length, 1);
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "steal"), target: 1 });
  assert.equal(s.players[1].hand.length, 0);
  assert.equal(s.players[0].hand.length, 2); // draw2 + stolen card
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "draw2") });
  assert.equal(E.cardCount(s), 100);
});

test("Discard/Steal need an opponent with cards", () => {
  const s = battle({ hands: [["discard1", "steal"], []] });
  s.players[0].hand.forEach((c) => assert.equal(E.isPlayable(s, c), false));
});

// ------------------------------------------------------------- turns ---

test("turn order: left to right, KO'd characters skipped, then end-of-turn draw", () => {
  let s = battle({ hands: [["attack1"], ["heal1"]] });
  s.players[0].chars[1].isKO = true;
  s.players[0].chars[1].hp = 0;
  assert.equal(s.actor, 0);
  s = E.dispatch(s, { type: "pass" });
  assert.equal(s.actor, 2, "skips KO'd Kalen");
  s = E.dispatch(s, { type: "pass" });
  assert.equal(s.current, 1, "turn passed to player 2");
  assert.equal(s.actor, 0);
  assert.equal(s.players[0].hand.length, 5, "drew back up to 5");
});

test("end of turn with 5+ cards draws exactly 1", () => {
  let s = battle({ hands: [["dodge", "dodge", "dodge", "dodge", "dodge", "counter"], []] });
  for (let i = 0; i < 3; i++) s = E.dispatch(s, { type: "pass" });
  assert.equal(s.players[0].hand.length, 7);
});

test("knocking out the last enemy wins the game", () => {
  let s = battle({ hands: [["attack3"], []] });
  s.players[1].chars.forEach((ch, i) => {
    if (i > 0) {
      ch.isKO = true;
      ch.hp = 0;
    }
  });
  s.players[1].chars[0].hp = 5;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack3"), target: { p: 1, c: 0 } });
  assert.equal(s.phase, "over");
  assert.equal(s.winner, 0);
  assert.ok(s.events.some((e) => e.type === "gameOver"));
  assert.throws(() => E.dispatch(s, { type: "pass" }));
});

test("a counter that KOs the attacker's whole team hands the win to the defender", () => {
  let s = battle({ hands: [["attack3"], ["counter"]] });
  s.players[0].chars[1].isKO = true;
  s.players[0].chars[2].isKO = true;
  s.players[0].chars[0].hp = 12;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack3"), target: { p: 1, c: 0 } });
  s = E.dispatch(s, { type: "react", choice: "counter" });
  assert.equal(s.phase, "over");
  assert.equal(s.winner, 1);
});

test("3 players: eliminated players are skipped and their hand is discarded", () => {
  let s = battle({
    teams: [["vex", "kalen"], ["sera", "gideon"], ["anya", "mystra"]],
    hands: [["attack3"], ["heal1"], ["heal2"]],
  });
  assert.equal(s.players[0].chars.length, 2);
  s.players[1].chars[0].isKO = true;
  s.players[1].chars[0].hp = 0;
  s.players[1].chars[1].hp = 2;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack3"), target: { p: 1, c: 1 } });
  assert.equal(s.players[1].eliminated, true);
  assert.equal(s.players[1].hand.length, 0);
  assert.equal(s.phase, "play");
  s = E.dispatch(s, { type: "pass" });
  assert.equal(s.current, 2, "player 2 is skipped");
  assert.equal(E.cardCount(s), 100);
});

test("the discard pile is reshuffled when the deck runs out", () => {
  let s = battle({ hands: [["draw2"], []] });
  s.discard.push(...s.deck.splice(0, s.deck.length - 1));
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "draw2") });
  assert.ok(s.events.some((e) => e.type === "reshuffle"));
  assert.equal(E.cardCount(s), 100);
});

test("dispatch never mutates the input state", () => {
  const s = battle({ hands: [["attack1"], []] });
  const snapshot = JSON.stringify(s);
  E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack1"), target: { p: 1, c: 0 } });
  assert.equal(JSON.stringify(s), snapshot);
});

// ------------------------------------------------------ free trade ---

test("trade: discard 2, draw 1, and the acting champion still acts", () => {
  let s = battle({ hands: [["heal1", "revive1", "attack1"], []] });
  const ids = [cardIn(s, 0, "heal1"), cardIn(s, 0, "revive1")];
  const top = s.deck[s.deck.length - 1];
  const discardBefore = s.discard.length;
  s = E.dispatch(s, { type: "trade", cardIds: ids });
  const hand = s.players[0].hand;
  assert.equal(hand.length, 2, "3 cards - 2 + 1");
  assert.ok(hand.some((c) => c.id === top.id), "drew the top card of the deck");
  assert.ok(!hand.some((c) => ids.includes(c.id)), "the traded cards left the hand");
  assert.deepEqual(s.discard.slice(-2).map((c) => c.id), ids, "both went to the discard pile");
  assert.equal(s.discard.length, discardBefore + 2);
  assert.equal(s.current, 0, "still player 1's turn");
  assert.equal(s.actor, 0, "Vex hasn't used her action");
  assert.equal(E.cardCount(s), 100);
  assert.ok(s.events.some((e) => e.type === "trade" && e.p === 0 && e.names.join() === "Heal,Revive"));
  assert.match(s.log[s.log.length - 1].text, /discards Heal and Revive to draw a card/);
});

test("trade: can be done more than once, and between actions", () => {
  let s = battle({ hands: [["dodge", "counter", "heal1", "heal2", "revive1"], []] });
  s = E.dispatch(s, { type: "trade", cardIds: [cardIn(s, 0, "dodge"), cardIn(s, 0, "counter")] });
  assert.equal(s.players[0].hand.length, 4, "Dodge and Counter can be traded too");
  s = E.dispatch(s, { type: "pass" });
  assert.equal(s.actor, 1);
  s = E.dispatch(s, { type: "trade", cardIds: [cardIn(s, 0, "heal1"), cardIn(s, 0, "heal2")] });
  assert.equal(s.players[0].hand.length, 3);
  assert.equal(s.actor, 1, "Kalen still to act");
  assert.equal(E.cardCount(s), 100);
});

test("trade: end-of-turn draw still fills the hand back up", () => {
  let s = battle({ hands: [["heal1", "heal2", "revive1", "revive2", "absorb1"], []] });
  s = E.dispatch(s, { type: "trade", cardIds: [cardIn(s, 0, "heal1"), cardIn(s, 0, "heal2")] });
  for (let i = 0; i < 3; i++) s = E.dispatch(s, { type: "pass" });
  assert.equal(s.current, 1);
  assert.equal(s.players[0].hand.length, 5);
});

test("trade: needs two different cards from your own hand", () => {
  const s = battle({ hands: [["heal1", "heal2"], ["attack1", "attack2"]] });
  const a = cardIn(s, 0, "heal1");
  assert.throws(() => E.dispatch(s, { type: "trade", cardIds: [a] }), /2 different cards/);
  assert.throws(() => E.dispatch(s, { type: "trade", cardIds: [a, a] }), /2 different cards/);
  assert.throws(() => E.dispatch(s, { type: "trade", cardIds: [a, cardIn(s, 0, "heal2"), 99999] }), /2 different cards/);
  assert.throws(() => E.dispatch(s, { type: "trade", cardIds: [a, cardIn(s, 1, "attack1")] }), /not in hand/);
});

test("trade: only on your own turn, and not while an attack waits for a reaction", () => {
  let s = battle({ hands: [["attack3", "heal1"], ["dodge", "attack1"]] });
  const one = E.canTrade(s);
  assert.equal(one, true);
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack3"), target: { p: 1, c: 0 } });
  assert.ok(s.pending && s.pending.awaiting, "P2 is asked to react");
  assert.equal(E.canTrade(s), false);
  assert.throws(() => E.dispatch(s, { type: "trade", cardIds: [cardIn(s, 1, "dodge"), cardIn(s, 1, "attack1")] }), /own turn/);
  const draft = E.createGame({ seed: 3 });
  assert.equal(E.canTrade(draft), false);
  assert.throws(() => E.dispatch(draft, { type: "trade", cardIds: [1, 2] }), /own turn/);
});

test("trade: not with fewer than 2 cards", () => {
  const s = battle({ hands: [["heal1"], []] });
  assert.equal(E.canTrade(s), false);
});

test("trade: reshuffles an empty deck, but never draws back the traded cards", () => {
  let s = battle({ hands: [["heal1", "heal2"], []] });
  s.discard.push(...s.deck.splice(0));
  const ids = [cardIn(s, 0, "heal1"), cardIn(s, 0, "heal2")];
  s = E.dispatch(s, { type: "trade", cardIds: ids });
  assert.ok(s.events.some((e) => e.type === "reshuffle"));
  assert.equal(s.players[0].hand.length, 1);
  assert.ok(!ids.includes(s.players[0].hand[0].id));
  assert.deepEqual(s.discard.map((c) => c.id), ids, "the traded cards start the new discard pile");
  assert.equal(E.cardCount(s), 100);
});

test("trade: nothing left to draw means no trade", () => {
  const s = battle({ hands: [["heal1", "heal2"], []] });
  // Park every other card in player 2's hand so deck and discard are empty.
  s.players[1].hand.push(...s.deck.splice(0), ...s.discard.splice(0));
  assert.equal(E.canTrade(s), false);
  assert.throws(() => E.dispatch(s, { type: "trade", cardIds: s.players[0].hand.map((c) => c.id) }), /nothing to draw/);
});

test("trade: doesn't mutate the input state", () => {
  const s = battle({ hands: [["heal1", "heal2"], []] });
  const snapshot = JSON.stringify(s);
  E.dispatch(s, { type: "trade", cardIds: s.players[0].hand.map((c) => c.id) });
  assert.equal(JSON.stringify(s), snapshot);
});

// --------------------------------------------------------- abilities ---

test("Guardian: single-target attacks must hit Sera, who blocks 2 per hit in duels", () => {
  let s = battle({ teams: [["vex", "kalen", "anya"], ["gideon", "sera", "mystra"]], hands: [["attack1", "attackAll1"], []] });
  const tg = E.targetsFor(s, s.players[0].hand[0]);
  assert.deepEqual(tg.options, [{ p: 1, c: 1 }], "only Sera can be targeted");
  assert.throws(() => E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack1"), target: { p: 1, c: 0 } }), /Invalid target/);
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack1"), target: { p: 1, c: 1 } });
  assert.equal(hp(s, 1, 1), 30 - (4 - 2), "Vex's 4 damage is reduced to 2");
  // Attack All ignores Guardian
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attackAll1") }); // Kalen, STR 3
  assert.deepEqual([hp(s, 1, 0), hp(s, 1, 1), hp(s, 1, 2)], [15, 27, 15]);
});

test("Guardian: at least 1 damage always gets through; no armor in free-for-all; falls when Sera does", () => {
  let s = battle({ teams: [["sybil", "kalen", "anya"], ["gideon", "sera", "mystra"]], hands: [["attack1"], []] });
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack1"), target: { p: 1, c: 1 } }); // Sybil STR 1
  assert.equal(hp(s, 1, 1), 29);

  let m = battle({ teams: [["vex", "kalen"], ["sera", "gideon"], ["anya", "mystra"]], hands: [["attack1"], [], []] });
  m = E.dispatch(m, { type: "play", cardId: cardIn(m, 0, "attack1"), target: { p: 1, c: 0 } });
  assert.equal(hp(m, 1, 0), m.players[1].chars[0].maxHP - 4, "full damage in 3-player games");

  const k = battle({ teams: [["vex", "kalen", "anya"], ["gideon", "sera", "mystra"]], hands: [["attack1"], []] });
  k.players[1].chars[1].isKO = true;
  k.players[1].chars[1].hp = 0;
  assert.equal(E.targetsFor(k, k.players[0].hand[0]).options.length, 2);
});

test("Riposte: when Vex dodges, the attacker takes 2", () => {
  let s = battle({ teams: [["gideon", "kalen", "anya"], ["vex", "thorne", "mystra"]], hands: [["attack1"], ["dodge"]] });
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack1"), target: { p: 1, c: 0 } });
  s = E.dispatch(s, { type: "react", choice: "dodge" });
  assert.equal(hp(s, 1, 0), 14);
  assert.equal(hp(s, 0, 0), 16);
  assert.ok(s.events.some((e) => e.type === "ability" && e.name === "Riposte"));
});

test("Spellblade: Kalen restores 3 HP once per attack that lands", () => {
  let s = battle({ hands: [["attackAll1"], []] });
  s = E.dispatch(s, { type: "pass" }); // Vex
  s.players[0].chars[1].hp = 10;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attackAll1") }); // hits 3
  assert.equal(hp(s, 0, 1), 13);
});

test("True Aim: Anya's attacks skip reactions", () => {
  let s = battle({ hands: [["attack2"], ["dodge", "counter"]] });
  s = E.dispatch(s, { type: "pass" });
  s = E.dispatch(s, { type: "pass" });
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack2"), target: { p: 1, c: 1 } });
  assert.equal(hp(s, 1, 1), 18 - 6);
  assert.equal(s.players[1].hand.length, 2, "no reaction was offered");
  assert.ok(s.events.some((e) => e.type === "ability" && e.name === "True Aim"));
});

test("Warlord: Gideon draws a card when he KOs someone", () => {
  let s = battle({ teams: [["gideon", "kalen", "anya"], ["thorne", "vex", "mystra"]], hands: [["attack1"], []] });
  s.players[1].chars[0].hp = 3;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack1"), target: { p: 1, c: 0 } });
  assert.equal(s.players[1].chars[0].isKO, true);
  assert.equal(s.players[0].hand.length, 1, "drew a replacement card");
  assert.equal(E.cardCount(s), 100);
});

test("Wellspring: Mystra's heals and revives restore 3 extra", () => {
  let s = battle({ teams: [["mystra", "kalen", "anya"], ["thorne", "vex", "gideon"]], hands: [["heal1"], []] });
  s.players[0].chars[1].hp = 5;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "heal1"), target: { p: 0, c: 1 } });
  assert.equal(hp(s, 0, 1), 5 + 4 + 3);
});

test("Foresight: with Sybil standing, draw up to 6", () => {
  let s = battle({ teams: [["sybil", "kalen", "anya"], ["thorne", "vex", "gideon"]], hands: [[], []] });
  for (let i = 0; i < 3; i++) s = E.dispatch(s, { type: "pass" });
  assert.equal(s.players[0].hand.length, 6);
});

test("Berserk: Thorne gains +2 STR at half HP or less", () => {
  const s = battle({ teams: [["thorne", "kalen", "anya"], ["sera", "vex", "gideon"]], hands: [["attack1"], []] });
  const thorne = s.players[0].chars[0];
  const atk = E.CARD_BY_KEY.attack1;
  assert.equal(E.cardPower(atk, thorne), 3);
  thorne.hp = 12;
  assert.equal(E.isBerserk(thorne), true);
  assert.equal(E.cardPower(atk, thorne), 5);
});

done();
