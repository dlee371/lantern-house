import { describe, expect, it } from 'vitest';
import { createRng } from '../src/engine/rng.js';
import { makeDeck, shuffle } from '../src/engine/cards.js';
import { classifyPayout, countSteps } from '../src/engine/payout.js';
import { chipsFor } from '../src/engine/chips.js';
import { CONFIG } from '../src/config.js';

const key = (c) => c.rank + c.suit;
const sum = (a) => a.reduce((x, y) => x + y, 0);

describe('shuffle', () => {
  it('keeps exactly the same cards', () => {
    const deck = makeDeck(6);
    expect(deck).toHaveLength(312);
    expect(shuffle(deck, createRng(1)).map(key).sort()).toEqual(deck.map(key).sort());
  });
  it('replays from a seed, and differs between seeds', () => {
    const run = (s) => shuffle(makeDeck(), createRng(s)).map(key);
    expect(run(7)).toEqual(run(7));
    expect(run(7)).not.toEqual(run(8));
  });
  it('gives every order of three cards about equally often', () => {
    const rng = createRng(99);
    const seen = {};
    for (let i = 0; i < 60000; i++) {
      const k = shuffle([1, 2, 3], rng).join('');
      seen[k] = (seen[k] ?? 0) + 1;
    }
    expect(Object.keys(seen)).toHaveLength(6);
    for (const n of Object.values(seen)) expect(Math.abs(n - 10000)).toBeLessThan(400);
  });
});

describe('payout tiers', () => {
  it('never celebrates a loss or a returned bet', () => {
    expect(classifyPayout(100, 50)).toMatchObject({ outcome: 'loss', tier: null });
    expect(classifyPayout(100, 0)).toMatchObject({ outcome: 'loss', tier: null });
    expect(classifyPayout(100, 100)).toMatchObject({ outcome: 'push', tier: null });
  });
  it.each([
    [200, 'small'], [249, 'small'], [250, 'medium'], [599, 'medium'],
    [600, 'big'], [2099, 'big'], [2100, 'huge'], [3600, 'huge'],
  ])('bet 100, %i back is %s', (returned, tier) => {
    expect(classifyPayout(100, returned).tier).toBe(tier);
  });
  it.each([[1, 24], [19, 10], [3500, 24]])('counts to exactly %i', (amount, steps) => {
    const s = countSteps(amount, steps);
    expect(s.at(-1)).toBe(amount);
    s.forEach((n, i) => { expect(Number.isInteger(n)).toBe(true); if (i) expect(n).toBeGreaterThan(s[i - 1]); });
  });
});

describe('chipsFor', () => {
  it('never needs a mountain of chips, however rich you are', () => {
    for (const n of [9999, 50000, 199999, 700000, 999999, 3000000, 9999999]) for (const min of [1, 18, 20]) {
      const chips = chipsFor(n, min);
      expect(chips.length).toBeLessThanOrEqual(45);
      expect(chips.reduce((a, b) => a + b, 0)).toBe(n);
    }
  });
  it('has chip values that each divide into the next one up', () => {
    CONFIG.chipValues.forEach((v, i, all) => { if (i) expect(all[i - 1] % v).toBe(0); });
  });
  it('always adds up, with or without breaking chips', () => {
    for (let n = 0; n <= 3000; n++) {
      expect(sum(chipsFor(n))).toBe(n);
      expect(sum(chipsFor(n, 12))).toBe(n);
    }
  });
  it('breaks chips to reach a minimum count', () => {
    expect(chipsFor(1000)).toEqual([1000]);
    expect(chipsFor(1000, 12).length).toBeGreaterThanOrEqual(12);
  });
  it('rejects fractions and negatives', () => {
    expect(() => chipsFor(1.5)).toThrow();
    expect(() => chipsFor(-1)).toThrow();
  });
});
