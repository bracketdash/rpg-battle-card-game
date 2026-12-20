/*
 * End-to-end UI test: loads index.html in jsdom, drafts, and plays a whole
 * game through the real DOM (clicking cards, targets and reaction buttons)
 * against a CPU opponent.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const { battle } = require("./helpers");

const ROOT = path.join(__dirname, "..");
const SCRIPTS = ["hg/hatch-games.js", "js/engine.js", "js/ai.js", "js/sound.js", "js/ui.js"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function boot(preset) {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").replace(/<script src=[^>]+><\/script>/g, "");
  const dom = new JSDOM(html, { url: "http://localhost/", runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom;
  window.localStorage.setItem("rbc_speed", "2"); // fastest CPU
  window.localStorage.setItem("rbc_muted", "1");
  if (preset) preset(window);
  SCRIPTS.forEach((f) => window.eval(fs.readFileSync(path.join(ROOT, f), "utf8")));
  return window;
}

async function until(fn, ms = 8000, step = 20) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return true;
    await sleep(step);
  }
  return false;
}

/** Take one human decision through the DOM. Returns false if nothing to do. */
function humanStep(window) {
  const $ = (s) => window.document.querySelector(s);
  const curtain = $("#curtain");
  if (!curtain.classList.contains("hidden")) {
    $("#btn-reveal").click();
    return true;
  }
  const app = window.RBC.app;
  if (!app.canAct()) return false;
  const react = $(".react-btn.dodge:not([disabled])") || $('.react-btn[data-choice="none"]');
  if (react && !$("#modal").classList.contains("hidden")) {
    react.click();
    return true;
  }
  const absorbOk = $('#modal [data-act="ok"]');
  if (absorbOk && !$("#modal").classList.contains("hidden")) {
    if (absorbOk.disabled) {
      // The suggested amounts are all 0 (it would KO the actor): take some on, or back out and skip.
      const plus = $("#modal .absorb-row .plus:not([disabled])");
      if (plus) plus.click();
      else {
        $('#modal [data-act="cancel"]').click();
        $("#btn-pass").click();
      }
      return true;
    }
    absorbOk.click();
    return true;
  }
  const target = $(".char.targetable") || $(".player-panel.targetable .panel-head");
  if (target) {
    target.click();
    return true;
  }
  const play = $("#btn-play:not(.hidden)");
  if (play) {
    play.click();
    return true;
  }
  const card = $("#hand .card.playable");
  if (card) {
    card.click();
    return true;
  }
  $("#btn-pass").click();
  return true;
}

test("title → setup → draft → full battle through the DOM → results", { timeout: 120000 }, async () => {
  const window = boot();
  const $ = (s) => window.document.querySelector(s);
  assert.equal($("#screen-title").classList.contains("hidden"), false, "starts on the title screen");
  assert.equal($("#screen-setup").classList.contains("hidden"), true);
  assert.ok($("#btn-continue").classList.contains("hidden"), "nothing to continue yet");
  $("#btn-new").click();
  assert.equal($("#screen-setup").classList.contains("hidden"), false, "New game opens the setup screen");
  assert.equal(window.document.querySelectorAll(".seat").length, 2);

  $("#btn-start").click();
  assert.equal($("#screen-draft").classList.contains("hidden"), false, "draft screen shown");
  assert.equal(window.document.querySelectorAll(".draft-card").length, 8);
  assert.equal(window.document.querySelectorAll(".draft-card.pickable").length, 8);

  // human picks by clicking; CPU picks on its own
  for (let i = 0; i < 3; i++) {
    assert.ok(await until(() => window.document.querySelector(".draft-card.pickable")), "a pick is available");
    window.document.querySelector(".draft-card.pickable").click();
  }
  assert.ok(await until(() => window.RBC.app.state.phase === "play"), "battle starts after the draft");
  assert.equal($("#screen-battle").classList.contains("hidden"), false);
  assert.equal(window.document.querySelectorAll("#me .char").length, 3);
  assert.equal(window.document.querySelectorAll("#opponents .char").length, 3);

  let steps = 0;
  while (window.RBC.app.state.phase !== "over" && steps < 3000) {
    if (!humanStep(window)) await sleep(15);
    else steps++;
    await sleep(1);
  }
  assert.equal(window.RBC.app.state.phase, "over", "the game finishes");
  assert.ok(await until(() => !$("#victory").classList.contains("hidden"), 5000), "victory screen appears");
  assert.match($("#victory-title").textContent, /wins|draw/i);
  assert.ok(window.document.querySelectorAll("#victory-stats tbody tr").length === 6);

  // rematch goes straight back to the draft with the same players
  $("#btn-rematch").click();
  assert.equal(window.RBC.app.state.phase, "draft");
  window.close();
});

