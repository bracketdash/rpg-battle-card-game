// The rules: timing, defenses, breath, the odd rules of each hero, the draft and the Gauntlet.
const { check, eq, section, done } = require("./check.js").suite();
const { CARDS, HEROES, POOL, CHARMS, describe } = require("../cards.js");
const G = require("../game.js");
const { REST } = G;

/** A duel with the hands given; heroes with traits that stay out of the way unless a test names them. */
function duel(handA, handB, { a = "sybil", b = "gideon", first = 0, ...more } = {}) {
  const s = G.newDuel({ hero: a }, { hero: b }, first);
  s.players[0].hand = handA.slice();
  s.players[1].hand = handB.slice();
  for (const i of [0, 1]) s.players[i].hp = s.players[i].max = 40;
  return Object.assign(s, more);
}
const run = (s, ...moves) => moves.reduce((x, m) => G.play(x, m), s);
const hp = (s) => s.players.map((p) => p.hp);

section("time", () => {
  let s = run(duel(["cleave", "jab"], ["jab", "slash", "twin"]), "cleave");
  eq("the other side acts while a card is on its way", [s.t, s.turn], [0, 1]);
  s = run(s, "jab");
  eq("the quicker card lands first", [s.t, s.turn, ...hp(s)], [1, 1, 36, 40]);
  s = run(s, "slash");
  eq("cards that land together land together", [s.t, ...hp(s)], [3, 29, 28]);
  eq("ready together: whoever has waited longer goes first", s.turn, 0);
  check("a play doesn't change the state it was given", () => {
    const before = duel(["jab"], ["jab"]);
    const was = JSON.stringify(before);
    run(before, "jab");
    return JSON.stringify(before) === was;
  });
  check("you can't play what you don't hold", () => { try { G.play(duel(["jab"], ["jab"]), "slash"); return false; } catch (e) { return true; } });
  eq("night adds to every hit", [39, 40, 43, 44, 48].map(G.nightBonus), [0, 1, 1, 2, 3]);
});

section("breath", () => {
  let s = duel(["jab", "slash"], ["hammer"]);
  eq("no breath with nothing spent", G.getMoves(s), ["jab", "slash"]);
  s = run(s, "jab", "hammer");
  eq("a played card is spent", [s.players[0].hand, s.players[0].spent], [["slash"], ["jab"]]);
  s = run(s, REST);
  eq("three beats later they're back, and a hit that lands with it does no extra", [s.t, s.players[0].hand.length, s.players[0].hp], [4, 2, 40 - 17]);
  eq("Gideon takes two", G.timeOf(G.newDuel({ hero: "gideon" }, { hero: "vex" }).players[0], REST), 2);
  s = run(duel(["jab", "slash"], ["slash", "jab"]), "jab", "slash", REST);
  eq("a hit on someone out of breath does 2 more", s.players[0].hp, 40 - 7 - 2);
  s = run(duel(["jab", "slash"], ["ambush", "jab"]), "jab", "ambush", REST);
  eq("and Ambush more still", s.players[0].hp, 40 - 7 - 7 - 2);
});

section("defenses", () => {
  eq("Guard takes from each hit", hp(run(duel(["shield"], ["twin"]), "shield", "twin"))[0], 40);
  eq("a guard up on the same beat counts", hp(run(duel(["ironwall"], ["slash"]), "ironwall", "slash"))[0], 40);
  eq("Shatter goes through it", hp(run(duel(["shield", "jab"], ["shatter"]), "shield", "shatter", "jab", REST))[0], 40 - 15 - (CARDS.shatter.time < 5 ? 2 : 0));
  let s = run(duel(["sidestep", "jab"], ["volley", "slash"]), "sidestep", "volley", "jab");
  eq("Dodge stops one hit of two", [s.t, hp(s)[0], s.players[0].stance], [3, 34, null]);
  s = run(duel(["parry", "jab"], ["cleave"]), "parry", "cleave", "jab");
  eq("Parry stops it and hits back", hp(s), [40, 40 - 3 - 4]);
  s = run(duel(["sidestep", "slash", "cleave"], ["hammer", "jab"]), "sidestep", "hammer", "slash");
  eq("a defense lasts through its last beat", [s.t, hp(s)[0]], [4, 40]);
  s = run(duel(["sidestep", "cleave", "jab"], ["longshot", "jab"]), "sidestep", "longshot", "cleave");
  eq("and not a beat longer", [s.t, hp(s)[0]], [5, 17]);
});

