/* RPG Battle Card Game: the page. The rules are in engine.js and the AI in ai.js;
   this file draws the battle and runs the turns.

   One game is saved under "rpg-battle" (with who plays each side, the new-game
   choice and the options), so a reload carries on where you were. */
(function () {
  "use strict";

  const E = window.RBC.engine;
  const AI = window.RBC.ai;

  const KEY = "rpg-battle";
  const NAMES = ["P1", "P2"];
  const SIDE_COLOR = ["blue", "orange"];
  const AI_LEVEL = { low: "easy", medium: "normal", high: "hard" }; // the names ai.js uses
  const TEAMS = [{ id: "draft", name: "Draft" }, { id: "random", name: "Random" }];
  // How long the AI waits before it acts, and the pause after each of its moves.
  const SPEEDS = [{ think: 650, gap: 550 }, { think: 280, gap: 240 }, { think: 0, gap: 0 }];
  const DEFAULTS = { seats: ["manual", "medium"], setup: { teams: "draft" }, options: { speed: 0 } };

  // Each champion's color, from the piece tokens, and a small drawn icon.
  const CHAMP_COLOR = { vex: "pink", kalen: "blue", anya: "green", sera: "yellow", gideon: "red", mystra: "purple", sybil: "teal", thorne: "orange" };
  const ICONS = {
    vex: '<path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z"/>',
    kalen: '<path d="M15.5 2H22v6.5L11 19.5l1.5 1.5-1.5 1.5-2.5-2.5-3.5 3.5L2.5 21l3.5-3.5L3.5 15 5 13.5 6.5 15z"/>',
    anya: '<path d="M21.5 2.5l-1 6-2-1.6L5.6 19.8 7 21.2l-3 .8.8-3 1.4 1.4L19.1 5.5 17.5 3.5z"/>',
    sera: '<path d="M12 2l8.5 3.2v6.3c0 5.2-3.6 9.4-8.5 10.5C7.1 20.9 3.5 16.7 3.5 11.5V5.2z"/>',
    gideon: '<path d="M5 22V3h1.8v1H19l-2.6 4.5L19 13H6.8v9z"/>',
    mystra: '<path d="M12 1.5l1.7 6.2 5.7-3.1-3.1 5.7 6.2 1.7-6.2 1.7 3.1 5.7-5.7-3.1-1.7 6.2-1.7-6.2-5.7 3.1 3.1-5.7-6.2-1.7 6.2-1.7-3.1-5.7 5.7 3.1z"/>',
    sybil: '<path d="M14.5 2.3A9.8 9.8 0 1 0 21.7 15 8 8 0 0 1 14.5 2.3z"/>',
    thorne: '<path d="M3 4h12v6H11v11H7V10H3zM16 5h3.5L21 7l-1.5 2H16z"/>',
  };
  // Each kind of card gets a color and an icon of its own.
  const GROUP_COLOR = { attack: "red", heal: "green", absorb: "teal", revive: "yellow", trick: "purple", reaction: "blue" };
  const GROUP_ICON = {
    attack: '<path d="M19 2h3v3L10.5 16.5l1.5 1.5-1.5 1.5-2-2-4 4L2.5 19.5l4-4-2-2L6 12l1.5 1.5z"/>',
    heal: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
    absorb: '<path d="M12 3a9 9 0 1 1-9 9h3a6 6 0 1 0 6-6v3L7.5 4.5 12 0z"/>',
    revive: '<path d="M11 2h2v5h-2zM11 17h2v5h-2zM2 11h5v2H2zM17 11h5v2h-5zM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/>',
    trick: '<path d="M4 3h11l5 5v13H4zM14 4v5h5"/>',
    reaction: '<path d="M4 12l7-8v5h9v6h-9v5z"/>',
  };
  const svg = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;

  const $ = (id) => document.getElementById(id);
  const els = {
    status: $("status"), facts: $("facts"), field: $("field"), pool: $("pool"), parties: [$("party-0"), $("party-1")],
    hint: $("hint"), hand: $("hand"),
    skip: $("skip"), trade: $("trade"), undo: $("undo"), play: $("play"),
    dodge: $("dodge"), counter: $("counter"), take: $("take"), cancel: $("cancel"), again: $("again"),
    seats: $("seats"), results: $("results"), teams: $("teams"), teamsHint: $("teams-hint"), newGame: $("new"), speed: $("speed"),
  };

  const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const pickFrom = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

  /* ------------------------------------------------------------ saving */

  /** A saved game is only used if it still looks like one; anything else starts fresh. */
  function validState(s) {
    if (!s || typeof s !== "object" || !Array.isArray(s.players) || s.players.length !== 2) return false;
    if (!["draft", "play", "over"].includes(s.phase) || !Array.isArray(s.deck) || !Array.isArray(s.discard) || !Array.isArray(s.pool)) return false;
    const cards = [s.deck, s.discard].concat(s.players.map((p) => p.hand));
    if (!cards.every((list) => Array.isArray(list) && list.every((c) => c && E.CARD_BY_KEY[c.key]))) return false;
    if (!s.players.every((p) => Array.isArray(p.chars) && p.chars.every((c) => c && E.CHAR_BY_KEY[c.key] && c.hp >= 0 && c.hp <= c.maxHP))) return false;
    return s.phase === "draft" || E.cardCount(s) === 100;
  }

  function load() {
    const saved = Playset.store.read(KEY, {});
    const seatIds = ["manual", "low", "medium", "high"];
    const seats = Array.isArray(saved.seats) ? [0, 1].map((p) => pickFrom(saved.seats[p], seatIds, DEFAULTS.seats[p])) : DEFAULTS.seats.slice();
    const setup = { teams: pickFrom((saved.setup || {}).teams, TEAMS.map((t) => t.id), DEFAULTS.setup.teams) };
    const speed = (saved.options || {}).speed;
    const options = { speed: SPEEDS[speed] ? speed : 0 };
    return { seats, setup, options, state: validState(saved.state) ? saved.state : null };
  }

  const game = Object.assign(load(), {
    undo: [],         // states earlier this turn, for Undo
    selected: null,   // the card picked to play (its id)
    trading: null,    // the cards picked to trade away, while trading
    note: null,       // one message for the hint line, until the next tap: { text, error }
    busy: false,      // the AI is playing
    token: 0,         // bumped to cancel the AI's turn
  });

  function save() {
    Playset.store.write(KEY, { v: 1, seats: game.seats, setup: game.setup, options: game.options, state: game.state });
  }

  /* ------------------------------------------------------------ who plays */

  const isHuman = (p) => game.seats[p] === "manual";
  const humans = () => [0, 1].filter(isHuman).length;
  const over = () => game.state.phase === "over";
  const decider = () => E.whoseDecision(game.state);
  const humanDecides = () => !over() && decider() != null && isHuman(decider());
  /** "You" when one person plays against the AI; P1 or P2 otherwise. */
  const who = (p) => (humans() === 1 && isHuman(p) ? "You" : NAMES[p]);
  /** Whose hand is on show: the person deciding, or the only person playing, or P1. */
  function handOwner() {
    const d = decider();
    if (d != null && isHuman(d)) return d;
    if (humans() === 1) return isHuman(0) ? 0 : 1;
    return 0;
  }
  /** A reaction the person playing must answer now: the pending attack, or null. */
  function reaction() {
    const s = game.state;
    return s.phase === "play" && s.pending && s.pending.awaiting && isHuman(s.pending.awaiting.p) ? s.pending : null;
  }
  /** Can the person playing take their turn's actions now (not a reaction, not the AI's turn)? */
  const myTurn = () => !game.busy && game.state.phase === "play" && !game.state.pending && isHuman(game.state.current) && game.state.actor != null;

  const cardOf = (id) => game.state.players[game.state.current].hand.find((c) => c.id === id);
  const defOf = (card) => E.cardDef(card);

  /* ------------------------------------------------------------ drawing */

  /** Redraw a row of buttons, keeping the keyboard's place in it. */
  function redraw(el, html) {
    const at = [...el.children].indexOf(document.activeElement);
    el.innerHTML = html;
    const next = at >= 0 && el.children[Math.min(at, el.children.length - 1)];
    if (next) next.focus({ preventScroll: true });
  }

  /** The champion card, for a party row or the draft pool. */
  function champHTML(ch, opts) {
    const base = E.CHAR_BY_KEY[ch.key];
    const ab = E.ABILITIES[ch.key];
    const str = E.effStat(ch, "str");
    const pct = ch.maxHP ? Math.round((ch.hp / ch.maxHP) * 100) : 100;
    const low = pct <= 35 ? " is-low" : "";
    if (opts.pool) {
      return `<span class="champ__top"><span class="champ__icon">${svg(ICONS[ch.key])}</span><b>${base.name}</b></span>`
        + `<span class="champ__title">${base.title}</span>`
        + `<span class="champ__stats"><span>HP <b>${E.startingHP(ch.key, 2)}</b></span><span>STR <b>${base.str}</b></span><span>MAG <b>${base.mag}</b></span></span>`
        + `<span class="champ__ability"><b>${ab.name}.</b> ${ab.text(2)}</span>`;
    }
    return `<span class="champ__top"><span class="champ__icon">${svg(ICONS[ch.key])}</span><b>${base.name}</b></span>`
      + `<span class="champ__bar${low}"><span style="width: ${pct}%"></span></span>`
      + `<span class="champ__hp">${ch.isKO ? "KO" : ch.hp + " / " + ch.maxHP}</span>`
      + `<span class="champ__stats"><span>STR <b${str !== ch.str ? ' class="is-up"' : ""}>${str}</b></span><span>MAG <b>${ch.mag}</b></span></span>`
      + `<span class="champ__ability">${ab.name}</span>`;
  }

  function champLabel(ch, p) {
    const ab = E.ABILITIES[ch.key];
    return `${ch.name}, ${NAMES[p]}, ` + (ch.isKO ? "knocked out" : `${ch.hp} of ${ch.maxHP} HP, STR ${E.effStat(ch, "str")}, MAG ${ch.mag}`) + `. ${ab.name}: ${ab.text(2)}`;
  }

  /** The targets the picked card can go to, as "p-c" keys. */
  function targetKeys() {
    if (!myTurn() || game.selected == null) return new Set();
    const card = cardOf(game.selected);
    if (!card) return new Set();
    const tg = E.targetsFor(game.state, card);
    if (!["enemyChar", "allyChar", "koAlly"].includes(tg.kind)) return new Set();
    return new Set(tg.options.map((o) => o.p + "-" + o.c));
  }

  function drawParties() {
    const s = game.state;
    const targets = targetKeys();
    const acting = s.phase === "play" ? s.current + "-" + s.actor : null;
    const attacked = s.pending && s.pending.awaiting ? s.pending.awaiting.p + "-" + s.pending.awaiting.c : null;
    [0, 1].forEach((p) => {
      const row = els.parties[p];
      const chars = s.players[p].chars;
      const slots = [0, 1, 2].map((c) => chars[c]);
      // Keep the buttons, so floating numbers survive a redraw.
      if (row.children.length !== 3) row.innerHTML = slots.map((_, c) => `<button type="button" class="ps-plain champ" data-p="${p}" data-c="${c}"></button>`).join("");
      slots.forEach((ch, c) => {
        const el = row.children[c];
        if (!ch) {
          el.className = "ps-plain champ is-empty";
          el.innerHTML = "";
          el.setAttribute("aria-label", `${NAMES[p]}: an empty place`);
          return;
        }
        const k = p + "-" + c;
        let cls = "ps-plain champ";
        if (ch.isKO) cls += " is-ko";
        if (k === acting && !over()) cls += " is-acting";
        if (targets.has(k)) cls += " is-target";
        if (k === attacked) cls += " is-attacked";
        if (E.isGuarding(ch) && s.phase === "play") cls += " is-guard";
        el.className = cls;
        el.style.setProperty("--champ", `var(--ps-piece-${CHAMP_COLOR[ch.key]})`);
        const html = champHTML(ch, {});
        if (el.dataset.html !== html) {
          const floats = [...el.querySelectorAll(".float")];
          el.innerHTML = html;
          floats.forEach((f) => el.append(f));
          el.dataset.html = html;
        }
        el.setAttribute("aria-label", champLabel(ch, p));
      });
    });
  }

  function drawPool() {
    const s = game.state;
    els.pool.hidden = s.phase !== "draft";
    if (s.phase !== "draft") return;
    const canPick = humanDecides() && !game.busy;
    const html = s.pool.map((key) => {
      const ch = E.CHAR_BY_KEY[key];
      return `<button type="button" class="ps-plain champ champ--pool${canPick ? " is-target" : ""}" data-key="${key}" style="--champ: var(--ps-piece-${CHAMP_COLOR[key]})" aria-label="Draft ${ch.name} ${ch.title}: ${E.startingHP(key, 2)} HP, STR ${ch.str}, MAG ${ch.mag}. ${E.ABILITIES[key].name}: ${E.ABILITIES[key].text(2)}">${champHTML({ key }, { pool: true })}</button>`;
    }).join("");
    if (els.pool.dataset.html !== html) {
      redraw(els.pool, html);
      els.pool.dataset.html = html;
    }
  }

  function drawHand() {
    const s = game.state;
    if (s.phase !== "play") {
      els.hand.hidden = true;
      return;
    }
    els.hand.hidden = false;
    const owner = handOwner();
    const hand = s.players[owner].hand;
    const mine = myTurn() && owner === s.current;
    const actor = s.current === owner ? E.currentActor(s) : null;
    const react = reaction();
    els.hand.setAttribute("aria-label", `${humans() === 1 ? "Your" : NAMES[owner] + "'s"} hand`);
    redraw(els.hand, hand.map((card, i) => {
      const def = defOf(card);
      const info = E.TYPE_INFO[def.type];
      let cls = "ps-plain card g-" + info.group;
      let usable;
      if (game.trading) usable = true;
      else if (react) usable = info.group === "reaction";
      else usable = mine && E.isPlayable(s, card);
      if (!usable) cls += " is-dim";
      if (game.selected === card.id) cls += " is-selected";
      if (game.trading && game.trading.includes(card.id)) cls += " is-picked";
      const num = info.stat && actor ? E.cardPower(def, actor) : def.mult > 1 && !info.stat ? def.mult : "";
      return `<button type="button" class="${cls}" data-id="${card.id}" style="--card: var(--ps-piece-${GROUP_COLOR[info.group]})" aria-label="${i + 1}: ${def.name}. ${E.describe(def)}${num !== "" && info.stat ? ` ${num} with ${actor.name}.` : ""}">`
        + `<span class="card__icon">${svg(GROUP_ICON[info.group])}</span><span class="card__name">${def.name}</span>${num !== "" ? `<span class="card__num">${num}</span>` : ""}</button>`;
    }).join("") || '<p class="hand__empty">No cards in hand.</p>');
  }

  function drawStatus() {
    const s = game.state;
    const dot = (p) => `<span class="ps-dot ps-dot--${SIDE_COLOR[p]}"></span>`;
    let html;
    if (s.phase === "over") {
      html = s.winner == null ? "It's a draw" : dot(s.winner) + (who(s.winner) === "You" ? "You win!" : NAMES[s.winner] + " wins!");
    } else if (s.phase === "draft") {
      const p = decider();
      html = dot(p) + (isHuman(p) ? (who(p) === "You" ? "Draft your champions" : NAMES[p] + " to draft") : NAMES[p] + " is drafting");
    } else if (reaction()) {
      const p = s.pending.awaiting.p;
      html = dot(p) + (who(p) === "You" ? "You're under attack" : NAMES[p] + " is under attack");
    } else if (!isHuman(s.current)) html = dot(s.current) + NAMES[s.current] + " is playing";
    else html = dot(s.current) + (who(s.current) === "You" ? "Your turn" : NAMES[s.current] + " to move");
    els.status.classList.toggle("is-over", s.phase === "over");
    if (els.status.innerHTML !== html) els.status.innerHTML = html;

    const fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    let facts;
    if (s.phase === "draft") facts = fact("Pick", Math.min(s.picksMade + 1, 6) + " / 6");
    else {
      const other = 1 - handOwner();
      facts = fact("Turn", Math.max(1, s.turn)) + fact("Deck", s.deck.length) + fact(`${NAMES[other]}'s hand`, s.players[other].hand.length);
    }
    if (els.facts.innerHTML !== facts) els.facts.innerHTML = facts;
  }

  /** What to do next, or what just happened. */
  function hintText() {
    const s = game.state;
    if (s.phase === "over") return { text: verdict() };
    const react = reaction();
    if (react) {
      const target = s.players[react.awaiting.p].chars[react.awaiting.c];
      const attacker = s.players[react.attacker.p].chars[react.attacker.c];
      return { text: `${attacker.name}'s ${react.card} will hit ${target.name} for ${E.hitDamage(s, react.awaiting)}. Dodge, Counter, or take the hit?` };
    }
    if (game.note) return game.note;
    if (s.phase === "draft") {
      const p = decider();
      const left = 3 - s.players[p].chars.length;
      if (!isHuman(p)) return { text: `${NAMES[p]} is picking a champion.` };
      return { text: `Tap a champion to add them to your party: ${left} to pick. P2 picks last and moves first.` };
    }
    if (!isHuman(s.current)) return { text: `${NAMES[s.current]} is choosing its moves.` };
    if (game.trading) return { text: `Pick 2 cards to give up for 1 from the deck (${game.trading.length} of 2).` };
    const actor = E.currentActor(s);
    if (!actor) return { text: "" };
    if (game.selected != null) {
      const card = cardOf(game.selected);
      if (card) {
        const def = defOf(card);
        const tg = E.targetsFor(s, card);
        const power = E.TYPE_INFO[def.type].stat ? ` (${E.cardPower(def, actor)} for ${actor.name})` : "";
        const where = { enemyChar: " Tap an enemy to attack.", allyChar: " Tap an ally to heal.", koAlly: " Tap a fallen ally to revive." }[tg.kind] || "";
        return { text: `${def.name}: ${E.describe(def)}${power}${where}` };
      }
    }
    const any = s.players[s.current].hand.some((c) => E.isPlayable(s, c));
    return { text: any ? `${actor.name} acts: pick a card to play, or skip.` : `${actor.name} has nothing to play. Trade 2 cards for 1, or skip.` };
  }

  /** The game-over line: who won, and the champion who did the most. */
  function verdict() {
    const s = game.state;
    let best = null;
    s.players.forEach((pl, p) => pl.chars.forEach((ch, c) => {
      const st = s.stats[p + "-" + c] || { dmg: 0, heal: 0, ko: 0 };
      const score = st.dmg + st.heal * 0.8 + st.ko * 6;
      if (!best || score > best.score) best = { score, ch, st };
    }));
    const head = s.winner == null ? "Everyone fell." : `${who(s.winner) === "You" ? "You win" : NAMES[s.winner] + " wins"} on turn ${s.turn}.`;
    return best ? `${head} Champion of the battle: ${best.ch.name}, with ${best.st.dmg} damage, ${best.st.heal} healing and ${plural(best.st.ko, "knockout")}.` : head;
  }

  function drawHint() {
    const { text, error } = hintText();
    els.hint.textContent = text;
    els.hint.classList.toggle("is-error", !!error);
  }

  function drawActions() {
    const s = game.state;
    const react = reaction();
    const turn = myTurn();
    const show = (el, on) => { el.hidden = !on; };
    const card = game.selected != null ? cardOf(game.selected) : null;
    const noTarget = card && ["none", "donors", "opponent"].includes(E.targetsFor(s, card).kind);
    show(els.again, s.phase === "over");
    show(els.dodge, !!react);
    show(els.counter, !!react);
    show(els.take, !!react);
    if (react) {
      const hand = s.players[react.awaiting.p].hand;
      els.dodge.disabled = !hand.some((c) => c.key === "dodge");
      els.counter.disabled = !hand.some((c) => c.key === "counter");
    }
    const playing = s.phase === "play" && !react && isHuman(s.current);
    show(els.cancel, playing && !!game.trading);
    show(els.skip, playing && !game.trading);
    show(els.trade, playing);
    show(els.undo, playing && !game.trading);
    show(els.play, playing && !game.trading && !!noTarget);
    const actor = E.currentActor(s);
    els.skip.textContent = actor ? "Skip " + actor.name : "Skip";
    els.skip.disabled = !turn;
    els.trade.disabled = !turn || !E.canTrade(s) || (game.trading && game.trading.length !== 2);
    els.trade.textContent = game.trading ? "Trade 2 for 1" : "Trade";
    els.trade.classList.toggle("ps-btn--primary", !!game.trading);
    els.undo.disabled = !turn || !game.undo.length;
    if (card && noTarget) els.play.textContent = "Play " + defOf(card).name;
  }

  function drawResults() {
    const s = game.state;
    els.results.hidden = s.phase !== "over";
    if (s.phase !== "over") return;
    const rows = [];
    s.players.forEach((pl, p) => pl.chars.forEach((ch, c) => {
      const st = s.stats[p + "-" + c] || { dmg: 0, heal: 0, ko: 0 };
      rows.push(`<tr><td><span class="ps-dot ps-dot--${SIDE_COLOR[p]}"></span> ${ch.name}</td><td class="ps-num">${st.dmg}</td><td class="ps-num">${st.heal}</td><td class="ps-num">${st.ko}</td></tr>`);
    }));
    els.results.innerHTML = `<thead><tr><th></th><th class="ps-num">Damage</th><th class="ps-num">Healing</th><th class="ps-num">Knockouts</th></tr></thead><tbody>${rows.join("")}</tbody>`;
  }

  function render() {
    drawStatus();
    drawPool();
    drawParties();
    drawHand();
    drawHint();
    drawActions();
    drawResults();
    const d = decider();
    seats.thinking(game.busy && d != null && !isHuman(d) ? d : -1);
  }

  /* ------------------------------------------------------------ effects */

  /** Numbers that rise off a champion: damage, healing, a dodge. */
  function effects(events) {
    if (Playset.calm() || !SPEEDS[game.options.speed].gap) return;
    const at = (p, c) => els.parties[p] && els.parties[p].children[c];
    const say = (p, c, text, kind) => {
      const el = at(p, c);
      if (!el) return;
      const f = document.createElement("span");
      f.className = "float is-" + kind;
      f.textContent = text;
      f.setAttribute("aria-hidden", "true");
      el.append(f);
      setTimeout(() => f.remove(), 1100);
    };
    for (const e of events) {
      if (e.type === "damage") say(e.p, e.c, "−" + e.amount, "hurt");
      else if (e.type === "heal") say(e.p, e.c, "+" + e.amount, "heal");
      else if (e.type === "revive") say(e.p, e.c, "+" + e.amount, "heal");
      else if (e.type === "dodge") say(e.p, e.c, "Dodge", "info");
      else if (e.type === "counter") say(e.p, e.c, "Counter", "info");
      else if (e.type === "ko") {
        const el = at(e.p, e.c);
        if (el) { el.classList.remove("is-hit"); void el.offsetWidth; el.classList.add("is-hit"); }
      }
    }
  }

  /** What a move did, in a line, from the engine's own log. */
  function sayResult(before, after) {
    const last = before.log.length ? before.log[before.log.length - 1] : null;
    let start = after.log.length;
    while (start > 0 && after.log[start - 1] !== undefined && !(last && same(after.log[start - 1], last))) start--;
    const fresh = after.log.slice(start).filter((l) => !["turn", "system", "win", "elim"].includes(l.kind));
    return fresh.slice(-2).map((l) => l.text).join(" ");
  }
  const same = (a, b) => a.text === b.text && a.turn === b.turn && a.kind === b.kind;

  /* ------------------------------------------------------------ playing */

  /** Make a move for whoever decides now, then draw it. Gives back true if it went through. */
  function apply(action) {
    const before = game.state;
    let next;
    try {
      next = E.dispatch(before, action);
    } catch (e) {
      game.note = { text: e.message + ".", error: true };
      render();
      return false;
    }
    game.state = next;
    const said = sayResult(before, next);
    game.note = said ? { text: said } : null;
    save();
    render();
    effects(next.events);
    return true;
  }

  /** A move by a person: kept for Undo while it's still their turn. */
  function act(action) {
    const s = game.state;
    const before = s;
    const own = s.phase === "play" && !s.pending && isHuman(s.current);
    game.selected = null;
    if (!apply(action)) return;
    const now = game.state;
    if (own && now.phase === "play" && now.current === before.current && !now.pending) game.undo.push(before);
    else game.undo = [];
    after();
  }

  /** After any move: start the AI if it decides next. */
  function after() {
    if (over()) return;
    const d = decider();
    if (d != null && !isHuman(d) && !game.busy) aiTurn();
  }

  /** The AI plays its moves (and answers attacks) one at a time, at the chosen speed. */
  async function aiTurn() {
    const token = ++game.token;
    game.busy = true;
    render();
    await pause(SPEEDS[game.options.speed].think);
    while (token === game.token && !over()) {
      const p = decider();
      if (p == null || isHuman(p)) break;
      const s = E.clone(game.state);
      s.players[p].difficulty = AI_LEVEL[game.seats[p]];
      let action;
      try {
        action = AI.chooseAction(s);
      } catch (e) {
        action = null;
      }
      if (!action || !apply(action)) {
        if (!apply(s.pending ? { type: "react", choice: "none" } : { type: "pass" })) break;
      }
      game.undo = [];
      await pause(SPEEDS[game.options.speed].gap);
    }
    if (token !== game.token) return;
    game.busy = false;
    render();
  }

  function stopAI() {
    game.token++;
    game.busy = false;
  }

  function newGame() {
    stopAI();
    let s = E.createGame({ players: NAMES.map((name, p) => ({ name, kind: isHuman(p) ? "human" : "cpu" })) });
    if (game.setup.teams === "random") {
      Playset.random.shuffle(s.pool.slice()).slice(0, 6).forEach((key) => { s = E.dispatch(s, { type: "pick", key }); });
    }
    game.state = s;
    game.undo = [];
    game.selected = null;
    game.trading = null;
    game.note = null;
    save();
    render();
    after();
  }

  /* ------------------------------------------------------------ taps */

  function tapCard(id) {
    const s = game.state;
    if (reaction()) {
      const card = s.players[s.pending.awaiting.p].hand.find((c) => c.id === id);
      if (card && (card.key === "dodge" || card.key === "counter")) act({ type: "react", choice: card.key });
      return;
    }
    if (!myTurn() || handOwner() !== s.current) return;
    const card = cardOf(id);
    if (!card) return;
    game.note = null;
    if (game.trading) {
      const i = game.trading.indexOf(id);
      if (i >= 0) game.trading.splice(i, 1);
      else if (game.trading.length < 2) game.trading.push(id);
      render();
      return;
    }
    if (!E.isPlayable(s, card)) {
      const def = defOf(card);
      game.note = { error: true, text: def.type === "dodge" || def.type === "counter" ? `${def.name} is for when you're attacked.` : `${def.name} has nothing to do right now.` };
      game.selected = null;
      render();
      return;
    }
    if (game.selected === id) {
      // A second tap plays a card that needs no target.
      const kind = E.targetsFor(s, card).kind;
      if (["none", "donors", "opponent"].includes(kind)) return playSelected();
      game.selected = null;
    } else {
      game.selected = id;
      // With only one place to go, a card goes there at once.
      const tg = E.targetsFor(s, card);
      if (["enemyChar", "allyChar", "koAlly"].includes(tg.kind) && tg.options.length === 1 && tg.kind !== "allyChar") {
        return act({ type: "play", cardId: id, target: tg.options[0] });
      }
    }
    render();
  }

  function tapChamp(p, c) {
    const s = game.state;
    if (myTurn() && game.selected != null && targetKeys().has(p + "-" + c)) {
      act({ type: "play", cardId: game.selected, target: { p, c } });
      return;
    }
    const ch = s.players[p] && s.players[p].chars[c];
    if (!ch) return;
    const ab = E.ABILITIES[ch.key];
    game.note = { text: `${ch.name} ${E.CHAR_BY_KEY[ch.key].title}. ${ab.name}: ${ab.text(2)}` };
    render();
  }

  function playSelected() {
    const s = game.state;
    const card = game.selected != null ? cardOf(game.selected) : null;
    if (!myTurn() || !card) return;
    const tg = E.targetsFor(s, card);
    if (["enemyChar", "allyChar", "koAlly"].includes(tg.kind)) return; // the hint already asks for a target
    const action = { type: "play", cardId: card.id };
    if (tg.kind === "donors") action.donors = AI.absorbPlan(s, card);
    if (tg.kind === "opponent") action.target = tg.options[0];
    if (tg.kind === "donors" && !action.donors.length) {
      game.note = { error: true, text: `${E.currentActor(s).name} can't take on any more damage.` };
      render();
      return;
    }
    act(action);
  }

  function skip() {
    if (!myTurn()) return;
    game.trading = null;
    act({ type: "pass" });
  }

  function trade() {
    if (!myTurn() || !E.canTrade(game.state)) return;
    if (!game.trading) {
      game.trading = [];
      game.selected = null;
      game.note = null;
      render();
      return;
    }
    if (game.trading.length !== 2) return;
    const ids = game.trading;
    game.trading = null;
    act({ type: "trade", cardIds: ids });
  }

  function undo() {
    if (!myTurn() || !game.undo.length) return;
    game.state = game.undo.pop();
    game.selected = null;
    game.trading = null;
    game.note = null;
    save();
    render();
  }

  function react(choice) {
    const r = reaction();
    if (!r) return;
    const hand = game.state.players[r.awaiting.p].hand;
    if (choice !== "none" && !hand.some((c) => c.key === choice)) return;
    act({ type: "react", choice });
  }

  /* ------------------------------------------------------------ controls */

  els.field.addEventListener("click", (e) => {
    const pick = e.target.closest(".champ--pool");
    if (pick) {
      if (humanDecides() && !game.busy && game.state.phase === "draft") act({ type: "pick", key: pick.dataset.key });
      return;
    }
    const el = e.target.closest(".champ");
    if (el && el.dataset.p != null) tapChamp(+el.dataset.p, +el.dataset.c);
  });
  els.hand.addEventListener("click", (e) => {
    const el = e.target.closest(".card");
    if (el) tapCard(+el.dataset.id);
  });
  els.skip.addEventListener("click", skip);
  els.trade.addEventListener("click", trade);
  els.undo.addEventListener("click", undo);
  els.play.addEventListener("click", playSelected);
  els.cancel.addEventListener("click", () => { game.trading = null; render(); });
  els.dodge.addEventListener("click", () => react("dodge"));
  els.counter.addEventListener("click", () => react("counter"));
  els.take.addEventListener("click", () => react("none"));
  els.again.addEventListener("click", newGame);

  const seats = Playset.seats(els.seats, {
    sides: NAMES.map((name) => ({ name })),
    value: game.seats,
    onPick(p, id) {
      if (game.seats[p] === id) return;
      game.seats[p] = id;
      // A person taking over the side that's deciding stops the AI where it is.
      if (decider() === p) {
        stopAI();
        game.undo = [];
        game.selected = null;
        game.trading = null;
        game.note = null;
      }
      save();
      render();
      after();
    },
  });

  // New game: how the champions are chosen applies from the next game.
  const teamsHint = () => {
    els.teamsHint.textContent = game.setup.teams === "draft" ? "Take turns picking three champions each." : "Each side gets three champions at random.";
  };
  Playset.choice(els.teams, {
    label: "Champions",
    options: TEAMS,
    value: game.setup.teams,
    onPick(id) { game.setup.teams = id; teamsHint(); save(); },
  });
  teamsHint();
  Playset.confirm(els.newGame, {
    again: "Tap again to give up this battle",
    when: () => !over() && game.state.phase === "play" && game.state.turn > 2,
    onConfirm: newGame,
  });
  Playset.choice(els.speed, {
    label: "Speed",
    options: Playset.SPEEDS.map((name, id) => ({ id, name })),
    value: game.options.speed,
    onPick(id) { game.options.speed = id; save(); },
  });

  // Keys: 1-9 pick a card, Enter play, S skip, T trade, D / C / N answer an attack, Z undo, Esc cancel.
  document.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, select, textarea, dialog")) return;
    if (e.altKey) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey) return;
    if (/^[1-9]$/.test(k)) {
      const el = els.hand.children[+k - 1];
      if (el && el.dataset.id) {
        e.preventDefault();
        el.focus({ preventScroll: true });
        tapCard(+el.dataset.id);
      }
      return;
    }
    // Enter on any button but a picked card presses that button.
    if (k === "enter" && e.target.closest && e.target.closest("button, a, summary") && !e.target.closest(".is-selected, .is-picked")) return;
    const keys = {
      enter: () => { if (game.trading) trade(); else playSelected(); },
      s: skip, t: trade, z: undo,
      d: () => react("dodge"), c: () => react("counter"), n: () => react("none"),
      escape: () => { if (game.selected != null || game.trading) { game.selected = null; game.trading = null; render(); } },
    };
    if (!keys[k]) return;
    e.preventDefault();
    keys[k]();
  });

  /* ------------------------------------------------------------ start */

  // For the tests and the thumbnails.
  window.RPGApp = { game, render, newGame, act, save };

  if (game.state) {
    render();
    after();
  } else newGame();
})();
