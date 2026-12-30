import { describe, expect, test } from 'vitest';
import { makeDeck } from '../src/engine/cards.js';
import { CATEGORIES, bestHand, categoryOf, scoreHand } from '../src/engine/pokerHands.js';
import { createRng } from '../src/engine/rng.js';

const SUIT = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
const cards = (text) => text.split(' ').map((t) => ({ rank: t.slice(0, -1), suit: SUIT[t.at(-1)] }));
const score = (text) => scoreHand(cards(text));

describe('naming hands', () => {
  test.each([
    ['As Ks Qs Js 10s', 'Royal flush'], ['9h 8h 7h 6h 5h', 'Straight flush, 9 high'], ['Ad 2d 3d 4d 5d', 'Straight flush, 5 high'],
    ['7s 7h 7d 7c Ks', 'Four 7s'], ['Ks Kh Kd 4c 4s', 'Full house, kings and 4s'], ['Ah 9h 6h 4h 2h', 'Flush, ace high'],
    ['10s 9h 8d 7c 6s', 'Straight, 10 high'], ['As 2h 3d 4c 5s', 'Straight, 5 high'], ['As Kh Qd Jc 10s', 'Straight, ace high'],
    ['Qs Qh Qd 9c 2s', 'Three queens'], ['Js Jh 3d 3c As', 'Two pair, jacks and 3s'], ['As Ah 9d 5c 2s', 'Pair of aces'], ['Ks Jh 8d 5c 3s', 'King high'],
  ])('%s is %s', (text, name) => expect(bestHand(cards(text)).name).toBe(name));

  test('a straight cannot wrap around the ace', () => expect(bestHand(cards('Qs Kh Ad 2c 3s')).name).toBe('Ace high'));
});

describe('comparing hands', () => {
  test.each([
    ['As 2h 3d 4c 5s', '2h 3d 4c 5s 6s', 'the wheel is the lowest straight'],
    ['Ks Kh 9d 5c 2s', 'As Ah 3d 4c 6s', 'higher pair'],
    ['As Ah 9d 5c 2s', 'Ad Ac 9h 5d 3s', 'last kicker counts'],
    ['Js Jh 3d 3c As', 'Js Jh 4d 4c 2s', 'second pair before kicker'],
    ['Ks Kh Kd 2c 2s', 'As Ah Ad 3c 4s 2h 2d', 'full house by its three'],
    ['Ah 9h 6h 4h 2h', 'Ah 9h 6h 4h 3h', 'flush to the last card'],
  ])('%s loses to %s: %s', (low, high) => expect(score(low)).toBeLessThan(score(high)));
  test('suits never break a tie', () => expect(score('As Kh 9d 5c 2s')).toBe(score('Ad Kc 9h 5s 2h')));
});

describe('best five of seven', () => {
  test.each([
    ['As Ah Kd Kc Qs Qh 2d', 'Two pair, aces and kings'], ['5s 5h 5d 9c 9s 9h 2d', 'Full house, 9s and 5s'],
    ['Ah 2d 3c 4s 5h 6d Kc', 'Straight, 6 high'], ['2h 5h 9h Jh Kh Ks Kd', 'Flush, king high'],
    ['9h 8h 7h 6h 5h As Ad', 'Straight flush, 9 high'], ['Ah Kh Qh Jh 9h 10s 2c', 'Flush, ace high'], ['8s 8h 8d 8c Ks Kh Kd', 'Four 8s'],
  ])('%s makes %s', (text, name) => {
    const best = bestHand(cards(text));
    expect(best.name).toBe(name);
    expect(best.cards).toHaveLength(5);
    expect(scoreHand(best.cards)).toBe(best.score);
  });
  test('the third pair can be the kicker', () => expect(score('As Ah Kd Kc Qs Qh 2d')).toBe(score('As Ah Kd Kc Qs')));

  test('agrees with trying all 21 ways, for 20,000 random sevens', () => {
    const rng = createRng(99); const deck = makeDeck(1);
    for (let n = 0; n < 20000; n++) {
      const seven = [...Array(7)].map((_, i) => { const j = i + rng.int(52 - i); [deck[i], deck[j]] = [deck[j], deck[i]]; return deck[i]; });
      let top = 0;
      for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) top = Math.max(top, scoreHand(seven.filter((_, i) => i !== a && i !== b)));
      if (scoreHand(seven) !== top) throw new Error(JSON.stringify(seven));
    }
  });
});

test('every one of the 2,598,960 possible hands lands in the right category', () => {
  const d = makeDeck(1); const found = new Array(9).fill(0);
  for (let a = 0; a < 48; a++) for (let b = a + 1; b < 49; b++) for (let c = b + 1; c < 50; c++) for (let e = c + 1; e < 51; e++) for (let f = e + 1; f < 52; f++) found[categoryOf(scoreHand([d[a], d[b], d[c], d[e], d[f]]))]++;
  // Known counts, from high card up to straight flush
  expect(Object.fromEntries(CATEGORIES.map((c, i) => [c, found[i]]))).toEqual({
    'High card': 1302540, Pair: 1098240, 'Two pair': 123552, 'Three of a kind': 54912, Straight: 10200, Flush: 5108, 'Full house': 3744, 'Four of a kind': 624, 'Straight flush': 40,
  });
}, 60000);
