/*
 * RPG Battle Card Game: the rules.
 *
 * Pure and deterministic: every function takes a state and returns a new
 * state; randomness comes from a seed kept in the state itself (through
 * Playset.random.seeded), so a game can be saved, undone and simulated exactly.
 *
 * Works both as a browser script (window.RBC.engine) and a Node module.
 * The How to play window and the README describe these rules.
 */
(function (root, factory) {
  const R = typeof module === "object" && module.exports ? require("playset/utils").random : root.Playset.random;
  const mod = factory(R);
  if (typeof module === "object" && module.exports) module.exports = mod;
  else {
    root.RBC = root.RBC || {};
    root.RBC.engine = mod;
  }
})(typeof self !== "undefined" ? self : this, function (Random) {
  "use strict";

  // ---------------------------------------------------------------- data ---

  const CHARACTERS = [
    { key: "vex", name: "Vex", title: "the Duelist", hp: 14, str: 4, mag: 4, glyph: "✦", hue: 330 },
    { key: "kalen", name: "Kalen", title: "the Spellblade", hp: 17, str: 3, mag: 3, glyph: "⚚", hue: 200 },
    { key: "anya", name: "Anya", title: "the Ranger", hp: 23, str: 3, mag: 2, glyph: "➶", hue: 130 },
    { key: "sera", name: "Sera", title: "the Bulwark", hp: 30, str: 2, mag: 1, glyph: "⛨", hue: 45 },
    { key: "gideon", name: "Gideon", title: "the Warlord", hp: 18, str: 4, mag: 2, glyph: "⚔", hue: 5 },
    { key: "mystra", name: "Mystra", title: "the Archmage", hp: 18, str: 2, mag: 4, glyph: "✷", hue: 265 },
    { key: "sybil", name: "Sybil", title: "the Oracle", hp: 21, str: 1, mag: 3, glyph: "☾", hue: 180 },
    { key: "thorne", name: "Thorne", title: "the Berserker", hp: 25, str: 3, mag: 1, glyph: "⚒", hue: 22 },
  ];

  // type: what the card does. mult: the STR / MAG multiplier (or card count).
  const CARDS = [
    { key: "attack1", name: "Attack", type: "attack", mult: 1, count: 17 },
    { key: "attack2", name: "Attack II", type: "attack", mult: 2, count: 13 },
    { key: "attack3", name: "Attack III", type: "attack", mult: 3, count: 9 },
    { key: "attackAll1", name: "Attack All", type: "attackAll", mult: 1, count: 9 },
    { key: "attackAll2", name: "Attack All II", type: "attackAll", mult: 2, count: 3 },
    { key: "heal1", name: "Heal", type: "heal", mult: 1, count: 3 },
    { key: "heal2", name: "Heal II", type: "heal", mult: 2, count: 2 },
    { key: "heal3", name: "Heal III", type: "heal", mult: 3, count: 2 },
    { key: "healAll1", name: "Heal All", type: "healAll", mult: 1, count: 2 },
    { key: "healAll2", name: "Heal All II", type: "healAll", mult: 2, count: 1 },
    { key: "absorb1", name: "Absorb", type: "absorb", mult: 1, count: 4 },
    { key: "absorb2", name: "Absorb II", type: "absorb", mult: 2, count: 3 },
    { key: "absorb3", name: "Absorb III", type: "absorb", mult: 3, count: 2 },
    { key: "revive1", name: "Revive", type: "revive", mult: 1, count: 4 },
    { key: "revive2", name: "Revive II", type: "revive", mult: 2, count: 1 },
    { key: "discard1", name: "Discard", type: "discard", mult: 1, count: 4 },
    { key: "discard2", name: "Discard II", type: "discard", mult: 2, count: 2 },
    { key: "draw1", name: "Draw", type: "draw", mult: 1, count: 4 },
    { key: "draw2", name: "Draw II", type: "draw", mult: 2, count: 2 },
    { key: "steal", name: "Steal", type: "steal", mult: 1, count: 3 },
    { key: "dodge", name: "Dodge", type: "dodge", mult: 1, count: 7 },
    { key: "counter", name: "Counter", type: "counter", mult: 1, count: 3 },
  ];

  /**
   * Champion abilities and the numbers behind them. TUNING is exported so the
   * balance lab (scripts/balance.js) can experiment without editing code.
   */
  const TUNING = {
    guardianOn: true, // Sera: single-target attacks must target her
    // Sera: damage blocked per hit (min 1 gets through), by player count.
    // Toughness is worth far more in free-for-all, so she only has armor in duels.
    seraArmor: { 2: 2, 3: 0, 4: 0 },
    foresightHand: 6, // Sybil: hand size while she stands
    mystraBonus: 3, // Mystra: extra HP on heals and revives
    berserkStr: 2, // Thorne: extra STR at or below half HP
    kalenDrain: 3, // Kalen: HP regained when an attack of his lands (once per card)
    gideonDraw: 1, // Gideon: cards drawn per KO
    riposteDmg: 2, // Vex: damage dealt back when she dodges
    anyaTrueAim: true, // Anya: attacks can't be dodged or countered
    // Free-for-all puts more attackers on each champion; a flat HP bonus
    // (worth most to fragile champions) keeps them in the fight.
    ffaHpBonus: 3,
  };

  const ABILITIES = {
    vex: { name: "Riposte", text: () => `When Vex dodges an attack, the attacker takes ${TUNING.riposteDmg} damage.` },
    kalen: { name: "Spellblade", text: () => `When Kalen's attack lands, he restores ${TUNING.kalenDrain} HP.` },
    anya: { name: "True Aim", text: () => "Anya's attacks can't be dodged or countered." },
    sera: {
      name: "Guardian",
      text: (n) => {
        const a = typeof TUNING.seraArmor === "number" ? TUNING.seraArmor : TUNING.seraArmor[n || 2] || 0;
        const base = "While Sera stands, enemies' single-target attacks must target her.";
        if (n && n > 2) return a ? `${base} Each hit on her deals ${a} less (min 1).` : base;
        return `${base} In duels, each hit on her also deals ${TUNING.seraArmor[2] || a} less (min 1).`;
      },
    },
    gideon: { name: "Warlord", text: () => `When Gideon knocks out a character, draw ${TUNING.gideonDraw} card.` },
    mystra: { name: "Wellspring", text: () => `Mystra's heals and revives restore ${TUNING.mystraBonus} extra HP.` },
    sybil: { name: "Foresight", text: () => `While Sybil stands, you draw up to ${TUNING.foresightHand} cards instead of 5.` },
    thorne: { name: "Berserk", text: () => `At half HP or less, Thorne gains +${TUNING.berserkStr} STR.` },
  };

  const CARD_BY_KEY = Object.fromEntries(CARDS.map((c) => [c.key, c]));
  const CHAR_BY_KEY = Object.fromEntries(CHARACTERS.map((c) => [c.key, c]));

  /** Which stat a card type scales with, and what "target" it needs. */
  const TYPE_INFO = {
    attack: { stat: "str", target: "enemyChar", group: "attack" },
    attackAll: { stat: "str", target: "none", group: "attack" },
    heal: { stat: "mag", target: "allyChar", group: "heal" },
    healAll: { stat: "mag", target: "none", group: "heal" },
    absorb: { stat: "mag", target: "donors", group: "absorb" },
    revive: { stat: "mag", target: "koAlly", group: "revive" },
    discard: { stat: null, target: "opponent", group: "trick" },
    draw: { stat: null, target: "none", group: "trick" },
    steal: { stat: null, target: "opponent", group: "trick" },
    dodge: { stat: null, target: "reaction", group: "reaction" },
    counter: { stat: null, target: "reaction", group: "reaction" },
  };

  const HAND_SIZE = 5;
  // Free action: discard this many cards from your hand to draw one.
  const TRADE_COST = 2;
  const LOG_LIMIT = 250;

  function describe(def) {
    const x = def.mult > 1 ? ` × ${def.mult}` : "";
    switch (def.type) {
      case "attack": return `Deal STR${x} damage to one character.`;
      case "attackAll": return `Deal STR${x} damage to all opposing characters.`;
      case "heal": return `Remove MAG${x} damage from one friendly character.`;
      case "healAll": return `Remove MAG${x} damage from all friendly characters.`;
      case "absorb": return `Move up to MAG${x} damage from your other characters onto this one.`;
      case "revive": return `Revive a KO'd ally with up to MAG${x} HP.`;
      case "discard": return def.mult > 1 ? `An opponent discards ${def.mult} cards at random.` : "An opponent discards 1 card at random.";
      case "draw": return def.mult > 1 ? `Draw ${def.mult} more cards.` : "Draw 1 more card.";
      case "steal": return "Take a random card from an opponent's hand.";
      case "dodge": return "Quick action: when attacked, take no damage.";
      case "counter": return "Quick action: when attacked, the attacker takes the damage instead.";
      default: return "";
    }
  }

  /** A character's STR or MAG right now, including abilities. */
  function effStat(ch, stat) {
    if (!ch) return 0;
    let v = ch[stat];
    if (stat === "str" && ch.key === "thorne" && !ch.isKO && ch.hp * 2 <= ch.maxHP) v += TUNING.berserkStr;
    return v;
  }
  /** Damage the pending attack would deal to target t if it lands. */
  function hitDamage(s, t) {
    const ch = charAt(s, t);
    const armor = ch && ch.key === "sera" ? seraArmor(s) : 0;
    return Math.max(1, s.pending.dmg - armor);
  }
  function seraArmor(s) {
    const a = TUNING.seraArmor;
    return typeof a === "number" ? a : a[s.players.length] || 0;
  }
  function isGuarding(ch) {
    return ch.key === "sera" && !ch.isKO;
  }
  function isBerserk(ch) {
    return ch.key === "thorne" && !ch.isKO && ch.hp * 2 <= ch.maxHP && TUNING.berserkStr > 0;
  }

  /** The concrete number a card produces for a given acting character. */
  function cardPower(def, actor) {
    const stat = TYPE_INFO[def.type].stat;
    if (!stat) return def.mult;
    let v = effStat(actor, stat) * def.mult;
    if (actor && actor.key === "mystra" && ["heal", "healAll", "revive"].includes(def.type)) v += TUNING.mystraBonus;
    return v;
  }

  function handSize(s, p) {
    const sybil = s.players[p].chars.some((c) => c.key === "sybil" && !c.isKO);
    return sybil ? TUNING.foresightHand : HAND_SIZE;
  }

  /** A champion's starting (max) HP in a game with n players. */
  function startingHP(key, n) {
    return CHAR_BY_KEY[key].hp + (n > 2 ? TUNING.ffaHpBonus : 0);
  }

  function picksPerPlayer(numPlayers) {
    if (numPlayers <= 2) return 3;
    return 2;
  }

  // ----------------------------------------------------------------- rng ---

  // Playset.random.seeded, with the seed for the next number kept in state.rng so the
  // state stays plain data. The first number after a seed is skipped: for small
  // seeds it is barely random.
  function rand(s) {
    const next = Random.seeded(s.rng);
    next();
    const value = next();
    s.rng = Math.floor(next() * 2147483646) + 1;
    return value;
  }
  function randInt(s, n) {
    return Math.floor(rand(s) * n);
  }
  const shuffleInPlace = (s, arr) => Random.shuffle(arr, () => rand(s));

  // ------------------------------------------------------------- helpers ---

  const clone = (o) =>
    typeof structuredClone === "function" ? structuredClone(o) : JSON.parse(JSON.stringify(o));

  function log(s, text, kind) {
    s.log.push({ text, kind: kind || "info", turn: s.turn });
    if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
  }
  function emit(s, ev) {
    s.events.push(ev);
  }

  function cardDef(card) {
    return CARD_BY_KEY[card.key];
  }
  function charAt(s, ref) {
    const p = s.players[ref.p];
    return p ? p.chars[ref.c] : undefined;
  }
  function currentActor(s) {
    if (s.phase !== "play" || s.actor == null) return null;
    return s.players[s.current].chars[s.actor];
  }
  function alivePlayers(s) {
    return s.players.map((p, i) => i).filter((i) => !s.players[i].eliminated);
  }
  /** Opponents of player p in turn order starting after p. */
  function opponents(s, p) {
    const out = [];
    for (let k = 1; k < s.players.length; k++) {
      const i = (p + k) % s.players.length;
      if (!s.players[i].eliminated) out.push(i);
    }
    return out;
  }
  function isDamaged(ch) {
    return !ch.isKO && ch.hp < ch.maxHP;
  }
  function countByType(hand, type) {
    return hand.filter((c) => cardDef(c).type === type).length;
  }

  function drawCards(s, p, n) {
    const player = s.players[p];
    let drawn = 0;
    for (let i = 0; i < n; i++) {
      if (s.deck.length === 0) {
        if (s.discard.length === 0) break;
        s.deck = shuffleInPlace(s, s.discard.splice(0));
        log(s, "The discard pile is shuffled into a fresh deck.", "system");
        emit(s, { type: "reshuffle" });
      }
      player.hand.push(s.deck.pop());
      drawn++;
    }
    if (drawn) emit(s, { type: "draw", p, n: drawn });
    return drawn;
  }

  function stat(s, ref) {
    const k = `${ref.p}-${ref.c}`;
    if (!s.stats[k]) s.stats[k] = { dmg: 0, heal: 0, ko: 0 };
    return s.stats[k];
  }

  function damageChar(s, ref, amount, source) {
    const ch = charAt(s, ref);
    if (!ch || ch.isKO || amount <= 0) return 0;
    const before = ch.hp;
    ch.hp -= amount;
    emit(s, { type: "damage", p: ref.p, c: ref.c, amount, source });
    if (ch.hp < 1) {
      ch.hp = 0;
      ch.isKO = true;
      log(s, `${ch.name} is knocked out!`, "ko");
      emit(s, { type: "ko", p: ref.p, c: ref.c });
      if (source && source.p !== ref.p) stat(s, source).ko++;
    }
    if (source && source.p !== ref.p) stat(s, source).dmg += before - ch.hp;
    return before - ch.hp;
  }

  function healChar(s, ref, amount, healer) {
    const ch = charAt(s, ref);
    if (!ch || ch.isKO) return 0;
    const before = ch.hp;
    ch.hp = Math.min(ch.maxHP, ch.hp + amount);
    const healed = ch.hp - before;
    if (healed > 0) emit(s, { type: "heal", p: ref.p, c: ref.c, amount: healed });
    if (healer) stat(s, healer).heal += healed;
    return healed;
  }

  /** Mark players with no standing characters as out; detect the winner. */
  function checkEliminations(s) {
    s.players.forEach((pl, i) => {
      if (!pl.eliminated && pl.chars.length && pl.chars.every((c) => c.isKO)) {
        pl.eliminated = true;
        s.discard.push(...pl.hand.splice(0));
        log(s, `${pl.name} has no champions left standing and is out!`, "elim");
        emit(s, { type: "eliminated", p: i });
      }
    });
    const alive = alivePlayers(s);
    if (alive.length <= 1) {
      s.phase = "over";
      s.pending = null;
      s.actor = null;
      s.winner = alive.length ? alive[0] : null;
      if (s.winner != null) log(s, `🏆 ${s.players[s.winner].name} wins the battle!`, "win");
      else log(s, "Everyone has fallen. It's a draw!", "win");
      emit(s, { type: "gameOver", winner: s.winner });
      return true;
    }
    return false;
  }

  // --------------------------------------------------------- game setup ---

  /**
   * players: [{ name, kind: 'human' | 'cpu', difficulty?: 'easy'|'normal'|'hard' }]
   */
  function createGame(opts) {
    const players = (opts && opts.players) || [
      { name: "Player 1", kind: "human" },
      { name: "Player 2", kind: "cpu" },
    ];
    if (players.length < 2 || players.length > 4) throw new Error("2 to 4 players are supported");
    const seed = opts && opts.seed != null ? opts.seed >>> 0 : (Math.random() * 2 ** 31) >>> 0; // shared-ok: a fresh seed for a new game
    const s = {
      version: 2,
      seed,
      rng: seed,
      phase: "draft",
      players: players.map((p, i) => ({
        name: p.name || `Player ${i + 1}`,
        kind: p.kind === "cpu" ? "cpu" : "human",
        difficulty: p.difficulty || "normal",
        chars: [],
        hand: [],
        eliminated: false,
      })),
      pool: CHARACTERS.map((c) => c.key),
      picksPerPlayer: picksPerPlayer(players.length),
      picksMade: 0,
      deck: [],
      discard: [],
      current: 0,
      actor: null,
      actorPtr: 0,
      turn: 0,
      pending: null,
      winner: null,
      stats: {},
      log: [],
      events: [],
    };
    log(s, `A new battle begins! Each player drafts ${s.picksPerPlayer} champion${s.picksPerPlayer > 1 ? "s" : ""}.`, "system");
    return s;
  }

  function drafter(s) {
    return s.picksMade % s.players.length;
  }

  function startPlay(s) {
    let id = 0;
    const deck = [];
    CARDS.forEach((def) => {
      for (let i = 0; i < def.count; i++) deck.push({ id: id++, key: def.key });
    });
    s.deck = shuffleInPlace(s, deck);
    s.discard = [];
    for (let r = 0; r < HAND_SIZE; r++) s.players.forEach((_, i) => drawCards(s, i, 1));
    s.events = s.events.filter((e) => e.type !== "draw");
    s.phase = "play";
    // The last player to draft takes the first turn.
    s.current = (s.players.length * s.picksPerPlayer - 1) % s.players.length;
    log(s, `The deck is shuffled and 5 cards are dealt to each player. ${s.players[s.current].name} goes first!`, "system");
    beginTurn(s);
  }

  function beginTurn(s) {
    s.turn++;
    s.actorPtr = 0;
    s.actor = null;
    emit(s, { type: "turnStart", p: s.current });
    log(s, `— ${s.players[s.current].name}'s turn —`, "turn");
    advanceActor(s);
  }

  /** Point s.actor at the next standing character, left to right, or end the turn. */
  function advanceActor(s) {
    const chars = s.players[s.current].chars;
    for (let i = s.actorPtr; i < chars.length; i++) {
      if (!chars[i].isKO) {
        s.actor = i;
        return;
      }
    }
    s.actor = null;
    endTurn(s);
  }

  function endTurn(s) {
    const p = s.current;
    const pl = s.players[p];
    if (!pl.eliminated) {
      const size = handSize(s, p);
      const n = pl.hand.length < size ? size - pl.hand.length : 1;
      const got = drawCards(s, p, n);
      if (got) log(s, `${pl.name} draws ${got} card${got > 1 ? "s" : ""}.`, "draw");
    }
    const next = opponents(s, p)[0];
    if (next == null) return; // game over already handled
    s.current = next;
    beginTurn(s);
  }

  /** The current character has taken (or skipped) their action. */
  function finishAction(s) {
    if (s.phase !== "play") return;
    s.actorPtr = s.actor + 1;
    s.actor = null;
    if (s.players[s.current].eliminated) {
      const next = opponents(s, s.current)[0];
      s.current = next;
      beginTurn(s);
      return;
    }
    advanceActor(s);
  }

  // ------------------------------------------------------------ attacks ---

  function startAttack(s, def, targets, opts) {
    const actor = currentActor(s);
    const dmg = cardPower(def, actor);
    s.pending = {
      kind: "attack",
      attacker: { p: s.current, c: s.actor },
      card: def.name,
      dmg,
      queue: targets,
      awaiting: null,
    };
    processAttack(s, opts);
  }

  function hasReaction(s, p) {
    return s.players[p].hand.some((c) => TYPE_INFO[cardDef(c).type].target === "reaction");
  }

  function processAttack(s, opts) {
    const pend = s.pending;
    while (pend.queue.length) {
      const t = pend.queue[0];
      const ch = charAt(s, t);
      if (!ch || ch.isKO) {
        pend.queue.shift();
        continue;
      }
      const attacker = charAt(s, pend.attacker);
      const trueAim = TUNING.anyaTrueAim && attacker.key === "anya";
      if (trueAim && !pend.aimed && hasReaction(s, t.p)) {
        pend.aimed = true;
        log(s, `True Aim! ${attacker.name}'s attack can't be dodged or countered.`, "ability");
        emit(s, { type: "ability", p: pend.attacker.p, c: pend.attacker.c, name: "True Aim" });
      }
      if (!(opts && opts.noReactions) && !trueAim && hasReaction(s, t.p)) {
        pend.awaiting = t;
        emit(s, { type: "reactionPrompt", p: t.p, c: t.c });
        return;
      }
      resolveHit(s, t, "none");
      pend.queue.shift();
      if (s.phase !== "play") return;
    }
    s.pending = null;
    finishAction(s);
  }

  function resolveHit(s, t, choice) {
    const pend = s.pending;
    const attacker = charAt(s, pend.attacker);
    const target = charAt(s, t);
    if (choice === "dodge") {
      log(s, `${target.name} dodges ${attacker.name}'s ${pend.card}!`, "dodge");
      emit(s, { type: "dodge", p: t.p, c: t.c });
      if (target.key === "vex" && TUNING.riposteDmg > 0 && !attacker.isKO) {
        log(s, `Riposte! ${attacker.name} takes ${TUNING.riposteDmg} damage.`, "ability");
        emit(s, { type: "ability", p: t.p, c: t.c, name: "Riposte" });
        damageChar(s, pend.attacker, TUNING.riposteDmg, t);
      }
    } else if (choice === "counter") {
      if (attacker.isKO) {
        log(s, `${target.name} counters — but ${attacker.name} is already down.`, "counter");
        emit(s, { type: "dodge", p: t.p, c: t.c });
      } else {
        log(s, `${target.name} counters! ${attacker.name} takes ${pend.dmg} damage.`, "counter");
        emit(s, { type: "counter", p: t.p, c: t.c, toP: pend.attacker.p, toC: pend.attacker.c });
        damageChar(s, pend.attacker, pend.dmg, t);
      }
    } else {
      const armor = target.key === "sera" ? seraArmor(s) : 0;
      const dmg = hitDamage(s, t);
      log(s, `${attacker.name}'s ${pend.card} hits ${target.name} for ${dmg}${armor ? ` (${armor} blocked)` : ""}.`, "attack");
      const dealt = damageChar(s, t, dmg, pend.attacker);
      if (dealt > 0 && attacker.key === "kalen" && TUNING.kalenDrain > 0 && !pend.drained && !attacker.isKO && attacker.hp < attacker.maxHP) {
        pend.drained = true; // once per attack
        healChar(s, pend.attacker, TUNING.kalenDrain);
      }
      if (target.isKO && attacker.key === "gideon" && TUNING.gideonDraw > 0) {
        const got = drawCards(s, pend.attacker.p, TUNING.gideonDraw);
        if (got) {
          log(s, `Warlord! ${s.players[pend.attacker.p].name} draws ${got} card${got > 1 ? "s" : ""}.`, "ability");
          emit(s, { type: "ability", p: pend.attacker.p, c: pend.attacker.c, name: "Warlord" });
        }
      }
    }
    checkEliminations(s);
  }

  // ---------------------------------------------------------- targeting ---

  /**
   * Valid targets for a card played by the current actor.
   * Returns { kind, options } where options are refs ({p,c}) or player indexes.
   */
  function targetsFor(s, card) {
    const def = cardDef(card);
    const info = TYPE_INFO[def.type];
    const me = s.current;
    const mine = s.players[me].chars;
    const out = { kind: info.target, options: [] };
    switch (info.target) {
      case "enemyChar":
        opponents(s, me).forEach((p) => {
          const chars = s.players[p].chars;
          // Guardian: a standing Sera shields the rest of her team
          const guard = TUNING.guardianOn ? chars.findIndex((ch) => isGuarding(ch)) : -1;
          chars.forEach((ch, c) => {
            if (!ch.isKO && (guard < 0 || c === guard)) out.options.push({ p, c });
          });
        });
        break;
      case "allyChar":
        mine.forEach((ch, c) => {
          if (isDamaged(ch)) out.options.push({ p: me, c });
        });
        break;
      case "koAlly":
        mine.forEach((ch, c) => {
          if (ch.isKO) out.options.push({ p: me, c });
        });
        break;
      case "donors":
        mine.forEach((ch, c) => {
          if (c !== s.actor && isDamaged(ch)) out.options.push({ p: me, c, max: ch.maxHP - ch.hp });
        });
        break;
      case "opponent":
        out.options = opponents(s, me).filter((p) => s.players[p].hand.length > 0);
        break;

      default:
        break;
    }
    return out;
  }

  /** Can the current actor play this card right now? */
  function isPlayable(s, card) {
    if (s.phase !== "play" || s.pending || s.actor == null) return false;
    const def = cardDef(card);
    switch (def.type) {
      case "dodge":
      case "counter":
        return false;
      case "attackAll":
        return opponents(s, s.current).some((p) => s.players[p].chars.some((c) => !c.isKO));
      case "healAll":
        return s.players[s.current].chars.some(isDamaged);
      case "draw":
        return s.deck.length + s.discard.length > 0;
      default:
        return targetsFor(s, card).options.length > 0;
    }
  }

  /**
   * Can the current player trade right now? A trade is a free action: any time
   * during your own turn (not while an attack waits on a reaction), as often as
   * you like, as long as you hold two cards and there's a card left to draw.
   */
  function canTrade(s) {
    if (s.phase !== "play" || s.pending || s.actor == null) return false;
    return s.players[s.current].hand.length >= TRADE_COST && s.deck.length + s.discard.length > 0;
  }

  // ----------------------------------------------------------- dispatch ---

  function fail(msg) {
    throw new Error(msg);
  }

  /**
   * Apply an action and return the new state. Throws on illegal actions.
   *   { type: 'pick', key }                    draft a character
   *   { type: 'play', cardId, target, donors } current actor plays a card
   *   { type: 'pass' }                         current actor skips
   *   { type: 'react', choice }                'dodge' | 'counter' | 'none'
   *   { type: 'trade', cardIds: [a, b] }       free action: discard 2, draw 1
   * opts.noReactions resolves attacks as if no one held a quick action
   * (used by the AI to look ahead).
   */
  function dispatch(state, action, opts) {
    const s = clone(state);
    s.events = [];
    switch (action.type) {
      case "pick":
        doPick(s, action);
        break;
      case "play":
        doPlay(s, action, opts);
        break;
      case "pass":
        doPass(s);
        break;
      case "react":
        doReact(s, action, opts);
        break;
      case "trade":
        doTrade(s, action);
        break;
      default:
        fail(`Unknown action ${action.type}`);
    }
    return s;
  }

  function doPick(s, action) {
    if (s.phase !== "draft") fail("Not drafting");
    const idx = s.pool.indexOf(action.key);
    if (idx < 0) fail("That character is not available");
    const p = drafter(s);
    s.pool.splice(idx, 1);
    const base = CHAR_BY_KEY[action.key];
    const hp = startingHP(base.key, s.players.length);
    s.players[p].chars.push({
      key: base.key,
      name: base.name,
      hp,
      maxHP: hp,
      str: base.str,
      mag: base.mag,
      isKO: false,
    });
    s.picksMade++;
    log(s, `${s.players[p].name} drafts ${base.name} ${base.title}.`, "draft");
    emit(s, { type: "pick", p, key: base.key });
    if (s.picksMade >= s.players.length * s.picksPerPlayer) startPlay(s);
  }

  function doPass(s) {
    if (s.phase !== "play" || s.pending || s.actor == null) fail("Nothing to pass");
    const actor = currentActor(s);
    log(s, `${actor.name} holds position.`, "pass");
    emit(s, { type: "pass", p: s.current, c: s.actor });
    finishAction(s);
  }

  function doTrade(s, action) {
    if (s.phase !== "play" || s.pending || s.actor == null) fail("You can only trade on your own turn");
    const ids = action.cardIds || [];
    if (ids.length !== TRADE_COST || new Set(ids).size !== TRADE_COST)
      fail(`Choose ${TRADE_COST} different cards to discard`);
    if (!canTrade(s)) fail("There's nothing to draw");
    const me = s.current;
    const pl = s.players[me];
    const traded = ids.map((id) => takeFromHand(s, me, id));
    // Draw before the traded cards hit the discard pile, so a reshuffle can't hand them straight back.
    drawCards(s, me, 1);
    s.discard.push(...traded);
    const names = traded.map((c) => cardDef(c).name);
    log(s, `${pl.name} discards ${names.join(" and ")} to draw a card.`, "draw");
    emit(s, { type: "trade", p: me, names });
    // A trade doesn't use up the acting champion's action, so s.actor stays put.
  }

  function takeFromHand(s, p, cardId) {
    const hand = s.players[p].hand;
    const i = hand.findIndex((c) => c.id === cardId);
    if (i < 0) fail("Card not in hand");
    return hand.splice(i, 1)[0];
  }

  function sameRef(a, b) {
    return a && b && a.p === b.p && a.c === b.c;
  }

  function doPlay(s, action, opts) {
    if (s.phase !== "play") fail("The battle is not in progress");
    if (s.pending) fail("Waiting for a reaction");
    if (s.actor == null) fail("No character can act");
    const me = s.current;
    const card = s.players[me].hand.find((c) => c.id === action.cardId);
    if (!card) fail("Card not in hand");
    if (!isPlayable(s, card)) fail(`${cardDef(card).name} can't be played right now`);
    const def = cardDef(card);
    const actor = currentActor(s);
    const actorRef = { p: me, c: s.actor };
    const tg = targetsFor(s, card);
    let target = null;
    if (tg.kind === "enemyChar" || tg.kind === "allyChar" || tg.kind === "koAlly") {
      target = action.target;
      if (!tg.options.some((o) => sameRef(o, target))) fail("Invalid target");
    } else if (tg.kind === "opponent") {
      target = action.target && typeof action.target === "object" ? action.target.p : action.target;
      if (target == null && tg.options.length === 1) target = tg.options[0];
      if (!tg.options.includes(target)) fail("Invalid opponent");
    }
    let donors = null;
    if (tg.kind === "donors") {
      const cap = cardPower(def, actor);
      donors = (action.donors || []).filter((d) => d.amt > 0);
      const total = donors.reduce((a, d) => a + d.amt, 0);
      if (!donors.length) fail("Choose damage to absorb");
      if (total > cap) fail(`You can absorb at most ${cap}`);
      const seen = new Set();
      donors.forEach((d) => {
        const opt = tg.options.find((o) => o.c === d.c);
        if (!opt) fail("Invalid donor");
        if (seen.has(d.c)) fail("Duplicate donor");
        seen.add(d.c);
        if (!Number.isInteger(d.amt) || d.amt > opt.max) fail("Too much damage requested from a donor");
      });
    }

    takeFromHand(s, me, card.id);
    s.discard.push(card);
    emit(s, { type: "play", p: me, c: s.actor, key: def.key });
    const power = cardPower(def, actor);

    switch (def.type) {
      case "attack": {
        log(s, `${actor.name} plays ${def.name} on ${charAt(s, target).name}.`, "play");
        startAttack(s, def, [target], opts);
        return;
      }
      case "attackAll": {
        const targets = [];
        opponents(s, me).forEach((p) =>
          s.players[p].chars.forEach((ch, c) => {
            if (!ch.isKO) targets.push({ p, c });
          }),
        );
        log(s, `${actor.name} unleashes ${def.name}!`, "play");
        startAttack(s, def, targets, opts);
        return;
      }
      case "heal": {
        const healed = healChar(s, target, power, actorRef);
        log(s, `${actor.name} heals ${charAt(s, target).name} for ${healed}.`, "heal");
        break;
      }
      case "healAll": {
        let total = 0;
        s.players[me].chars.forEach((ch, c) => {
          total += healChar(s, { p: me, c }, power, actorRef);
        });
        log(s, `${actor.name} casts ${def.name}, restoring ${total} HP across the party.`, "heal");
        break;
      }
      case "revive": {
        const ch = charAt(s, target);
        ch.isKO = false;
        ch.hp = Math.min(ch.maxHP, Math.max(1, power));
        stat(s, actorRef).heal += ch.hp;
        log(s, `${actor.name} revives ${ch.name} with ${ch.hp} HP!`, "revive");
        emit(s, { type: "revive", p: target.p, c: target.c, amount: ch.hp });
        break;
      }
      case "absorb": {
        let total = 0;
        donors.forEach((d) => {
          total += healChar(s, { p: me, c: d.c }, d.amt);
        });
        log(s, `${actor.name} absorbs ${total} damage from their allies.`, "absorb");
        emit(s, { type: "absorb", p: me, c: actorRef.c, amount: total });
        damageChar(s, actorRef, total, null);
        if (checkEliminations(s)) return;
        break;
      }
      case "discard": {
        const victim = s.players[target];
        const n = Math.min(def.mult, victim.hand.length);
        const names = [];
        for (let i = 0; i < n; i++) {
          const lost = victim.hand.splice(randInt(s, victim.hand.length), 1)[0];
          s.discard.push(lost);
          names.push(cardDef(lost).name);
        }
        log(s, `${actor.name} forces ${victim.name} to discard ${names.join(" and ")}.`, "trick");
        emit(s, { type: "discard", p: target, n, keys: names });
        break;
      }
      case "draw": {
        const got = drawCards(s, me, def.mult);
        log(s, `${actor.name} draws ${got} extra card${got === 1 ? "" : "s"}.`, "draw");
        break;
      }
      case "steal": {
        const victim = s.players[target];
        const stolen = victim.hand.splice(randInt(s, victim.hand.length), 1)[0];
        s.players[me].hand.push(stolen);
        log(s, `${actor.name} steals a card from ${victim.name}!`, "trick");
        emit(s, { type: "steal", from: target, to: me, cardId: stolen.id });
        break;
      }
      default:
        fail("Unplayable card");
    }
    finishAction(s);
  }

  function doReact(s, action, opts) {
    const pend = s.pending;
    if (!pend || !pend.awaiting) fail("No attack to react to");
    const t = pend.awaiting;
    const choice = action.choice || "none";
    if (choice === "dodge" || choice === "counter") {
      const card = s.players[t.p].hand.find((c) => cardDef(c).type === choice);
      if (!card) fail(`No ${choice} card in hand`);
      takeFromHand(s, t.p, card.id);
      s.discard.push(card);
    } else if (choice !== "none") fail("Unknown reaction");
    pend.awaiting = null;
    resolveHit(s, t, choice);
    pend.queue.shift();
    if (s.phase !== "play") return;
    processAttack(s, opts);
  }

  /** Who needs to make a decision right now (player index), or null. */
  function whoseDecision(s) {
    if (s.phase === "draft") return drafter(s);
    if (s.phase !== "play") return null;
    if (s.pending && s.pending.awaiting) return s.pending.awaiting.p;
    return s.current;
  }

  /** Total cards in the game (should always be 100 once dealt). */
  function cardCount(s) {
    return s.deck.length + s.discard.length + s.players.reduce((a, p) => a + p.hand.length, 0);
  }

  return {
    CHARACTERS,
    CARDS,
    CARD_BY_KEY,
    CHAR_BY_KEY,
    TYPE_INFO,
    HAND_SIZE,
    TRADE_COST,
    TUNING,
    ABILITIES,
    effStat,
    isBerserk,
    isGuarding,
    hitDamage,
    seraArmor,
    handSize,
    describe,
    cardPower,
    cardDef,
    picksPerPlayer,
    startingHP,
    createGame,
    dispatch,
    targetsFor,
    isPlayable,
    canTrade,
    currentActor,
    whoseDecision,
    drafter,
    opponents,
    countByType,
    cardCount,
    clone,
  };
});
