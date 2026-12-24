/* RPG Battle Card Game: the computer player. It sees what a person sees, tries every line a few
   choices deep, and keeps the best. Lower levels look less far and sometimes pick a lesser card. */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const mod = factory(node ? Object.assign({}, require("./cards.js"), require("./game.js")) : root.RBC);
  if (node) module.exports = mod;
  else Object.assign(root.RBC, mod);
})(typeof self !== "undefined" ? self : this, function (G) {
  "use strict";
  const { CARDS, REST } = G;

  /* depth: choices ahead, both players' counted. slip: how far off its judgment can be, in points of health. */
  const LEVELS = {
    low: { depth: 1, slip: 7 },
    mid: { depth: 3, slip: 2.5 },
    sharp: { depth: 4, slip: 1.5 }, // only in the Gauntlet
    high: { depth: 6, slip: 0 },
  };
  const WIN = 1000;

  const WORTH = {}; // a rough value for each card, used for what's still to land and for what's in hand
  for (const id in CARDS) {
    const c = CARDS[id];
    WORTH[id] =
      (c.hit || 0) * (c.hits || 1) + (c.push || 0) * 1.6 + (c.stop ? 2 : 0) + (c.burn || 0) + (c.heal || 0) * 0.9 +
      (c.charge || 0) * 0.8 + (c.haste || 0) * 1.3 + (c.recover || 0) * 1.1 +
      (c.guard ? c.guard[0] * 0.9 : 0) + (c.dodge ? 4 : 0) + (c.parry ? 4 + c.parry[0] * 0.5 : 0) - (c.cost || 0);
  }

  function side(p, t) {
    let v = p.hp - p.burn * 0.9 + p.charge * 0.7 + p.haste * 1.1;
    v += p.hand.length * 0.55; // a card in hand saves some of the next breath
    v -= (p.ready - t) * 1.5; // time spent is time the foe has
    if (p.doing !== null) v += p.doing === REST ? (p.spent.length * 0.55) - 1 : WORTH[p.doing] * 0.85;
    if (p.stance && p.stance.until > t) {
      const left = Math.min(4, p.stance.until - t);
      v += p.stance.kind === "guard" ? p.stance.n * left * 0.16 : 1 + left * 0.7;
    }
    return v;
  }
  /** How a duel looks for player `me`, in points of health or so. */
  function judge(s, me) {
    if (s.over) return s.winner === null ? 0 : s.winner === me ? WIN - s.t : s.t - WIN;
    return side(s.players[me], s.t) - side(s.players[1 - me], s.t);
  }

  function search(s, me, depth, alpha, beta) {
    if (s.over || depth === 0) return judge(s, me);
    const mine = s.turn === me;
    let best = mine ? -Infinity : Infinity;
    for (const { next } of ordered(s)) {
      const v = search(next, me, depth - 1, alpha, beta);
      if (mine) {
        if (v > best) best = v;
        if (best > alpha) alpha = best;
      } else {
        if (v < best) best = v;
        if (best < beta) beta = best;
      }
      if (alpha >= beta) break;
    }
    return best;
  }
  /** Every move with what follows, the likeliest first, which lets the search skip more. */
  function ordered(s) {
    const who = s.turn;
    return G.getMoves(s).map((move) => {
      const next = G.play(s, move);
      return { move, next, v: judge(next, who) };
    }).sort((a, b) => b.v - a.v);
  }

  /** Every move with its score for the player to act, best first. */
  function scoreMoves(s, depth) {
    const me = s.turn;
    return ordered(s)
      .map(({ move, next }) => ({ move, score: search(next, me, depth - 1, -Infinity, Infinity) }))
      .sort((a, b) => b.score - a.score);
  }

  /** The move a level would play. `random` gives numbers from 0 to 1. */
  function choose(s, level = "high", random = Math.random) {
    const { depth, slip } = typeof level === "string" ? LEVELS[level] : level;
    const me = s.turn;
    if (slip) {
      const moves = scoreMoves(s, depth).map((m) => ({ ...m, score: m.score + (random() - random()) * slip }));
      return moves.sort((a, b) => b.score - a.score)[0].move;
    }
    let best = null;
    let alpha = -Infinity;
    for (const { move, next } of ordered(s)) {
      const v = search(next, me, depth - 1, alpha, Infinity);
      if (best === null || v > alpha) {
        best = move;
        alpha = Math.max(alpha, v);
      }
    }
    return best;
  }

  /* How good each card is to draft: how often the side holding it won, over thousands of duels the
     computer played against itself with random cards. */
  const DRAFT = { parry: 59, shield: 57, sidestep: 55, quickstep: 55, ironwall: 54, dart: 53, twin: 53, warcry: 52, jab: 52, shove: 52, desperate: 51, shatter: 50, ambush: 50, potion: 49, secondwind: 49, meteor: 49, hammer: 49, interrupt: 48, cleave: 48, drain: 48, punish: 48, slash: 47, trip: 47, finale: 47 };
  const GUARDS = new Set(["shield", "ironwall", "sidestep", "parry"]);

  /** The card a level would draft: a good one, though it won't take a third way to defend itself. */
  function choosePick(d, level, random = Math.random) {
    const mine = d.picks[G.picker(d)];
    const wide = { low: 14, mid: 6, high: 2 }[level] || 0;
    const value = (id) => DRAFT[id] - (GUARDS.has(id) && mine.filter((x) => GUARDS.has(x)).length > 1 ? 8 : 0) + random() * wide;
    return d.offer.filter((id) => !d.picks[0].includes(id) && !d.picks[1].includes(id))
      .map((id) => ({ id, v: value(id) })).sort((a, b) => b.v - a.v)[0].id;
  }

  /** The card or charm the computer takes when it plays a Gauntlet. A charm is worth about a good card. */
  const chooseReward = (offer, random = Math.random) =>
    offer.map((id) => ({ id, v: (DRAFT[id] || 54) + random() * 6 })).sort((a, b) => b.v - a.v)[0].id;

  return { DRAFT, choosePick, chooseReward, LEVELS, WORTH, judge, scoreMoves, choose };
});
