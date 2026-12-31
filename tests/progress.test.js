import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config.js';
import { Progress, SLOTS } from '../src/engine/progress.js';

const reload = (p, chips) => new Progress(JSON.parse(JSON.stringify(p.toJSON(chips))));

describe('opening tables', () => {
  it('starts with only blackjack and the slot machine open', () => {
    const p = new Progress();
    expect(p.bank.chips).toBe(1000);
    expect(Object.keys(CONFIG.opensAt).filter((t) => p.isOpen(t))).toEqual(['blackjack', 'slots']);
  });
  it('opens exactly at the mark, and stays open after losing it all', () => {
    const p = new Progress();
    p.bank.give(999); expect(p.isOpen('roulette')).toBe(false);
    p.bank.give(1); expect(p.isOpen('roulette')).toBe(true);
    p.bank.take(2000); expect(p.isOpen('roulette')).toBe(true);
    expect(reload(p).isOpen('roulette')).toBe(true);
    expect(p.isOpen('baccarat')).toBe(false);
  });
});

describe('the shop', () => {
  it('takes the price once, and puts the item on', () => {
    const p = new Progress();
    expect(p.buy('hat-straw')).toBe(true);
    expect([p.bank.chips, p.wearing.hat]).toEqual([700, 'hat-straw']);
    expect(p.buy('hat-straw')).toBe(false);
    expect(p.bank.chips).toBe(700);
  });
  it('never takes your last chips', () => {
    const p = new Progress({ chips: 299 });
    expect(p.problem('robe-moss')).toBe('chips');
    expect(p.buy('robe-moss')).toBe(false);
    p.bank.give(1);
    expect(p.buy('robe-moss')).toBe(true);
    expect(p.bank.chips).toBe(CONFIG.shop.keep);
  });
  it('only lets you wear what you own', () => {
    const p = new Progress();
    expect(p.wear('robe-night')).toBe(false);
    p.buy('robe-moss'); p.wear('robe-lake');
    expect(p.item('robe').id).toBe('robe-lake');
  });
  it('has one free item for every slot', () => {
    for (const slot of SLOTS) expect(CONFIG.shop.items.filter((i) => i.slot === slot && !i.price)).toHaveLength(1);
  });
});

describe('luxury items', () => {
  const rich = (chips = 600000) => new Progress({ chips });
  it('sells for half, once, and is gone', () => {
    const p = rich();
    p.buy('car-tourer');
    expect(p.bank.chips).toBe(350000);
    expect(p.worth('car-tourer')).toBe(125000);
    expect(p.sell('car-tourer')).toBe(125000);
    expect(p.sell('car-tourer')).toBe(0);
    expect(p.bank.chips).toBe(475000);
    expect(p.owned.has('car-tourer')).toBe(false);
  });
  it('can never be used to make chips', () => {
    for (const { id, price } of CONFIG.luxury.items) {
      const p = rich(5000000); expect(p.buy(id)).toBe(true); p.sell(id);
      expect(p.bank.chips).toBeLessThan(5000000);
      expect(Number.isInteger(p.worth(id)) && price > 0).toBe(true);
    }
  });
  it('comes off when sold, and wears one of each kind', () => {
    const p = rich();
    p.buy('watch-steel'); p.buy('watch-gold'); p.buy('neck-pearls');
    expect([p.wearing.wrist, p.wearing.neck]).toEqual(['watch-gold', 'neck-pearls']);
    p.sell('watch-gold'); expect(p.wearing.wrist).toBeNull();
    expect(p.takeOff('neck-pearls')).toBe(true); expect(p.owned.has('neck-pearls')).toBe(true);
  });
  it('does not buy back clothes, or things you never had', () => {
    const p = rich(); p.buy('robe-moss');
    const before = p.bank.chips;
    for (const id of ['robe-moss', 'robe-lake', 'watch-gold', 'moon']) expect(p.sell(id)).toBe(0);
    expect(p.bank.chips).toBe(before);
    expect(p.takeOff('robe-moss')).toBe(false);
  });
  it('is still yours after going broke: the gift comes first', () => {
    const p = rich(5100); p.buy('watch-steel'); p.bank.take(100);
    expect(p.bank.rescue()).toBe(CONFIG.bank.gift);
    expect(p.owned.has('watch-steel')).toBe(true);
  });
  it('is saved, and a damaged save cannot hand one out', () => {
    const p = rich(); p.buy('watch-gold'); p.buy('car-runabout');
    expect(reload(p).toJSON()).toEqual(p.toJSON());
    const q = new Progress({ wearing: { wrist: 'watch-gold', neck: 'robe-lake' }, owned: ['robe-lake'] });
    expect([q.wearing.wrist, q.wearing.neck]).toEqual([null, null]);
  });
});

describe('saving', () => {
  it('brings everything back', () => {
    const p = new Progress();
    p.bank.give(5000); p.buy('back-star'); p.met = true; p.won = true; p.shown.add('roulette');
    p.night = { chips: [3000, 1000, 2000, 4000, 0], hands: 7, button: 2 };
    expect(reload(p).toJSON()).toEqual(p.toJSON());
  });
  it('survives nonsense', () => {
    const fresh = new Progress().toJSON();
    for (const bad of [null, 5, 'x', [], { chips: -5 }, { chips: 1.5, best: 'lots' }, { chips: '9', owned: 7, wearing: 'hat', night: [] },
      { owned: ['crown'], wearing: { robe: 'robe-night', hat: 'robe-lake' }, shown: ['bingo'] },
      { night: { chips: [1, 2, 3, 4, 5], hands: 0, button: 0 } }, { night: { chips: [0, 10000, 0, 0, 0], hands: 9, button: 1 } }]) expect(new Progress(bad).toJSON()).toEqual(fresh);
  });
  it('keeps the best total at least as high as the chips', () => expect(new Progress({ chips: 9000, best: 10 }).bank.best).toBe(9000));
});
