import { describe, expect, test } from 'vitest';
import { makeDeck } from '../src/engine/cards.js';
import { Poker, buildPots, sharePot } from '../src/engine/poker.js';
import { scoreHand } from '../src/engine/pokerHands.js';
import { createRng } from '../src/engine/rng.js';

const SUIT = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
const parse = (text) => text.split(' ').map((t) => ({ rank: t.slice(0, -1), suit: SUIT[t.at(-1)] }));
const FOLD = { type: 'fold' }; const CHECK = { type: 'check' }; const CALL = { type: 'call' };
const to = (n) => ({ type: 'raise', to: n });
const chipsOf = (g) => g.players.map((p) => p.chips);
const sum = (list) => list.reduce((a, b) => a + b, 0);

// Seat 0 has the button. `holes` lists each seat's two cards from seat 0 on.
function table(chips, holes = null, board = '2c 7d 9h Js 3c') {
  let deck = null;
  if (holes) {
    const order = chips.map((_, i) => (i + 1) % chips.length);
    const b = parse(board); const h = holes.map(parse); const burn = { rank: '2', suit: 'spades' };
    deck = [...order.map((s) => h[s][0]), ...order.map((s) => h[s][1]), burn, b[0], b[1], b[2], burn, b[3], burn, b[4]];
  }
  const game = new Poker({ rng: createRng(5), chips, deck });
  const all = game.startHand();
  const run = (...actions) => { let last = []; for (const a of actions) { last = game.act(a); all.push(...last); } return last; };
  return { game, all, run, result: () => all.findLast((e) => e.type === 'result') };
}

describe('starting a hand', () => {
  test('blinds sit left of the button and the seat after them acts first', () => {
    const { game, all } = table([1000, 1000, 1000, 1000, 1000]);
    expect(all.filter((e) => e.type === 'blind')).toMatchObject([{ seat: 1, amount: 10 }, { seat: 2, amount: 20 }]);
    expect(game.turn).toBe(3);
    expect(all.filter((e) => e.type === 'card').map((e) => e.to)).toEqual([1, 2, 3, 4, 0, 1, 2, 3, 4, 0]);
  });
  test('with two players the button is small blind, first before the flop and last after', () => {
    const { game, run } = table([1000, 1000]);
    expect([game.players[0].bet, game.players[1].bet, game.turn]).toEqual([10, 20, 0]);
    run(CALL); expect(game.turn).toBe(1);
    run(CHECK); expect([game.street, game.turn]).toEqual(['flop', 1]);
  });
  test('the button moves on and skips empty seats', () => {
    const { game, run } = table([1000, 0, 1000, 1000]);
    expect(game.players[1].cards).toEqual([]);
    run(FOLD, FOLD);
    const buttons = [];
    for (let i = 0; i < 3; i++) { game.startHand(); buttons.push(game.button); game.act(FOLD); game.act(FOLD); }
    expect(buttons).toEqual([2, 3, 0]);
  });
  test('one player alone cannot start, and chips cannot change mid-hand', () => {
    expect(() => new Poker({ rng: createRng(1), chips: [100, 0] }).startHand()).toThrow();
    const { game } = table([100, 100]);
    expect(() => game.setChips(0, 500)).toThrow(); expect(() => game.startHand()).toThrow();
  });
});

