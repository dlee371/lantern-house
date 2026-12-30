import { expect, test } from 'vitest';
import { CONFIG } from '../src/config.js';
import { Bank } from '../src/engine/bank.js';
import { Blackjack } from '../src/engine/blackjack.js';
import { createRng } from '../src/engine/rng.js';

test('the host only helps when there is too little left to bet', () => {
  const { gift, brokeBelow } = CONFIG.bank;
  const poor = new Bank(brokeBelow - 1);
  expect(poor.rescue()).toBe(gift);
  expect(poor.chips).toBe(brokeBelow - 1 + gift);
  expect(poor.rescue()).toBe(0); // not twice
  expect(new Bank(brokeBelow).rescue()).toBe(0);
});

test('leaving a hand with everything bet can never strand the player at zero', () => {
  let left = 0;
  for (let seed = 0; seed < 50; seed++) {
    const bank = new Bank(1000);
    const game = new Blackjack({ rng: createRng(seed) });
    bank.take(1000);
    game.deal(1000);
    if (game.phase !== 'player') continue; // a natural ended it at once
    left++;
    expect(game.forfeit()).toBe(1000);
    expect(game.atStake).toBe(0);
    expect(bank.rescue()).toBe(CONFIG.bank.gift);
  }
  expect(left).toBeGreaterThan(30);
});
