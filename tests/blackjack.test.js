import { describe, expect, it } from 'vitest';
import { Bank } from '../src/engine/bank.js';
import { Blackjack, cardValue, handValue } from '../src/engine/blackjack.js';
import { payFrom } from '../src/engine/chips.js';
import { createRng } from '../src/engine/rng.js';

const cards = (text) => text.split(' ').map((rank) => ({ rank, suit: 'spades' }));
// Deal order is player, dealer, player, dealer (hidden), then draws.
function game(text) {
  const shoe = [...cards(text), ...cards(Array(300).fill('2').join(' '))];
  return new Blackjack({ rng: createRng(1), shoe });
}
const RICH = 1e6;
const result = (events) => events.find((e) => e.type === 'result');
function play(text, ...actions) {
  const g = game(text);
  let events = g.deal(100);
  for (const a of actions) events = g.act(a, RICH);
  return { g, events, r: result(events) };
}

describe('hand values', () => {
  it.each([
    ['A K', 21, true], ['A A', 12, true], ['A A 9', 21, true], ['A 6', 17, true], ['A 6 10', 17, false],
    ['A A A A 10', 14, false], ['K Q J', 30, false], ['10 6 5', 21, false], ['A 5 5 A', 12, false],
  ])('%s is %i', (text, total, soft) => {
    expect(handValue(cards(text))).toEqual({ total, soft });
  });
});

describe('settling', () => {
  it.each([
    ['higher total wins 1:1', '10 10 10 9', ['stand'], 'win', 200],
    ['lower total loses', '10 10 8 9', ['stand'], 'lose', 0],
    ['equal totals push', '10 10 9 9', ['stand'], 'push', 100],
    ['bust loses', '10 10 6 7 K', ['hit'], 'bust', 0],
    ['dealer bust pays', '10 10 3 6 K', ['stand'], 'win', 200],
    ['three-card 21 pays only 1:1', '10 10 5 9 6', ['hit'], 'win', 200],
  ])('%s', (_, text, actions, outcome, returned) => {
    expect(play(text, ...actions).r.hands[0]).toMatchObject({ outcome, returned });
  });
  it('player bust loses even if the dealer would have bust, and the dealer does not draw', () => {
    const { g, r } = play('10 10 6 6 K', 'hit');
    expect(r.returned).toBe(0);
    expect(g.dealer).toHaveLength(2);
  });
});

describe('blackjack', () => {
  it('pays 3:2 straight away', () => {
    const { g, r } = play('A 5 K 9');
    expect(r.hands[0]).toMatchObject({ outcome: 'blackjack', returned: 250 });
    expect(g.phase).toBe('betting');
    expect(g.dealer).toHaveLength(2);
  });
  it('stays whole for every allowed bet', () => {
    for (let bet = 10; bet <= 500; bet += 10) expect(result(game('A 5 K 9').deal(bet)).returned).toBe(bet * 2.5);
  });
  it('pushes against a dealer blackjack', () => {
    expect(play('A A K K').r.hands[0]).toMatchObject({ outcome: 'push', returned: 100 });
  });
  it.each(['A K', 'K A'])('dealer %s ends the hand before the player acts', (d) => {
    const [up, hole] = d.split(' ');
    const { events, r } = play(`10 ${up} 10 ${hole}`);
    expect(events.find((e) => e.type === 'peek')).toEqual({ type: 'peek', blackjack: true });
    expect(r).toMatchObject({ bet: 100, returned: 0 });
  });
  it('does not check when a low card is showing', () => {
    expect(play('10 9 9 A').events.some((e) => e.type === 'peek')).toBe(false);
  });
  it('beats an ordinary 21', () => {
    // Player 21 in three cards can never meet a dealer blackjack: it was checked first.
    const { events } = play('5 K 6 9');
    expect(events.find((e) => e.type === 'peek')).toEqual({ type: 'peek', blackjack: false });
  });
});