describe('betting', () => {
  test('the big blind may still raise when everyone just calls', () => {
    const { game, run } = table([1000, 1000, 1000]);
    run(CALL, CALL);
    expect(game.legal()).toMatchObject({ seat: 2, canCheck: true, canRaise: true, minTo: 40 });
    run(to(60)); expect(game.turn).toBe(0);
  });
  test('a raise must be at least as big as the last one', () => {
    const { game, run } = table([1000, 1000, 1000]);
    run(to(100)); // a raise of 80
    expect(game.legal().minTo).toBe(180);
    for (const bad of [179, 1001, 200.5, NaN, undefined]) expect(() => game.act(to(bad))).toThrow();
    expect(() => game.act(CHECK)).toThrow();
    expect(game.turn).toBe(1); // refused actions change nothing
    run(to(300)); expect(game.legal().minTo).toBe(500);
  });
  test('after the flop the smallest bet is one big blind', () => {
    const { game, run } = table([1000, 1000, 1000]);
    run(CALL, CALL, CHECK);
    expect(game.legal()).toMatchObject({ seat: 1, canCheck: true, minTo: 20, maxTo: 980 });
    expect(() => game.act(CALL)).toThrow();
    expect(run(to(50))[0]).toMatchObject({ action: 'bet', amount: 50 });
  });
  test('a small all-in does not let earlier players raise again', () => {
    const { game, run } = table([1000, 1000, 150]);
    run(to(100), CALL, to(150));
    expect(game.legal()).toMatchObject({ seat: 0, call: 50, canRaise: false });
    expect(() => game.act(to(400))).toThrow();
  });
  test('but someone who has not acted yet may still raise', () => {
    const { game, run } = table([1000, 150, 1000]);
    run(to(100), to(150));
    expect(game.legal()).toMatchObject({ seat: 2, canRaise: true, minTo: 230 });
  });
  test('small all-ins that add up to a full raise do let them raise again', () => {
    const { game, run } = table([1000, 150, 210]);
    run(to(100), to(150), to(210));
    expect(game.legal()).toMatchObject({ seat: 0, call: 110 });
    expect(game.currentBet - 100).toBeGreaterThanOrEqual(game.minRaise);
    const four = table([150, 210, 1000, 1000]);
    four.run(to(100), to(150), to(210), CALL); // seat 3 raised, seats 0 and 1 are all-in, seat 2 calls
    expect(four.game.legal()).toMatchObject({ seat: 3, canRaise: true, minTo: 290 });
  });
  test('raising is pointless when everyone else is all-in, so it is not offered', () => {
    const { game, run } = table([1000, 200]);
    run(CALL, to(200));
    expect(game.legal()).toMatchObject({ seat: 0, call: 180, canRaise: false });
  });
  test('half pot and pot sizes', () => {
    const { game, run } = table([1000, 1000, 1000]);
    expect(game.raiseBy(1)).toBe(70); // call 20 makes the pot 50, so raise 50 more
    run(CALL, CALL, CHECK);
    expect([game.raiseBy(0.5), game.raiseBy(1), game.raiseBy(100)]).toEqual([30, 60, 980]);
  });
});

describe('ending a hand', () => {
  test('when all fold, the last player wins without showing', () => {
    const { game, all, run, result } = table([1000, 1000, 1000]);
    run(to(100), FOLD, FOLD);
    expect(chipsOf(game)).toEqual([1030, 990, 980]);
    expect(all.some((e) => e.type === 'show')).toBe(false);
    expect(all.find((e) => e.type === 'uncalled')).toMatchObject({ seat: 0, amount: 80 });
    expect(result()).toMatchObject({ contested: false, hands: [null, null, null] });
  });
  test('the last to raise shows first, and the best hand wins', () => {
    const { game, all, run, result } = table([1000, 1000, 1000], ['As Ah', 'Ks Kh', 'Qs Qh']);
    run(CALL, CALL, CHECK, CHECK, CHECK, CHECK, CHECK, CHECK, CHECK, CHECK, to(100), CALL, CALL);
    expect(all.find((e) => e.type === 'show').hands.map((h) => h.seat)).toEqual([2, 0, 1]);
    expect(chipsOf(game)).toEqual([1240, 880, 880]);
    expect(result().hands[0].name).toBe('Pair of aces');
  });
  test('all-in: hands turn up before the rest of the board', () => {
    const { all, run } = table([500, 500], ['As Ah', 'Ks Kh']);
    run(to(500), CALL);
    expect(all.filter((e) => ['show', 'street', 'result'].includes(e.type)).map((e) => e.name ?? e.type)).toEqual(['show', 'flop', 'turn', 'river', 'result']);
  });
  test('ace to five plays as a straight', () => {
    const { result, run } = table([500, 500], ['Ad 4s', 'Ks Kh'], '2c 3d 5h Js 9c');
    run(to(500), CALL);
    expect(result().hands[0].name).toBe('Straight, 5 high');
    expect(result().won).toEqual([1000, 0]);
  });
  test('blinds too short to pay in full still work', () => {
    const { game, run } = table([1000, 1000, 5], ['2h 4s', 'Ks Kh', 'As Ah']);
    expect(game.legal().call).toBe(20);
    run(FOLD); // seat 1 has 10 in, more than the 5 it can win from seat 2
    expect(game.phase).toBe('over');
    expect(chipsOf(game)).toEqual([1000, 995, 10]);
  });
  test('leaving gives up the bet, on or off your turn', () => {
    const a = table([1000, 1000, 1000]);
    a.run(to(100)); a.game.leave(0);
    expect(a.game.turn).toBe(1);
    a.run(CALL); a.game.leave(2);
    expect(a.game.phase).toBe('over');
    expect(chipsOf(a.game)).toEqual([900, 1120, 980]);
  });
});