section("tricks", () => {
  let s = run(duel(["net", "jab"], ["hammer"], { a: "anya" }), "net", "hammer");
  eq("a push delays what's on its way", s.players[1].ready, 6);
  s = run(duel(["net"], ["hammer"]), "net", "hammer");
  eq("Sybil's pushes are longer", s.players[1].ready, 7);
  s = run(duel(["interrupt"], ["hammer", "jab"]), "interrupt", "hammer");
  eq("a stop loses the card and frees the foe at once", [s.players[1].spent, s.players[1].doing, s.players[1].ready], [["hammer"], null, 2]);
  s = run(duel(["dart", "hammer"], ["hammer"]), "dart", "hammer", "hammer");
  eq("a burn takes 1 a beat, the first at once", hp(s)[1], 36);
  s = run(duel(["warcry", "jab", "slash"], ["meteor"]), "warcry", "meteor", "jab", "slash");
  eq("a charge is for one hit", hp(s)[1], 40 - 8 - 7);
  s = run(duel(["sidestep", "jab"], ["warcry", "jab", "slash"]), "sidestep", "warcry", "jab");
  eq("a charge waits for a hit that connects", [s.t, hp(s)[0], s.players[1].charge], [2, 40, 4]);
  s = run(duel(["quickstep", "cleave", "jab"], ["meteor"]), "quickstep", "meteor");
  eq("haste is for the next card", [G.timeOf(s.players[0], "cleave"), G.timeOf(s.players[0], "jab"), G.timeOf(s.players[0], REST)], [1, 1, 3]);
  s = run(duel(["jab", "slash", "secondwind"], ["meteor"]), "jab", "meteor", "slash", "secondwind");
  eq("Second Wind picks cards up, but not itself", [s.players[0].hand, s.players[0].spent], [["jab", "slash"], ["secondwind"]]);
  s = duel(["potion"], ["meteor"]);
  s.players[0].hp = 35;
  eq("healing stops at full health", hp(run(s, "potion", "meteor"))[0], 40);
});

section("heroes", () => {
  eq("Kalen heals for each hit that hurts", (() => { const s = duel(["twin"], ["meteor"], { a: "kalen" }); s.players[0].hp = 20; return hp(run(s, "twin", "meteor")); })(), [22, 32]);
  eq("Sera takes 1 less from each hit", hp(run(duel(["twin"], ["meteor"], { b: "sera" }), "twin", "meteor"))[1], 34);
  eq("Anya hits harder while the way is clear", hp(run(duel(["slash"], ["meteor"], { a: "anya" }), "slash", "meteor"))[1], 32);
  eq("Mystra's hits burn", hp(run(duel(["slash"], ["meteor"], { a: "mystra" }), "slash", "meteor"))[1], 32);
  eq("Vex gets a charge from a miss", run(duel(["sidestep"], ["cleave", "jab"], { a: "vex" }), "sidestep", "jab", "cleave").players[0].charge, 0);
  eq("…once something has missed", run(duel(["sidestep", "jab"], ["cleave"], { a: "vex" }), "sidestep", "cleave", "jab").players[0].charge, 3);
  eq("Thorne hits harder at half health", (() => { const s = duel(["slash"], ["meteor"], { a: "thorne" }); s.players[0].hp = 20; return hp(run(s, "slash", "meteor"))[1]; })(), 31);
  eq("Orrin's long cards are quicker", ["slash", "cleave", "meteor"].map((id) => G.timeOf(duel([], [], { a: "orrin" }).players[0], id)), [2, 2, 5]);
});