describe('dealer', () => {
  it('stands on soft 17', () => {
    const { g } = play('10 A 8 6', 'stand');
    expect(g.dealer).toHaveLength(2);
  });
  it('draws on 16', () => {
    expect(play('10 10 8 6 5', 'stand').g.dealer).toHaveLength(3);
  });
  it('never gives away the hidden card before the reveal', () => {
    const events = game('10 9 5 7').deal(100);
    expect(events.filter((e) => e.to === 'dealer').map((e) => e.card?.rank ?? null)).toEqual(['9', null]);
  });
});

describe('double', () => {
  it('doubles the bet and takes exactly one card', () => {
    const { g, r } = play('5 6 6 10 10 10', 'double');
    expect(g.hands[0].cards).toHaveLength(3);
    expect(r).toMatchObject({ bet: 200, returned: 400 });
  });
  it('is allowed on any first two cards, never on three', () => {
    const g = game('K 6 9 10 2');
    g.deal(100);
    expect(g.legalActions(100)).toContain('double');
    g.act('hit', RICH);
    expect(g.legalActions(RICH)).toEqual([]); // 21 stands by itself
    const h = game('2 6 3 10 2');
    h.deal(100); h.act('hit', RICH);
    expect(h.legalActions(RICH)).toEqual(['hit', 'stand']);
  });
  it('needs enough chips', () => {
    const g = game('8 6 8 10');
    g.deal(100);
    expect(g.legalActions(99)).toEqual(['hit', 'stand']);
    expect(() => g.act('double', 99)).toThrow();
  });
});

describe('split', () => {
  it('needs equal values, so K and Q count', () => {
    const can = (t) => { const g = game(t); g.deal(100); return g.legalActions(RICH).includes('split'); };
    expect(can('K 6 Q 10')).toBe(true);
    expect(can('8 6 8 10')).toBe(true);
    expect(can('8 6 9 10')).toBe(false);
  });
  it('plays two hands and pays each on its own', () => {
    // 8,8 vs 6+10. Hands get 3 and 10. First doubles on 11 with a 10. Dealer draws 2 = 18.
    const { r } = play('8 6 8 10 3 10 10 2', 'split', 'double', 'stand');
    expect(r.hands).toEqual([
      { outcome: 'win', bet: 200, returned: 400 },
      { outcome: 'push', bet: 100, returned: 100 },
    ]);
    expect(r).toMatchObject({ bet: 300, returned: 500 });
  });
  it('is allowed only once', () => {
    const { g } = play('8 6 8 10 8 8', 'split');
    expect(g.legalActions(RICH)).toEqual(['hit', 'stand', 'double']);
  });
  it('gives aces one card each, and 21 is not a blackjack', () => {
    const { g, r } = play('A 6 A 10 K 5 10', 'split');
    expect(g.phase).toBe('betting');
    expect(g.hands.map((h) => h.cards.length)).toEqual([2, 2]);
    expect(r.hands[0]).toMatchObject({ outcome: 'win', returned: 200 });
  });
  it('ten and ace after splitting tens pays 1:1', () => {
    const { r } = play('K 6 K 10 A 9 10', 'split', 'stand');
    expect(r.hands[0]).toMatchObject({ outcome: 'win', returned: 200 });
  });
  it('one bust hand does not stop the other', () => {
    const { r } = play('8 6 8 10 7 10 K 10', 'split', 'hit', 'stand');
    expect(r.hands.map((h) => h.outcome)).toEqual(['bust', 'win']);
  });
});

describe('shoe and bets', () => {
  it('has 312 cards and reshuffles only between hands, after 75%', () => {
    const g = new Blackjack({ rng: createRng(5) });
    expect(g.shoe).toHaveLength(312);
    g.next = 233;
    let e = g.deal(10);
    expect(e.some((x) => x.type === 'shuffle')).toBe(false);
    while (g.phase === 'player') g.act('stand', 0);
    e = g.deal(10);
    expect(e[0].type).toBe('shuffle');
    expect(g.next).toBe(4);
  });
  it.each([0, 5, 15, -10, 10.5, NaN])('rejects a bet of %s', (bet) => {
    expect(() => game('5 5 5 5').deal(bet)).toThrow();
  });
  it('refuses to act or deal at the wrong time', () => {
    const g = game('5 5 5 5');
    expect(() => g.act('hit', RICH)).toThrow();
    g.deal(10);
    expect(() => g.deal(10)).toThrow();
  });
});

