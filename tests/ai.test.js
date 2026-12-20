// RPG Battle Card Game: tests for the AI. Run with: npm test, or node tests/ai.test.js (or npm test).
const assert = require("assert").strict;
const { check: test, done } = require("./check.js").suite();
const E = require("../engine.js");
const AI = require("../ai.js");
const { battle, cardIn } = require("./helpers.js");

function playOut(players, seed, maxSteps = 6000) {
  let s = E.createGame({ seed, players });
  let steps = 0;
  while (s.phase !== "over" && steps < maxSteps) {
    const action = AI.chooseAction(s);
    s = E.dispatch(s, action); // throws if the AI ever picks an illegal move
    if (s.phase !== "draft") {
      assert.equal(E.cardCount(s), 100, "cards are never created or lost");
      s.players.forEach((p) =>
        p.chars.forEach((ch) => {
          assert.ok(ch.hp >= 0 && ch.hp <= ch.maxHP, `${ch.name} hp in range`);
          assert.equal(ch.isKO, ch.hp === 0, `${ch.name} KO flag matches hp`);
        }),
      );
    }
    steps++;
  }
  return s;
}

for (const n of [2, 3, 4]) {
  test(`${n}-player CPU games always finish legally with a winner`, () => {
    const players = Array.from({ length: n }, (_, i) => ({
      kind: "cpu",
      difficulty: ["easy", "normal", "hard"][i % 3],
    }));
    for (let seed = 1; seed <= 25; seed++) {
      const s = playOut(players, seed * 7919);
      assert.equal(s.phase, "over", `seed ${seed} finished`);
      assert.ok(s.winner != null);
      assert.equal(s.players.filter((p) => !p.eliminated).length, 1);
    }
  });
}

test("normal CPU beats an easy CPU more often than not", () => {
  let wins = 0;
  const games = 60;
  for (let i = 0; i < games; i++) {
    // alternate seats so first-player advantage cancels out
    const normalSeat = i % 2;
    const players = [0, 1].map((p) => ({ kind: "cpu", difficulty: p === normalSeat ? "normal" : "easy" }));
    const s = playOut(players, 1000 + i);
    if (s.winner === normalSeat) wins++;
  }
  assert.ok(wins > games * 0.55, `normal won ${wins}/${games}`);
});

test("CPU finishes off a nearly-KO'd enemy when it can", () => {
  const s = battle({ hands: [["attack1", "heal1"], []] });
  s.players[1].chars[1].hp = 3; // Gideon at 3; Vex hits for 4
  const action = AI.chooseAction(s);
  assert.equal(action.type, "play");
  assert.equal(action.cardId, cardIn(s, 0, "attack1"));
  assert.deepEqual(action.target, { p: 1, c: 1 });
});

test("CPU dodges a lethal hit", () => {
  let s = battle({ hands: [["attack3"], ["dodge"]] });
  s.players[1].chars[1].hp = 10;
  s = E.dispatch(s, { type: "play", cardId: cardIn(s, 0, "attack3"), target: { p: 1, c: 1 } });
  s.players[1].difficulty = "normal";
  assert.deepEqual(AI.chooseAction(s), { type: "react", choice: "dodge" });
});

test("CPU absorb plan never knocks out its own actor", () => {
  const s = battle({ teams: [["vex", "sera", "kalen"], ["anya", "gideon", "mystra"]], hands: [["absorb3"], []] });
  s.players[0].chars[0].hp = 5;
  s.players[0].chars[1].hp = 10;
  const plan = AI.absorbPlan(s, s.players[0].hand[0]);
  const total = plan.reduce((a, d) => a + d.amt, 0);
  assert.ok(total <= 4 && total > 0);
});

test("CPU trades its two weakest cards when its champion can't play anything", () => {
  const s = battle({ hands: [["heal1", "revive1", "dodge"], []] });
  s.players[0].kind = "cpu";
  s.players[0].difficulty = "hard";
  const action = AI.chooseAction(s);
  assert.equal(action.type, "trade");
  assert.deepEqual(new Set(action.cardIds), new Set([cardIn(s, 0, "heal1"), cardIn(s, 0, "revive1")]), "keeps the Dodge");
  const next = E.dispatch(s, action);
  assert.equal(next.players[0].hand.length, 2);
  assert.equal(next.actor, 0, "the champion still gets to act");
});

test("CPU doesn't trade when it has something to play, or on Easy", () => {
  const s = battle({ hands: [["attack1", "heal1", "revive1"], []] });
  s.players[0].difficulty = "hard";
  assert.notEqual(AI.chooseAction(s).type, "trade");
  const stuck = battle({ hands: [["heal1", "revive1"], []] });
  stuck.players[0].difficulty = "easy";
  assert.notEqual(AI.chooseAction(stuck).type, "trade");
});

test("CPU never trades away Dodge or Counter", () => {
  const s = battle({ hands: [["dodge", "counter", "heal1"], []] });
  s.players[0].difficulty = "hard";
  assert.notEqual(AI.chooseAction(s).type, "trade", "only one card it would give up");
});

done();