test("selecting a card highlights valid targets (Guardian applies); undo restores the previous state", async () => {
  const window = boot();
  const { engine: E } = window.RBC;
  let s = E.createGame({ seed: 9, players: [{ name: "Hero", kind: "human" }, { name: "Bot", kind: "cpu" }] });
  for (const k of ["vex", "sera", "kalen", "gideon", "anya", "mystra"]) s = E.dispatch(s, { type: "pick", key: k });
  s = E.clone(s);
  s.current = 0;
  s.actor = 0;
  s.actorPtr = 0;
  // deterministic hand: an Attack and a Heal; opponent holds nothing
  const take = (key) => s.deck.splice(s.deck.findIndex((c) => c.key === key), 1)[0];
  s.discard.push(...s.players[0].hand.splice(0), ...s.players[1].hand.splice(0));
  s.players[0].hand.push(take("attack2"), take("heal1"));
  window.RBC.app.load(s);
  const doc = window.document;

  const cards = doc.querySelectorAll("#hand .card");
  assert.equal(cards.length, 2);
  assert.ok(cards[0].classList.contains("playable"), "attack is playable");
  assert.ok(!cards[1].classList.contains("playable"), "heal is not (nobody is hurt)");
  assert.match(cards[0].textContent, /8/, "card shows Vex's real damage (STR 4 × 2)");

  cards[0].click();
  assert.equal(doc.querySelectorAll(".char.targetable").length, 1, "Sera's Guardian leaves only her targetable");
  assert.match(doc.querySelector("#prompt").textContent, /guarding/);
  assert.equal(doc.querySelectorAll("#me .char.targetable").length, 0);

  doc.querySelector('.char.targetable[data-ref="1-0"]').click(); // hit Sera
  assert.equal(window.RBC.app.state.players[1].chars[0].hp, 24, "8 damage, 2 blocked");
  assert.ok(window.localStorage.getItem("rbc_save_v2").includes('"phase":"play"'), "game is saved");

  window.RBC.app.undo();
  assert.equal(window.RBC.app.state.players[1].chars[0].hp, 30, "undo restores Sera");
  window.RBC.app.redo();
  assert.equal(window.RBC.app.state.players[1].chars[0].hp, 24, "redo re-applies the hit");
  window.close();
});

test("a saved battle resumes on reload", async () => {
  const first = boot();
  first.document.querySelector("#btn-new").click();
  first.document.querySelector("#btn-start").click();
  first.document.querySelector(".draft-card.pickable").click();
  const saved = first.localStorage.getItem("rbc_save_v2");
  first.close();

  const second = boot((w) => w.localStorage.setItem("rbc_save_v2", saved));
  assert.equal(second.RBC.app.state, null, "opens on the title screen");
  assert.equal(second.document.querySelector("#btn-continue").classList.contains("hidden"), false, "with Continue offered");
  assert.match(second.document.querySelector("#continue-desc").textContent, /Drafting · Hero vs Rival/);
  second.document.querySelector("#btn-continue").click();
  assert.equal(second.RBC.app.state.phase, "draft");
  assert.equal(second.RBC.app.state.players[0].chars.length, 1);
  assert.equal(second.document.querySelector("#screen-draft").classList.contains("hidden"), false);
  second.close();
});

test("trade through the DOM: pick 2 cards, confirm, draw 1, champion still acts", { timeout: 30000 }, async () => {
  const window = boot();
  const $ = (q) => window.document.querySelector(q);
  const app = window.RBC.app;
  // A human-vs-CPU battle, human to move, with a hand of known cards.
  const s = battle({
    hands: [["heal1", "revive1", "dodge", "attack1"], []],
    players: [{ name: "Me", kind: "human" }, { name: "Bot", kind: "cpu", difficulty: "normal" }],
  });
  app.load(s);

  const tradeBtn = $("#btn-trade");
  assert.equal(tradeBtn.classList.contains("hidden"), false, "Trade button shows on your turn");
  tradeBtn.click();
  assert.match($("#prompt").textContent, /pick 2 cards to discard/);
  assert.equal($("#btn-play").textContent, "Discard 2, draw 1");
  assert.equal($("#btn-play").disabled, true, "can't confirm before picking 2");
  assert.equal($("#btn-pass").classList.contains("hidden"), true, "Skip is hidden while trading");

  const hand = () => [...window.document.querySelectorAll("#hand .card")];
  const byKey = (key) => hand().find((el) => app.state.players[0].hand.find((c) => c.id === Number(el.dataset.id)).key === key);
  const dodgeId = Number(byKey("dodge").dataset.id);
  const healId = Number(byKey("heal1").dataset.id);
  assert.ok(byKey("dodge").classList.contains("playable"), "Dodge can be picked for a trade");
  byKey("dodge").click();
  byKey("heal1").click();
  assert.equal(window.document.querySelectorAll("#hand .card.to-trade").length, 2);
  byKey("revive1").click(); // a third is refused
  assert.equal(window.document.querySelectorAll("#hand .card.to-trade").length, 2);
  byKey("heal1").click(); // put one back
  assert.equal(window.document.querySelectorAll("#hand .card.to-trade").length, 1);
  byKey("revive1").click();
  assert.equal($("#btn-play").disabled, false);
  const reviveId = s.players[0].hand.find((c) => c.key === "revive1").id;
  $("#btn-play").click();

  const after = app.state;
  assert.equal(after.players[0].hand.length, 3, "4 - 2 + 1");
  assert.ok(!after.players[0].hand.some((c) => c.id === dodgeId || c.id === reviveId));
  assert.ok(after.players[0].hand.some((c) => c.id === healId), "the card put back stays");
  assert.equal(after.current, 0);
  assert.equal(after.actor, 0, "Vex still acts");
  assert.equal(window.document.querySelectorAll("#hand .card.to-trade").length, 0, "trade mode is over");
  assert.equal($("#btn-pass").classList.contains("hidden"), false);

  // Undo puts the cards back.
  app.undo();
  assert.equal(app.state.players[0].hand.length, 4);

  // Keyboard: T starts a trade, Esc cancels it.
  window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "t" }));
  assert.match($("#prompt").textContent, /Trade/);
  window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
  assert.doesNotMatch($("#prompt").textContent, /Trade:/);
  assert.equal(tradeBtn.classList.contains("hidden"), false);
});

