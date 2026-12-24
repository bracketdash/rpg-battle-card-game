/* RPG Battle Card Game: the rules. Two heroes, one timeline, no luck once a duel begins.

   A card is played on one beat and lands `time` beats later; its player acts again on the beat it
   lands. Whoever is ready first acts next. Works in the page and in Node, and never touches the page.

   A duel is { t, turn, over, players: [a, b] } and a player is
     { hero, hp, max, charms, ready, hand, spent, doing, from, stance, burn, charge, haste, since, rests }
   ready: the beat they act again. doing: the card on its way (a card id, "rest", or null).
   stance: { kind: guard | dodge | parry, n, until } or null. */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const mod = factory(node ? require("./cards.js") : root.RBC);
  if (node) module.exports = mod;
  else Object.assign(root.RBC, mod);
})(typeof self !== "undefined" ? self : this, function (DATA) {
  "use strict";
  const { CARDS, HEROES, POOL, CHARMS } = DATA;

  const REST = "rest";
  const REST_TIME = 3;
  const REST_EXTRA = 2; // hits on someone catching their breath do this much more
  const NIGHT = 40; // from this beat on, every hit does more and more, so a duel always ends

  /** How much more every hit does on this beat, once night falls. */
  const nightBonus = (t) => (t < NIGHT ? 0 : 1 + Math.floor((t - NIGHT) / 4));

  const newPlayer = ({ hero, cards = [], charms = [], hp }) => {
    const max = (hp || HEROES[hero].hp) + (charms.includes("heart") ? 5 : 0);
    return {
      hero, hp: max, max, charms, ready: 0, hand: [...HEROES[hero].cards, ...cards], spent: [], doing: null, from: 0,
      stance: charms.includes("ward") ? { kind: "guard", n: 4, until: 8 } : null,
      burn: 0, charge: 0, haste: charms.includes("boots") ? 3 : 0, since: 0, rests: 0,
    };
  };

  /** A new duel. Each side is { hero, cards, charms, hp }; `first` (0 or 1) acts first. */
  const newDuel = (a, b, first = 0) => ({ t: 0, turn: first, over: false, winner: null, players: [newPlayer(a), newPlayer(b)] });

  const copyPlayer = (p) => ({
    hero: p.hero, hp: p.hp, max: p.max, charms: p.charms, ready: p.ready, hand: p.hand.slice(), spent: p.spent.slice(), doing: p.doing,
    from: p.from, stance: p.stance, burn: p.burn, charge: p.charge, haste: p.haste, since: p.since, rests: p.rests,
  });
  const copy = (s) => ({ t: s.t, turn: s.turn, over: s.over, winner: s.winner, players: [copyPlayer(s.players[0]), copyPlayer(s.players[1])] });

  /** What the player to act can do: a card in hand, or "rest" with a card to pick up. */
  function getMoves(s) {
    if (s.over) return [];
    const p = s.players[s.turn];
    return p.spent.length ? [...p.hand, REST] : p.hand.slice();
  }

  /** How many beats a move would take this player now. */
  function timeOf(p, move) {
    if (move === REST) return p.hero === "gideon" ? REST_TIME - 1 : REST_TIME;
    let time = CARDS[move].time;
    if (p.hero === "orrin" && time >= 3) time--;
    return Math.max(1, time - p.haste);
  }

  /** The things a card's bonus can wait for: me is who played it, and t the beat it lands. */
  const WHEN = {
    resting: (me, foe, t) => foe.doing === REST && foe.ready > t,
    slow: (me, foe, t) => foe.doing !== null && foe.doing !== REST && foe.ready > t && foe.ready - foe.from >= 4,
    stance: (me, foe) => foe.stance !== null,
    guarded: (me) => me.stance !== null,
    behind: (me, foe) => me.hp < foe.hp,
    hurt: (me, foe) => foe.hp * 2 <= foe.max,
    burning: (me, foe) => foe.burn > 0,
    last: (me) => me.hand.length === 0,
  };

  /** Play a move and carry on to the next choice. `log`, if given, is filled with what happened, in order. */
  function play(before, move, log) {
    const s = copy(before);
    const p = s.players[s.turn];
    if (move !== REST) {
      const i = p.hand.indexOf(move);
      if (i < 0) throw new Error("not in hand: " + move);
    } else if (!p.spent.length) throw new Error("nothing to pick up");
    const time = timeOf(p, move);
    if (move !== REST) {
      p.hand.splice(p.hand.indexOf(move), 1);
      p.haste = 0;
    }
    p.doing = move;
    p.from = s.t;
    p.since = s.t;
    p.ready = s.t + time;
    if (log) log.push({ type: "play", t: s.t, who: s.turn, move, lands: p.ready });
    next(s, log);
    return s;
  }

  /** The same duel if the player to act did nothing until beat `until`: not a move, only for a forecast. */
  function idle(before, until, log) {
    const s = copy(before);
    s.players[s.turn].ready = until;
    next(s, log);
    return s;
  }

  /** Run the timeline on until someone has to choose, or falls. */
  function next(s, log) {
    const [a, b] = s.players;
    for (;;) {
      if (s.over) return;
      const aFree = a.doing === null && a.ready <= s.t;
      const bFree = b.doing === null && b.ready <= s.t;
      if (aFree || bFree) {
        // Both ready on the same beat: whoever has waited longer goes first.
        s.turn = aFree && bFree ? (a.since < b.since || (a.since === b.since && s.turn === 1) ? 0 : 1) : aFree ? 0 : 1;
        return;
      }
      s.t++;
      beat(s, log);
    }
  }

  function beat(s, log) {
    const t = s.t;
    const landed = [];
    for (const who of [0, 1]) {
      const p = s.players[who];
      if (p.stance && p.stance.until < t) p.stance = null;
      if (p.doing === null || p.ready !== t) continue;
      landed.push({ who, move: p.doing, foeWas: null });
      if (log) log.push({ type: "land", t, who, move: p.doing });
      if (p.doing === REST) {
        p.hand.push(...p.spent);
        p.spent = [];
        p.rests++;
        if (p.charms.includes("lungs")) heal(p, 2, who, t, log);
      }
    }
    // What a card does for its own player comes first, so a guard can meet a hit on the same beat.
    for (const { who, move } of landed) {
      const p = s.players[who];
      p.doing = null;
      if (move === REST) continue;
      const c = CARDS[move];
      if (c.recover) {
        const back = p.spent.splice(Math.max(0, p.spent.length - c.recover));
        p.hand.push(...back);
        if (log && back.length) log.push({ type: "recover", t, who, n: back.length });
      }
      p.spent.push(move);
      if (c.cost) {
        p.hp -= c.cost;
        if (log) log.push({ type: "cost", t, who, n: c.cost });
      }
      if (c.guard) p.stance = { kind: "guard", n: c.guard[0], until: t + c.guard[1] };
      if (c.dodge) p.stance = { kind: "dodge", n: 0, until: t + c.dodge };
      if (c.parry) p.stance = { kind: "parry", n: c.parry[0], until: t + c.parry[1] };
      if (log && (c.guard || c.dodge || c.parry)) log.push({ type: "stance", t, who, stance: p.stance });
      if (c.heal) heal(p, c.heal, who, t, log);
      if (c.haste) p.haste += c.haste;
    }
    // Hits that land together are both worked out from how things stood before either.
    const blows = landed.filter(({ move }) => move !== REST).map(({ who, move }) => ({ who, move, hit: hitOf(s, who, move) }));
    for (const { who, move, hit } of blows) strike(s, who, move, hit, log);
    for (const { who, move } of blows) if (CARDS[move].charge) s.players[who].charge += CARDS[move].charge;
    for (const who of [0, 1]) {
      const p = s.players[who];
      if (p.burn > 0) {
        p.burn--;
        p.hp--;
        if (log) log.push({ type: "burn", t, who, n: 1 });
      }
    }
    const down = s.players.map((p) => p.hp <= 0);
    if (down[0] || down[1]) {
      s.over = true;
      // Both down at once: whoever fell less far wins.
      s.winner = down[0] && down[1] ? (s.players[0].hp === s.players[1].hp ? null : s.players[0].hp > s.players[1].hp ? 0 : 1) : down[0] ? 1 : 0;
      if (log) log.push({ type: "over", t, winner: s.winner });
    }
  }

  function heal(p, n, who, t, log) {
    const got = Math.min(n, p.max - p.hp);
    if (got <= 0) return;
    p.hp += got;
    if (log) log.push({ type: "heal", t, who, n: got });
  }

  /** What each hit of a card would do now, before the foe's stance and armor. 0 for a card with no hits. */
  function hitOf(s, who, move) {
    const c = CARDS[move];
    if (!c.hit) return 0;
    const me = s.players[who];
    const foe = s.players[1 - who];
    let hit = c.hit + nightBonus(s.t);
    if (c.bonus && WHEN[c.bonus.when](me, foe, s.t)) hit += c.bonus.hit;
    if (me.hero === "anya" && !foe.stance) hit += 1;
    if (me.hero === "thorne" && me.hp * 2 <= me.max) hit += 2;
    if (me.charms.length) {
      if (c.time === 1 && me.charms.includes("whetstone")) hit += 1;
      if (c.time >= 4 && me.charms.includes("anvil")) hit += 3;
    }
    if (foe.doing === REST && foe.ready > s.t) hit += REST_EXTRA;
    return hit;
  }

  function strike(s, who, move, hit, log) {
    const c = CARDS[move];
    const t = s.t;
    const me = s.players[who];
    const foe = s.players[1 - who];
    let touched = !c.hit; // a push or a burn with no hit always lands; with one, a hit has to connect
    if (c.hit) {
      for (let k = 0; k < (c.hits || 1); k++) {
        let n = hit;
        const st = foe.stance;
        if (st && st.kind !== "guard") {
          foe.stance = null;
          if (log) log.push({ type: "miss", t, who, how: st.kind });
          if (foe.hero === "vex") foe.charge += 3;
          if (st.kind === "parry") {
            me.hp -= st.n;
            if (log) log.push({ type: "hit", t, who: 1 - who, n: st.n, parry: true });
          }
          continue;
        }
        touched = true;
        n += me.charge; // a charge waits for a hit that connects
        me.charge = 0;
        if (st && st.kind === "guard" && !c.crush) n -= st.n;
        if (foe.hero === "sera") n--;
        n = Math.max(0, n);
        foe.hp -= n;
        if (log) log.push({ type: "hit", t, who, n });
        if (n > 0 && me.hero === "kalen") heal(me, 1, who, t, log);
      }
    }
    if (!touched) return;
    const burn = (c.burn || 0) + (c.hit && me.hero === "mystra" ? 1 : 0);
    if (burn) {
      foe.burn += burn;
      if (log) log.push({ type: "alight", t, who: 1 - who, n: burn });
    }
    if (c.stop && foe.doing !== null && foe.doing !== REST && foe.ready > t) {
      if (log) log.push({ type: "stop", t, who: 1 - who, move: foe.doing });
      foe.spent.push(foe.doing);
      foe.doing = null;
      foe.ready = t;
    }
    if (c.push) {
      const n = c.push + (me.hero === "sybil" ? 1 : 0);
      foe.ready = Math.max(foe.ready, t) + n;
      if (log) log.push({ type: "push", t, who: 1 - who, n });
    }
  }

  /* ---------- the draft ----------
     Ten cards face up, picked in turns until each side has four. The side that picks first also acts
     first, which evens out: the first pick is worth a little, and so is acting second. */
  const OFFER = 10;
  const PICKS = [0, 1, 1, 0, 0, 1, 1, 0]; // which side picks, counted from the first
  const deal = (list, n, random) => {
    const rest = list.slice();
    const out = [];
    while (out.length < n && rest.length) out.push(rest.splice(Math.floor(random() * rest.length), 1)[0]);
    return out;
  };
  const newDraft = (random, first = 0) => ({ first, offer: deal(POOL, OFFER, random), picks: [[], []] });
  /** Whose pick it is (0 or 1), or null when the draft is done. */
  const picker = (d) => {
    const n = d.picks[0].length + d.picks[1].length;
    return n < PICKS.length ? (PICKS[n] + d.first) % 2 : null;
  };
  function pick(d, id) {
    const who = picker(d);
    if (who === null || !d.offer.includes(id) || d.picks[0].includes(id) || d.picks[1].includes(id)) throw new Error("can't pick " + id);
    return { ...d, picks: d.picks.map((list, i) => (i === who ? [...list, id] : list)) };
  }

  /* ---------- the Gauntlet ----------
     One hero against a line of rivals, each tougher than the last, with Orrin at the end. Win and you
     add something to your hero; lose and you lose a heart and face the same rival again. */
  const RIVALS = {
    normal: [
      { level: "low", cards: 1, hp: -16 },
      { level: "low", cards: 2, hp: -9 },
      { level: "low", cards: 4, hp: -3 },
      { level: "mid", cards: 3, hp: -9 },
      { level: "mid", cards: 5, hp: -6 },
      { level: "sharp", cards: 5, hp: -5 },
    ],
    hard: [
      { level: "low", cards: 4, hp: 0 },
      { level: "mid", cards: 3, hp: -4 },
      { level: "mid", cards: 5, hp: 0 },
      { level: "sharp", cards: 4, hp: -2 },
      { level: "sharp", cards: 5, hp: 0 },
      { level: "high", cards: 5, hp: 2 },
    ],
  };
  const HEARTS = 3;
  const STARTERS = { offer: 6, take: 2 };

  function newRun(hero, random, mode = "normal") {
    const steps = RIVALS[mode];
    const last = hero === "orrin" ? "sybil" : "orrin";
    const others = Object.keys(HEROES).filter((id) => id !== hero && id !== last && !HEROES[id].boss);
    const line = [...deal(others, steps.length - 1, random), last].map((id, i) => ({
      hero: id, cards: deal(POOL, steps[i].cards, random), hp: HEROES[id].hp + steps[i].hp, level: steps[i].level,
    }));
    return { mode, hero, cards: [], charms: [], hearts: HEARTS, at: 0, line, offer: deal(POOL, STARTERS.offer, random) };
  }
  /** What to choose from after a win: two cards and a charm (or three cards once the charms run out). */
  function rewards(run, random) {
    const charms = deal(Object.keys(CHARMS).filter((id) => !run.charms.includes(id)), 1, random);
    return [...deal(POOL.filter((id) => !run.cards.includes(id)), 3 - charms.length, random), ...charms];
  }
  const take = (run, id) => (CHARMS[id] ? { ...run, charms: [...run.charms, id] } : { ...run, cards: [...run.cards, id] });
  /** Who acts first in the next duel of a run: you in the first one, then in turns, tries included. */
  const runFirst = (run) => (run.at + (run.tries || 0)) % 2;
  const runDuel = (run) => newDuel({ hero: run.hero, cards: run.cards, charms: run.charms }, run.line[run.at], runFirst(run));

  return { OFFER, PICKS, newDraft, picker, pick, RIVALS, HEARTS, STARTERS, newRun, rewards, take, runFirst, runDuel, REST, REST_TIME, REST_EXTRA, NIGHT, nightBonus, WHEN, newDuel, getMoves, play, idle, timeOf, copy, hitOf };
});
