const test = require("node:test");
const assert = require("node:assert/strict");
const { E, battle, cardIn } = require("./helpers.js");

const hp = (s, p, c) => s.players[p].chars[c].hp;

test("deck matches RULES.md: 100 cards with the listed quantities", () => {
  const total = E.CARDS.reduce((a, c) => a + c.count, 0);
  assert.equal(total, 100);
  const byName = Object.fromEntries(E.CARDS.map((c) => [c.name, c.count]));
  assert.equal(byName["Attack"], 13);
  assert.equal(byName["Dodge"], 7);
  assert.equal(byName["Counter"], 3);
  assert.equal(byName["Revive"], 7);
});

test("characters match RULES.md", () => {
  const sera = E.CHAR_BY_KEY.sera;
  assert.deepEqual([sera.hp, sera.str, sera.mag], [30, 1, 1]);
  const vex = E.CHAR_BY_KEY.vex;
  assert.deepEqual([vex.hp, vex.str, vex.mag], [13, 4, 4]);
  assert.equal(E.CHARACTERS.length, 8);
});

test("draft: players alternate, picks per player depend on player count, last drafter starts", () => {
  assert.equal(E.picksPerPlayer(2), 3);
  assert.equal(E.picksPerPlayer(3), 2);
  assert.equal(E.picksPerPlayer(4), 1);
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

test("same seed, same game", () => {
  const go = () => {
    let s = E.createGame({ seed: 42 });
    for (const k of ["vex", "sera", "kalen", "gideon", "anya", "mystra"]) s = E.dispatch(s, { type: "pick", key: k });
    return s.players.map((p) => p.hand.map((c) => c.id));
  };
  assert.deepEqual(go(), go());
});

test("attack deals STR × mult damage to the chosen enemy", () => {
  let s = battle({ hands: [["attack3"], []] });
  // Vex (STR 4) plays Attack III on Sera
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack3"), target: { p: 1, c: 0 } });
  assert.equal(hp(s, 1, 0), 30 - 12);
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
  assert.equal(hp(s, 1, 1), 17);
  assert.equal(s.players[1].hand.length, 0, "dodge card was spent");
  assert.equal(s.pending, null);
  assert.equal(s.actor, 1);
  assert.equal(E.cardCount(s), 100);
});

test("declining to react takes the damage and keeps the card", () => {
  let s = battle({ hands: [["attack1"], ["dodge"]] });
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack1"), target: { p: 1, c: 1 } });
  s = E.dispatch(s, { type: "react", choice: "none" });
  assert.equal(hp(s, 1, 1), 13);
  assert.equal(s.players[1].hand.length, 1);
});

test("Counter reverses the attack onto the attacker and can KO them", () => {
  let s = battle({ hands: [["attack3"], ["counter"]] });
  s.players[0].chars[0].hp = 10;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack3"), target: { p: 1, c: 0 } });
  s = E.dispatch(s, { type: "react", choice: "counter" });
  assert.equal(hp(s, 1, 0), 30, "Sera untouched");
  assert.equal(hp(s, 0, 0), 0, "Vex (10 HP) takes 12 and is KO'd");
  assert.equal(s.players[0].chars[0].isKO, true);
  assert.equal(s.actor, 1, "turn continues with the next character");
});

test("Attack All hits every opposing character and asks each one for a reaction", () => {
  let s = battle({ hands: [["attackAll2"], ["dodge", "counter"]] });
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attackAll2") });
  assert.deepEqual(s.pending.awaiting, { p: 1, c: 0 });
  s = E.dispatch(s, { type: "react", choice: "none" }); // Sera takes 8
  assert.deepEqual(s.pending.awaiting, { p: 1, c: 1 });
  s = E.dispatch(s, { type: "react", choice: "dodge" }); // Gideon dodges
  assert.deepEqual(s.pending.awaiting, { p: 1, c: 2 });
  s = E.dispatch(s, { type: "react", choice: "counter" }); // Mystra counters 8 onto Vex
  assert.equal(hp(s, 1, 0), 22);
  assert.equal(hp(s, 1, 1), 17);
  assert.equal(hp(s, 1, 2), 17);
  assert.equal(hp(s, 0, 0), 5);
  assert.equal(s.pending, null);
});

test("Attack All without reactions resolves immediately", () => {
  let s = battle({ hands: [["attackAll1"], ["heal1"]] });
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attackAll1") });
  assert.equal(s.pending, null);
  assert.deepEqual(s.players[1].chars.map((c) => c.hp), [26, 13, 13]);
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
  s.players[0].chars[1].hp = 5;
  s.players[0].chars[2].hp = 0;
  s.players[0].chars[2].isKO = true;
  s.players[0].chars[0].hp = 10;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "healAll2") });
  assert.equal(hp(s, 0, 0), 13);
  assert.equal(hp(s, 0, 1), 13);
  assert.equal(hp(s, 0, 2), 0);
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
  s.players[0].chars[1].hp = 5; // Vex 8 damage
  s.players[0].chars[2].hp = 15; // Kalen 2 damage
  const id = cardIn(s, 0, "absorb3"); // Sera MAG 1 ×3 = cap 3
  assert.throws(() => E.dispatch(s, { type: "play", cardId: id, donors: [{ c: 1, amt: 4 }] }), /at most 3/);
  assert.throws(() => E.dispatch(s, { type: "play", cardId: id, donors: [{ c: 2, amt: 3 }] }), /Too much/);
  assert.throws(() => E.dispatch(s, { type: "play", cardId: id, donors: [{ c: 0, amt: 1 }] }), /Invalid donor/);
  assert.throws(() => E.dispatch(s, { type: "play", cardId: id, donors: [] }), /Choose/);
  s = E.dispatch(s, { type: "play", cardId: id, donors: [{ c: 1, amt: 2 }, { c: 2, amt: 1 }] });
  assert.equal(hp(s, 0, 0), 27);
  assert.equal(hp(s, 0, 1), 7);
  assert.equal(hp(s, 0, 2), 16);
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
  assert.equal(E.isPlayable(s, s.players[0].hand.find((c) => c.key === "draw2")), true);
  const before = s.players[0].hand.length;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "draw2") });
  // that was the last action, so the turn ended (drawing up to 5) — check via card total instead
  assert.ok(before >= 1);
  assert.equal(E.cardCount(s), 100);
});

test("Discard/Steal need an opponent with cards", () => {
  const s = battle({ hands: [["discard1", "steal"], []] });
  s.players[0].hand.forEach((c) => assert.equal(E.isPlayable(s, c), false));
});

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
  s = E.dispatch(s, { type: "pass" });
  s = E.dispatch(s, { type: "pass" });
  s = E.dispatch(s, { type: "pass" });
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

test("describe() gives every card text", () => {
  E.CARDS.forEach((c) => assert.ok(E.describe(c).length > 10, c.key));
});
