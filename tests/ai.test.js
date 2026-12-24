// The computer player: it finds wins, and each level beats the one below it.
const { check, eq, section, done } = require("./check.js").suite();
const { HEROES, POOL } = require("../cards.js");
const G = require("../game.js");
const A = require("../ai.js");

let seed = 20;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const some = (list, n) => { const left = list.slice(); return Array.from({ length: n }, () => left.splice(Math.floor(random() * left.length), 1)[0]); };
const duel = (n) => { const h = some(Object.keys(HEROES), 2), c = some(POOL, 8); return G.newDuel({ hero: h[0], cards: c.slice(0, 4) }, { hero: h[1], cards: c.slice(4) }, n % 2); };

section("search", () => {
  const s = duel(0);
  s.players[0].hand = ["meteor", "jab", "cleave"];
  s.players[1].hp = 2;
  s.players[1].ready = 5; // too busy to answer
  eq("plays the hit that wins at once", A.choose(s, "high", random), "jab");
  // The search skips lines that can't matter; a plain one that tries everything must agree.
  const plain = (x, me, depth) => {
    if (x.over || !depth) return A.judge(x, me);
    const v = G.getMoves(x).map((m) => plain(G.play(x, m), me, depth - 1));
    return x.turn === me ? Math.max(...v) : Math.min(...v);
  };
  let wrong = 0;
  for (let n = 0; n < 40; n++) {
    let x = duel(n);
    for (let k = 0; k < n % 12 && !x.over; k++) x = G.play(x, some(G.getMoves(x), 1)[0]);
    if (x.over) continue;
    const scored = A.scoreMoves(x, 4);
    const slow = G.getMoves(x).map((m) => [m, plain(G.play(x, m), x.turn, 3)]);
    if (scored.some(({ move, score }) => Math.abs(score - slow.find(([m]) => m === move)[1]) > 1e-9)) wrong++;
    const best = Math.max(...slow.map(([, v]) => v));
    if (Math.abs(slow.find(([m]) => m === A.choose(x, { depth: 4, slip: 0 }))[1] - best) > 1e-9) wrong++;
  }
  eq("agrees with a full search", wrong, 0);
});

section("levels", () => {
  const share = (up, down, games) => {
    let won = 0;
    for (let n = 0; n < games; n++) {
      let s = duel(n);
      const side = (n >> 1) % 2;
      while (!s.over) s = G.play(s, A.choose(s, s.turn === side ? up : down, random));
      if (s.winner === side) won++;
    }
    return won / games;
  };
  const mid = share("mid", "low", 300);
  check("Mid beats Low about four times in five", mid > 0.68, mid);
  const sharp = share("sharp", "mid", 100);
  check("Sharp beats Mid more often than not", sharp > 0.55, sharp);
  const high = share("high", "mid", 24);
  check("High beats Mid more often than not", high > 0.55, high);
});

section("the draft", () => {
  check("every card in the pool has a value", POOL.every((id) => A.DRAFT[id] > 0) && Object.keys(A.DRAFT).length === POOL.length);
  let d = G.newDraft(random);
  while (G.picker(d) !== null) d = G.pick(d, A.choosePick(d, "low", random));
  const offer = G.rewards(G.newRun("vex", random), random);
  check("it takes one of the rewards", offer.includes(A.chooseReward(offer, random)));
  eq("it picks until both have four", d.picks.map((p) => p.length), [4, 4]);
});
done();