test("the design system's frame: top bar, menu, settings and keys", () => {
  const window = boot();
  const $ = (q) => window.document.querySelector(q);
  const $$ = (q) => [...window.document.querySelectorAll(q)];
  const key = (k) => window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: k }));
  assert.equal(window.HG.version, "1.1.0", "hg/hatch-games.js is loaded");
  assert.ok($('#btn-menu svg use[href="#hg-i-menu"]'), "buttons get their icons");
  assert.deepEqual(
    $$(".hg-menu > button").map((b) => b.id),
    ["btn-continue", "btn-new", "btn-how", "btn-title-settings"],
  );

  window.RBC.app.load(battle({ players: [{ name: "Me", kind: "human" }, { name: "Bot", kind: "cpu", difficulty: "normal" }] }));
  assert.equal($("#screen-game").classList.contains("hidden"), false);
  assert.deepEqual($$(".hg-topbar-start > *").map((el) => el.id || el.className), ["btn-menu", "hg-brand"]);
  assert.deepEqual(
    $$(".hg-topbar-end > *").map((el) => el.id || el.className),
    ["btn-undo", "btn-redo", "hg-topbar-sep", "btn-speed", "btn-sound", "btn-log", "btn-rules", "btn-settings"],
  );
  assert.match($("#topbar-status").textContent, /Turn \d+ · Me/);

  // Esc with nothing selected opens the Menu, in the shared order.
  key("Escape");
  assert.equal($("#modal").classList.contains("hidden"), false);
  assert.deepEqual(
    $$("#modal .hg-menu-list > button").map((b) => b.textContent.trim().split(" (")[0]),
    ["Resume", "How to play", "Battle log", "Settings", "Restart game", "Main menu"],
  );
  $('#modal [data-act="settings"]').click();
  assert.doesNotMatch($("#modal-card").textContent, /speed/i, "Speed is on the top bar, not in Settings");
  $('#modal [data-act="menu-back"]').click();
  assert.match($("#modal-card").textContent, /Resume/, "Done goes back to the Menu it came from");
  key("Escape");
  assert.equal($("#modal").classList.contains("hidden"), true);

  // Sound: the top bar button swaps its icon.
  $("#btn-sound").click();
  assert.equal($("#btn-sound").getAttribute("aria-pressed"), "true", "the test starts muted, so a click turns it on");
  assert.ok($('#btn-sound use[href="#hg-i-sound-on"]'));

  // Speed: the top bar button steps Instant (the test's start) -> Normal -> Fast.
  assert.equal($("#btn-speed").getAttribute("aria-label"), "Speed: Instant");
  $("#btn-speed").click();
  assert.equal($("#btn-speed").getAttribute("aria-label"), "Speed: Normal");
  assert.ok($('#btn-speed use[href="#hg-i-speed-normal"]'));
  assert.equal(window.localStorage.getItem("rbc_speed"), "0");
  $("#btn-speed").click();
  assert.equal(window.localStorage.getItem("rbc_speed"), "1");
  $("#btn-speed").click();
  assert.equal(window.localStorage.getItem("rbc_speed"), "2");

  // How to play opens on ?, and closes on Esc.
  key("?");
  assert.match($("#modal-card").textContent, /How to play/);
  key("Escape");
  assert.equal($("#modal").classList.contains("hidden"), true);

  // Main menu goes back to the title, with Continue offered.
  key("Escape");
  $('#modal [data-act="main-menu"]').click();
  assert.equal($("#screen-title").classList.contains("hidden"), false);
  assert.equal($("#btn-continue").classList.contains("hidden"), false);
  assert.equal($("#btn-new").classList.contains("hg-btn--primary"), false, "only Continue is gold");
});
