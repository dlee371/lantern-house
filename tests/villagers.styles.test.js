import { expect, test } from 'vitest';
import { CONFIG } from '../src/config.js';
import { play, villager } from './playHands.js';

const VILLAGERS = CONFIG.poker.villagers;

test('each villager plays differently enough to notice', () => {
  const [c, b, q, s] = play(VILLAGERS.map(villager), 3000, 11);
  // Careful plays few hands, Curious plays most
  expect(c.played).toBeLessThan(s.played - 0.04);
  expect(s.played).toBeLessThan(b.played - 0.05);
  expect(b.played).toBeLessThan(q.played - 0.05);
  // Bold raises most, Curious hardly ever
  expect(b.raised).toBeGreaterThan(s.raised * 1.25);
  expect(s.raised).toBeGreaterThan(c.raised * 1.5);
  expect(q.raised).toBeLessThan(b.raised / 3);
  // After the flop: Careful gives up easily, Curious does not, Bold bets rather than calls
  expect(c.foldsToBet).toBeGreaterThan(q.foldsToBet + 0.2);
  expect(b.betsPerCall).toBeGreaterThan(q.betsPerCall * 4);
  expect(b.betSize).toBeGreaterThan(q.betSize * 1.5);
  expect(q.showdowns).toBeGreaterThan(c.showdowns * 1.5);
}, 60000);