describe('leaving mid-hand', () => {
  it('gives up every bet on the table and allows a fresh deal', () => {
    const g = game('8 6 8 10 3 5');
    g.deal(100); g.act('split', RICH);
    expect(g.atStake).toBe(200);
    expect(g.forfeit()).toBe(200);
    expect(g.atStake).toBe(0);
    expect(() => g.deal(10)).not.toThrow();
  });
});

// Standard published basic strategy for these rules, used to check the odds.
function basicStrategy(g, chips) {
  const { cards: c } = g.hand;
  const { total, soft } = handValue(c);
  const up = cardValue(g.dealer[0]);
  const can = g.legalActions(chips);
  if (can.includes('split')) {
    const v = cardValue(c[0]);
    if (v === 11 || v === 8) return 'split';
    if ((v === 2 || v === 3 || v === 7) && up <= 7) return 'split';
    if (v === 6 && up <= 6) return 'split';
    if (v === 9 && up !== 7 && up < 10) return 'split';
    if (v === 4 && (up === 5 || up === 6)) return 'split';
  }
  const double = can.includes('double');
  if (soft) {
    if (double && up <= 6 && ((total >= 17 && total <= 18 && up >= 3) || (total >= 15 && total <= 16 && up >= 4) || (total >= 13 && total <= 14 && up >= 5))) return 'double';
    return total >= 19 || (total === 18 && up <= 8) ? 'stand' : 'hit';
  }
  if (double && ((total === 11 && up <= 10) || (total === 10 && up <= 9) || (total === 9 && up >= 3 && up <= 6))) return 'double';
  if (total >= 17) return 'stand';
  if (total >= 13) return up <= 6 ? 'stand' : 'hit';
  if (total === 12) return up >= 4 && up <= 6 ? 'stand' : 'hit';
  return 'hit';
}

function simulate(hands, seed) {
  const g = new Blackjack({ rng: createRng(seed) });
  let staked = 0; let net = 0; let naturals = 0;
  for (let i = 0; i < hands; i++) {
    let events = g.deal(10);
    while (g.phase === 'player') events = g.act(basicStrategy(g, RICH), RICH);
    const r = result(events);
    if (!Number.isInteger(r.returned)) throw new Error('Broken chip');
    staked += 10; net += r.returned - r.bet;
    if (r.hands[0].outcome === 'blackjack') naturals++;
  }
  return { edge: -net / staked, naturals: naturals / hands };
}

describe('odds', () => {
  it('matches the known house edge and blackjack rate over 400,000 hands', () => {
    const { edge, naturals } = simulate(400000, 2024);
    // Published edge for these rules is about 0.4%. Sampling noise here is about 0.2%.
    expect(edge).toBeGreaterThan(-0.002);
    expect(edge).toBeLessThan(0.011);
    // Player blackjack 4.75%, minus the few that push = about 4.53%
    expect(naturals).toBeGreaterThan(0.044);
    expect(naturals).toBeLessThan(0.0466);
  }, 60000);
});

describe('bank and change', () => {
  it('never goes negative or fractional', () => {
    const b = new Bank(100);
    expect(() => b.take(101)).toThrow();
    expect(() => b.give(0.5)).toThrow();
    b.take(95);
    expect(b.broke).toBe(true);
  });
  it('pays any exact amount from any pile', () => {
    const rng = createRng(3); const all = [1, 5, 10, 50, 100, 500, 1000];
    for (let n = 0; n < 5000; n++) {
      const pile = Array.from({ length: 1 + rng.int(12) }, () => all[rng.int(7)]);
      const total = pile.reduce((a, b) => a + b, 0);
      const amount = rng.int(total + 1);
      const { pay, change } = payFrom(pile, amount);
      const sum = (a) => a.reduce((x, y) => x + y, 0);
      expect(new Set(pay).size).toBe(pay.length);
      expect(sum(pay.map((i) => pile[i])) + sum(change?.hand ?? [])).toBe(amount);
      if (change) {
        expect(pay).not.toContain(change.index);
        expect(sum(change.hand) + sum(change.keep)).toBe(pile[change.index]);
      }
    }
  });
});
