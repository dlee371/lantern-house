import { describe, expect, test } from 'vitest';
import { BETS, Roulette, WHEEL, colorOf, returnFor } from '../src/engine/roulette.js';
import { createRng } from '../src/engine/rng.js';
import { BOARD, BOTTOM, GRID, betAt, spotOf } from '../src/tables/roulette/board.js';
import { REST, SPIN_TIME, ballAt, numberAt } from '../src/tables/roulette/spinPath.js';

const ALL = Array.from({ length: 37 }, (_, i) => i);
const ofType = (type) => [...BETS.values()].filter((b) => b.type === type);

describe('the wheel', () => {
  test('has each number once, and red and black take turns', () => {
    expect([...WHEEL].sort((a, b) => a - b)).toEqual(ALL);
    const colors = WHEEL.slice(1).map(colorOf);
    colors.forEach((c, i) => { if (i) expect(c).not.toBe(colors[i - 1]); });
    expect(colors.filter((c) => c === 'red')).toHaveLength(18);
    expect(colorOf(0)).toBe('green');
  });
});

describe('bets', () => {
  // Written out by hand from the brief, not read back from the engine
  test.each([
    ['straight', 37, 1, 35], ['split', 60, 2, 17], ['street', 14, 3, 11], ['corner', 23, 4, 8],
    ['six', 11, 6, 5], ['dozen', 3, 12, 2], ['column', 3, 12, 2], ['even', 6, 18, 1],
  ])('%s: %i of them, covering %i, paying %i to 1', (type, count, covers, pays) => {
    const bets = ofType(type);
    expect(bets).toHaveLength(count);
    for (const b of bets) {
      expect(new Set(b.numbers).size).toBe(covers);
      for (const n of ALL) expect(returnFor(b.id, 10, n)).toBe(b.numbers.includes(n) ? 10 * (pays + 1) : 0);
    }
  });

  test.each([
    ['17', [17]], ['17-20', [17, 20]], ['17-18', [17, 18]], ['16-17-18', [16, 17, 18]], ['17-18-20-21', [17, 18, 20, 21]],
    ['16-17-18-19-20-21', [16, 17, 18, 19, 20, 21]], ['dozen2', [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]],
    ['column2', [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35]],
    ['red', [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]],
    ['black', [2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35]],
  ])('%s covers the right numbers', (id, numbers) => expect(BETS.get(id).numbers).toEqual(numbers));

  test('splits only join numbers that touch', () => {
    expect(BETS.has('3-4')).toBe(false); // opposite ends of neighbouring columns
    expect(BETS.has('36-37')).toBe(false);
    expect(BETS.has('0-4')).toBe(false);
  });

  test('zero loses every bet that does not include it', () => {
    for (const b of BETS.values()) expect(returnFor(b.id, 10, 0) > 0).toBe(b.numbers.includes(0));
    for (const id of ['red', 'black', 'odd', 'even', 'low', 'high', 'dozen1', 'column3']) expect(returnFor(id, 10, 0)).toBe(0);
  });

  test('every bet has the same small house edge: 36 back for every 37', () => {
    for (const b of BETS.values()) expect(ALL.reduce((sum, n) => sum + returnFor(b.id, 10, n), 0)).toBe(360);
  });
});

describe('a spin', () => {
  test('adds up several bets and clears the table', () => {
    const game = new Roulette({ rng: { int: () => 17 } });
    game.place('17', 10); game.place('17-20', 20); game.place('black', 50); game.place('red', 100); game.place('17', 10);
    expect(game.total).toBe(190);
    const r = game.spin();
    expect(r).toMatchObject({ number: 17, color: 'black', bet: 190, returned: 20 * 36 + 20 * 18 + 50 * 2 });
    expect(game.total).toBe(0);
    expect(() => game.spin()).toThrow();
  });

  test('only takes whole bets in steps of 10', () => {
    const game = new Roulette({ rng: createRng(1) });
    for (const bad of [0, -10, 5, 15, 10.5, NaN]) expect(() => game.place('red', bad)).toThrow();
    expect(() => game.place('38', 10)).toThrow();
    game.place('red', 30);
    expect(() => game.remove('red', 40)).toThrow();
    game.remove('red', 10); expect(game.total).toBe(20);
    game.remove('red'); expect(game.bets.size).toBe(0);
  });

  test('remembers the last 10 results, newest first', () => {
    let n = 0;
    const game = new Roulette({ rng: { int: () => n++ } });
    for (let i = 0; i < 13; i++) { game.place('red', 10); game.spin(); }
    expect(game.history).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
  });

  test('same seed, same numbers, whatever you bet; all numbers equally likely', () => {
    const play = (id) => {
      const game = new Roulette({ rng: createRng(99) });
      return Array.from({ length: 74000 }, () => { game.place(id, 10); return game.spin().number; });
    };
    const a = play('red');
    expect(play('17')).toEqual(a);
    const counts = ALL.map((n) => a.filter((x) => x === n).length);
    const chi = counts.reduce((s, c) => s + (c - 2000) ** 2 / 2000, 0);
    expect(chi).toBeLessThan(68); // 36 degrees of freedom: about 1 in 1,000
  });
});

describe('the ball', () => {
  test('always ends in the pocket of the number the engine chose', () => {
    for (const n of ALL) {
      const end = ballAt(n, SPIN_TIME);
      expect(numberAt(end.angle)).toBe(n);
      expect(end.r).toBeCloseTo(REST.r); expect(end.y).toBeCloseTo(REST.y);
    }
  });

  test('moves smoothly all the way and never turns back', () => {
    for (const n of [0, 17, 26]) {
      let last = ballAt(n, 0);
      for (let t = 1 / 240; t <= SPIN_TIME; t += 1 / 240) {
        const b = ballAt(n, t);
        expect(b.angle).toBeGreaterThanOrEqual(last.angle);
        expect(b.angle - last.angle).toBeLessThan(0.07);
        expect(Math.abs(b.r - last.r)).toBeLessThan(0.02);
        expect(Math.abs(b.y - last.y)).toBeLessThan(0.02);
        last = b;
      }
    }
  });
});

describe('the betting layout', () => {
  test('clicking where a bet\'s chips lie picks that same bet, for all 157', () => {
    expect(BETS.size).toBe(157);
    for (const id of BETS.keys()) { const { x, z } = spotOf(id); expect(betAt(x, z)).toBe(id); }
  });

  test('every point gives a real bet or nothing', () => {
    const found = new Set();
    for (let x = BOARD.left - 0.5; x < GRID.x1 + 1; x += 0.02) for (let z = BOARD.top - 0.5; z < BOTTOM + 0.5; z += 0.02) {
      const id = betAt(x, z);
      if (id !== null) { expect(BETS.has(id)).toBe(true); found.add(id); }
    }
    expect(found.size).toBe(157);
    expect(betAt(-3, 0)).toBe(null);
  });
});