describe('side pots and split pots', () => {
  test('each all-in closes a pot', () => {
    expect(buildPots([{ put: 100 }, { put: 300 }, { put: 300 }, { put: 50, folded: true }])).toEqual([
      { amount: 350, seats: [0, 1, 2] }, { amount: 400, seats: [1, 2] },
    ]);
  });
  test('the short stack wins only the main pot', () => {
    const { game, run, result } = table([100, 300, 600], ['As Ah', 'Ks Kh', 'Qs Qh']);
    expect(() => run(to(100), to(300), to(600))).toThrow(); // nobody left to answer a raise
    run(CALL);
    expect(result().pots.map((p) => p.amount)).toEqual([300, 400]);
    expect(chipsOf(game)).toEqual([300, 400, 300]);
  });
  test('three different all-ins make three pots with three winners', () => {
    const { game, run, result } = table([100, 200, 300, 400], ['As Ah', 'Ks Kh', 'Qs Qh', '4s 5h'], '2c 7d 9h Js 3c');
    run(to(400), CALL, CALL, CALL);
    expect(result().pots.map((p) => p.amount)).toEqual([400, 300, 200]);
    expect(chipsOf(game)).toEqual([400, 300, 200, 100]);
  });
  test('chips from someone who folded stay in the pots they reached', () => {
    const { game, run, result } = table([1000, 100, 1000, 1000], ['Ks Kh', 'As Ah', 'Qs Qh', '4s 5h']);
    run(to(100), to(300), CALL, CALL, FOLD); // seat 3 folds after putting in 100
    run(CHECK, CHECK, CHECK, CHECK, CHECK, CHECK);
    expect(result().pots).toMatchObject([{ amount: 400, seats: [0, 1, 2] }, { amount: 400, seats: [0, 2] }]);
    expect(chipsOf(game)).toEqual([1100, 400, 700, 900]);
  });
  test('a tie splits the pot', () => {
    const { game, run } = table([500, 500], ['As Kh', 'Ad Kc'], '2c 7d 9h Js 3c');
    run(to(500), CALL);
    expect(chipsOf(game)).toEqual([500, 500]);
  });
  test('the board can be the best hand for all', () => {
    const { result, run } = table([500, 500, 500], ['2h 3d', '4h 5d', '6h 7c'], '10s Js Qs Ks As');
    run(to(500), CALL, CALL);
    expect(result().won).toEqual([500, 500, 500]);
    expect(result().hands[0].name).toBe('Royal flush');
  });
  test('odd chips go to the first winners left of the button', () => {
    expect(sharePot(101, [0, 2], 0, 5)).toEqual([{ seat: 2, amount: 51 }, { seat: 0, amount: 50 }]);
    expect(sharePot(302, [0, 1, 4], 3, 5)).toEqual([{ seat: 4, amount: 101 }, { seat: 0, amount: 101 }, { seat: 1, amount: 100 }]);
  });
  test('main pot split while someone else takes the side pot', () => {
    const { game, run } = table([100, 300, 300], ['As Kh', 'Ad Kc', 'Qs Qh'], 'Ac 7d 9h Js 3c');
    run(to(100), to(300), CALL);
    expect(chipsOf(game)).toEqual([150, 550, 0]);
  });
});

test('a player sees no cards but their own and the board', () => {
  const { game, run } = table([1000, 1000, 1000], ['As Ah', 'Ks Kh', 'Qs Qh']);
  run(CALL, CALL, CHECK);
  const seen = JSON.stringify(game.view(1));
  expect(seen).toContain('"K"');
  for (const hidden of ['"A"', '"Q"', 'deck', '"rng"']) expect(seen).not.toContain(hidden);
  expect(game.view(1).legal).not.toBeNull(); expect(game.view(0).legal).toBeNull();
  game.view(1).cards[0].rank = '2'; expect(game.players[1].cards[0].rank).toBe('K'); // a copy, not the real thing
});

// A second, slower way to settle a hand, written separately: hand out the money
// one layer of chips at a time.
function slowSettle(put, folded, scores) {
  const won = put.map(() => 0); let last = [];
  for (let layer = 1; layer <= Math.max(...put); layer++) {
    const payers = put.map((n, i) => (n >= layer ? i : -1)).filter((i) => i >= 0);
    const can = payers.filter((i) => !folded[i]);
    const top = Math.max(...can.map((i) => scores[i]));
    // Bets above everyone still in, left by someone who got up, join the last pot
    const best = can.length ? can.filter((i) => scores[i] === top) : last;
    last = best;
    for (const i of best) won[i] += payers.length / best.length;
  }
  return won;
}

