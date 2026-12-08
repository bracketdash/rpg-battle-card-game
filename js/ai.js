/*
 * RPG Battle Card Game — CPU opponent.
 *
 * Looks one action ahead using the engine itself (with reactions switched off,
 * since it can't see other hands) and scores the outcome. It only ever reads
 * its own hand plus public information.
 */
(function (root, factory) {
  const mod = factory(
    typeof module === "object" && module.exports ? require("./engine.js") : root.RBC.engine,
  );
  if (typeof module === "object" && module.exports) module.exports = mod;
  else root.RBC.ai = mod;
})(typeof self !== "undefined" ? self : this, function (E) {
  "use strict";

  const LEADER_BIAS = 0.5;
  const NOISE = { easy: 6, normal: 1.5, hard: 0 };

  // Tiny independent RNG so the AI never disturbs the game's seeded RNG.
  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rngFor(s) {
    return makeRng((s.rng ^ (s.turn * 2654435761) ^ (s.picksMade * 97)) >>> 0);
  }

  // Low HP is worth more per point: it is the difference between standing and KO.
  function hpValue(hp) {
    return hp + 8 * (1 - Math.exp(-hp / 5));
  }

  const FLAT_VALUE = { absorb: 0.8, discard: 0.9, draw: 0.6, steal: 1.1, dodge: 1.6, counter: 2.0 };

  /** What a card in hand is worth: roughly what its best user could do with it. */
  function cardValue(def, standing, enemies) {
    const maxStr = Math.max(0, ...standing.map((c) => E.effStat(c, "str")));
    const maxMag = Math.max(0, ...standing.map((c) => c.mag));
    switch (def.type) {
      case "attack":
        return 0.4 + 0.35 * maxStr * def.mult;
      case "attackAll":
        return 0.4 + 0.25 * maxStr * def.mult * Math.max(1, enemies);
      case "heal":
      case "healAll":
        return 0.4 + 0.2 * maxMag * def.mult;
      case "revive":
        return 0.6 + 0.2 * maxMag * def.mult;
      default:
        return FLAT_VALUE[def.type] || 1;
    }
  }

  function sideValue(s, p) {
    const pl = s.players[p];
    if (pl.eliminated) return 0;
    let v = 0;
    const standing = pl.chars.filter((c) => !c.isKO);
    const enemies = E.opponents(s, p).reduce((a, o) => a + s.players[o].chars.filter((c) => !c.isKO).length, 0);
    const hasRevive = pl.hand.some((c) => E.cardDef(c).type === "revive");
    pl.chars.forEach((ch) => {
      if (ch.isKO) v += hasRevive ? 4 : 1;
      else v += 16 + hpValue(ch.hp) + 1.6 * (E.effStat(ch, "str") + ch.mag);
    });
    pl.hand.forEach((c) => {
      v += cardValue(E.cardDef(c), standing, enemies);
    });
    return v;
  }

  function evaluate(s, p) {
    if (s.phase === "over") return s.winner === p ? 10000 : -10000;
    let v = sideValue(s, p);
    const opps = E.opponents(s, p);
    const vals = opps.map((o) => sideValue(s, o));
    if (vals.length === 1) return v - vals[0];
    // Free-for-all: hurting the strongest rival matters most, so nobody turtles to victory.
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length || 1;
    vals.forEach((x) => {
      v -= x * (0.5 + (LEADER_BIAS * x) / mean);
    });
    return v;
  }

  function absorbPlan(s, card) {
    const actor = E.currentActor(s);
    const cap = E.cardPower(E.cardDef(card), actor);
    let budget = Math.min(cap, actor.hp - 1);
    const donors = E.targetsFor(s, card)
      .options.slice()
      .sort((a, b) => s.players[a.p].chars[a.c].hp - s.players[b.p].chars[b.c].hp);
    const plan = [];
    donors.forEach((d) => {
      if (budget <= 0) return;
      const amt = Math.min(budget, d.max);
      plan.push({ c: d.c, amt });
      budget -= amt;
    });
    return plan;
  }

  /** Every distinct action the current actor could take. */
  function candidates(s) {
    const out = [{ type: "pass" }];
    const seen = new Set();
    s.players[s.current].hand.forEach((card) => {
      const key = E.cardDef(card).key;
      if (seen.has(key) || !E.isPlayable(s, card)) return;
      seen.add(key);
      const tg = E.targetsFor(s, card);
      if (tg.kind === "donors") {
        const donors = absorbPlan(s, card);
        if (donors.length) out.push({ type: "play", cardId: card.id, donors });
      } else if (tg.kind === "none") {
        out.push({ type: "play", cardId: card.id });
      } else {
        tg.options.forEach((t) => out.push({ type: "play", cardId: card.id, target: t }));
      }
    });
    return out;
  }

  function chooseDraft(s) {
    const rng = rngFor(s);
    const me = E.drafter(s);
    const team = s.players[me].chars;
    const hasHealer = team.some((c) => c.mag >= 3);
    const hasHitter = team.some((c) => c.str >= 3);
    let best = null;
    s.pool.forEach((key) => {
      const c = E.CHAR_BY_KEY[key];
      let score = c.hp * 0.5 + (c.str + c.mag) * 2 + rng() * 4;
      if (!hasHealer && c.mag >= 3) score += 3;
      if (!hasHitter && c.str >= 3) score += 3;
      if (!best || score > best.score) best = { key, score };
    });
    return { type: "pick", key: best.key };
  }

  function chooseReaction(s) {
    const pend = s.pending;
    const t = pend.awaiting;
    const pl = s.players[t.p];
    const target = pl.chars[t.c];
    const attacker = s.players[pend.attacker.p].chars[pend.attacker.c];
    const dodges = E.countByType(pl.hand, "dodge");
    const counters = E.countByType(pl.hand, "counter");
    const dmg = E.hitDamage(s, t); // after armor
    const lethal = dmg >= target.hp;
    const diff = pl.difficulty || "normal";
    if (diff === "easy") {
      const rng = rngFor(s);
      if (rng() < 0.5) return { type: "react", choice: "none" };
    }
    const counterKills = !attacker.isKO && pend.dmg >= attacker.hp;
    if (counters && (counterKills || lethal || pend.dmg >= 5)) return { type: "react", choice: "counter" };
    // Vex's Riposte makes every dodge an attack too
    const dodgeBar = target.key === "vex" ? 2 : Math.max(4, Math.ceil(target.hp * 0.35));
    if (dodges && (lethal || dmg >= dodgeBar)) return { type: "react", choice: "dodge" };
    if (counters && pend.dmg >= 3 && dodges === 0 && pl.hand.length >= 4)
      return { type: "react", choice: "counter" };
    return { type: "react", choice: "none" };
  }

  /**
   * The free trade (discard 2, draw 1). The AI can't see the deck, so it doesn't
   * look ahead: it trades only when the acting champion has nothing to play,
   * giving up its two least useful cards, and never a Dodge or Counter.
   */
  function chooseTrade(s, all) {
    if (!E.canTrade(s) || all.length > 1) return null;
    const pl = s.players[s.current];
    const standing = pl.chars.filter((c) => !c.isKO);
    const enemies = E.opponents(s, s.current).reduce(
      (a, o) => a + s.players[o].chars.filter((c) => !c.isKO).length,
      0,
    );
    const worst = pl.hand
      .filter((c) => E.TYPE_INFO[E.cardDef(c).type].group !== "reaction")
      .map((c) => ({ c, v: cardValue(E.cardDef(c), standing, enemies) }))
      .sort((a, b) => a.v - b.v)
      .slice(0, E.TRADE_COST);
    if (worst.length < E.TRADE_COST) return null;
    return { type: "trade", cardIds: worst.map((w) => w.c.id) };
  }

  function choosePlay(s) {
    const me = s.current;
    const diff = s.players[me].difficulty || "normal";
    const noise = NOISE[diff] != null ? NOISE[diff] : NOISE.normal;
    const rng = rngFor(s);
    const all = candidates(s);
    if (diff !== "easy") {
      const trade = chooseTrade(s, all);
      if (trade) return trade;
    }
    // Easy CPUs blunder now and then: a random (non-pass) move.
    if (diff === "easy" && all.length > 1 && rng() < 0.35) {
      return all[1 + Math.floor(rng() * (all.length - 1))];
    }
    let best = null;
    all.forEach((action) => {
      let next;
      try {
        next = E.dispatch(s, action, { noReactions: true });
      } catch (e) {
        return;
      }
      let score = evaluate(next, me) + (rng() - 0.5) * noise;
      if (action.type === "pass") score -= 0.5; // mild bias toward doing something
      if (!best || score > best.score) best = { action, score };
    });
    return best ? best.action : { type: "pass" };
  }

  /** Pick the next action for whichever player must decide now. */
  function chooseAction(s) {
    if (s.phase === "draft") return chooseDraft(s);
    if (s.phase !== "play") return null;
    if (s.pending && s.pending.awaiting) return chooseReaction(s);
    return choosePlay(s);
  }

  return { chooseAction, evaluate, candidates, absorbPlan, chooseTrade };
});
