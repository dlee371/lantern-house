import { CONFIG } from '../../config.js';

const RANKING = [
  ['Royal flush', '10 J Q K A, one suit'], ['Straight flush', 'five in a row, one suit'], ['Four of a kind', '7 7 7 7'],
  ['Full house', 'three and a pair'], ['Flush', 'five of one suit'], ['Straight', 'five in a row'], ['Three of a kind', '9 9 9'],
  ['Two pair', 'K K 4 4'], ['Pair', 'A A'], ['High card', 'none of these'],
];

export const RULES = `
  <p><strong>Make the best five cards from your two and the five on the table, or bet so well that everyone else folds.</strong></p>
  <p>Two players post small forced bets, the blinds. Then you bet four times: with your own two cards, after three shared cards, after a fourth and after a fifth.</p>
  <dl>
    <dt>Check</dt><dd>Pass, when there is nothing to pay.</dd>
    <dt>Call</dt><dd>Match the bet and stay in.</dd>
    <dt>Raise</dt><dd>Bet more. Everyone else must match it or fold.</dd>
    <dt>Fold</dt><dd>Give up the hand and what you put in.</dd>
  </dl>
  <p>If you go all-in for less than the others, you can only win that much from each of them. The rest makes a side pot.</p>
  <table>${RANKING.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</table>
  <p><strong>Poker night</strong></p>
  <p>Everyone brings the same chips, nobody buys back in, and the blinds keep rising. Win every chip and the village has something to show you.</p>
  <p><strong>The villagers</strong></p>
  <dl>${CONFIG.poker.villagers.map((v) => `<dt>${v.name}</dt><dd>${v.habit}</dd>`).join('')}</dl>
  <p class="keys">Keys: F fold, C check or call, R raise, Space deal the next hand. Space also hurries things along.</p>`;
