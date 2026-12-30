import { expect, test } from 'vitest';
import { CONFIG } from '../src/config.js';
import { check, play, shove, villager } from './playHands.js';

const VILLAGERS = CONFIG.poker.villagers;

test.each([['going all-in every hand', shove, 41], ['calling everything', check, 42]])('%s does not beat them', (_, trick, seed) => {
  const rows = play([trick, ...VILLAGERS.map(villager)], 4000, seed);
  expect(rows[0].net).toBeLessThan(0);
}, 60000);
