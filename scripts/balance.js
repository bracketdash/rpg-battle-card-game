// Balance lab: random drafts (so champion strength isn't confounded by AI draft
// preferences), Normal CPUs everywhere. Reports champion win rates, seat
// (turn-order) advantage, card usage and game length.
//   node scripts/balance.js [games] [players]
const E = require("../js/engine.js");
const AI = require("../js/ai.js");

// Optional experiment: TUNE='{"chars":{"sera":{"str":2}},"tuning":{"mystraBonus":3}}'
if (process.env.TUNE) {
  const tune = JSON.parse(process.env.TUNE);
  Object.entries(tune.chars || {}).forEach(([k, v]) => Object.assign(E.CHAR_BY_KEY[k], v));
  Object.assign(E.TUNING, tune.tuning || {});
}

const GAMES = Number(process.argv[2]) || 1000;
const N = Number(process.argv[3]) || 2;

let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

const champ = {}; // name -> {games, wins}
const firstSeat = { wins: 0, games: 0 };
const cardPlays = {};
const cardDraws = {};
const turns = [];
let draws = 0;

for (let g = 0; g < GAMES; g++) {
  let s = E.createGame({ seed: (g * 2654435761) >>> 0, players: Array.from({ length: N }, () => ({ kind: "cpu" })) });
  while (s.phase === "draft") s = E.dispatch(s, { type: "pick", key: s.pool[Math.floor(rnd() * s.pool.length)] });
  const starter = s.current;
  let steps = 0;
  while (s.phase !== "over" && steps++ < 20000) {
    const a = AI.chooseAction(s);
    if (a.type === "play") {
      const card = s.players[s.current].hand.find((c) => c.id === a.cardId);
      cardPlays[card.key] = (cardPlays[card.key] || 0) + 1;
    } else if (a.type === "react" && a.choice !== "none") cardPlays[a.choice] = (cardPlays[a.choice] || 0) + 1;
    s = E.dispatch(s, a);
  }
  turns.push(s.turn);
  if (s.winner == null) { draws++; continue; }
  firstSeat.games++;
  if (s.winner === starter) firstSeat.wins++;
  s.players.forEach((p, i) =>
    p.chars.forEach((c) => {
      champ[c.name] = champ[c.name] || { games: 0, wins: 0 };
      champ[c.name].games++;
      if (i === s.winner) champ[c.name].wins++;
    }),
  );
}
turns.sort((a, b) => a - b);
console.log(`${N}p, ${GAMES} games. Median turns ${turns[GAMES >> 1]}, p90 ${turns[Math.floor(GAMES * 0.9)]}, max ${turns[GAMES - 1]}, unfinished/draws ${draws}`);
console.log(`First player wins ${((100 * firstSeat.wins) / firstSeat.games).toFixed(1)}% (fair = ${(100 / N).toFixed(1)}%)`);
console.log("\nChampion win rate when drafted (fair = " + (100 / N).toFixed(1) + "%):");
Object.entries(champ)
  .sort((a, b) => b[1].wins / b[1].games - a[1].wins / a[1].games)
  .forEach(([n, r]) => console.log(`  ${n.padEnd(8)} ${((100 * r.wins) / r.games).toFixed(1)}%`));
console.log("\nCards played per copy per game (×100):");
const perCopy = E.CARDS.map((c) => [c.name, (100 * (cardPlays[c.key] || 0)) / (c.count * GAMES)]);
perCopy.sort((a, b) => b[1] - a[1]).forEach(([n, v]) => console.log(`  ${n.padEnd(14)} ${v.toFixed(0)}`));
