// Balance check: play many CPU-vs-CPU games and report win rates and game length.
//   npm run simulate            (200 games per matchup)
//   npm run simulate -- 1000    (more games)
const E = require("../js/engine.js");
const AI = require("../js/ai.js");

const GAMES = Number(process.argv[2]) || 200;

function play(players, seed) {
  let s = E.createGame({ seed, players });
  let steps = 0;
  while (s.phase !== "over" && steps++ < 10000) s = E.dispatch(s, AI.chooseAction(s));
  return s;
}

const matchups = [
  ["2p normal vs normal", [{ kind: "cpu" }, { kind: "cpu" }]],
  ["2p normal vs easy", [{ kind: "cpu" }, { kind: "cpu", difficulty: "easy" }]],
  ["2p easy vs normal", [{ kind: "cpu", difficulty: "easy" }, { kind: "cpu" }]],
  ["3p normal", [{ kind: "cpu" }, { kind: "cpu" }, { kind: "cpu" }]],
  ["4p normal", [{ kind: "cpu" }, { kind: "cpu" }, { kind: "cpu" }, { kind: "cpu" }]],
];

const charWins = {};
for (const [label, players] of matchups) {
  const wins = new Array(players.length).fill(0);
  const turns = [];
  for (let i = 0; i < GAMES; i++) {
    const s = play(players, i * 2654435761);
    if (s.winner != null) {
      wins[s.winner]++;
      s.players[s.winner].chars.forEach((c) => (charWins[c.name] = (charWins[c.name] || 0) + 1));
    }
    turns.push(s.turn);
  }
  turns.sort((a, b) => a - b);
  const pct = wins.map((w) => `${Math.round((w / GAMES) * 100)}%`).join(" / ");
  console.log(`${label.padEnd(22)} seat wins ${pct.padEnd(22)} turns median ${turns[GAMES >> 1]}, max ${turns[GAMES - 1]}`);
}
console.log("\nChampion appearances on winning teams:");
Object.entries(charWins)
  .sort((a, b) => b[1] - a[1])
  .forEach(([n, w]) => console.log(`  ${n.padEnd(8)} ${w}`));