test('10,000 automatic hands: no chip appears or disappears, and every pot is right', () => {
  const rng = createRng(777); const game = new Poker({ rng, chips: [2000, 2000, 2000, 2000, 2000] });
  let total = 10000; const seen = { sidePots: 0, splits: 0, allIns: 0, odd: 0, showdowns: 0, left: 0, busts: 0, short: 0, leaderLeft: 0, actions: 0 };
  const names = new Set();
  for (let hand = 0; hand < 10000; hand++) {
    // Uneven stacks on purpose, including ones too small for a blind
    for (let s = 0; s < 5; s++) {
      if (game.players[s].chips && rng.next() > 0.12) continue;
      const chips = rng.next() < 0.15 ? 0 : 1 + rng.int(rng.next() < 0.3 ? 30 : 2000);
      total += chips - game.players[s].chips;
      game.setChips(s, chips);
    }
    while (game.players.filter((p) => p.chips).length < 2) { const s = rng.int(5); total += 500 - game.players[s].chips; game.setChips(s, 500); }

    const events = game.startHand();
    for (let guard = 0; game.phase === 'betting'; guard++) {
      if (guard > 400) throw new Error('A hand never ended');
      if (sum(chipsOf(game)) + game.pot !== total) throw new Error(`Chips changed in hand ${hand}`);
      if (game.players.some((p) => p.chips < 0 || !Number.isInteger(p.chips))) throw new Error('Bad stack');
      const legal = game.legal(); const p = game.players[legal.seat]; const r = rng.next();
      if (p.folded || !p.chips) throw new Error('The turn went to someone who cannot act');
      seen.actions++;
      if (rng.next() < 0.012) { seen.left++; events.push(...game.leave(rng.int(5))); continue; }
      let action = legal.canCheck ? CHECK : CALL;
      if (legal.canRaise && r < 0.04) action = to(legal.maxTo);
      else if (legal.canRaise && r < 0.35) action = to(legal.minTo + rng.int(Math.min(legal.maxTo - legal.minTo, 200) + 1));
      else if (!legal.canCheck && r > 0.75) action = FOLD;
      if (legal.canRaise && legal.minTo < game.currentBet + game.minRaise) seen.short++;
      events.push(...game.act(action));
    }
    if (sum(chipsOf(game)) !== total) throw new Error(`Chips changed at the end of hand ${hand}`);
    const result = events.at(-1);
    if (result.type !== 'result' || sum(result.won) !== sum(result.put)) throw new Error('Pots do not add up');
    const live = result.put.filter((_, s) => !game.players[s].folded);
    seen.leaderLeft += Math.max(...result.put) > Math.max(...live);
    if (result.contested) {
      seen.showdowns++;
      const cards = events.filter((e) => e.type === 'card'); const board = events.filter((e) => e.type === 'street').flatMap((e) => e.cards);
      const dealt = [...cards.map((e) => e.card), ...board].map((c) => c.rank + c.suit);
      if (board.length !== 5 || new Set(dealt).size !== dealt.length) throw new Error('Bad deal');
      const folded = game.players.map((p) => p.folded);
      const scores = game.players.map((_, s) => (folded[s] ? 0 : scoreHand([...cards.filter((e) => e.to === s).map((e) => e.card), ...board])));
      slowSettle(result.put, folded, scores).forEach((n, s) => {
        // Splitting whole chips can move each player by less than one chip per pot
        if (Math.abs(n - result.won[s]) >= result.pots.length) throw new Error(`Seat ${s} got ${result.won[s]}, not ${n}, in hand ${hand}`);
      });
      for (const h of result.hands) if (h) names.add(h.name.split(',')[0].split(' ')[0]);
    }
    seen.sidePots += result.pots.length > 1; seen.splits += result.pots.some((p) => p.winners.length > 1);
    seen.odd += result.pots.some((p) => p.amount % p.winners.length); seen.allIns += events.some((e) => e.allIn);
    seen.busts += game.players.some((p, s) => result.put[s] && !p.chips);
  }
  if (process.env.SHOW) console.log(JSON.stringify(seen));
  // Make sure the unusual cases really came up
  for (const [what, n] of Object.entries(seen)) if (n < 20) throw new Error(`Only ${n} ${what}`);
  expect(names.size).toBeGreaterThan(6);
}, 60000);

test('the same seed plays the same hand', () => {
  const play = () => { const g = new Poker({ rng: createRng(42), chips: [500, 500, 500] }); const e = g.startHand(); while (g.phase === 'betting') e.push(...g.act(g.legal().canCheck ? CHECK : CALL)); return e; };
  expect(play()).toEqual(play());
  expect(makeDeck(1)).toHaveLength(52);
});
