import { RANKS } from './cards.js';

export const CATEGORIES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];

// 2 is worth 2, a king 13, an ace 14
export const rankValue = ({ rank }) => (rank === 'A' ? 14 : RANKS.indexOf(rank) + 1);
const SUIT_AT = { spades: 0, hearts: 1, diamonds: 2, clubs: 3 };
const WHEEL = (1 << 14) | 0b111100; // A 2 3 4 5, where the ace counts as 1

// `ranks` has bit n switched on when there is a card worth n.
function topStraight(ranks) {
  for (let high = 14; high >= 6; high--) {
    const run = 0b11111 << (high - 4);
    if ((ranks & run) === run) return high;
  }
  return (ranks & WHEEL) === WHEEL ? 5 : 0;
}

// Turns five to seven cards into one number. The better hand always has the
// bigger number, and equal hands have equal numbers, so comparing is just > or =.
// It reads like digits: first the kind of hand, then the ranks that break ties.
export function scoreHand(cards) {
  const count = new Array(15).fill(0); const suits = [0, 0, 0, 0]; const suitRanks = [0, 0, 0, 0];
  let ranks = 0;
  for (const card of cards) {
    const v = rankValue(card); const s = SUIT_AT[card.suit];
    count[v]++; ranks |= 1 << v; suits[s]++; suitRanks[s] |= 1 << v;
  }
  const pack = (kind, tie) => { let n = kind; for (let i = 0; i < 5; i++) n = n * 15 + (tie[i] ?? 0); return n; };
  const flush = suits.findIndex((n) => n >= 5);
  if (flush >= 0) { const high = topStraight(suitRanks[flush]); if (high) return pack(8, [high]); }

  const quads = []; const trips = []; const pairs = []; const all = [];
  for (let v = 14; v >= 2; v--) {
    if (!count[v]) continue;
    all.push(v);
    if (count[v] === 4) quads.push(v); else if (count[v] === 3) trips.push(v); else if (count[v] === 2) pairs.push(v);
  }
  const others = (used, n) => all.filter((v) => !used.includes(v)).slice(0, n);
  if (quads.length) return pack(7, [quads[0], ...others([quads[0]], 1)]);
  if (trips.length && (trips.length > 1 || pairs.length)) return pack(6, [trips[0], Math.max(trips[1] ?? 0, pairs[0] ?? 0)]);
  if (flush >= 0) return pack(5, all.filter((v) => suitRanks[flush] & (1 << v)).slice(0, 5));
  const high = topStraight(ranks);
  if (high) return pack(4, [high]);
  if (trips.length) return pack(3, [trips[0], ...others([trips[0]], 2)]);
  if (pairs.length > 1) return pack(2, [pairs[0], pairs[1], ...others(pairs.slice(0, 2), 1)]);
  if (pairs.length) return pack(1, [pairs[0], ...others(pairs, 3)]);
  return pack(0, all.slice(0, 5));
}

export const categoryOf = (score) => Math.floor(score / 15 ** 5);

const ONE = { 14: 'ace', 13: 'king', 12: 'queen', 11: 'jack', 10: '10' };
const one = (v) => ONE[v] ?? String(v);
const many = (v) => `${one(v)}s`;

export function describe(score) {
  const kind = categoryOf(score);
  const a = Math.floor(score / 15 ** 4) % 15; const b = Math.floor(score / 15 ** 3) % 15;
  switch (kind) {
    case 8: return a === 14 ? 'Royal flush' : `Straight flush, ${one(a)} high`;
    case 7: return `Four ${many(a)}`;
    case 6: return `Full house, ${many(a)} and ${many(b)}`;
    case 5: return `Flush, ${one(a)} high`;
    case 4: return `Straight, ${one(a)} high`;
    case 3: return `Three ${many(a)}`;
    case 2: return `Two pair, ${many(a)} and ${many(b)}`;
    case 1: return `Pair of ${many(a)}`;
    default: return `${one(a)[0].toUpperCase()}${one(a).slice(1)} high`;
  }
}

// The best five of the cards, for lighting them up at the end of a hand.
export function bestHand(cards) {
  const score = scoreHand(cards);
  const pick = (from, chosen) => {
    if (chosen.length === 5) return scoreHand(chosen) === score ? chosen : null;
    for (let i = from; i <= cards.length - (5 - chosen.length); i++) {
      const found = pick(i + 1, [...chosen, cards[i]]);
      if (found) return found;
    }
    return null;
  };
  return { score, name: describe(score), cards: pick(0, []) };
}
