import { describe, expect, it } from 'vitest';
import { classifyPayout } from '../src/engine/payout.js';
import { createRng } from '../src/engine/rng.js';
import { LINES, REEL, Slots, exactOdds, lineFor } from '../src/engine/slots.js';

describe('slot machine', () => {
  it('has the odds it promises, counted over every possible stop', () => {
    const { total, ways, wins, comesBack } = exactOdds();
    expect(total).toBe(13824);
    // Worked out by hand from how many of each picture a reel holds: 1, 2, 3, 5, 6, 7
    expect(ways).toEqual({ lantern: 1, fox: 8, moon: 27, koi: 125, teapot: 216, leaf: 343, leaves: 3 * 7 * 7 * 17 });
    expect(comesBack).toBeCloseTo(0.9497, 4);
    expect(wins).toBeCloseTo(0.2329, 4);
  });
  it('reads a line in any order', () => {
    expect(lineFor(['leaf', 'fox', 'leaf']).id).toBe('leaves');
    expect(lineFor(['leaf', 'leaf', 'leaf']).id).toBe('leaf');
    expect(lineFor(['fox', 'fox', 'moon'])).toBeNull();
    expect(lineFor(['leaf', 'koi', 'moon'])).toBeNull();
  });
  it('never calls it a win unless you end up ahead', () => {
    for (const l of LINES) { expect(l.pays).toBeGreaterThan(1); expect(classifyPayout(10, 10 * l.pays).tier).toBeTruthy(); }
    expect(classifyPayout(10, 0).tier).toBeFalsy();
  });
  it('stops everywhere equally often, on every reel, whatever the bet', () => {
    const slots = new Slots({ rng: createRng(8) }); const spins = 120000;
    const counts = [0, 1, 2].map(() => REEL.map(() => 0)); let back = 0;
    for (let i = 0; i < spins; i++) {
      const r = slots.spin(i % 2 ? 10 : 500);
      r.stops.forEach((s, reel) => counts[reel][s]++);
      if (r.symbols.some((s, k) => s !== REEL[r.stops[k]])) throw new Error("wrong picture");
      back += r.returned / r.bet;
    }
    for (const reel of counts) for (const n of reel) expect(Math.abs(n / (spins / 24) - 1)).toBeLessThan(0.07);
    expect(Math.abs(back / spins - 0.95)).toBeLessThan(0.08);
  });
  it('refuses odd bets', () => {
    const slots = new Slots({ rng: createRng(1) });
    for (const bad of [0, -10, 15, 10.5, '10']) expect(() => slots.spin(bad)).toThrow();
  });
});
