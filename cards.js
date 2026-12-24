/* RPG Battle Card Game: the heroes and the cards, and nothing else, so it's easy to change them.

   What a card does, once its beats are up:
     time     beats it takes to land
     hit      damage of each hit; hits: how many (1 unless it says)
     bonus    { when, hit }: more damage when something's true (see WHEN in game.js)
     crush    its hits ignore Guard
     push     the foe's next thing comes this many beats later
     stop     the foe's card is lost, unless it's landing now
     burn     the foe loses 1 at the end of each of this many beats
     guard    [n, beats]  each hit does n less
     dodge    beats       the next hit misses
     parry    [n, beats]  the next hit misses and does n back
     heal, charge (your next hit does more), haste (your next card is quicker),
     recover (pick up this many spent cards, latest first), cost (health you pay) */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RBC = Object.assign(root.RBC || {}, factory());
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const CARDS = {
    // Anyone's: the pool that duels draft from
    jab: { name: "Jab", time: 1, hit: 4 },
    slash: { name: "Slash", time: 2, hit: 7 },
    cleave: { name: "Cleave", time: 3, hit: 12 },
    hammer: { name: "Hammer Blow", time: 4, hit: 17 },
    meteor: { name: "Meteor", time: 6, hit: 30 },
    twin: { name: "Twin Strike", time: 2, hit: 4, hits: 2 },
    shield: { name: "Raise Shield", time: 1, guard: [4, 4] },
    ironwall: { name: "Iron Wall", time: 2, guard: [7, 5] },
    sidestep: { name: "Sidestep", time: 2, dodge: 2 },
    parry: { name: "Parry", time: 2, parry: [3, 2] },
    potion: { name: "Potion", time: 3, heal: 11 },
    shove: { name: "Shove", time: 2, hit: 4, push: 1 },
    trip: { name: "Trip", time: 3, hit: 7, push: 1 },
    dart: { name: "Poison Dart", time: 1, burn: 4 },
    warcry: { name: "War Cry", time: 1, charge: 4 },
    quickstep: { name: "Quickstep", time: 2, hit: 1, haste: 2 },
    interrupt: { name: "Interrupt", time: 2, hit: 4, stop: true },
    ambush: { name: "Ambush", time: 2, hit: 7, bonus: { when: "resting", hit: 7 } },
    punish: { name: "Punish", time: 2, hit: 6, bonus: { when: "slow", hit: 6 } },
    shatter: { name: "Shatter", time: 3, hit: 10, crush: true, bonus: { when: "stance", hit: 5 } },
    secondwind: { name: "Second Wind", time: 2, recover: 3 },
    desperate: { name: "Desperate Blow", time: 3, hit: 9, bonus: { when: "behind", hit: 4 } },
    drain: { name: "Drain", time: 3, hit: 9, heal: 3 },
    finale: { name: "Grand Finale", time: 3, hit: 11, bonus: { when: "last", hit: 9 } },

    // Vex
    needle: { name: "Needle", time: 1, hit: 3 },
    smoke: { name: "Smoke Step", time: 1, dodge: 3, haste: 1 },
    flurry: { name: "Flurry", time: 3, hit: 3, hits: 3 },
    backstab: { name: "Backstab", time: 2, hit: 5, bonus: { when: "resting", hit: 7 } },
    // Kalen
    bite: { name: "Bite", time: 2, hit: 6, heal: 2 },
    bloodprice: { name: "Blood Price", time: 1, cost: 2, charge: 7 },
    darkslash: { name: "Dark Slash", time: 3, hit: 12 },
    feast: { name: "Feast", time: 5, hit: 18, heal: 7 },
    // Anya
    quickshot: { name: "Quick Shot", time: 1, hit: 4 },
    pin: { name: "Pinning Shot", time: 2, hit: 4, push: 1 },
    volley: { name: "Volley", time: 3, hit: 6, hits: 2 },
    longshot: { name: "Long Shot", time: 5, hit: 23 },
    // Sera
    shieldwall: { name: "Shield Wall", time: 1, guard: [5, 5] },
    bash: { name: "Shield Bash", time: 2, hit: 5, push: 1 },
    prayer: { name: "Prayer", time: 2, heal: 4, haste: 1 },
    judgment: { name: "Judgment", time: 4, hit: 15, bonus: { when: "guarded", hit: 5 } },
    // Gideon
    crossbow: { name: "Crossbow", time: 1, hit: 4 },
    net: { name: "Net", time: 2, hit: 3, push: 2 },
    bounty: { name: "Bounty", time: 3, hit: 10, bonus: { when: "hurt", hit: 5 } },
    reload: { name: "Reload", time: 1, recover: 2 },
    // Mystra
    ember: { name: "Ember", time: 1, hit: 1, burn: 3 },
    flamecloak: { name: "Flame Cloak", time: 1, parry: [4, 4] },
    combust: { name: "Combust", time: 2, hit: 3, bonus: { when: "burning", hit: 5 } },
    fireball: { name: "Fireball", time: 4, hit: 12, burn: 3 },
    // Sybil
    hex: { name: "Hex", time: 2, hit: 2, push: 1 },
    unravel: { name: "Unravel", time: 2, hit: 5, stop: true },
    foresee: { name: "Foresee", time: 1, dodge: 3 },
    doom: { name: "Doom", time: 6, hit: 28 },
    // Thorne
    headbutt: { name: "Headbutt", time: 1, hit: 3, cost: 1, push: 1 },
    roar: { name: "Roar", time: 1, charge: 5 },
    reckless: { name: "Reckless Swing", time: 2, hit: 10, cost: 3 },
    greataxe: { name: "Greataxe", time: 4, hit: 16 },
    // Orrin
    tick: { name: "Tick", time: 1, hit: 1, haste: 1 },
    tock: { name: "Tock", time: 2, hit: 5, push: 1 },
    rewind: { name: "Rewind", time: 2, recover: 3, heal: 1 },
    midnight: { name: "Midnight", time: 7, hit: 30 },
  };
  for (const id in CARDS) CARDS[id].id = id;

  const HEROES = {
    vex: { name: "Vex", title: "the Shadow", hp: 40, color: "purple", trait: "Slippery", says: "When a hit misses Vex, Vex’s next hit does 3 more.", cards: ["needle", "smoke", "flurry", "backstab"] },
    kalen: { name: "Kalen", title: "the Blood Knight", hp: 45, color: "red", trait: "Bloodthirst", says: "Each hit of Kalen’s that hurts heals 1.", cards: ["bite", "bloodprice", "darkslash", "feast"] },
    anya: { name: "Anya", title: "the Archer", hp: 46, color: "green", trait: "Clean Shot", says: "Anya’s hits do 1 more while the foe has no Guard, Dodge or Parry up.", cards: ["quickshot", "pin", "volley", "longshot"] },
    sera: { name: "Sera", title: "the Shield", hp: 42, color: "yellow", trait: "Plate Armor", says: "Each hit on Sera does 1 less.", cards: ["shieldwall", "bash", "prayer", "judgment"] },
    gideon: { name: "Gideon", title: "the Bounty Hunter", hp: 42, color: "orange", trait: "Tireless", says: "Gideon catches a breath in 2 beats, not 3.", cards: ["crossbow", "net", "bounty", "reload"] },
    mystra: { name: "Mystra", title: "the Flame", hp: 37, color: "pink", trait: "Kindle", says: "Each card of Mystra’s that hits also burns for 1.", cards: ["ember", "flamecloak", "combust", "fireball"] },
    sybil: { name: "Sybil", title: "the Seer", hp: 43, color: "teal", trait: "Heavy Hands of Time", says: "Sybil’s pushes are 1 beat longer.", cards: ["hex", "unravel", "foresee", "doom"] },
    thorne: { name: "Thorne", title: "the Berserker", hp: 44, color: "dark", trait: "Rage", says: "At half health or less, Thorne’s hits do 2 more.", cards: ["headbutt", "roar", "reckless", "greataxe"] },
    orrin: { name: "Orrin", title: "the Clockmaker", hp: 42, color: "blue", trait: "Clockwork", says: "Orrin’s cards of 3 beats or more take 1 less.", cards: ["tick", "tock", "rewind", "midnight"], boss: true },
  };
  const own = new Set(Object.values(HEROES).flatMap((h) => h.cards));
  const POOL = Object.keys(CARDS).filter((id) => !own.has(id));
  for (const id in HEROES) HEROES[id].id = id;

  // Won along the Gauntlet, one hero at a time.
  const CHARMS = {
    heart: { name: "Oak Heart", says: "5 more health." },
    boots: { name: "Fleet Boots", says: "Your first card each duel is 3 beats quicker." },
    whetstone: { name: "Whetstone", says: "Your cards of 1 beat hit for 1 more." },
    lungs: { name: "Deep Lungs", says: "Catching your breath heals 2." },
    anvil: { name: "Anvil", says: "Your cards of 4 beats or more hit for 3 more." },
    ward: { name: "Ward Stone", says: "You start each duel with Guard 4 for 8 beats." },
  };

  /* ---------- in words ---------- */
  const s = (n, word) => n + " " + word + (n === 1 ? "" : "s");
  const IF = {
    resting: "if the foe is catching their breath",
    slow: "if the foe is in the middle of something that takes 4 beats or more",
    stance: "if the foe has a Guard, Dodge or Parry up",
    guarded: "if you have a Guard, Dodge or Parry up",
    behind: "if you have less health than the foe",
    hurt: "if the foe is at half health or less",
    burning: "if the foe is burning",
    last: "if it’s the last card in your hand",
  };
  /** What a card does, in a sentence or two. */
  function describe(id) {
    const c = CARDS[id];
    const out = [];
    if (c.cost) out.push(`Costs you ${c.cost} health.`);
    if (c.hit) out.push(c.hits ? `Hits ${c.hits === 2 ? "twice" : c.hits + " times"}, for ${c.hit} each.` : `Hits for ${c.hit}.`);
    if (c.bonus) out.push(`${c.bonus.hit} more ${IF[c.bonus.when]}.`);
    if (c.crush) out.push("Goes straight through Guard.");
    if (c.push) out.push(`Pushes the foe back ${s(c.push, "beat")}.`);
    if (c.stop) out.push("Stops the card the foe is in the middle of.");
    if (c.burn) out.push(`Burns the foe for 1 a beat, for ${s(c.burn, "beat")}.`);
    if (c.guard) out.push(`Guard: each hit on you does ${c.guard[0]} less, for ${s(c.guard[1], "beat")}.`);
    if (c.dodge) out.push(`Dodge: the next hit on you within ${s(c.dodge, "beat")} misses.`);
    if (c.parry) out.push(`Parry: the next hit on you within ${s(c.parry[1], "beat")} misses and does ${c.parry[0]} back.`);
    if (c.heal) out.push(`Heals ${c.heal}.`);
    if (c.charge) out.push(`Charge: your next hit that connects does ${c.charge} more.`);
    if (c.haste) out.push(`Your next card is ${s(c.haste, "beat")} quicker.`);
    if (c.recover) out.push(`Pick up your last ${c.recover} spent cards.`);
    return out.join(" ");
  }

  return { CARDS, HEROES, POOL, CHARMS, describe };
});
