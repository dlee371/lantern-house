import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config.js';
import { PokerNight } from '../src/engine/night.js';
import { Poker } from '../src/engine/poker.js';
import { createRng } from '../src/engine/rng.js';
import { Notes, decide } from '../src/engine/villagers.js';

// Plays whole poker nights with villagers in every seat
function playNight(seed, everyHand = () => {}) {
  const night = new PokerNight(); const mind = createRng(seed + 5); const notes = new Notes(5);
  const game = new Poker({ rng: createRng(seed), chips: night.chips });
  const who = [CONFIG.poker.villagers[3], ...CONFIG.poker.villagers];
  for (let h = 0; h < 400; h++) {
    night.begin(game);
    game.startHand();
    while (game.phase === 'betting') { everyHand(night, game); game.act(decide(game.view(game.turn), who[game.turn], mind, notes)); }
    notes.record(game.history);
    const end = night.finish(game);
    if (night.prize !== 10000) throw new Error('chips went missing');
    if (end) return { end, hands: night.hands };
  }
  return { end: 'never' };
}

describe('poker night', () => {
  // Sixty nights, a few at a time so that a busy computer doesn't run out of time
  const nights = [];
  it.each([0, 1, 2, 3, 4, 5])('always ends (ten nights, batch %i)', (batch) => {
    for (let i = batch * 10; i < batch * 10 + 10; i++) nights.push(playNight(i * 101 + 3));
    expect(nights.filter((n) => n.end === 'never')).toEqual([]);
  });
  it('has a sensible length, and can be won', () => {
    expect(nights).toHaveLength(60);
    expect(Math.max(...nights.map((n) => n.hands))).toBeLessThan(120);
    expect(nights.filter((n) => n.end === 'won').length).toBeGreaterThan(3);
  });
  it('raises the blinds on time and stops at the top', () => {
    const at = (hands) => new PokerNight({ hands }).blinds.bigBlind;
    expect([at(0), at(4), at(5), at(10), at(9999)]).toEqual([20, 20, 40, 60, 1000]);
  });
  it('can be saved at any moment, and a hand left halfway counts as folded', () => {
    let checked = 0;
    for (const seed of [4, 9]) playNight(seed, (night, game) => {
      const saved = night.save(game, true); checked++;
      expect(saved.chips.reduce((a, b) => a + b)).toBe(10000);
      expect(saved.chips[0]).toBe(game.players[0].chips);
    });
    expect(checked).toBeGreaterThan(100);
  });
});