section("the end", () => {
  const s = duel(["jab"], ["jab"]);
  s.players[0].hp = 3; s.players[1].hp = 4;
  const end = run(s, "jab", "jab");
  eq("both down at once: whoever fell less far wins", [end.over, end.winner, G.getMoves(end)], [true, 1, []]);
  s.players[0].hp = 4;
  eq("or it's a draw", run(s, "jab", "jab").winner, null);
  let seed = 5;
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  let longest = 0;
  let stuck = 0;
  for (let n = 0; n < 2000; n++) {
    const ids = Object.keys(HEROES);
    let d = G.newDraft(random, n % 2);
    while (G.picker(d) !== null) { const left = d.offer.filter((id) => !d.picks.flat().includes(id)); d = G.pick(d, left[Math.floor(random() * left.length)]); }
    let x = G.newDuel({ hero: ids[n % 9], cards: d.picks[0], charms: Object.keys(CHARMS) }, { hero: ids[(n * 7 + 3) % 9], cards: d.picks[1] }, n % 2);
    for (let k = 0; !x.over; k++) {
      const moves = G.getMoves(x);
      if (!moves.length || k > 400) { stuck++; break; }
      const total = x.players.map((p) => p.hand.length + p.spent.length + (p.doing && p.doing !== REST ? 1 : 0));
      if (total[0] !== 8 || total[1] !== 8) { stuck++; break; }
      x = G.play(x, moves[Math.floor(random() * moves.length)]);
    }
    longest = Math.max(longest, x.t);
  }
  eq("2,000 random duels all end, with no card lost or made", stuck, 0);
  check("and none goes on forever", longest < 110, longest);
});

section("the draft and the Gauntlet", () => {
  const d = G.newDraft(Math.random, 1);
  eq("ten different cards", new Set(d.offer).size, 10);
  eq("whoever is first picks first", G.picker(d), 1);
  eq("four picks each", [0, 1].map((p) => G.PICKS.filter((x) => x === p).length), [4, 4]);
  for (const mode of ["normal", "hard"]) {
    const r = G.newRun("vex", Math.random, mode);
    eq(mode + ": six rivals, Orrin last, never yourself", [r.line.length, r.line[5].hero, r.line.some((x) => x.hero === "vex"), new Set(r.line.map((x) => x.hero)).size], [6, "orrin", false, 6]);
  }
  check("nobody meets the same rival twice", Object.keys(HEROES).every((id) => [...Array(40)].every(() => new Set(G.newRun(id, Math.random).line.map((x) => x.hero)).size === 6)));
  check("Orrin never meets Orrin", !G.newRun("orrin", Math.random).line.some((x) => x.hero === "orrin"));
  let r = G.newRun("vex", Math.random);
  for (let i = 0; i < 6; i++) {
    const offer = G.rewards(r, Math.random);
    check("three rewards, none you have", offer.length === 3 && new Set(offer).size === 3 && !offer.some((id) => r.cards.includes(id) || r.charms.includes(id)));
    r = G.take(r, offer[2]);
  }
  eq("a charm each time leaves none", r.charms.length, 6);
  eq("then it's three cards", G.rewards(r, Math.random).filter((id) => CARDS[id]).length, 3);
  eq("Oak Heart gives 5 health", G.runDuel(r).players[0].max, HEROES.vex.hp + 5);
});

section("the cards", () => {
  check("every hero has four", Object.values(HEROES).every((h) => h.cards.length === 4 && h.cards.every((id) => CARDS[id])));
  check("every card says what it does", Object.keys(CARDS).every((id) => describe(id).length > 5 && !/undefined|NaN/.test(describe(id))));
  check("every card's condition is a real one", Object.values(CARDS).every((c) => !c.bonus || G.WHEN[c.bonus.when]));
  eq("the pool has 24", POOL.length, 24);
});
done();
