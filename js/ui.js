/*
 * RPG Battle Card Game — browser UI.
 *
 * Renders the engine state, turns clicks into engine actions, runs CPU
 * players, plays animations/sounds from engine events, and saves the game
 * to localStorage so a battle survives a reload.
 */
(function () {
  "use strict";
  const E = window.RBC.engine;
  const AI = window.RBC.ai;
  const SFX = window.RBC.sound;

  const SAVE_KEY = "rbc_save_v2";
  const SETUP_KEY = "rbc_setup_v2";
  const HISTORY_LIMIT = 12;

  const ICONS = {
    attack: "⚔", attackAll: "☄", heal: "✚", healAll: "❖", absorb: "◉", revive: "✺",
    discard: "✂", draw: "❐", steal: "✋", dodge: "➹", counter: "⇄",
  };
  const ROLES = {
    vex: "Glass cannon", kalen: "Sustain", anya: "Sharpshooter", sera: "Tank",
    gideon: "Heavy hitter", mystra: "Healer", sybil: "Support", thorne: "Bruiser",
  };
  const SPEEDS = [
    { name: "Normal", f: 1 },
    { name: "Fast", f: 0.5 },
    { name: "Instant", f: 0.18 },
  ];
  const DEFAULT_NAMES = ["Hero", "Rival", "Shade", "Warden"];

  // ------------------------------------------------------------- state ---

  let state = null; // engine state
  let history = []; // states before each human action (for undo)
  let redoStack = [];
  const ui = {
    selected: null, // selected card id
    trading: null, // card ids picked for a trade (discard 2, draw 1), or null
    revealed: null, // hot-seat: which human last confirmed they hold the device
    timer: null,
    modal: null, // { kind, key }
    prevHp: {},
    prevHand: new Set(),
    speed: 0,
    victoryShown: false,
    screen: "title", // with no game loaded: "title" or "setup"
    setup: loadSetup(),
  };

  try {
    ui.speed = Number(localStorage.getItem("rbc_speed")) || 0;
  } catch (e) {}

  // ----------------------------------------------------------- helpers ---

  const $ = (s) => document.querySelector(s);
  const esc = (t) =>
    String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const refKey = (r) => `${r.p}-${r.c}`;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function humans() {
    return state ? state.players.map((_, i) => i).filter((i) => state.players[i].kind === "human") : [];
  }
  function decider() {
    return state ? E.whoseDecision(state) : null;
  }
  function deciderIsHuman() {
    const d = decider();
    return d != null && state.players[d].kind === "human";
  }
  function needsCurtain() {
    if (!state || state.phase !== "play") return false;
    if (humans().length < 2) return false;
    if (!deciderIsHuman()) return false;
    return ui.revealed !== decider();
  }
  /** Whose side of the table is shown at the bottom (with their hand). */
  function viewer() {
    const h = humans();
    if (!h.length) return 0;
    if (h.length === 1) return h[0];
    if (state.phase === "play" && deciderIsHuman()) return decider();
    if (ui.revealed != null) return ui.revealed;
    return h[0];
  }
  /** May the person at the screen act right now? */
  function canAct() {
    return state && state.phase === "play" && deciderIsHuman() && !needsCurtain() && decider() === viewer();
  }
  function myTurn() {
    return canAct() && !state.pending && state.current === viewer();
  }
  function speedF() {
    return SPEEDS[ui.speed].f;
  }

  function toast(text, kind) {
    const el = document.createElement("div");
    const look = { error: "bad", bad: "bad", good: "good", gold: "gold" }[kind];
    el.className = `hg-toast toast${look ? ` hg-toast--${look}` : ""}`;
    el.textContent = text;
    $("#toasts").appendChild(el);
    setTimeout(() => el.classList.add("is-out"), 2600);
    setTimeout(() => el.remove(), 3100);
  }

  // ------------------------------------------------------------ setup ----

  function loadSetup() {
    try {
      const s = JSON.parse(localStorage.getItem(SETUP_KEY));
      if (s && Array.isArray(s.seats) && s.seats.length >= 2) return s;
    } catch (e) {}
    return {
      n: 2,
      seats: DEFAULT_NAMES.map((name, i) => ({ name, kind: i === 0 ? "human" : "cpu", difficulty: "normal" })),
    };
  }
  function saveSetup() {
    try {
      localStorage.setItem(SETUP_KEY, JSON.stringify(ui.setup));
    } catch (e) {}
  }

  function renderSetup() {
    const n = ui.setup.n;
    document.querySelectorAll("#player-count button").forEach((b) => {
      const on = Number(b.dataset.n) === n;
      b.classList.toggle("on", on);
      b.setAttribute("aria-checked", on);
    });
    const picks = E.picksPerPlayer(n);
    $("#picks-note").textContent = `${picks} champion${picks > 1 ? "s" : ""} each`;
    const seats = $("#seats");
    seats.innerHTML = "";
    for (let i = 0; i < n; i++) {
      const seat = ui.setup.seats[i];
      const row = document.createElement("div");
      row.className = `hg-seat seat seat-${i} hg-p${i}`;
      row.innerHTML = `
        <input class="hg-input seat-name" maxlength="16" value="${esc(seat.name)}" aria-label="Player ${i + 1} name" />
        <div class="hg-seg hg-seg--sm kind" role="radiogroup" aria-label="Player ${i + 1} is">
          <button data-kind="human" role="radio" class="${seat.kind === "human" ? "on" : ""}" aria-checked="${seat.kind === "human"}">Human</button>
          <button data-kind="cpu" role="radio" class="${seat.kind === "cpu" ? "on" : ""}" aria-checked="${seat.kind === "cpu"}">Computer</button>
        </div>
        <select class="hg-select hg-seat-level seat-diff${seat.kind === "cpu" ? "" : " is-off"}" aria-label="Player ${i + 1} difficulty"${seat.kind === "cpu" ? "" : ' tabindex="-1"'}>
          ${["easy", "normal", "hard"].map((d) => `<option value="${d}" ${seat.difficulty === d ? "selected" : ""}>${d[0].toUpperCase() + d.slice(1)}</option>`).join("")}
        </select>`;
      row.querySelector(".seat-name").addEventListener("input", (e) => {
        seat.name = e.target.value;
        saveSetup();
      });
      row.querySelectorAll(".kind button").forEach((b) =>
        b.addEventListener("click", () => {
          seat.kind = b.dataset.kind;
          saveSetup();
          renderSetup();
        }),
      );
      row.querySelector(".seat-diff").addEventListener("change", (e) => {
        seat.difficulty = e.target.value;
        saveSetup();
      });
      seats.appendChild(row);
    }
    const cpus = ui.setup.seats.slice(0, n).filter((s) => s.kind === "cpu").length;
    $("#setup-summary").textContent = `${n} players: ${n - cpus} human, ${cpus} computer`;
  }

  function renderTitle() {
    const saved = loadSave();
    const can = !!(saved && saved.state && saved.state.phase !== "over");
    $("#btn-continue").classList.toggle("hidden", !can);
    if (can) {
      const s = saved.state;
      $("#continue-desc").textContent =
        s.phase === "draft"
          ? `Drafting · ${s.players.map((p) => p.name).join(" vs ")}`
          : `Turn ${s.turn} · ${s.players.map((p) => p.name).join(" vs ")}`;
    }
    // Only one gold button: Continue when there's a battle to go back to, else New game.
    $("#btn-new").classList.toggle("hg-btn--primary", !can);
  }

  function startNewGame() {
    const seats = ui.setup.seats.slice(0, ui.setup.n).map((s, i) => ({
      name: (s.name || "").trim() || `Player ${i + 1}`,
      kind: s.kind,
      difficulty: s.difficulty,
    }));
    // make duplicate names distinguishable
    const seen = {};
    seats.forEach((s) => {
      seen[s.name] = (seen[s.name] || 0) + 1;
      if (seen[s.name] > 1) s.name = `${s.name} ${seen[s.name]}`;
    });
    state = E.createGame({ players: seats });
    history = [];
    redoStack = [];
    ui.selected = null;
    ui.trading = null;
    ui.revealed = null;
    ui.prevHp = {};
    ui.prevHand = new Set();
    ui.victoryShown = false;
    closeModal();
    $("#victory").classList.add("hidden");
    $("#log").innerHTML = "";
    save();
    showScreen();
    render();
    schedule();
  }

  function rematch() {
    const players = state.players.map((p) => ({ name: p.name, kind: p.kind, difficulty: p.difficulty }));
    ui.setup.n = players.length;
    players.forEach((p, i) => Object.assign(ui.setup.seats[i], p));
    startNewGame();
  }

  // ------------------------------------------------------- persistence ---

  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ state, history: history.slice(-HISTORY_LIMIT), redo: redoStack.slice(-HISTORY_LIMIT) }));
    } catch (e) {
      // storage full or unavailable: keep playing without history
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({ state, history: [], redo: [] }));
      } catch (e2) {}
    }
  }
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !data.state || data.state.version !== 2) return null;
      return data;
    } catch (e) {
      return null;
    }
  }
  function resume() {
    const data = loadSave();
    if (!data) return false;
    state = data.state;
    history = data.history || [];
    redoStack = data.redo || [];
    ui.selected = null;
    ui.trading = null;
    ui.revealed = null;
    ui.victoryShown = state.phase === "over";
    ui.prevHp = {};
    $("#log").innerHTML = "";
    showScreen();
    render();
    schedule();
    return true;
  }

  // ------------------------------------------------------- game flow -----

  function apply(action, opts) {
    const fromHuman = !(opts && opts.cpu);
    let next;
    try {
      next = E.dispatch(state, action);
    } catch (e) {
      toast(e.message, "error");
      return false;
    }
    if (fromHuman) {
      history.push(state);
      if (history.length > HISTORY_LIMIT * 3) history.shift();
      redoStack = [];
    }
    state = next;
    ui.selected = null;
    ui.trading = null;
    save();
    showScreen();
    render();
    animate(state.events);
    schedule();
    return true;
  }

  function schedule() {
    clearTimeout(ui.timer);
    ui.timer = null;
    if (!state || state.phase === "over") return;
    const d = decider();
    if (d == null || state.players[d].kind !== "cpu") return;
    let delay = state.phase === "draft" ? 650 : state.pending ? 750 : 1100;
    // give the opening of a turn a beat so the banner can be read
    if (state.phase === "play" && !state.pending && state.actor === firstStanding(state.current)) delay += 350;
    ui.timer = setTimeout(() => {
      ui.timer = null;
      const action = AI.chooseAction(state);
      if (action) apply(action, { cpu: true });
    }, delay * speedF());
  }

  function firstStanding(p) {
    return state.players[p].chars.findIndex((c) => !c.isKO);
  }

  function undo() {
    if (!history.length) return;
    clearTimeout(ui.timer);
    redoStack.push(state);
    state = history.pop();
    afterTimeTravel("Undone");
  }
  function redo() {
    if (!redoStack.length) return;
    clearTimeout(ui.timer);
    history.push(state);
    state = redoStack.pop();
    afterTimeTravel("Redone");
  }
  function afterTimeTravel(msg) {
    ui.selected = null;
    ui.trading = null;
    ui.revealed = null;
    ui.victoryShown = state.phase === "over";
    $("#victory").classList.add("hidden");
    closeModal();
    save();
    showScreen();
    render();
    schedule();
    toast(msg);
  }

  // ----------------------------------------------------------- screens ---

  // Three screens, as in every Hatch game: the title (main menu), setup, and the
  // game. The game holds the draft and then the battle.
  function showScreen() {
    const phase = state ? state.phase : ui.screen;
    const wasGame = !$("#screen-game").classList.contains("hidden");
    $("#screen-title").classList.toggle("hidden", phase !== "title");
    $("#screen-setup").classList.toggle("hidden", phase !== "setup");
    $("#screen-game").classList.toggle("hidden", !state);
    $("#screen-draft").classList.toggle("hidden", phase !== "draft");
    $("#screen-battle").classList.toggle("hidden", phase !== "play" && phase !== "over");
    document.body.dataset.phase = phase;
    document.body.classList.toggle("hg-drawer-open", !!state && logOpen);
    $("#log-panel").classList.toggle("is-open", !!state && logOpen);
    if (!state || !wasGame) document.documentElement.scrollTop = 0;
  }

  function goToMenu(screen) {
    clearTimeout(ui.timer);
    state = null;
    ui.screen = screen === "setup" ? "setup" : "title";
    closeModal();
    $("#victory").classList.add("hidden");
    $("#curtain").classList.add("hidden");
    showScreen();
    if (ui.screen === "setup") renderSetup();
    else renderTitle();
    updateTopbar();
  }

  // ------------------------------------------------------------ render ---

  function render() {
    updateTopbar();
    if (!state) return;
    renderLog();
    if (state.phase === "draft") return renderDraft();
    renderBattle();
  }

  function updateTopbar() {
    $("#btn-undo").disabled = !state || !history.length;
    $("#btn-redo").disabled = !state || !redoStack.length;
    const snd = $("#btn-sound");
    HG.setIcon(snd, SFX.muted ? "sound-off" : "sound-on");
    snd.setAttribute("aria-pressed", !SFX.muted);
    const box = $('[data-set="sound"]');
    if (box) box.checked = !SFX.muted;
    $("#topbar-status").innerHTML = !state
      ? ""
      : state.phase === "draft"
        ? "The draft"
        : state.phase === "over"
          ? "Battle over"
          : `Turn <b>${state.turn}</b> · ${esc(state.players[state.current].name)}`;
  }

  function renderLog() {
    const list = $("#log");
    const entries = state.log;
    // incremental: rebuild if it diverged (undo), else append
    if (list.childElementCount > entries.length || list.dataset.turn0 !== String(state.seed)) {
      list.innerHTML = "";
      list.dataset.turn0 = String(state.seed);
    }
    for (let i = list.childElementCount; i < entries.length; i++) {
      const li = document.createElement("li");
      li.className = `log-${entries[i].kind}`;
      li.textContent = entries[i].text;
      list.appendChild(li);
    }
    list.parentElement.scrollTop = list.parentElement.scrollHeight;
  }

  // draft ------------------------------------------------------------------

  function charPortrait(key, extra) {
    const base = E.CHAR_BY_KEY[key];
    return `<div class="portrait ${extra || ""}" style="--hue:${base.hue}"><span>${base.glyph}</span></div>`;
  }

  function renderDraft() {
    const d = E.drafter(state);
    const pl = state.players[d];
    const isHuman = pl.kind === "human";
    const pickNo = pl.chars.length + 1;
    $("#draft-title").innerHTML = isHuman
      ? `<span class="pcolor p${d}">${esc(pl.name)}</span>, choose a champion`
      : `<span class="pcolor p${d}">${esc(pl.name)}</span> is choosing…`;
    $("#draft-sub").textContent = `Pick ${pickNo} of ${state.picksPerPlayer}. Players alternate; whoever picks last takes the first turn.`;
    $("#btn-random-pick").classList.toggle("invisible", !isHuman);

    const pool = $("#draft-pool");
    pool.innerHTML = "";
    E.CHARACTERS.forEach((base) => {
      const available = state.pool.includes(base.key);
      const el = document.createElement("button");
      el.className = `draft-card ${available ? "" : "taken"} ${available && isHuman ? "pickable" : ""}`;
      el.disabled = !available || !isHuman;
      el.dataset.key = base.key;
      el.style.setProperty("--hue", base.hue);
      const owner = state.players.findIndex((p) => p.chars.some((c) => c.key === base.key));
      el.innerHTML = `
        ${charPortrait(base.key, "big")}
        <div class="dc-name">${base.name}</div>
        <div class="dc-title">${base.title}</div>
        <div class="dc-role">${ROLES[base.key]}</div>
        <div class="dc-stats">
          <span class="st hp" title="Hit points">♥ ${E.startingHP(base.key, state.players.length)}</span>
          <span class="st str" title="Strength: attack power">⚔ ${base.str}</span>
          <span class="st mag" title="Magic: healing power">✦ ${base.mag}</span>
        </div>
        <div class="dc-ability"><b>${E.ABILITIES[base.key].name}</b>${E.ABILITIES[base.key].text(state.players.length)}</div>
        ${owner >= 0 ? `<div class="dc-owner p${owner}">${esc(state.players[owner].name)}</div>` : ""}`;
      if (available && isHuman) el.addEventListener("click", () => pick(base.key));
      pool.appendChild(el);
    });

    const teams = $("#draft-teams");
    teams.innerHTML = state.players
      .map((p, i) => {
        const slots = [];
        for (let k = 0; k < state.picksPerPlayer; k++) {
          const ch = p.chars[k];
          slots.push(
            ch
              ? `<div class="slot filled">${charPortrait(ch.key, "tiny")}<span>${ch.name}</span></div>`
              : `<div class="slot empty"><span>?</span></div>`,
          );
        }
        return `<div class="team ${i === d ? "drafting" : ""}">
          <div class="team-name pcolor p${i}">${esc(p.name)}${p.kind === "cpu" ? ' <span class="badge">CPU</span>' : ""}</div>
          <div class="slots">${slots.join("")}</div>
        </div>`;
      })
      .join("");
  }

  function pick(key) {
    if (!state || state.phase !== "draft" || state.players[E.drafter(state)].kind !== "human") return;
    SFX.play("pick");
    apply({ type: "pick", key });
  }

  // battle -------------------------------------------------------------------

  function renderBattle() {
    const v = viewer();
    const curtain = needsCurtain();
    const act = canAct();

    // curtain for hot-seat
    if (curtain) {
      const d = decider();
      const pl = state.players[d];
      $("#curtain-title").innerHTML = `Pass to <span class="pcolor p${d}">${esc(pl.name)}</span>`;
      $("#curtain-sub").textContent = state.pending
        ? `${pl.name}, you're under attack! Take the device to decide how to react.`
        : `${pl.name}, it's your turn. Make sure no one else is peeking!`;
      $("#curtain").classList.remove("hidden");
    } else $("#curtain").classList.add("hidden");

    // opponents
    const opps = [];
    for (let k = 1; k < state.players.length; k++) opps.push((v + k) % state.players.length);
    $("#opponents").className = `opponents n${opps.length}`;
    $("#opponents").innerHTML = opps.map((p) => playerPanel(p, false)).join("");
    $("#me").innerHTML = playerPanel(v, true);

    // piles
    $("#deck-count").textContent = state.deck.length;
    $("#discard-count").textContent = state.discard.length;
    const top = state.discard[state.discard.length - 1];
    $("#discard-top").outerHTML = top
      ? `<div id="discard-top" class="pile-card">${cardFace(top, null, "mini")}</div>`
      : `<div id="discard-top" class="pile-card empty"></div>`;

    // banner
    const cur = state.players[state.current];
    $("#banner").innerHTML =
      state.phase === "over"
        ? state.winner != null
          ? `${HG.icon("trophy")} <span class="pcolor p${state.winner}">${esc(state.players[state.winner].name)}</span> wins!`
          : "Draw!"
        : `<span class="turn-no">Turn ${state.turn}</span><span class="pcolor p${state.current}">${esc(cur.name)}</span>`;

    // with several humans sharing a screen, hands stay hidden while a CPU acts
    if (ui.trading && !myTurn()) ui.trading = null;
    const hideHand = curtain || (state.phase === "play" && humans().length >= 2 && !deciderIsHuman());
    renderHand(v, hideHand);
    renderControls(act);
    bindBattle();
    animateHpBars();
    syncModal();
    if (state.phase === "over" && !ui.victoryShown) {
      ui.victoryShown = true;
      setTimeout(showVictory, 1400 * Math.max(speedF(), 0.5));
    }
  }

  function playerPanel(p, isMe) {
    const pl = state.players[p];
    const active = state.phase === "play" && state.current === p;
    const deciding = state.phase === "play" && decider() === p;
    let targetable = false;
    const sel = selectedCard();
    if (sel && myTurn()) {
      const tg = E.targetsFor(state, sel);
      if (tg.kind === "opponent" && tg.options.length > 1 && tg.options.includes(p)) targetable = true;
    }
    const chars = pl.chars.map((ch, c) => charCard(p, c)).join("");
    const handBacks = isMe
      ? ""
      : `<div class="hand-backs" title="${pl.hand.length} cards in hand">${'<span class="back-mini"></span>'.repeat(Math.min(pl.hand.length, 10))}<b>${pl.hand.length}</b></div>`;
    return `<div class="player-panel ${isMe ? "mine" : ""} ${active ? "active" : ""} ${pl.eliminated ? "eliminated" : ""} ${targetable ? "targetable" : ""}" data-player="${p}">
      <div class="panel-head">
        <span class="pname pcolor p${p}">${esc(pl.name)}</span>
        ${pl.kind === "cpu" ? `<span class="badge">CPU · ${pl.difficulty}</span>` : ""}
        ${active ? '<span class="badge live">TURN</span>' : ""}
        ${deciding && state.pending ? '<span class="badge warn">REACTING</span>' : ""}
        ${pl.eliminated ? '<span class="badge dead">OUT</span>' : ""}
        ${targetable ? '<span class="badge target">◎ choose</span>' : ""}
        ${handBacks}
      </div>
      <div class="chars">${chars}</div>
    </div>`;
  }

  function charCard(p, c) {
    const ch = state.players[p].chars[c];
    const base = E.CHAR_BY_KEY[ch.key];
    const k = `${p}-${c}`;
    const acting = state.phase === "play" && state.current === p && state.actor === c;
    const acted = state.phase === "play" && state.current === p && !ch.isKO && c < state.actorPtr && !acting;
    const awaiting = state.pending && state.pending.awaiting && state.pending.awaiting.p === p && state.pending.awaiting.c === c;
    const attacking = state.pending && state.pending.attacker.p === p && state.pending.attacker.c === c;
    let targetable = false;
    const sel = selectedCard();
    if (sel && myTurn()) {
      const tg = E.targetsFor(state, sel);
      if (["enemyChar", "allyChar", "koAlly"].includes(tg.kind)) targetable = tg.options.some((o) => o.p === p && o.c === c);
    }
    const prev = ui.prevHp[k] != null ? ui.prevHp[k] : ch.hp;
    const pct = (hp) => Math.round((hp / ch.maxHP) * 100);
    const low = !ch.isKO && ch.hp / ch.maxHP <= 0.3;
    const ab = E.ABILITIES[ch.key];
    const abText = ab.text(state.players.length);
    const guarding = E.TUNING.guardianOn && E.isGuarding(ch);
    const berserk = E.isBerserk(ch);
    const str = E.effStat(ch, "str");
    return `<div class="char ${ch.isKO ? "ko" : ""} ${acting ? "acting" : ""} ${acted ? "acted" : ""} ${targetable ? "targetable" : ""} ${awaiting ? "awaiting" : ""} ${attacking ? "attacking" : ""} ${low ? "low" : ""}"
        data-ref="${k}" style="--hue:${base.hue}" title="${base.name} ${base.title} — ${ab.name}: ${esc(abText)}">
      ${acting ? '<div class="ribbon">ACTING</div>' : ""}
      ${charPortrait(ch.key)}
      <div class="char-name">${base.name}</div>
      <div class="hpbar"><div class="hpfill" style="width:${pct(prev)}%" data-pct="${pct(ch.hp)}"></div><span class="hptext">${ch.hp} / ${ch.maxHP}</span></div>
      <div class="char-stats"><span class="st str ${str > ch.str ? "boosted" : ""}" title="STR">⚔ ${str}</span><span class="st mag" title="MAG">✦ ${ch.mag}</span></div>
      <div class="ability-chip ${guarding ? "guarding" : ""} ${berserk ? "berserk" : ""}">${guarding ? "🛡 " : berserk ? "🔥 " : ""}${ab.name}</div>
      <div class="ko-stamp">KO</div>
    </div>`;
  }

  function animateHpBars() {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        document.querySelectorAll(".hpfill[data-pct]").forEach((el) => (el.style.width = `${el.dataset.pct}%`));
      }),
    );
    state.players.forEach((pl, p) => pl.chars.forEach((ch, c) => (ui.prevHp[`${p}-${c}`] = ch.hp)));
  }

  function cardFace(card, actor, size) {
    const def = E.cardDef(card);
    const info = E.TYPE_INFO[def.type];
    const tier = def.name.match(/ (I+)$/);
    let power = "";
    if (info.stat) {
      power = actor
        ? `<div class="card-power">${E.cardPower(def, actor)}</div>`
        : `<div class="card-power formula">${info.stat.toUpperCase()}${def.mult > 1 ? `×${def.mult}` : ""}</div>`;
    } else if (def.type === "discard" || def.type === "draw") {
      power = `<div class="card-power">${def.mult}</div>`;
    }
    return `<div class="card-inner g-${info.group} ${size || ""}">
      <div class="card-top"><span class="card-name">${def.name.replace(/ I+$/, "")}</span>${tier ? `<span class="tier">${tier[1]}</span>` : ""}</div>
      <div class="card-art"><span class="card-icon">${ICONS[def.type]}</span>${power}</div>
      <div class="card-text">${E.describe(def)}</div>
      ${info.group === "reaction" ? '<div class="card-tag">QUICK</div>' : ""}
    </div>`;
  }

  function selectedCard() {
    if (ui.selected == null || !state || state.phase !== "play") return null;
    return state.players[state.current].hand.find((c) => c.id === ui.selected) || null;
  }

  function renderHand(v, hidden) {
    const hand = $("#hand");
    const pl = state.players[v];
    const mine = myTurn();
    const actor = mine ? E.currentActor(state) : null;
    // show the power for whoever will act next on my side, even off-turn
    const previewActor =
      actor ||
      (state.phase === "play" && state.current === v && state.actor != null ? E.currentActor(state) : null) ||
      pl.chars.find((c) => !c.isKO) ||
      null;
    const ids = new Set(pl.hand.map((c) => c.id));
    const sorted = pl.hand.slice();
    hand.innerHTML = "";
    hand.classList.toggle("hidden-hand", hidden);
    const trading = mine && ui.trading;
    sorted.forEach((card, i) => {
      const el = document.createElement("button");
      // while trading, any card can be picked to discard, Dodge and Counter included
      const playable = mine && (trading ? true : E.isPlayable(state, card));
      const def = E.cardDef(card);
      const reaction = E.TYPE_INFO[def.type].group === "reaction";
      el.className = `card ${playable ? "playable" : ""} ${ui.selected === card.id ? "selected" : ""} ${trading && trading.includes(card.id) ? "to-trade" : ""} ${!ui.prevHand.has(card.id) && ui.prevHand.size ? "fresh" : ""} ${reaction ? "reaction" : ""}`;
      el.dataset.id = card.id;
      el.style.setProperty("--i", i);
      el.style.setProperty("--n", sorted.length);
      if (hidden) {
        el.className = "card facedown";
        el.innerHTML = '<div class="card-back"></div>';
      } else {
        el.innerHTML = `${cardFace(card, previewActor)}<span class="hotkey">${i < 9 ? i + 1 : ""}</span>`;
        if (!playable && mine) el.title = whyNot(card);
        if (trading) el.setAttribute("aria-pressed", trading.includes(card.id) ? "true" : "false");
      }
      el.disabled = hidden;
      hand.appendChild(el);
    });
    if (!hidden) ui.prevHand = ids;
    if (!sorted.length) hand.innerHTML = '<div class="empty-hand">No cards in hand</div>';
  }

  function whyNot(card) {
    const def = E.cardDef(card);
    switch (def.type) {
      case "dodge":
      case "counter":
        return "Quick action — used automatically when you're attacked.";
      case "heal":
      case "healAll":
        return "No injured allies to heal.";
      case "revive":
        return "No knocked-out allies to revive.";
      case "absorb":
        return "No other ally has damage to absorb.";
      case "discard":
      case "steal":
        return "No opponent has cards in hand.";
      default:
        return "Can't be played right now.";
    }
  }

  function renderControls(act) {
    const prompt = $("#prompt");
    const passBtn = $("#btn-pass");
    const playBtn = $("#btn-play");
    const cancelBtn = $("#btn-cancel");
    const tradeBtn = $("#btn-trade");
    passBtn.classList.add("hidden");
    playBtn.classList.add("hidden");
    cancelBtn.classList.add("hidden");
    tradeBtn.classList.add("hidden");
    passBtn.classList.remove("pulse");
    playBtn.disabled = false;

    if (state.phase === "over") {
      prompt.innerHTML = "The battle is over.";
      playBtn.classList.remove("hidden");
      playBtn.textContent = "Results";
      return;
    }
    const d = decider();
    const dp = state.players[d];
    if (!act) {
      if (needsCurtain()) prompt.innerHTML = `Waiting for <span class="pcolor p${d}">${esc(dp.name)}</span>…`;
      else if (state.pending) {
        const t = state.players[state.pending.awaiting.p].chars[state.pending.awaiting.c];
        prompt.innerHTML = `<span class="hg-spinner"></span> <span class="pcolor p${d}">${esc(dp.name)}</span> considers a reaction for ${t.name}…`;
      } else {
        const actor = E.currentActor(state);
        prompt.innerHTML = `<span class="hg-spinner"></span> <span class="pcolor p${d}">${esc(dp.name)}</span> is deciding what ${actor ? actor.name : "to do"} will do…`;
      }
      return;
    }
    if (state.pending) {
      prompt.innerHTML = "⚠ You're under attack — choose a reaction!";
      return;
    }
    const actor = E.currentActor(state);
    const hand = state.players[state.current].hand;
    const anyPlayable = hand.some((c) => E.isPlayable(state, c));
    if (ui.trading) {
      // Trade mode: pick two cards to discard, then confirm.
      const n = ui.trading.length;
      cancelBtn.classList.remove("hidden");
      playBtn.classList.remove("hidden");
      playBtn.textContent = "Discard 2, draw 1";
      playBtn.disabled = n < E.TRADE_COST;
      prompt.innerHTML =
        n < E.TRADE_COST
          ? `<b>Trade:</b> pick ${E.TRADE_COST - n} ${n ? "more card" : "cards"} to discard. You'll draw 1, and ${actor.name} still gets to act.`
          : `<b>Trade:</b> discard these 2 and draw 1? ${actor.name} still gets to act.`;
      return;
    }
    passBtn.classList.remove("hidden");
    passBtn.textContent = `Skip ${actor.name}`;
    if (E.canTrade(state)) tradeBtn.classList.remove("hidden");
    const sel = selectedCard();
    if (sel) {
      const def = E.cardDef(sel);
      const tg = E.targetsFor(state, sel);
      cancelBtn.classList.remove("hidden");
      const what = `<b>${def.name}</b>`;
      if (tg.kind === "enemyChar") {
        const guarded = E.opponents(state, state.current).some((o) => state.players[o].chars.some((c) => E.isGuarding(c)) && state.players[o].chars.filter((c) => !c.isKO).length > 1);
        prompt.innerHTML = `${actor.name}: ${what} for ${E.cardPower(def, actor)} — pick an enemy to strike.${guarded ? ' <span class="muted">🛡 Sera is guarding her allies.</span>' : ""}`;
      }
      else if (tg.kind === "allyChar") prompt.innerHTML = `${actor.name}: ${what} for ${E.cardPower(def, actor)} — pick an injured ally.`;
      else if (tg.kind === "koAlly") prompt.innerHTML = `${actor.name}: ${what} — pick a fallen ally to revive.`;
      else if (tg.kind === "opponent" && tg.options.length > 1) prompt.innerHTML = `${actor.name}: ${what} — pick an opponent.`;
      else if (tg.kind === "donors") {
        prompt.innerHTML = `${actor.name}: ${what} — choose how much damage to take on.`;
        playBtn.classList.remove("hidden");
        playBtn.textContent = "Choose amounts…";
      } else {
        prompt.innerHTML = `${actor.name}: ${what} — ${E.describe(def)}`;
        playBtn.classList.remove("hidden");
        playBtn.textContent = `Play ${def.name}`;
      }
    } else if (anyPlayable) {
      prompt.innerHTML = `<span class="actor-chip" style="--hue:${E.CHAR_BY_KEY[E.currentActor(state).key].hue}">${actor.name}</span> is ready. Choose a card to play, or skip.`;
    } else {
      prompt.innerHTML = `<span class="actor-chip" style="--hue:${E.CHAR_BY_KEY[actor.key].hue}">${actor.name}</span> has no playable cards.${E.canTrade(state) ? " Skip, or trade 2 cards for a fresh draw." : ""}`;
      passBtn.classList.add("pulse");
    }
  }

  // ---------------------------------------------------------- input ------

  function bindBattle() {
    document.querySelectorAll("#hand .card:not(.facedown)").forEach((el) =>
      el.addEventListener("click", () => onCardClick(Number(el.dataset.id))),
    );
    document.querySelectorAll(".char.targetable").forEach((el) =>
      el.addEventListener("click", () => {
        const [p, c] = el.dataset.ref.split("-").map(Number);
        playSelected({ p, c });
      }),
    );
    document.querySelectorAll(".player-panel.targetable .panel-head").forEach((el) =>
      el.addEventListener("click", () => playSelected(Number(el.parentElement.dataset.player))),
    );
  }

  function onCardClick(id) {
    if (!myTurn()) {
      const card = state.players[viewer()].hand.find((c) => c.id === id);
      if (card) toast(state.current === viewer() ? "Hold on…" : "It's not your turn yet.");
      return;
    }
    const card = state.players[state.current].hand.find((c) => c.id === id);
    if (!card) return;
    if (ui.trading) return toggleTradeCard(id);
    if (!E.isPlayable(state, card)) {
      toast(whyNot(card));
      return;
    }
    if (ui.selected === id) {
      // second click on a no-target card plays it
      const tg = E.targetsFor(state, card);
      if (tg.kind === "none" || (tg.kind === "opponent" && tg.options.length === 1)) return playSelected();
      ui.selected = null;
      render();
      return;
    }
    SFX.play("card");
    ui.selected = id;
    const tg = E.targetsFor(state, card);
    if (tg.kind === "donors") {
      render();
      openAbsorb(card);
      return;
    }
    // a single valid target? still let the player confirm by clicking it
    render();
  }

  function playSelected(target) {
    const card = selectedCard();
    if (!card) return;
    const tg = E.targetsFor(state, card);
    if (tg.kind === "donors") return openAbsorb(card);
    const action = { type: "play", cardId: card.id };
    if (target != null) action.target = target;
    else if (tg.kind === "opponent") action.target = tg.options[0];
    apply(action);
  }

  function pass() {
    if (!myTurn()) return;
    apply({ type: "pass" });
  }

  // The free trade: discard 2 cards, draw 1, any time on your turn.
  function startTrade() {
    if (!myTurn() || state.pending || !E.canTrade(state)) return;
    SFX.play("card");
    ui.selected = null;
    ui.trading = [];
    closeModal();
    render();
  }

  function toggleTradeCard(id) {
    const i = ui.trading.indexOf(id);
    if (i >= 0) ui.trading.splice(i, 1);
    else if (ui.trading.length < E.TRADE_COST) ui.trading.push(id);
    else {
      toast(`You can only trade ${E.TRADE_COST} cards. Tap one to put it back.`);
      return;
    }
    SFX.play("card");
    render();
  }

  function confirmTrade() {
    if (!ui.trading || ui.trading.length !== E.TRADE_COST) return;
    apply({ type: "trade", cardIds: ui.trading.slice() });
  }

  function cancelSelection() {
    if (ui.trading) {
      ui.trading = null;
      render();
      return;
    }
    if (ui.selected == null) return;
    ui.selected = null;
    closeModal();
    render();
  }

  // ---------------------------------------------------------- modals -----

  /**
   * Open the one window. Every window has the same parts (design system:
   * head with the title and a close button, a body, and a foot of buttons).
   * o: { title, body, foot, size: "narrow" | "wide", cls, closable }
   */
  function openModal(kind, key, o) {
    ui.modal = { kind, key };
    const card = $("#modal-card");
    card.className = `hg-modal${o.size ? ` hg-modal--${o.size}` : ""} modal-${kind} ${o.cls || ""}`;
    card.innerHTML =
      (o.title != null
        ? `<div class="hg-modal-head"><h2>${o.title}</h2>${o.closable ? `<button class="hg-icon-btn" data-act="close" aria-label="Close">${HG.icon("close")}</button>` : ""}</div>`
        : "") +
      `<div class="hg-modal-body">${o.body || ""}</div>` +
      (o.foot ? `<div class="hg-modal-foot">${o.foot}</div>` : "");
    $("#modal").classList.remove("hidden");
    const focus = card.querySelector("[autofocus]") || card.querySelector(".hg-btn--primary");
    if (focus) focus.focus();
    return card;
  }
  /** Reaction and absorb windows belong to the turn; the rest can be closed any time. */
  function modalClosable() {
    return ui.modal && ["rules", "menu", "settings", "confirm"].includes(ui.modal.kind);
  }
  function closeAppModal() {
    closeModal();
    if (state) syncModal();
  }
  function closeModal() {
    ui.modal = null;
    $("#modal").classList.add("hidden");
    $("#modal-card").innerHTML = "";
  }

  /** Keep the modal in step with the state (reaction prompts come and go). */
  function syncModal() {
    const reacting = state.phase === "play" && state.pending && state.pending.awaiting && canAct();
    if (reacting) {
      const a = state.pending.awaiting;
      const key = `${state.turn}-${a.p}-${a.c}-${state.pending.queue.length}-${state.log.length}`;
      if (!ui.modal || ui.modal.key !== key) openReaction(key);
      return;
    }
    if (ui.modal && ui.modal.kind === "reaction") closeModal();
    if (ui.modal && ui.modal.kind === "absorb" && !selectedCard()) closeModal();
  }

  function openReaction(key) {
    const pend = state.pending;
    const t = pend.awaiting;
    const atk = state.players[pend.attacker.p].chars[pend.attacker.c];
    const tgt = state.players[t.p].chars[t.c];
    const hand = state.players[t.p].hand;
    const dodges = E.countByType(hand, "dodge");
    const counters = E.countByType(hand, "counter");
    const hit = E.hitDamage(state, t);
    const after = Math.max(0, tgt.hp - hit);
    const more = pend.queue.length - 1;
    const atkAfter = Math.max(0, atk.hp - pend.dmg);
    SFX.play("alert");
    const card = openModal("reaction", key, {
      title: "Incoming attack!",
      cls: "react",
      body: `<div class="react-head">
        <div class="react-vs">
          ${charPortrait(atk.key)}<span class="vs-arrow">⚔➜</span>${charPortrait(tgt.key)}
        </div>
        <p><b>${atk.name}</b>'s <b>${pend.card}</b> hits <b>${tgt.name}</b> for <b class="dmg">${hit}</b> damage${hit < pend.dmg ? ` <span class="muted">(${pend.dmg - hit} blocked by Guardian)</span>` : ""}.</p>
        <p class="muted">${tgt.name}: ${tgt.hp} → <b class="${after === 0 ? "dmg" : ""}">${after === 0 ? "KO!" : after}</b>${more > 0 ? ` · ${more} more ${more === 1 ? "target" : "targets"} after this` : ""}</p>
      </div>
      <div class="react-options">
        <button class="react-btn dodge" data-choice="dodge" ${dodges ? "" : "disabled"}>
          <span class="ri">${ICONS.dodge}</span><b>Dodge</b><small>Take no damage</small><em>${dodges} in hand · D</em></button>
        <button class="react-btn counter" data-choice="counter" ${counters ? "" : "disabled"}>
          <span class="ri">${ICONS.counter}</span><b>Counter</b><small>${atk.isKO ? "Attacker is already down" : `${atk.name} takes ${pend.dmg}${atkAfter === 0 ? " — KO!" : ""}`}</small><em>${counters} in hand · C</em></button>
        <button class="react-btn none" data-choice="none">
          <span class="ri">♥</span><b>Take it</b><small>Save your cards</small><em>N</em></button>
      </div>`,
    });
    card.querySelectorAll(".react-btn").forEach((b) =>
      b.addEventListener("click", () => react(b.dataset.choice)),
    );
  }

  function react(choice) {
    if (!state.pending || !canAct()) return;
    const hand = state.players[state.pending.awaiting.p].hand;
    if (choice !== "none" && !E.countByType(hand, choice)) return;
    closeModal();
    apply({ type: "react", choice });
  }

  function openAbsorb(card) {
    const def = E.cardDef(card);
    const actor = E.currentActor(state);
    const cap = E.cardPower(def, actor);
    const tg = E.targetsFor(state, card);
    const values = {};
    tg.options.forEach((o) => (values[o.c] = 0));
    const me = state.current;
    const el = openModal("absorb", `absorb-${card.id}`, {
      title: `${ICONS.absorb} ${def.name}`,
      cls: "absorb",
      body: `<p class="muted">${actor.name} takes on up to <b>${cap}</b> damage from injured allies, healing them.</p>
      <div class="absorb-rows">
        ${tg.options
          .map((o) => {
            const ch = state.players[me].chars[o.c];
            return `<div class="absorb-row" data-c="${o.c}">
              ${charPortrait(ch.key, "tiny")}
              <div class="ab-name"><b>${ch.name}</b><small>${ch.hp}/${ch.maxHP} HP · ${o.max} damage</small></div>
              <div class="hg-stepper">
                <button class="minus" aria-label="Less for ${esc(ch.name)}">${HG.icon("minus")}</button>
                <span class="hg-stepper-val val">0</span>
                <button class="plus" aria-label="More for ${esc(ch.name)}">${HG.icon("plus")}</button>
                <button class="max" aria-label="As much as possible for ${esc(ch.name)}">max</button>
              </div>
            </div>`;
          })
          .join("")}
      </div>
      <div class="absorb-summary"></div>`,
      foot: `<button class="hg-btn hg-btn--ghost" data-act="cancel">Cancel</button>
        <button class="hg-btn hg-btn--primary" data-act="ok">Absorb</button>`,
    });
    const total = () => Object.values(values).reduce((a, b) => a + b, 0);
    const refresh = () => {
      const t = total();
      el.querySelectorAll(".absorb-row").forEach((row) => {
        const c = Number(row.dataset.c);
        const max = tg.options.find((o) => o.c === c).max;
        row.querySelector(".val").textContent = values[c];
        row.querySelector(".minus").disabled = values[c] <= 0;
        row.querySelector(".plus").disabled = values[c] >= max || t >= cap;
        row.querySelector(".max").disabled = values[c] >= max || t >= cap;
      });
      const after = actor.hp - t;
      el.querySelector(".absorb-summary").innerHTML = `Absorbing <b>${t}</b> / ${cap} · ${actor.name}: ${actor.hp} → <b class="${after < 1 ? "dmg" : ""}">${after < 1 ? "KO!" : after}</b>${after < 1 ? '<div class="warn-line">⚠ This will knock out ' + actor.name + "!</div>" : ""}`;
      el.querySelector('[data-act="ok"]').disabled = t === 0;
    };
    el.querySelectorAll(".absorb-row").forEach((row) => {
      const c = Number(row.dataset.c);
      const max = tg.options.find((o) => o.c === c).max;
      row.querySelector(".minus").addEventListener("click", () => {
        values[c] = Math.max(0, values[c] - 1);
        refresh();
      });
      row.querySelector(".plus").addEventListener("click", () => {
        if (total() < cap) values[c] = Math.min(max, values[c] + 1);
        refresh();
      });
      row.querySelector(".max").addEventListener("click", () => {
        values[c] = Math.min(max, values[c] + (cap - total()));
        refresh();
      });
    });
    // sensible default: fill from the most injured ally, without KO-ing the actor
    AI.absorbPlan(state, card).forEach((d) => (values[d.c] = d.amt));
    refresh();
    el.querySelector('[data-act="cancel"]').addEventListener("click", cancelSelection);
    el.querySelector('[data-act="ok"]').addEventListener("click", () => {
      const donors = Object.entries(values)
        .filter(([, v]) => v > 0)
        .map(([c, amt]) => ({ c: Number(c), amt }));
      closeModal();
      apply({ type: "play", cardId: card.id, donors });
    });
  }

  function openRules() {
    const cardRows = E.CARDS.map(
      (c) => `<tr><td><span class="mini-chip g-${E.TYPE_INFO[c.type].group}">${ICONS[c.type]}</span> ${c.name}</td><td>${c.count}</td><td>${E.describe(c)}</td></tr>`,
    ).join("");
    const charRows = E.CHARACTERS.map(
      (c) => `<tr><td class="nowrap">${charPortrait(c.key, "tiny")} <b>${c.name}</b></td><td>${c.hp}</td><td>${c.str}</td><td>${c.mag}</td><td><b>${E.ABILITIES[c.key].name}.</b> <span class="muted">${E.ABILITIES[c.key].text(state ? state.players.length : 0)}</span></td></tr>`,
    ).join("");
    openModal("rules", "rules", {
      title: "How to play",
      size: "wide",
      closable: true,
      body: `<div class="rules hg-prose">
        <p><b>Goal:</b> be the last player with a champion still standing.</p>
        <ol>
          <li><b>Draft.</b> Players take turns picking champions: 3 each with 2 players, 2 each with 3 or 4 players. Whoever picks last goes first.</li>
          <li><b>Deal.</b> The 100-card deck is shuffled and everyone gets 5 cards.</li>
          <li><b>Your turn.</b> Each of your standing champions acts once, from left to right: play one card or skip. <b>STR</b> powers attacks, <b>MAG</b> powers heals, absorbs and revives.</li>
          <li><b>Trade (free).</b> Any time on your turn, discard 2 cards to draw 1. It doesn't use up a champion's action, and you can do it more than once.</li>
          <li><b>Quick actions.</b> <i>Dodge</i> and <i>Counter</i> can't be played on your turn. When one of your champions is attacked you'll be asked whether to use one.</li>
          <li><b>End of turn.</b> Draw back up to 5 cards, or draw 1 if you already have 5 or more.</li>
          <li><b>KO.</b> A champion at 0 HP is knocked out. They can't act or be healed, only revived.</li>
        </ol>
        <h3>Keys</h3>
        <div class="hg-keys">
          <span><kbd class="hg-kbd">1</kbd>–<kbd class="hg-kbd">9</kbd></span><span>Select a card</span>
          <kbd class="hg-kbd">Enter</kbd><span>Play the selected card</span>
          <kbd class="hg-kbd">S</kbd><span>Skip this champion</span>
          <kbd class="hg-kbd">T</kbd><span>Trade 2 for 1</span>
          <span><kbd class="hg-kbd">D</kbd> <kbd class="hg-kbd">C</kbd> <kbd class="hg-kbd">N</kbd></span><span>React: dodge, counter, or take it</span>
          <kbd class="hg-kbd">R</kbd><span>Pick a champion for me (in the draft)</span>
          <span><kbd class="hg-kbd">Ctrl</kbd>+<kbd class="hg-kbd">Z</kbd> / <kbd class="hg-kbd">Y</kbd></span><span>Undo / redo</span>
          <kbd class="hg-kbd">Esc</kbd><span>Close a window or the log, cancel, or open the menu</span>
          <kbd class="hg-kbd">L</kbd><span>Battle log</span>
          <kbd class="hg-kbd">M</kbd><span>Sound on or off</span>
          <kbd class="hg-kbd">?</kbd><span>How to play</span>
        </div>
        <h3>Champions</h3>
        <table class="ref"><thead><tr><th></th><th>HP</th><th>STR</th><th>MAG</th><th>Ability</th></tr></thead><tbody>${charRows}</tbody></table>
        <p class="muted">In 3–4 player games every champion starts with +${E.TUNING.ffaHpBonus} HP.</p>
        <h3>Action cards</h3>
        <table class="ref"><thead><tr><th>Card</th><th>Qty</th><th>Effect</th></tr></thead><tbody>${cardRows}</tbody></table>
      </div>`,
      foot: `<button class="hg-btn hg-btn--primary" data-act="close">Got it</button>`,
    });
  }

  // The in-game Menu, in the order every Hatch game uses.
  function openMenu() {
    if (!state) return;
    const over = state.phase === "over";
    openModal("menu", "menu", {
      title: "Menu",
      size: "narrow",
      closable: true,
      body: `<div class="hg-menu-list">
        <button class="hg-btn hg-btn--primary hg-btn--lg" data-act="close" autofocus>${HG.icon("play")}Resume</button>
        ${over ? `<button class="hg-btn hg-btn--lg" data-act="results">${HG.icon("trophy")}Results</button>` : ""}
        <button class="hg-btn" data-act="rules">${HG.icon("book")}How to play</button>
        <button class="hg-btn" data-act="log">${HG.icon("log")}Battle log</button>
        <button class="hg-btn" data-act="settings">${HG.icon("settings")}Settings</button>
        <button class="hg-btn" data-act="restart">${HG.icon("refresh")}Restart game</button>
        <button class="hg-btn hg-btn--ghost" data-act="main-menu">${HG.icon("exit")}Main menu${over ? "" : ' <span class="hg-menu-note">(your battle is saved)</span>'}</button>
      </div>`,
    });
  }

  function openSettings() {
    const back = !!(ui.modal && ui.modal.kind === "menu");
    openModal("settings", "settings", {
      title: "Settings",
      closable: true,
      body: `<div class="hg-set-row">
          <div class="hg-set-text"><b>Sound</b><span>Effects for every card and hit. Key: M.</span></div>
          <label class="hg-switch"><input type="checkbox" data-set="sound"${SFX.muted ? "" : " checked"} aria-label="Sound" /><span></span></label>
        </div>
        <div class="hg-set-row">
          <div class="hg-set-text"><b>Computer speed</b><span>How long computer players take over each move.</span></div>
          <div class="hg-seg" role="radiogroup" aria-label="Computer speed">${SPEEDS.map(
            (sp, i) => `<button data-set="speed" data-val="${i}" role="radio" class="${ui.speed === i ? "on" : ""}" aria-checked="${ui.speed === i}">${sp.name}</button>`,
          ).join("")}</div>
        </div>`,
      foot: `<button class="hg-btn hg-btn--primary" data-act="${back ? "menu-back" : "close"}">Done</button>`,
    });
  }

  let pendingConfirm = null;
  function confirmBox(title, text, okLabel, onOk) {
    pendingConfirm = onOk;
    openModal("confirm", "confirm", {
      title: esc(title),
      size: "narrow",
      closable: true,
      body: `<p>${text}</p>`,
      foot: `<button class="hg-btn hg-btn--ghost" data-act="close">Cancel</button>
        <button class="hg-btn hg-btn--primary" data-act="confirm-ok" autofocus>${esc(okLabel)}</button>`,
    });
  }

  /** Buttons inside the menu, settings and confirm windows. */
  function onModalClick(e) {
    const t = e.target;
    if (t.id === "modal") {
      if (modalClosable()) closeAppModal();
      return;
    }
    const set = t.closest("button[data-set]");
    if (set && set.dataset.set === "speed") {
      ui.speed = Number(set.dataset.val);
      try {
        localStorage.setItem("rbc_speed", String(ui.speed));
      } catch (err) {}
      document.querySelectorAll('[data-set="speed"]').forEach((b) => {
        const on = b === set;
        b.classList.toggle("on", on);
        b.setAttribute("aria-checked", on);
      });
      return;
    }
    const btn = t.closest("[data-act]");
    if (!btn) return;
    const a = btn.dataset.act;
    if (a === "close") return closeAppModal();
    if (a === "menu-back") return openMenu();
    if (a === "rules") return openRules();
    if (a === "settings") return openSettings();
    if (a === "results") {
      closeModal();
      return showVictory();
    }
    if (a === "log") {
      closeModal();
      return toggleLog(true);
    }
    if (a === "main-menu") return goToMenu();
    if (a === "restart")
      return confirmBox("Restart the game?", "Start a new draft with the same players.", "Restart", () => {
        closeModal();
        rematch();
      });
    if (a === "confirm-ok") {
      const cb = pendingConfirm;
      pendingConfirm = null;
      closeModal();
      if (cb) cb();
    }
  }

  // -------------------------------------------------------- animation ----

  function charEl(p, c) {
    return document.querySelector(`.char[data-ref="${p}-${c}"]`);
  }

  function floatText(el, text, cls) {
    if (!el) return;
    const f = document.createElement("div");
    f.className = `float ${cls}`;
    f.textContent = text;
    el.appendChild(f);
    setTimeout(() => f.remove(), 1400);
  }

  function flash(el, cls, ms) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms || 600);
  }

  function showcase(ev) {
    const sc = $("#showcase");
    const pl = state.players[ev.p];
    const ch = pl.chars[ev.c];
    if (window.innerWidth < 1100) return;
    sc.innerHTML = `<div class="showcase-inner">
      <div class="sc-who"><span class="pcolor p${ev.p}">${esc(pl.name)}</span> · ${ch ? ch.name : ""}</div>
      <div class="card big">${cardFace({ key: ev.key }, ch)}</div>
    </div>`;
    flash(sc, "show", 1500 * Math.max(speedF(), 0.6));
  }

  async function animate(events) {
    const v = viewer();
    let stagger = 0;
    for (const ev of events) {
      switch (ev.type) {
        case "play":
          showcase(ev);
          SFX.play("card");
          break;
        case "damage": {
          const el = charEl(ev.p, ev.c);
          floatText(el, `−${ev.amount}`, "dmg");
          flash(el, "hit", 500);
          SFX.play(ev.amount >= 8 ? "bigHit" : "hit");
          if (ev.amount >= 8) flash(document.querySelector("#screen-battle"), "quake", 400);
          stagger = 140;
          break;
        }
        case "heal":
          floatText(charEl(ev.p, ev.c), `+${ev.amount}`, "heal");
          flash(charEl(ev.p, ev.c), "healed", 800);
          SFX.play("heal");
          stagger = 100;
          break;
        case "ko":
          flash(charEl(ev.p, ev.c), "just-ko", 900);
          floatText(charEl(ev.p, ev.c), "KO!", "ko");
          SFX.play("ko");
          stagger = 250;
          break;
        case "revive":
          flash(charEl(ev.p, ev.c), "revived", 1200);
          floatText(charEl(ev.p, ev.c), `Revived! ${ev.amount}`, "heal");
          SFX.play("revive");
          break;
        case "dodge":
          showcase({ p: ev.p, c: ev.c, key: "dodge" });
          flash(charEl(ev.p, ev.c), "dodged", 700);
          floatText(charEl(ev.p, ev.c), "DODGE!", "dodge");
          SFX.play("dodge");
          stagger = 200;
          break;
        case "counter":
          showcase({ p: ev.p, c: ev.c, key: "counter" });
          flash(charEl(ev.p, ev.c), "countering", 700);
          floatText(charEl(ev.p, ev.c), "COUNTER!", "counter");
          SFX.play("counter");
          stagger = 250;
          break;
        case "absorb":
          flash(charEl(ev.p, ev.c), "absorbing", 900);
          break;
        case "ability":
          floatText(charEl(ev.p, ev.c), `${ev.name}!`, "ability");
          flash(charEl(ev.p, ev.c), "countering", 700);
          SFX.play("counter");
          stagger = 180;
          break;
        case "discard":
          SFX.play("trick");
          if (ev.p === v) toast(`You were forced to discard ${ev.keys.join(" and ")}.`, "bad");
          else toast(`${state.players[ev.p].name} discards ${ev.keys.join(" and ")}.`);
          break;
        case "steal": {
          SFX.play("trick");
          if (ev.to === v) {
            const c = state.players[v].hand.find((x) => x.id === ev.cardId);
            toast(`You stole ${c ? E.cardDef(c).name : "a card"}!`, "good");
          } else if (ev.from === v) toast(`${state.players[ev.to].name} stole a card from you!`, "bad");
          else toast(`${state.players[ev.to].name} steals from ${state.players[ev.from].name}.`);
          break;
        }
        case "trade":
          SFX.play("card");
          if (ev.p !== v) toast(`${state.players[ev.p].name} trades ${ev.names.join(" and ")} for a fresh card.`);
          break;
        case "reshuffle":
          toast("Deck empty — discard pile reshuffled.");
          break;
        case "turnStart":
          flash($("#banner"), "pop", 900);
          SFX.play("turn");
          break;
        case "eliminated":
          toast(`${state.players[ev.p].name} is out of the battle!`, "bad");
          break;
        case "gameOver":
          break;
        case "pick":
          if (state.players[ev.p].kind === "cpu") SFX.play("pick");
          flash(document.querySelector(`.draft-card[data-key="${ev.key}"]`), "picked", 700);
          break;
        default:
          break;
      }
      if (stagger) {
        await wait(stagger * Math.max(speedF(), 0.4));
        stagger = 0;
      }
    }
  }

  function showVictory() {
    if (!state || state.phase !== "over") return;
    const w = state.winner;
    const humanWon = w != null && state.players[w].kind === "human";
    const anyHuman = humans().length > 0;
    $("#victory-title").innerHTML =
      w == null ? "It's a draw!" : `${esc(state.players[w].name)} wins!`;
    $("#victory .hg-results-hero").className = `hg-results-hero${w == null ? "" : ` hg-p${w}`}`;
    $("#victory-sub").textContent =
      w == null
        ? "No champion is left standing."
        : !anyHuman || humanWon
          ? `Victory in ${state.turn} turns.`
          : `Defeat after ${state.turn} turns. Your champions fought bravely.`;
    // MVP + stats
    const rows = [];
    let mvp = null;
    state.players.forEach((pl, p) =>
      pl.chars.forEach((ch, c) => {
        const st = state.stats[`${p}-${c}`] || { dmg: 0, heal: 0, ko: 0 };
        const score = st.dmg + st.heal * 0.6 + st.ko * 6;
        if (!mvp || score > mvp.score) mvp = { p, c, ch, st, score };
        rows.push(`<tr class="${ch.isKO ? "fallen" : ""}"><td>${charPortrait(ch.key, "tiny")} ${ch.name}</td><td class="pcolor p${p}">${esc(pl.name)}</td><td>${st.dmg}</td><td>${st.heal}</td><td>${st.ko}</td><td>${ch.isKO ? "KO" : `${ch.hp}/${ch.maxHP}`}</td></tr>`);
      }),
    );
    $("#victory-stats").innerHTML = `
      ${mvp && mvp.score > 0 ? `<div class="mvp">${charPortrait(mvp.ch.key)}<div><small>MVP</small><b>${mvp.ch.name}</b><span class="muted">${mvp.st.dmg} damage · ${mvp.st.heal} healed · ${mvp.st.ko} KO${mvp.st.ko === 1 ? "" : "s"}</span></div></div>` : ""}
      <div class="hg-table-wrap"><table class="hg-table stats"><thead><tr><th data-short="Hero">Champion</th><th>Player</th><th>Dmg</th><th>Heal</th><th>KOs</th><th>HP</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
    $("#victory").classList.remove("hidden");
    $("#victory").classList.toggle("defeat", anyHuman && !humanWon);
    $("#btn-rematch").focus();
    if (!anyHuman || humanWon) {
      SFX.play("win");
      confetti();
    } else SFX.play("lose");
  }

  function confetti() {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = document.createElement("div");
    box.className = "hg-confetti";
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 5000);
    const colors = ["#f6c453", "#ef5b5b", "#4fc3f7", "#7ee08a", "#b48cff", "#ffffff"];
    for (let i = 0; i < 90; i++) {
      const s = document.createElement("i");
      s.style.left = `${Math.random() * 100}%`;
      s.style.background = colors[i % colors.length];
      s.style.animationDelay = `${Math.random() * 0.8}s`;
      s.style.animationDuration = `${2.2 + Math.random() * 1.8}s`;
      s.style.setProperty("--drift", `${(Math.random() - 0.5) * 200}px`);
      s.style.setProperty("--spin", `${Math.random() * 720 - 360}deg`);
      box.appendChild(s);
    }
  }

  // -------------------------------------------------------- wiring -------

  let logOpen = false;
  function toggleLog(force) {
    logOpen = force != null ? force : !logOpen;
    document.body.classList.toggle("hg-drawer-open", !!state && logOpen);
    $("#log-panel").classList.toggle("is-open", !!state && logOpen);
    $("#btn-log").setAttribute("aria-expanded", logOpen);
    // Remember the choice only where the log sits beside the table. Below 1100px it covers
    // the table, so it always starts closed there.
    if (window.innerWidth >= 1100) {
      try {
        localStorage.setItem("rbc_log_open", logOpen ? "1" : "0");
      } catch (e) {}
    }
  }

  function onKey(e) {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === "z") {
      e.preventDefault();
      return e.shiftKey ? redo() : undo();
    }
    if ((e.ctrlKey || e.metaKey) && k === "y") {
      e.preventDefault();
      return redo();
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === "escape") {
      // Close the top window, then the results, then the log, then cancel a
      // selection, then open the menu.
      if (ui.modal && ui.modal.kind === "absorb") return cancelSelection();
      if (ui.modal) return modalClosable() ? closeAppModal() : undefined;
      if (!$("#victory").classList.contains("hidden")) return $("#victory").classList.add("hidden");
      if (state && logOpen && window.innerWidth < 1100) return toggleLog(false);
      if (ui.selected != null || ui.trading) return cancelSelection();
      if (state && $("#curtain").classList.contains("hidden")) openMenu();
      return;
    }
    if (ui.modal && modalClosable()) return;
    if (k === "?" || (k === "/" && e.shiftKey)) return openRules();
    if (!state) return;
    if (k === "m") return toggleSound();
    if (k === "l") return toggleLog();
    if (!$("#curtain").classList.contains("hidden") && (k === "enter" || k === " ")) {
      e.preventDefault();
      return reveal();
    }
    if (ui.modal && ui.modal.kind === "reaction") {
      if (k === "d") return react("dodge");
      if (k === "c") return react("counter");
      if (k === "n") return react("none");
      return;
    }
    if (ui.modal) return;
    if (state.phase === "draft") {
      if (k === "r") $("#btn-random-pick").click();
      return;
    }
    if (!myTurn()) return;
    if (/^[1-9]$/.test(k)) {
      const card = state.players[state.current].hand[Number(k) - 1];
      if (card) onCardClick(card.id);
      return;
    }
    if (k === "t") return ui.trading ? cancelSelection() : startTrade();
    if (ui.trading) {
      if (k === "enter" || k === " ") {
        e.preventDefault();
        confirmTrade();
      }
      return;
    }
    if (k === "s" || k === "p") return pass();
    if (k === "enter" || k === " ") {
      e.preventDefault();
      const card = selectedCard();
      if (!card) return;
      const tg = E.targetsFor(state, card);
      if (tg.kind === "none" || (tg.kind === "opponent" && tg.options.length === 1)) playSelected();
      else if (tg.options.length === 1 && tg.kind !== "donors") playSelected(tg.options[0]);
    }
  }

  function toggleSound() {
    SFX.toggle();
    updateTopbar();
    toast(SFX.muted ? "Sound off" : "Sound on");
  }

  function reveal() {
    ui.revealed = decider();
    render();
  }

  function init() {
    // setup screen
    document.querySelectorAll("#player-count button").forEach((b) =>
      b.addEventListener("click", () => {
        ui.setup.n = Number(b.dataset.n);
        saveSetup();
        renderSetup();
      }),
    );
    $("#btn-start").addEventListener("click", () => {
      SFX.play("turn");
      startNewGame();
    });
    $("#btn-setup-back").addEventListener("click", () => goToMenu());

    // title screen
    $("#btn-continue").addEventListener("click", resume);
    $("#btn-new").addEventListener("click", () => goToMenu("setup"));
    $("#btn-how").addEventListener("click", openRules);
    $("#btn-title-settings").addEventListener("click", openSettings);

    // draft
    $("#btn-random-pick").addEventListener("click", () => {
      if (!state || state.phase !== "draft") return;
      const key = state.pool[Math.floor(Math.random() * state.pool.length)];
      pick(key);
    });

    // battle controls
    $("#btn-pass").addEventListener("click", pass);
    $("#btn-play").addEventListener("click", () => (state.phase === "over" ? showVictory() : ui.trading ? confirmTrade() : playSelected()));
    $("#btn-trade").addEventListener("click", startTrade);
    $("#btn-cancel").addEventListener("click", cancelSelection);
    $("#btn-reveal").addEventListener("click", reveal);

    // topbar
    $("#btn-undo").addEventListener("click", undo);
    $("#btn-redo").addEventListener("click", redo);
    $("#btn-sound").addEventListener("click", toggleSound);
    $("#btn-log").addEventListener("click", () => toggleLog());
    $("#btn-log-close").addEventListener("click", () => toggleLog(false));
    $("#btn-rules").addEventListener("click", openRules);
    $("#btn-settings").addEventListener("click", openSettings);
    $("#btn-menu").addEventListener("click", openMenu);

    // results
    $("#btn-rematch").addEventListener("click", rematch);
    $("#btn-view-board").addEventListener("click", () => $("#victory").classList.add("hidden"));
    $("#btn-new-game").addEventListener("click", () => goToMenu("setup"));
    $("#btn-results-menu").addEventListener("click", () => goToMenu());
    $("#modal").addEventListener("click", onModalClick);
    $("#modal").addEventListener("change", (e) => {
      if (e.target.matches('[data-set="sound"]') && e.target.checked === SFX.muted) toggleSound();
    });

    document.addEventListener("keydown", onKey);

    let open = window.innerWidth >= 1280;
    try {
      const v = localStorage.getItem("rbc_log_open");
      if (v != null) open = v === "1";
    } catch (e) {}
    if (window.innerWidth < 1100) open = false;
    toggleLog(open);

    // Every Hatch game opens on its title screen; Continue picks up a saved battle.
    goToMenu();
  }

  // test / debugging hooks
  window.RBC.app = {
    get state() {
      return state;
    },
    apply,
    undo,
    redo,
    /** Load an arbitrary engine state (debugging/tests). */
    load(s) {
      clearTimeout(ui.timer);
      state = s;
      history = [];
      redoStack = [];
      ui.selected = null;
      ui.trading = null;
      ui.revealed = null;
      ui.victoryShown = s.phase === "over";
      closeModal();
      $("#victory").classList.add("hidden");
      save();
      showScreen();
      render();
      schedule();
    },
    engine: E,
    viewer,
    canAct,
    goToMenu,
    startNewGame,
    get setup() {
      return ui.setup;
    },
  };

  init();
})();
