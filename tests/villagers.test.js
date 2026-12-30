import { describe, expect, test } from 'vitest';
import { CONFIG } from '../src/config.js';
import { Poker } from '../src/engine/poker.js';
import { createRng } from '../src/engine/rng.js';
import { Notes, chanceToWin, decide, startingRank } from '../src/engine/villagers.js';
import { check } from './playHands.js';

const SUIT = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
const parse = (text) => text.split(' ').map((t) => ({ rank: t.slice(0, -1), suit: SUIT[t.at(-1)] }));
const VILLAGERS = CONFIG.poker.villagers;

describe('judging cards', () => {
  test('starting hands are ranked sensibly', () => {
    const r = (t) => startingRank(...parse(t));
    expect(r('As Ah')).toBe(0);
    expect(r('As Ks')).toBeLessThan(r('As Kh'));
    expect(r('Ks Kh')).toBeLessThan(r('9s 9h'));
    expect(r('8s 7s')).toBeLessThan(r('8s 2h'));
    expect(r('7s 2h')).toBeGreaterThan(0.9);
  });
  test('chance to win matches known figures', () => {
    const chance = (cards, board, rivals) => chanceToWin(parse(cards), board ? parse(board) : [], Array(rivals).fill(1), createRng(3), 20000);
    expect(chance('As Ah', '', 1)).toBeCloseTo(0.852, 1);
    expect(chance('As Ah', '', 4)).toBeCloseTo(0.559, 1);
    expect(chance('7s 2h', '', 1)).toBeCloseTo(0.346, 1);
    expect(chance('As Ks', 'Qs Js 10s', 4)).toBe(1);
  });
});

test('a decision depends only on what that villager can see', () => {
  const rng = createRng(8);
  for (let n = 0; n < 300; n++) {
    const game = new Poker({ rng, chips: [2000, 2000, 2000, 2000, 2000] });
    game.startHand();
    for (let i = rng.int(12); i > 0 && game.phase === 'betting'; i--) game.act(check(game.view(game.turn)));
    if (game.phase !== 'betting') continue;
    const seat = game.turn; const who = VILLAGERS[n % 4];
    const before = decide(game.view(seat), who, createRng(n));
    // Swap every hidden card: other hands and the rest of the deck
    game.players.forEach((p, s) => { if (s !== seat) p.cards = parse('As Ah'); });
    game.deck = game.deck.toReversed();
    expect(decide(game.view(seat), who, createRng(n))).toEqual(before);
  }
});

describe('what Sharp remembers', () => {
  const hand = (action) => [{ seat: 0, street: 'preflop', action }];
  test('habits start as a guess and move towards what was seen', () => {
    const notes = new Notes(2); const start = notes.habits(0).raises;
    for (let i = 0; i < 50; i++) notes.record(hand('raise'));
    expect(start).toBeCloseTo(0.18); expect(notes.habits(0).raises).toBeGreaterThan(0.8);
    expect(notes.habits(1).raises).toBe(start); // nobody else is judged by it
    notes.clear(0); expect(notes.habits(0).raises).toBe(start);
  });
  test('calls an all-in more often from someone who does it every hand', () => {
    const wild = new Notes(2); const shy = new Notes(2);
    for (let i = 0; i < 60; i++) { wild.record(hand('raise')); shy.record(hand('fold')); }
    const calls = { wild: 0, shy: 0 }; const rng = createRng(12);
    for (let n = 0; n < 1000; n++) {
      const game = new Poker({ rng, chips: [2000, 2000] });
      game.startHand(); game.act({ type: 'raise', to: 2000 });
      for (const [name, notes] of [['wild', wild], ['shy', shy]]) if (decide(game.view(1), VILLAGERS[3], createRng(n), notes).type === 'call') calls[name]++;
    }
    expect(calls.wild).toBeGreaterThan(250); expect(calls.shy).toBeLessThan(60);
  });
});

test('with real stacks and buying back in, every action is allowed and chips are kept', () => {
  const game = new Poker({ rng: createRng(5), chips: [2000, 2000, 2000, 2000] }); const mind = createRng(6);
  let total = 8000; let rebuys = 0; const from = [...Array(4)].map(() => new Set());
  for (let h = 0; h < 2500; h++) {
    game.players.forEach((p, s) => { if (p.chips < 20) { total += 2000 - p.chips; game.setChips(s, 2000); rebuys++; } });
    game.startHand();
    while (game.phase === 'betting') {
      const { turn } = game; const action = decide(game.view(turn), VILLAGERS[turn], mind);
      if (!(action.sure >= 0 && action.sure <= 1)) throw new Error(`sure is ${action.sure}`);
      if (action.type === 'fold' && game.legal().canCheck) throw new Error('Folded for free');
      from[turn].add(action.type);
      game.act(action); // throws if it breaks the rules
    }
    if (game.players.reduce((n, p) => n + p.chips, 0) !== total) throw new Error('Chips changed');
  }
  expect(rebuys).toBeGreaterThan(0);
  for (const used of from) expect([...used].sort()).toEqual(['call', 'check', 'fold', 'raise']); // nobody is stuck in one habit
}, 60000);
