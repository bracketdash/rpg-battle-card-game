/* RPG Battle Card Game: the page. The rules are in game.js, the cards in cards.js, the computer
   player in ai.js and the drawings in art.js. */
(function () {
  "use strict";
  const { CARDS, HEROES, POOL, CHARMS, describe, portrait, ICONS, REST } = RBC;
  const $ = (id) => document.getElementById(id);
  const KEY = "rpg-battle-2";
  const NAMES = { low: "Low", mid: "Mid", sharp: "Sharp", high: "High" };
  const random = Math.random;
  const beats = (n) => n + (n === 1 ? " beat" : " beats");
  const rate = () => window.AnimationSpeed?.rate() ?? 1;

  /* ---------- what's going on ----------
     app.seats is who plays each side of a Duel, and app.mine who plays your hero in the Gauntlet.
     app.screen: setup, picking (a draft, or a Gauntlet's cards) or duel.
     app.duel: { a, b, first, moves }, enough to play it all again; `steps` below is made from it. */
  const fresh = () => ({ mode: "gauntlet", level: "normal", seats: ["manual", "mid"], mine: "manual", heroes: ["vex", "any"], screen: "setup", draft: null, run: null, duel: null, wins: {} });
  const app = Object.assign(fresh(), Playset.store.read(KEY, {}));
  let steps = []; // [{ state, log }], one for each move, the first for the start
  let selected = null; // the card picked but not played yet
  let target = 0; // whose hero is being chosen, on the setup screen
  let advice = null; // the move a Hint found
  let timer = null; // the computer's next move
  const save = () => Playset.store.write(KEY, app);

  const now = () => steps[steps.length - 1].state;
  const inRun = () => !!app.run && app.mode === "gauntlet";
  const isAi = (who) => (inRun() ? who === 1 || app.mine !== "manual" : app.seats[who] !== "manual");
  const levelOf = (who) => (inRun() ? (who === 1 ? app.run.line[app.run.at].level : app.mine) : app.seats[who]);
  /** The side whose hand is on the table: the player to act, or the person when the computer acts. */
  const viewer = () => {
    const s = now();
    if (inRun()) return 0;
    if (!isAi(s.turn)) return s.turn;
    return isAi(1 - s.turn) ? s.turn : 1 - s.turn;
  };
  const nameOf = (who) => HEROES[now().players[who].hero].name;

  function replay() {
    const { a, b, first, moves } = app.duel;
    steps = [{ state: RBC.newDuel(a, b, first), log: [] }];
    for (const move of moves) {
      const log = [];
      steps.push({ state: RBC.play(now(), move, log), log });
    }
  }

  /* ---------- cards ---------- */

  function kindOf(c) {
    if (c.guard || c.dodge || c.parry) return "guard";
    if (c.hit) return "hit";
    if (c.heal) return "heal";
    return "trick";
  }
  const WHEN_SHORT = { resting: "if resting", slow: "if slow", stance: "if guarding", guarded: "if you guard", behind: "if behind", hurt: "if half down", burning: "if burning", last: "if last card" };
  function effects(c) {
    const out = [];
    const add = (icon, text) => out.push(`<span class="fx fx--${icon}">${ICONS[icon]}${text}</span>`);
    if (c.hit) add("hit", c.hits ? `${c.hit}×${c.hits}` : c.hit);
    if (c.guard) add("guard", c.guard[0]);
    if (c.dodge) add("dodge", "");
    if (c.parry) add("parry", c.parry[0]);
    if (c.push) add("push", c.push);
    if (c.stop) add("stop", "");
    if (c.burn) add("burn", c.burn);
    if (c.heal) add("heal", c.heal);
    if (c.charge) add("charge", "+" + c.charge);
    if (c.haste) add("haste", c.haste);
    if (c.recover) add("recover", c.recover);
    if (c.cost) add("cost", "−" + c.cost);
    return out.join("");
  }
  /** What a card says under its icons, when icons can't. */
  function small(c) {
    if (c.bonus) return `+${c.bonus.hit} ${WHEN_SHORT[c.bonus.when]}`;
    if (c.guard) return "for " + beats(c.guard[1]);
    if (c.dodge) return "for " + beats(c.dodge);
    if (c.parry) return "for " + beats(c.parry[1]);
    return "";
  }
  function cardHtml(id, { time, attrs = "", classes = "", mark = "", label = "" } = {}) {
    if (CHARMS[id])
      return `<button type="button" class="card card--charm ${classes}" data-id="${id}" ${attrs} aria-label="${CHARMS[id].name}, a charm. ${CHARMS[id].says} ${label}"><span class="card__name">${CHARMS[id].name}</span><span class="card__fx">${ICONS.charm}</span><span class="card__small">Charm</span></button>`;
    if (id === REST)
      return `<button type="button" class="card card--rest ${classes}" data-id="rest" ${attrs} aria-label="Catch your breath, ${beats(time)}. Pick up all your spent cards. ${label}"><span class="card__time">${time}</span><span class="card__name">Catch your breath</span><span class="card__fx">${ICONS.recover}</span><span class="card__small">${mark}</span></button>`;
    const c = CARDS[id];
    const t = time ?? c.time;
    return `<button type="button" class="card card--${kindOf(c)} ${classes}" data-id="${id}" ${attrs} aria-label="${c.name}, ${beats(t)}. ${describe(id)} ${label}"><span class="card__time${t < c.time ? " is-quick" : ""}">${t}</span><span class="card__name">${c.name}</span><span class="card__fx">${effects(c)}</span><span class="card__small">${small(c)}</span>${mark}</button>`;
  }

  /* ---------- choosing heroes ---------- */

  const modeCtl = Playset.choice($("mode"), {
    label: "How to play", value: app.mode,
    options: [{ id: "gauntlet", name: "Gauntlet" }, { id: "duel", name: "Duel" }],
    onPick: (id) => { app.mode = id; target = 0; save(); renderSetup(); },
  });
  const levelCtl = Playset.choice($("levels"), {
    label: "How hard the Gauntlet is", value: app.level,
    options: [{ id: "normal", name: "Normal" }, { id: "hard", name: "Hard" }],
    onPick: (id) => { app.level = id; save(); renderSetup(); },
  });
  const targetCtl = Playset.choice($("target"), {
    label: "Whose hero", value: "0",
    options: [{ id: "0", name: "P1’s hero" }, { id: "1", name: "P2’s hero" }],
    onPick: (id) => { target = +id; renderSetup(); },
  });
  const open = (id) => !HEROES[id].boss || Object.keys(app.wins).length > 0;

  function renderSetup() {
    startCtl.reset();
    const duel = app.mode === "duel";
    $("mode-hint").textContent = duel
      ? "Two heroes, then draft four cards each. Against a friend or the AI."
      : "One hero, six rivals, three hearts. Every win makes you stronger.";
    $("target").hidden = !duel;
    $("levels").hidden = duel;
    targetCtl.set?.(String(target));
    const ids = [...Object.keys(HEROES), ...(duel ? ["any"] : [])];
    if (!duel && app.heroes[0] === "any") app.heroes[0] = "vex";
    $("heroes").innerHTML = ids.map((id) => {
      if (id === "any")
        return `<button type="button" class="hero" data-hero="any" aria-pressed="${app.heroes[target] === "any"}"><span class="face face--any" aria-hidden="true">?</span><b>Random</b>${tag("any")}</button>`;
      const h = HEROES[id];
      const won = app.wins[id];
      return `<button type="button" class="hero" data-hero="${id}" style="--hero: var(--ps-piece-${h.color})" aria-pressed="${app.heroes[target] === id}"${open(id) ? "" : ' disabled aria-label="Locked: win a Gauntlet to play this hero"'}>${portrait(id)}<b>${open(id) ? h.name : "???"}</b>${open(id) ? "" : `<span class="hero__lock">${ICONS.lock}</span>`}${won ? `<span class="hero__won${won.hard ? " is-hard" : ""}" title="Won the Gauntlet${won.hard ? " on Hard" : ""}">${ICONS.star}<span class="ps-sr-only">Won the Gauntlet${won.hard ? " on Hard" : ""}</span></span>` : ""}${tag(id)}</button>`;
    }).join("");
    $("sheet").innerHTML = sheet(app.heroes[target]);
    $("start").textContent = duel ? "Draft and duel" : `Enter the Gauntlet as ${HEROES[app.heroes[0]].name}`;
    placeWho();
    $("resume").hidden = !(app.draft || app.duel || app.run);
  }
  const tag = (id) => (app.mode !== "duel" ? "" : [0, 1].filter((p) => app.heroes[p] === id).map((p) => `<span class="hero__tag hero__tag--${p}">P${p + 1}</span>`).join(""));
  function sheet(id) {
    if (id === "any") return `<h2>Random hero</h2><p>You’ll find out when the draft begins.</p>`;
    const h = HEROES[id];
    return `<h2>${h.name} <small>${h.title}</small></h2><p><b>${h.trait}.</b> ${h.says}</p><p class="sheet__hp">${ICONS.heart} ${h.hp} health</p>${cardList(h.cards)}`;
  }
  const cardList = (ids) => `<ul class="list">${ids.map((id) => CHARMS[id] ? `<li><span class="card__time card__time--charm">${ICONS.charm}</span><span><b>${CHARMS[id].name}.</b> ${CHARMS[id].says}</span></li>` : `<li class="card--${kindOf(CARDS[id])}"><span class="card__time" title="${beats(CARDS[id].time)}">${CARDS[id].time}<span class="ps-sr-only"> ${CARDS[id].time === 1 ? "beat" : "beats"}</span></span><span><b>${CARDS[id].name}.</b> ${describe(id)}</span></li>`).join("")}</ul>`;

  $("heroes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-hero]");
    if (!b) return;
    const id = b.dataset.hero;
    // Two different heroes: taking the other side's hero swaps them.
    if (app.mode === "duel" && id !== "any" && app.heroes[1 - target] === id) app.heroes[1 - target] = app.heroes[target] === id ? "any" : app.heroes[target];
    app.heroes[target] = id;
    save();
    renderSetup();
    $("heroes").querySelector(`[data-hero="${id}"]`).focus({ preventScroll: true });
  });
  // Starting afresh gives up the game that was left, so ask first if a Gauntlet was under way.
  const startCtl = Playset.confirm($("start"), {
    again: "Give up the run you left?",
    when: () => !!app.run && app.run.at > 0 && app.run.at < app.run.line.length && app.run.hearts > 0,
    onConfirm: start,
  });
  function start() {
    stop();
    selected = null;
    app.duel = app.draft = app.run = null;
    if (app.mode === "gauntlet") {
      app.run = RBC.newRun(app.heroes[0], random, app.level);
      app.run.need = RBC.STARTERS.take;
      app.fighters = null;
    } else {
      const out = app.heroes.slice();
      for (const p of [0, 1]) {
        if (out[p] !== "any") continue;
        const left = Object.keys(HEROES).filter((id) => open(id) && id !== out[1 - p]);
        out[p] = left[Math.floor(random() * left.length)];
      }
      app.fighters = out;
      app.draft = RBC.newDraft(random, Math.floor(random() * 2));
    }
    show("picking");
  }
  $("resume").addEventListener("click", () => {
    app.mode = app.run ? "gauntlet" : "duel";
    modeCtl.set?.(app.mode);
    show(app.duel ? "duel" : "picking");
  });

  /* ---------- picking cards: the draft, and between a Gauntlet's duels ---------- */

  function renderPicking() {
    const run = inRun() ? app.run : null;
    const d = app.draft;
    const held = $("offer").contains(document.activeElement) ? document.activeElement.dataset.id : null;
    $("ladder").hidden = !run;
    if (run) {
      $("ladder").innerHTML = ladder(run);
      const lost = run.hearts === 0;
      const won = run.at === run.line.length;
      const need = run.need || 0;
      const foe = run.line[run.at];
      const ai = isAi(0);
      $("pick-status").innerHTML = ai && need && !won && !lost ? `${HEROES[run.hero].name} is choosing…` : won ? (run.helped ? "The Gauntlet is won!" : "You won the Gauntlet!") : lost ? "Your run ends here" : need ? (run.cards.length ? "Choose your reward" : `Choose ${need} cards to begin`) : `Rival ${run.at + 1} of ${run.line.length}: ${HEROES[foe.hero].name}`;
      $("pick-lead").textContent = won
        ? `${HEROES[run.hero].name} beat all six rivals${run.mode === "hard" ? " on Hard" : ""}${run.hearts === RBC.HEARTS ? " without losing a heart" : ""}.${run.helped ? " The AI helped, so there’s no star for this one." : run.mode === "hard" ? "" : run.hero === "orrin" ? " Next, try Hard." : " Next, try Hard, or Orrin."}`
        : lost ? `${HEROES[run.hero].name} beat ${run.at} of six rivals. A new run brings new cards and new rivals.`
        : need ? (run.cards.length ? "It stays with you for the rest of the run." : `${HEROES[run.hero].name} has four cards already. These join them for the whole run.`)
        : `${HEROES[foe.hero].name} has ${foe.hp} health and thinks at ${NAMES[foe.level]}. ${HEROES[foe.hero].says}`;
      $("offer").innerHTML = need && !won && !lost ? run.offer.map((id) => cardHtml(id, { attrs: ai ? `aria-disabled="true"` : `aria-pressed="${selected === id}"` })).join("") : "";
      $("take").hidden = !need || won || lost || ai;
      $("fight").hidden = !!need && !won && !lost;
      $("fight").textContent = won || lost ? "New game" : `Fight ${HEROES[foe.hero].name}`;
      const me = `<h2>${HEROES[run.hero].name}’s cards</h2>${cardList([...HEROES[run.hero].cards, ...run.cards, ...run.charms])}`;
      $("decks").innerHTML = (won || lost ? "" : `<h2>Next: ${HEROES[foe.hero].name}</h2>${cardList([...HEROES[foe.hero].cards, ...foe.cards])}`) + me;
    } else {
      const who = RBC.picker(d);
      const seat = (p) => `${HEROES[app.fighters[p]].name} (P${p + 1})`;
      $("pick-status").innerHTML = who === null ? "Ready to duel" : isAi(who) ? `${seat(who)} is choosing…` : `${seat(who)}: choose a card`;
      $("pick-lead").textContent = `Four cards each, on top of your hero’s own. ${HEROES[app.fighters[d.first]].name} picks first and will act first.`;
      $("offer").innerHTML = d.offer.map((id) => {
        const by = d.picks.findIndex((list) => list.includes(id));
        return cardHtml(id, { attrs: by >= 0 || who === null || isAi(who) ? `aria-disabled="true"` : `aria-pressed="${selected === id}"`, classes: by >= 0 ? "is-taken by-" + by : "", mark: by >= 0 ? `<span class="card__by">P${by + 1}</span>` : "", label: by >= 0 ? `Taken by P${by + 1}.` : "" });
      }).join("");
      $("take").hidden = who === null || isAi(who);
      $("fight").hidden = who !== null;
      $("fight").textContent = "Start the duel";
      $("decks").innerHTML = [0, 1].map((p) => `<h2>${seat(p)}</h2><p class="ps-hint">${HEROES[app.fighters[p]].says}</p>${cardList([...HEROES[app.fighters[p]].cards, ...d.picks[p]])}`).join("");
    }
    if (held) $("offer").querySelector(`[data-id="${held}"]`)?.focus({ preventScroll: true });
    $("take").disabled = !selected;
    $("quit").hidden = !!run && (run.at === run.line.length || run.hearts === 0); // the big button says it then
    placeWho();
    $("pick-hint").hidden = !!run && !run.need;
    $("pick-hint").innerHTML = selected ? about(selected) : $("take").hidden ? "" : "Tap a card to read it. Tap it again to take it.";
  }
  const about = (id) => (CHARMS[id] ? `<b>${CHARMS[id].name}</b> (charm). ${CHARMS[id].says}` : `<b>${CARDS[id].name}</b> (${beats(CARDS[id].time)}). ${describe(id)}`);
  function ladder(run) {
    return run.line.map((r, i) => `<li class="${i < run.at ? "is-beaten" : i === run.at ? "is-next" : ""}" style="--hero: var(--ps-piece-${HEROES[r.hero].color})">${portrait(r.hero)}<span class="ps-sr-only">${HEROES[r.hero].name}${i < run.at ? ", beaten" : i === run.at ? ", next" : ""}</span></li>`).join("") + `<li class="hearts"><span class="ps-sr-only">${run.hearts} ${run.hearts === 1 ? "heart" : "hearts"} left</span>${[0, 1, 2].map((i) => `<span class="${i < run.hearts ? "" : "is-lost"}">${ICONS.heart}</span>`).join("")}</li>`;
  }

  function takeCard() {
    const id = selected;
    if (!id) return;
    if (inRun()) {
      let run = RBC.take(app.run, id);
      run = { ...run, need: run.need - 1, offer: run.offer.filter((x) => x !== id) };
      app.run = run;
    } else app.draft = RBC.pick(app.draft, id);
    selected = null;
    save();
    renderPicking();
    keepFocus($("offer"), $("fight"));
    autoPick();
  }
  function autoPick() {
    clearTimeout(timer);
    if (app.screen !== "picking") return;
    const later = (ms, then) => (timer = setTimeout(then, ms / rate()));
    if (inRun()) {
      const run = app.run;
      if (!isAi(0) || !run.hearts || run.at === run.line.length) return;
      if (!run.need) return later(2200, fight);
      return later(1300, () => {
        run.helped = true;
        selected = RBC.chooseReward(run.offer, random);
        takeCard();
      });
    }
    const d = app.draft;
    const who = RBC.picker(d);
    if (who === null) return isAi(0) && isAi(1) ? later(1800, fight) : undefined;
    if (!isAi(who)) return;
    timer = setTimeout(() => {
      app.draft = RBC.pick(d, RBC.choosePick(d, app.seats[who], random));
      save();
      renderPicking();
      autoPick();
    }, 650 / rate());
  }
  /** After a redraw, the keyboard's place: the first thing that can still be used. */
  function keepFocus(box, or) {
    if (document.activeElement && document.activeElement !== document.body && document.activeElement.isConnected && !document.activeElement.disabled && !document.activeElement.hidden) return;
    const next = box.querySelector('button:not([aria-disabled="true"])') || or;
    if (next && !next.hidden) next.focus({ preventScroll: true });
  }

  $("offer").addEventListener("click", (e) => {
    const b = e.target.closest(".card");
    if (!b) return;
    if (b.getAttribute("aria-disabled")) {
      $("pick-hint").innerHTML = about(b.dataset.id);
      return;
    }
    if (selected === b.dataset.id) return takeCard();
    selected = b.dataset.id;
    renderPicking();
    $("offer").querySelector(`[data-id="${selected}"]`).focus({ preventScroll: true });
  });
  $("take").addEventListener("click", takeCard);
  function fight() {
    if (inRun()) {
      const run = app.run;
      if (run.at === run.line.length || run.hearts === 0) {
        app.run = null;
        return show("setup");
      }
      app.duel = { a: { hero: run.hero, cards: run.cards, charms: run.charms }, b: run.line[run.at], first: RBC.runFirst(run), moves: [] };
    } else app.duel = { a: { hero: app.fighters[0], cards: app.draft.picks[0] }, b: { hero: app.fighters[1], cards: app.draft.picks[1] }, first: app.draft.first, moves: [] };
    selected = null;
    show("duel");
  }
  $("fight").addEventListener("click", fight);
  $("quit").addEventListener("click", () => show("setup")); // "Back to your game" is there if it was a slip

  /* ---------- the duel ----------
     `view` is what's drawn: it runs a little behind the game while a move is animated, and
     settle() brings it up to date at once. Nothing waits for it: a tap always settles it first. */

  const AHEAD = 10; // beats on the timeline
  const UNIT = 100 / (AHEAD + 1);
  let view = null;
  let playing = null; // the animation frame of a move being shown

  const lane = (p, who, t) => ({ hp: p.hp, stance: p.stance, burn: p.burn, charge: p.charge, haste: p.haste, doing: p.doing, ready: p.ready, who, t });
  function settle() {
    if (playing) cancelAnimationFrame(playing.frame);
    playing = null;
    const s = now();
    const old = view ? view.bars : [];
    const bars = old.filter((b) => b.to <= s.t && b.to > s.t - 2);
    s.players.forEach((p, who) => {
      if (p.doing !== null && !s.over) bars.push({ kind: "move", who, move: p.doing, from: p.from, to: p.ready });
      if (p.stance && p.stance.until >= s.t) {
        const was = old.find((b) => b.kind === "stance" && b.who === who && b.to === p.stance.until);
        bars.push({ kind: "stance", who, stance: p.stance, from: was ? was.from : s.t, to: p.stance.until });
      }
    });
    view = { t: s.t, players: s.players.map((p, who) => lane(p, who, s.t)), bars };
    drawBars();
    renderFighters();
  }

  function drawBars() {
    const ghost = ghostBar();
    const top = { move: [4, 68], stance: [34, 98] }; // px from the top of the track: P2's lane, then P1's
    const at = (beat) => (beat * UNIT).toFixed(2) + "%";
    let html = "";
    for (let b = Math.max(0, Math.floor(view.t) - 1); b <= view.t + AHEAD + 1; b++) html += `<i class="tick${b >= RBC.NIGHT ? " is-night" : ""}" style="left:${at(b)}">${b}</i>`;
    for (const b of [...view.bars, ...(ghost ? [ghost] : [])]) {
      const y = top[b.kind][b.who === 1 ? 0 : 1];
      const style = `left:${at(b.from)};width:${at(Math.max(0.15, b.to - b.from))};top:${y}px`;
      if (b.kind === "stance") html += `<span class="bar bar--stance" style="${style}">${ICONS[b.stance.kind]}${b.stance.n || ""}</span>`;
      else {
        const c = CARDS[b.move];
        const icon = c ? (c.hit ? "hit" : c.guard ? "guard" : c.dodge ? "dodge" : c.parry ? "parry" : c.push ? "push" : c.heal ? "heal" : c.burn ? "burn" : c.charge ? "charge" : c.haste ? "haste" : "recover") : "recover";
        html += `<span class="bar bar--move ${c ? "card--" + kindOf(c) : "card--rest"}${b.ghost ? " is-ghost" : ""}" style="${style}">${b.to - b.from >= 3 ? `<b>${c ? c.name : "Breath"}</b>` : ""}<em>${ICONS[icon]}${c && c.hit ? (c.hits ? c.hit + "×" + c.hits : c.hit) : ""}</em></span>`;
      }
    }
    $("tape").innerHTML = html;
    slide();
  }
  const slide = () => ($("tape").style.transform = `translateX(${(-(view.t - 1) * UNIT).toFixed(3)}%)`);
  function ghostBar() {
    const s = now();
    if (playing || s.over || !selected || isAi(s.turn)) return null;
    return { kind: "move", ghost: true, who: s.turn, move: selected, from: s.t, to: s.t + RBC.timeOf(s.players[s.turn], selected) };
  }

  function renderFighters() {
    const s = now();
    for (const who of [0, 1]) {
      const p = s.players[who];
      const v = view.players[who];
      const h = HEROES[p.hero];
      const hp = Math.max(0, v.hp);
      const badges = [];
      const badge = (icon, text, tip) => badges.push(`<span class="badge badge--${icon}" title="${tip}">${ICONS[icon]}${text}<span class="ps-sr-only"> ${tip}</span></span>`);
      if (v.stance && v.stance.until >= view.t) badge(v.stance.kind, v.stance.n || "", `${v.stance.kind[0].toUpperCase() + v.stance.kind.slice(1)} until beat ${v.stance.until}`);
      if (v.burn) badge("burn", v.burn, "Burning");
      if (v.charge) badge("charge", "+" + v.charge, "Charge on the next hit");
      if (v.haste) badge("haste", v.haste, "Next card is quicker");
      const el = $("fighter-" + who);
      el.style.setProperty("--hero", `var(--ps-piece-${h.color})`);
      el.classList.toggle("is-turn", !playing && !s.over && s.turn === who);
      el.classList.toggle("is-down", !playing && s.over && s.winner !== null && s.winner !== who);
      const doing = v.doing === null || (s.over && !playing) ? "" : v.doing === REST ? `Catching a breath until beat ${v.ready}: hits do 2 more` : `${CARDS[v.doing].name} lands on beat ${v.ready}`;
      // The rising numbers have a place of their own, so a redraw doesn't cut them short.
      el.querySelector(".fighter__in").innerHTML = `<span class="fighter__face" title="${h.trait}: ${h.says}">${portrait(p.hero)}</span>
        <div class="fighter__body"><p class="fighter__top"><b>${h.name}</b><span class="fighter__seat">P${who + 1}</span><span class="fighter__badges">${badges.join("")}</span><span class="fighter__hp">${ICONS.heart}<b>${hp}</b><small>/${p.max}</small></span></p>
        <div class="hp" role="img" aria-label="${h.name} has ${hp} of ${p.max} health"><i style="width:${(100 * hp) / p.max}%"></i></div>
        <p class="fighter__doing">${doing || (s.over ? "" : `<span class="fighter__trait">${h.trait}: ${h.says}</span>`)}</p></div>`;
    }
  }

  /** What playing a move leads to, for the hint and the marks on the cards. */
  function forecast(s, move) {
    const who = s.turn;
    const foe = 1 - who;
    const log = [];
    let after = RBC.play(s, move, log);
    const lands = s.t + RBC.timeOf(s.players[who], move);
    const sure = log.some((e) => e.type === "land" && e.who === who && e.move === move);
    // Not sure: say what it would do if the foe finished what they're at and then stood still.
    if (!sure && !after.over && after.turn === foe) after = RBC.idle(after, lands, log);
    const until = lands;
    const dealt = log.filter((e) => e.type === "hit" && e.who === who && !e.parry && e.t <= until).reduce((a, e) => a + e.n, 0);
    const took = log.filter((e) => ((e.type === "hit" && e.who === foe) || (e.type === "cost" && e.who === who)) && e.t <= until).reduce((a, e) => a + e.n, 0);
    const missed = log.some((e) => e.type === "miss" && e.who === who);
    const f = s.players[foe];
    return { lands, sure, dealt, took, missed, wins: log.some((e) => e.type === "over" && e.winner === who), free: Math.max(s.t, f.ready) };
  }

  function renderHand() {
    const s = now();
    const who = viewer();
    const p = s.players[who];
    const mine = !s.over && s.turn === who && !isAi(who);
    const order = [...p.hand].sort((a, b) => CARDS[a].time - CARDS[b].time || (CARDS[a].name < CARDS[b].name ? -1 : 1));
    const held = $("hand").contains(document.activeElement) ? [...$("hand").children].indexOf(document.activeElement) : -1;
    const html = order.map((id) => {
      const f = mine && CARDS[id].hit ? forecast(s, id) : null;
      const good = f && f.sure && (f.dealt > 0 || f.wins);
      return cardHtml(id, {
        time: RBC.timeOf(p, id), classes: (good ? "is-sure" : "") + (advice === id ? " is-advice" : ""),
        attrs: mine ? `aria-pressed="${selected === id}"` : 'aria-disabled="true"',
        mark: good ? `<span class="card__sure">${f.wins ? "Wins" : "−" + f.dealt}</span>` : "", label: good ? (f.wins ? "Wins the duel." : `Sure to do ${f.dealt}.`) : "",
      });
    });
    if (p.spent.length && !s.over) html.push(cardHtml(REST, { time: RBC.timeOf(p, REST), classes: advice === REST ? "is-advice" : "", attrs: mine ? `aria-pressed="${selected === REST}"` : 'aria-disabled="true"', mark: `${p.spent.length} spent` }));
    $("hand").innerHTML = html.join("");
    $("hand").hidden = s.over;
    $("hand").classList.toggle("is-waiting", !mine);
    $("hand").setAttribute("aria-label", `${HEROES[p.hero].name}’s hand`);
    if (held >= 0 && $("hand").children.length) $("hand").children[Math.min(held, $("hand").children.length - 1)].focus({ preventScroll: true });
    // The other side's cards, small, and this side's spent ones.
    for (const side of [0, 1]) {
      const q = s.players[side];
      const chip = (id, spent) => `<button type="button" class="chip card--${kindOf(CARDS[id])}${spent ? " is-spent" : ""}" data-id="${id}" title="${spent ? "Spent" : beats(CARDS[id].time)}"><b>${CARDS[id].time}</b>${CARDS[id].name}${spent ? '<span class="ps-sr-only">, spent</span>' : ""}</button>`;
      $("mini-" + side).hidden = side === who;
      $("mini-" + side).setAttribute("aria-label", `${HEROES[q.hero].name}’s cards`);
      $("mini-" + side).innerHTML = side === who ? "" : [...q.hand].sort((a, b) => CARDS[a].time - CARDS[b].time).map((id) => chip(id)).join("") + [...q.spent].map((id) => chip(id, true)).join("");
    }
  }

  function renderHint(text) {
    const s = now();
    const el = $("hint");
    if (text) return void (el.innerHTML = text);
    const news = steps.length > 1 ? tell(steps[steps.length - 1].log).join(" ") : `${nameOf(0)} against ${nameOf(1)}. ${nameOf(s.turn)} goes first.`;
    if (s.over) return void (el.textContent = `${news} ${summary()}`);
    if (isAi(s.turn)) return void (el.textContent = news);
    if (!selected) {
      const f = s.players[1 - s.turn];
      const gap = f.ready - s.t;
      const foe = nameOf(1 - s.turn);
      return void (el.textContent = news + " " + (steps.length === 1 ? "Tap a card to see where it would land. Tap it again to play it."
        : gap <= 0 ? `${foe} is ready too, and goes right after you.` : `${foe} is busy for ${beats(gap)}.${s.players[s.turn].hand.length ? "" : " Your hand is empty."}`));
    }
    const f = forecast(s, selected);
    const foe = nameOf(1 - s.turn);
    const what = selected === REST ? `<b>Catch your breath</b> (${beats(f.lands - s.t)}). Pick up ${s.players[s.turn].spent.length} ${s.players[s.turn].spent.length === 1 ? "card" : "cards"}. Hits on you do 2 more until then.` : `<b>${CARDS[selected].name}</b>. ${describe(selected)}`;
    const c = CARDS[selected];
    let then;
    if (f.sure && f.wins) then = `<b class="good">This wins the duel.</b>`;
    else if (f.sure && c && c.hit) then = f.missed && !f.dealt ? `<b class="bad">It would miss.</b>` : `<b class="good">Sure to do ${f.dealt}</b>${f.took ? `, and you lose ${f.took}` : ""}: ${foe} can’t answer in time.`;
    else if (f.sure) then = `Lands on beat ${f.lands}, before ${foe} acts again.`;
    else then = `${c && c.hit ? (f.missed && !f.dealt ? "It would miss as things stand. " : `As things stand, it does ${f.dealt}. `) : ""}Lands on beat ${f.lands}. ${foe} acts ${f.free <= s.t ? "right after you" : "on beat " + f.free}, with ${beats(f.lands - f.free)} to answer.`;
    el.innerHTML = `${what} ${then}`;
  }

  function renderDuel() {
    const s = now();
    const ai = !s.over && isAi(s.turn);
    $("status").innerHTML = s.over ? (s.winner === null ? "Both down at once: a draw" : `${nameOf(s.winner)} wins on beat ${s.t}!`)
      : `Beat ${s.t}: ${ai ? `${nameOf(s.turn)} is choosing…` : isAi(1 - s.turn) ? "your turn" : `${nameOf(s.turn)}’s turn (P${s.turn + 1})`}${s.t >= RBC.NIGHT ? ` · Night: hits do ${RBC.nightBonus(s.t)} more` : ""}`;
    renderHand();
    renderHint();
    $("play").hidden = s.over || ai;
    $("play").disabled = !selected;
    $("play").textContent = selected === REST ? "Catch your breath" : selected ? `Play ${CARDS[selected].name}` : "Play";
    $("undo").hidden = $("advice").hidden = inRun();
    $("undo").disabled = undoTo() < 0;
    $("advice").disabled = s.over || ai;
    $("again").hidden = !s.over;
    $("again").textContent = !inRun() ? "Rematch" : s.winner === 0 ? "Onward" : s.winner === null || app.run.hearts > 1 ? "Try again" : "End the run";
    placeWho();
    $("log").innerHTML = steps.slice(1).reverse().map((x) => `<li>${tell(x.log).join(" ")}</li>`).join("") || "<li>Nothing yet.</li>";
  }
  function summary() {
    const s = now();
    const all = steps.flatMap((x) => x.log);
    const best = [0, 1].map((who) => {
      const blows = all.filter((e) => e.type === "hit" && e.who === who);
      return `${nameOf(who)} did ${blows.reduce((a, e) => a + e.n, 0)} damage, ${Math.max(0, ...blows.map((e) => e.n))} in the biggest hit.`;
    });
    if (!inRun()) return best.join(" ");
    return (s.winner === 0 ? "" : s.winner === null ? "You keep your heart, and face them again. " : app.run.hearts > 1 ? `That costs a heart. ${app.run.hearts - 1} left. ` : "That was your last heart. ") + best.join(" ");
  }

  /** What happened, in sentences. */
  function tell(log) {
    const n = (who) => nameOf(who);
    const out = [];
    let last = null; // hits by one card are added up
    const flush = () => {
      if (last) out.push(`${n(last.who)}’s ${last.name} hits${last.count > 1 ? " " + (last.count === 2 ? "twice" : last.count + " times") : ""} for ${last.n}.`);
      last = null;
    };
    let landing = {};
    for (const e of log) {
      if (e.type === "land") landing = { ...landing, [e.who]: e.move === REST ? "" : CARDS[e.move].name };
      if (e.type === "hit" && !e.parry) {
        if (last && last.who === e.who) { last.n += e.n; last.count++; } else { flush(); last = { who: e.who, name: landing[e.who], n: e.n, count: 1 }; }
        continue;
      }
      if (e.type === "heal" && last && e.n === 1) continue; // Kalen's, one for each hit
      flush();
      if (e.type === "play") out.push(e.move === REST ? `Beat ${e.t}: ${n(e.who)} stops for breath.` : `Beat ${e.t}: ${n(e.who)} starts ${CARDS[e.move].name}.`);
      else if (e.type === "hit") out.push(`The parry does ${e.n} back.`);
      else if (e.type === "miss") out.push(`${n(1 - e.who)} ${e.how === "dodge" ? "dodges" : "parries"} ${landing[e.who]}.`);
      else if (e.type === "stance") out.push(`${n(e.who)} has ${e.stance.kind === "guard" ? "Guard " + e.stance.n : e.stance.kind === "dodge" ? "a Dodge" : "a Parry"} up.`);
      else if (e.type === "heal") out.push(`${n(e.who)} heals ${e.n}.`);
      else if (e.type === "push") out.push(`${n(e.who)} is pushed back ${beats(e.n)}.`);
      else if (e.type === "stop") out.push(`${n(e.who)}’s ${CARDS[e.move].name} is stopped.`);
      else if (e.type === "alight") out.push(`${n(e.who)} burns for ${beats(e.n)}.`);
      else if (e.type === "land" && e.move === REST) out.push(`${n(e.who)} has a full hand again.`);
      else if (e.type === "over") out.push(e.winner === null ? "Both go down." : `${n(1 - e.winner)} goes down.`);
    }
    flush();
    const burnt = [0, 1].map((who) => log.filter((e) => e.type === "burn" && e.who === who).length);
    burnt.forEach((k, who) => k && out.push(`${n(who)} loses ${k} to fire.`));
    return out;
  }

  /* ---------- playing and showing a move ---------- */

  function act(move) {
    stop();
    const log = [];
    if (inRun() && now().turn === 0 && isAi(0)) app.run.helped = true;
    steps.push({ state: RBC.play(now(), move, log), log });
    app.duel.moves.push(move);
    selected = advice = null;
    save();
    renderDuel();
    animate(log);
  }

  function animate(log) {
    const s = now();
    if (Playset.calm() || !view) {
      settle();
      return next();
    }
    const me = {};
    playing = me;
    const queue = log.slice();
    const started = queue.shift();
    const p = view.players[started.who];
    p.doing = started.move;
    p.ready = started.lands;
    p.haste = started.move === REST ? p.haste : 0;
    view.bars.push({ kind: "move", who: started.who, move: started.move, from: started.t, to: started.lands });
    drawBars();
    renderFighters();
    let hold = 220; // a moment to see the card go down before time moves on
    let before = performance.now();
    const step = (time) => {
      if (playing !== me) return;
      const passed = Math.min(50, time - before) * rate();
      before = time;
      if (hold > 0) hold -= passed;
      else if (view.t < s.t) {
        const beat = Math.floor(view.t + 1e-6) + 1;
        view.t = Math.min(beat, view.t + passed / 190);
        slide();
        if (view.t === beat) {
          const events = [];
          while (queue.length && queue[0].t <= beat) events.push(queue.shift());
          if (events.length) {
            hold = apply(events) ? 420 : 90;
            drawBars();
            renderFighters();
            effectsOf(events);
          } else if (view.t % 2 === 0) drawBars(); // new numbers on the right
        }
      } else {
        playing = null;
        settle();
        return next();
      }
      me.frame = requestAnimationFrame(step);
    };
    me.frame = requestAnimationFrame(step);
  }

  /** Bring the view up to date with some events. True if there was something worth stopping to see. */
  function apply(events) {
    let big = false;
    for (const e of events) {
      const p = view.players[e.who];
      const foe = view.players[1 - e.who];
      const c = CARDS[e.move];
      if (e.type === "land") {
        p.doing = null;
        if (c && c.haste) p.haste += c.haste;
        if (c && c.charge) p.charge += c.charge;
        big = big || !!(c && c.hit);
      } else if (e.type === "hit") { foe.hp -= e.n; if (!e.parry) p.charge = 0; big = true; }
      else if (e.type === "heal") p.hp += e.n;
      else if (e.type === "burn" || e.type === "cost") p.hp -= e.n;
      else if (e.type === "alight") p.burn += e.n;
      else if (e.type === "stance") {
        p.stance = e.stance;
        view.bars = view.bars.filter((b) => !(b.kind === "stance" && b.who === e.who && b.to > e.t));
        view.bars.push({ kind: "stance", who: e.who, stance: e.stance, from: e.t, to: e.stance.until });
      } else if (e.type === "miss") {
        foe.stance = null;
        view.bars = view.bars.filter((b) => !(b.kind === "stance" && b.who === 1 - e.who && b.to > e.t));
        big = true;
      } else if (e.type === "push" || e.type === "stop") {
        const bar = view.bars.find((b) => b.kind === "move" && b.who === e.who && b.to > e.t);
        if (e.type === "push") { p.ready = Math.max(p.ready, e.t) + e.n; if (bar) bar.to += e.n; }
        else { p.doing = null; view.bars = view.bars.filter((b) => b !== bar); }
        big = true;
      }
      if (e.type === "burn") p.burn = Math.max(0, p.burn - 1);
    }
    return big;
  }

  /** Numbers that rise off the fighters, a lunge from whoever hit, a shake for whoever was. */
  function effectsOf(events) {
    const sum = [0, 0].map(() => ({ hurt: 0, heal: 0, words: [] }));
    const hitters = new Set();
    for (const e of events) {
      if (e.type === "hit") { sum[1 - e.who].hurt += e.n; if (!e.parry) hitters.add(e.who); if (!e.n) sum[1 - e.who].words.push("Blocked"); }
      else if (e.type === "burn" || e.type === "cost") sum[e.who].hurt += e.n;
      else if (e.type === "heal") sum[e.who].heal += e.n;
      else if (e.type === "miss") { sum[1 - e.who].words.push(e.how === "dodge" ? "Dodged!" : "Parried!"); hitters.add(e.who); }
      else if (e.type === "push") sum[e.who].words.push(`Pushed ${e.n}`);
      else if (e.type === "stop") sum[e.who].words.push("Stopped!");
    }
    sum.forEach((x, who) => {
      const el = $("fighter-" + who);
      const face = el.querySelector(".fighter__face");
      const way = who === 1 ? 1 : -1;
      if (hitters.has(who)) face.animate([{ transform: "none" }, { transform: `translateY(${way * 14}px) scale(1.08)`, offset: 0.35 }, { transform: "none" }], { duration: 320 / rate(), easing: "ease-out" });
      if (x.hurt > 1) face.animate([0, -5, 5, -3, 3, 0].map((dx) => ({ translate: dx + "px 0" })), { duration: 340 / rate() });
      const list = [...(x.hurt ? [["hurt", "−" + x.hurt]] : []), ...(x.heal ? [["heal", "+" + x.heal]] : []), ...x.words.map((w) => ["word", w])];
      list.forEach(([kind, text], i) => {
        const f = document.createElement("span");
        f.className = `float float--${kind}${kind === "hurt" && x.hurt >= 10 ? " is-big" : ""}`;
        f.textContent = text;
        f.style.left = i * 62 + "px";
        el.querySelector(".floats").append(f);
        f.animate([{ opacity: 0, transform: "translateY(8px) scale(.7)" }, { opacity: 1, transform: "translateY(0) scale(1.1)", offset: 0.2 }, { opacity: 1, transform: "translateY(-6px)", offset: 0.75 }, { opacity: 0, transform: "translateY(-14px)" }], { duration: 950 / rate(), fill: "both" }).onfinish = () => f.remove();
      });
    });
  }

  /** Stop whatever is still going on: the computer's next move, and a move being shown. */
  function stop() {
    clearTimeout(timer);
    if (playing) settle();
    document.querySelectorAll(".float").forEach((f) => f.remove());
  }
  /** Once a move has been shown: the computer's turn, or a person's. */
  function next() {
    clearTimeout(timer);
    const s = now();
    if (app.screen !== "duel") return;
    // The computer playing your hero carries on with the run by itself.
    if (s.over) return void (inRun() && isAi(0) && (timer = setTimeout(onward, 3000 / rate())));
    if (!isAi(s.turn)) return;
    timer = setTimeout(() => act(RBC.choose(now(), levelOf(s.turn), random)), 480 / rate());
  }

  function undoTo() {
    if (isAi(0) && isAi(1)) return -1;
    for (let i = steps.length - 2; i >= 0; i--) if (!isAi(steps[i].state.turn)) return i;
    return -1;
  }
  $("undo").addEventListener("click", () => {
    stop();
    const i = undoTo();
    if (i < 0) return next();
    steps = steps.slice(0, i + 1);
    app.duel.moves = app.duel.moves.slice(0, i);
    selected = advice = null;
    save();
    settle();
    renderDuel();
  });
  $("advice").addEventListener("click", () => {
    stop();
    const s = now();
    if (s.over || isAi(s.turn)) return next();
    advice = selected = RBC.choose(s, "high", random);
    drawBars();
    renderDuel();
  });
  function select(id) {
    stop();
    const s = now();
    if (s.over || isAi(s.turn)) return next(); // stop() held the computer's move: carry on with it
    if (!RBC.getMoves(s).includes(id)) return;
    if (selected === id) return act(id);
    selected = id;
    drawBars();
    renderDuel();
  }
  $("hand").addEventListener("click", (e) => {
    const b = e.target.closest(".card");
    if (!b) return;
    if (b.getAttribute("aria-disabled") && b.dataset.id !== REST && !playing) renderHint(about(b.dataset.id));
    select(b.dataset.id);
  });
  for (const who of [0, 1])
    $("mini-" + who).addEventListener("click", (e) => {
      const b = e.target.closest(".chip");
      if (b) renderHint(about(b.dataset.id));
    });
  $("play").addEventListener("click", () => selected && select(selected));
  $("again").addEventListener("click", onward);
  function onward() {
    stop();
    const s = now();
    if (!inRun()) {
      app.duel = { ...app.duel, first: 1 - app.duel.first, moves: [] };
      return show("duel");
    }
    let run = app.run;
    if (s.winner === 0) {
      run = { ...run, at: run.at + 1, need: 1 };
      if (run.at === run.line.length) {
        run.need = 0;
        if (!run.helped) app.wins[run.hero] = { ...app.wins[run.hero], [run.mode]: true };
      } else run.offer = RBC.rewards(run, random);
    } else run = { ...run, tries: (run.tries || 0) + 1, hearts: run.hearts - (s.winner === 1 ? 1 : 0) }; // the other side starts next time
    app.run = run;
    app.duel = null;
    show("picking");
  }
  Playset.confirm($("leave"), {
    again: "Leave this one?",
    when: () => app.screen === "duel" && !now().over,
    onConfirm: () => show("setup"),
  });
  /* Who plays: two rows for a Duel, one for your hero in the Gauntlet. There's one of each, and they
     move to whichever screen is showing. */
  const levels = ["low", "mid", "high"].map((id) => ({ id, name: NAMES[id] }));
  Playset.seats($("seats"), { sides: [{ name: "P1" }, { name: "P2" }], levels, value: app.seats, onPick: (side, value) => { app.seats[side] = value; seated(); } });
  Playset.seats($("mine"), { sides: [{ name: "You" }], levels, value: [app.mine], onPick: (side, value) => { app.mine = value; seated(); } });
  const who = { seats: $("seats"), mine: $("mine"), hint: $("who-hint") };
  function seated() {
    save();
    selected = null;
    if (app.screen === "setup") return renderSetup();
    if (app.screen === "picking") {
      renderPicking();
      return autoPick();
    }
    stop();
    settle();
    renderDuel();
    next();
  }
  function placeWho() {
    const slot = document.querySelector(`.who[data-screen="${app.screen}"]`);
    if (who.seats.parentNode !== slot) slot.append(who.seats, who.mine, who.hint);
    const run = app.run;
    const gauntlet = app.mode === "gauntlet";
    who.seats.hidden = gauntlet;
    who.mine.hidden = gauntlet && app.screen !== "setup" && !!run && (run.hearts === 0 || run.at === run.line.length);
    if (!gauntlet) who.mine.hidden = true;
    who.hint.textContent = app.screen !== "setup" ? "" : gauntlet ? (app.mine === "manual" ? "Or let the AI play your hero." : "The AI will play your hero. Stars are only for runs you play yourself.") : isAi(0) && isAi(1) ? "The AI plays both sides, and drafts for both." : "";
    who.hint.hidden = !who.hint.textContent;
  }

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    const box = app.screen === "duel" ? $("hand") : app.screen === "picking" ? $("offer") : null;
    if (!box) return;
    const key = e.key.toLowerCase();
    const cards = [...box.querySelectorAll(".card:not(.card--rest)")];
    if (/^[1-9]$/.test(key) && cards[key - 1]) cards[key - 1].click();
    else if (key === "escape" && selected) {
      selected = null;
      if (app.screen === "duel") { drawBars(); renderDuel(); } else renderPicking();
    } else if (app.screen !== "duel") return;
    else if (key === "b") box.querySelector(".card--rest")?.click();
    else if (key === "z" && !$("undo").hidden) $("undo").click();
    else if (key === "h" && !$("advice").hidden) $("advice").click();
    else if (key === "enter" && selected && !e.target.closest("button, a, summary")) select(selected);
  });

  /* ---------- the screens ---------- */

  let started = false; // the first screen leaves the keyboard alone
  function show(screen) {
    clearTimeout(timer);
    if (playing) cancelAnimationFrame(playing.frame);
    playing = null;
    selected = advice = null;
    app.screen = screen;
    save();
    for (const id of ["setup", "picking", "duel"]) $(id).hidden = id !== screen;
    if (screen === "setup") renderSetup();
    else if (screen === "picking") { renderPicking(); autoPick(); }
    else {
      replay();
      view = null;
      settle();
      renderDuel();
      next();
    }
    scrollTo(0, 0);
    // The button that was tapped is gone: put the keyboard at the top of the new screen.
    const at = document.activeElement;
    if (started && (!at || at === document.body || !at.offsetParent)) $({ setup: "setup-title", picking: "pick-status", duel: "status" }[screen]).focus({ preventScroll: true });
    started = true;
  }

  let first = app.screen;
  if ((first === "duel" && !app.duel) || (first === "picking" && !app.draft && !app.run)) first = "setup";
  try {
    show(first);
  } catch (e) {
    // A game saved by an older version that the cards no longer fit: start afresh, but keep the stars.
    Object.assign(app, fresh(), { wins: app.wins || {} });
    show("setup");
  }
  window.RPGApp = { app, act, settle: stop, show, state: now };
})();
