// Prints how each villager plays: npm run villagers
import { CONFIG } from '../src/config.js';
import { check, play, shove, villager } from '../tests/playHands.js';

const four = CONFIG.poker.villagers;
const seed = Number(process.argv[2] ?? 1); const hands = Number(process.argv[3] ?? 5000);
const percent = (n) => `${Math.round(n * 100)}%`;
function table(title, names, players) {
  console.log(`\n${title}, ${hands} hands`);
  console.table(Object.fromEntries(play(players, hands, seed).map((r, i) => [names[i], {
    'hands played': percent(r.played), 'raises': percent(r.raised), 'folds to a bet': percent(r.foldsToBet),
    'bets per call': +r.betsPerCall.toFixed(1), 'usual bet': `${percent(r.betSize)} of pot`, 'sees showdown': percent(r.showdowns), 'chips per hand': +r.net.toFixed(1),
  }])));
}
const which = process.argv[4];
const names = four.map((v) => v.style); const minds = four.map(villager);
if (!which || which === 'four') table('The four villagers', names, minds);
if (!which || which === 'shove') table('With someone who goes all-in every hand', ['All-in', ...names], [shove, ...minds]);
if (!which || which === 'call') table('With someone who calls everything', ['Calls all', ...names], [check, ...minds]);
