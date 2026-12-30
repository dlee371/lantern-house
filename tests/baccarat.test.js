import { describe, expect, test } from 'vitest';
import { Baccarat, bankerDraws, handPoints, playerDraws, points, returnFor } from '../src/engine/baccarat.js';
import { createRng } from '../src/engine/rng.js';

const c = (rank) => ({ rank: String(rank), suit: 'spades' });
const RANK_FOR = ['10', 'A', '2', '3', '4', '5', '6', '7', '8', '9']; // a card worth 0, 1, 2...

// Plays one round with the cards stacked in this order: P B P B, then thirds.
function play(...ranks) {
  const game = new Baccarat({ rng: createRng(1), shoe: [...ranks.map(c), ...Array(20).fill(c('K'))] });
  game.place('player', 20);
  const events = game.deal();
  const cards = (to) => events.filter((e) => e.to === to).map((e) => e.card.rank);
  return { ...events.at(-1), playerCards: cards('player'), bankerCards: cards('banker'), events };
}

describe('counting', () => {
  test.each([['A', 1], ['2', 2], ['9', 9], ['10', 0], ['J', 0], ['Q', 0], ['K', 0]])('%s counts %i', (r, n) => expect(points(c(r))).toBe(n));
  test('only the last digit counts', () => {
    expect(handPoints([c(7), c(8)])).toBe(5);
    expect(handPoints([c(9), c(9), c(9)])).toBe(7);
    expect(handPoints([c('K'), c(10)])).toBe(0);
  });
});

describe('third cards', () => {
  test.each([[0, true], [1, true], [2, true], [3, true], [4, true], [5, true], [6, false], [7, false]])('Player on %i draws: %s', (total, draws) => expect(playerDraws(total)).toBe(draws));

  // The Banker's table, written out by hand. D = draw, - = stand.
  // Columns: Player stood, then Player's third card worth 0 1 2 3 4 5 6 7 8 9
  const TABLE = [
    [0, 'D DDDDDDDDDD'],
    [1, 'D DDDDDDDDDD'],
    [2, 'D DDDDDDDDDD'],
    [3, 'D DDDDDDDD-D'],
    [4, 'D --DDDDDD--'],
    [5, 'D ----DDDD--'],
    [6, '- ------DD--'],
    [7, '- ----------'],
  ];
  test.each(TABLE)('Banker on %i: %s', (total, row) => {
    expect(bankerDraws(total, null)).toBe(row[0] === 'D');
    for (let third = 0; third <= 9; third++) expect(bankerDraws(total, third)).toBe(row[2 + third] === 'D');
  });

  // The same table again, this time through real dealt rounds
  test.each(TABLE)('a dealt round obeys it with Banker on %i', (total, row) => {
    for (let third = 0; third <= 9; third++) {
      const r = play('10', '10', '4', RANK_FOR[total], RANK_FOR[third], '2'); // Player has 4, so draws
      expect(r.playerCards).toHaveLength(3);
      expect(r.bankerCards).toHaveLength(row[2 + third] === 'D' ? 3 : 2);
    }
    const stood = play('10', '10', '6', RANK_FOR[total], '2'); // Player has 6, so stands
    expect(stood.playerCards).toHaveLength(2);
    expect(stood.bankerCards).toHaveLength(row[0] === 'D' ? 3 : 2);
  });

  test('an 8 or 9 in two cards stops both sides', () => {
    for (const [p, b] of [['8', '2'], ['9', '3'], ['2', '8'], ['A', '9'], ['8', '9'], ['9', '9']]) {
      const r = play('K', 'K', p, b, '5', '5');
      expect(r.natural).toBe(true);
      expect([r.playerCards.length, r.bankerCards.length]).toEqual([2, 2]);
    }
    expect(play('K', 'K', '7', '7').natural).toBe(false);
  });
});

describe('paying', () => {
  test.each([
    ['player', 'player', 200], ['player', 'banker', 0], ['player', 'tie', 100],
    ['banker', 'banker', 195], ['banker', 'player', 0], ['banker', 'tie', 100],
    ['tie', 'tie', 900], ['tie', 'player', 0], ['tie', 'banker', 0],
  ])('100 on %s when %s wins gives back %i', (side, winner, back) => expect(returnFor(side, 100, winner)).toBe(back));

  test('the 5% cut is always whole chips', () => {
    for (let bet = 20; bet <= 5000; bet += 20) expect(Number.isInteger(returnFor('banker', bet, 'banker'))).toBe(true);
    expect(returnFor('banker', 20, 'banker')).toBe(39);
  });

  test('bets only in steps of 20, and they add up', () => {
    const game = new Baccarat({ rng: createRng(1), shoe: ['K', 'K', '9', '9'].map(c) });
    for (const bad of [0, 10, 30, -20, 20.5, NaN]) expect(() => game.place('player', bad)).toThrow();
    expect(() => game.place('dealer', 20)).toThrow();
    expect(() => game.deal()).toThrow();
    game.place('player', 40); game.place('tie', 20); game.place('banker', 100); game.remove('banker', 40);
    expect(game.deal().at(-1)).toMatchObject({ winner: 'tie', bet: 120, returned: 40 + 180 + 60 });
    expect(game.total).toBe(0);
  });
});

test('over many rounds, results match the known odds of the game', () => {
  const game = new Baccarat({ rng: createRng(2024) });
  const N = 300000; const won = { player: 0, banker: 0, tie: 0 };
  let shuffles = 0;
  for (let i = 0; i < N; i++) {
    game.place('player', 20);
    const events = game.deal();
    if (events[0].type === 'shuffle') shuffles++;
    const r = events.at(-1);
    won[r.winner]++;
    if (r.player > 9 || r.banker > 9 || events.length > 8) throw new Error('Impossible round');
  }
  // Published figures for eight decks: 44.62%, 45.86%, 9.52%
  expect(Math.abs(won.player / N - 0.446247)).toBeLessThan(0.0035);
  expect(Math.abs(won.banker / N - 0.458597)).toBeLessThan(0.0035);
  expect(Math.abs(won.tie / N - 0.095156)).toBeLessThan(0.0021);
  expect(shuffles).toBeGreaterThan(3000);
});
