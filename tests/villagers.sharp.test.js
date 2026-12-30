import { expect, test } from 'vitest';
import { CONFIG } from '../src/config.js';
import { play, villager } from './playHands.js';

const VILLAGERS = CONFIG.poker.villagers;

test('Sharp is the hardest to beat', () => {
  const rows = play(VILLAGERS.map(villager), 6000, 23);
  expect(rows[3].net).toBeGreaterThan(0);
  expect(rows[3].net).toBe(Math.max(...rows.map((r) => r.net)));
}, 60000);
