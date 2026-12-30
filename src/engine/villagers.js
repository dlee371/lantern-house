import { CONFIG } from '../config.js';
import { makeDeck } from './cards.js';
import { rankValue, scoreHand } from './pokerHands.js';

const DECK = makeDeck(1).map((c, id) => ({ ...c, id }));
const key = (c) => c.rank + c.suit;

// ------------------------------------------------------------- starting hands
// A well-known rule of thumb for two starting cards (Bill Chen's formula):
// high cards, pairs, matching suits and close ranks are worth points.
function startingPoints(a, b) {
  const [high, low] = [rankValue(a), rankValue(b)].sort((x, y) => y - x);
  const worth = high === 14 ? 10 : high === 13 ? 8 : high === 12 ? 7 : high === 11 ? 6 : high / 2;
  if (high === low) return Math.max(5, worth * 2) + high / 100;
  const gap = high - low - 1;
  const closeness = [0, -1, -2, -4][gap] ?? -5;
  return worth + (a.suit === b.suit ? 2 : 0) + closeness + (gap <= 1 && high < 12 ? 1 : 0) + high / 100 + low / 1000;
}

const ALL_POINTS = DECK.flatMap((a, i) => DECK.slice(i + 1).map((b) => startingPoints(a, b))).sort((x, y) => y - x);

// Where two cards stand among all 1,326 starting hands: 0 is the best, 1 the worst.
export function startingRank(a, b) {
  const points = startingPoints(a, b);
  let low = 0; let high = ALL_POINTS.length;
  while (low < high) { const mid = (low + high) >> 1; if (ALL_POINTS[mid] > points) low = mid + 1; else high = mid; }
  return low / ALL_POINTS.length;
}

// The same answer for every pair, worked out once, since it is needed very often
const RANKS_BY_ID = DECK.map((a) => DECK.map((b) => (a === b ? 1 : startingRank(a, b))));

// ------------------------------------------------------------- after the flop
// How often this hand wins: deal the unseen cards at random many times and
// count. `limits` says, for each opponent, how good their starting hand must be.
export function chanceToWin(cards, board, limits, rng, deals = CONFIG.poker.deals) {
  const known = new Set([...cards, ...board].map(key));
  const unseen = DECK.filter((c) => !known.has(key(c)));
  let won = 0;
  for (let n = 0; n < deals; n++) {
    let used = 0;
    const draw = () => { const j = used + rng.int(unseen.length - used); [unseen[used], unseen[j]] = [unseen[j], unseen[used]]; return unseen[used++]; };
    const rivals = limits.map((limit) => {
      for (let tries = 0; ; tries++) {
        const hand = [draw(), draw()];
        if (tries === 5 || limit >= 1 || RANKS_BY_ID[hand[0].id][hand[1].id] <= limit) return hand;
        used -= 2;
      }
    });
    const full = [...board]; while (full.length < 5) full.push(draw());
    const mine = scoreHand([...cards, ...full]);
    let same = 1; let beaten = false;
    for (const hand of rivals) { const s = scoreHand([...hand, ...full]); if (s > mine) { beaten = true; break; } if (s === mine) same++; }
    if (!beaten) won += 1 / same;
  }
  return won / deals;
}

// ------------------------------------------------------------- remembering
// What an attentive player would remember about everyone: how often they join
// in, raise and give up. It is built only from actions the whole table saw.
export class Notes {
  constructor(seats) { this.seats = Array.from({ length: seats }, () => ({ hands: 0, joined: 0, raised: 0, faced: 0, folded: 0 })); }

  // Forget someone, when a new player takes the seat
  clear(seat) { this.seats[seat] = new Notes(1).seats[0]; }

  // Call once after each hand. `history` is the list of actions in that hand.
  record(history) {
    this.seats.forEach((n, seat) => {
      const mine = history.filter((h) => h.seat === seat);
      if (!mine.length) return;
      const before = mine.filter((h) => h.street === 'preflop');
      n.hands++;
      if (before.some((h) => h.action !== 'fold' && h.action !== 'check')) n.joined++;
      if (before.some((h) => h.action === 'raise')) n.raised++;
      for (const h of mine) if (h.street !== 'preflop' && ['fold', 'call', 'raise'].includes(h.action)) { n.faced++; if (h.action === 'fold') n.folded++; }
    });
  }

  // Starts from a guess about a typical player, and trusts what it has seen
  // more and more as hands go by.
  habits(seat) {
    const n = this.seats[seat];
    return { joins: (n.joined + 4) / (n.hands + 10), raises: (n.raised + 1.8) / (n.hands + 10), folds: (n.folded + 3.5) / (n.faced + 10) };
  }
}

const rivalsOf = (view) => view.players.map((_, seat) => seat).filter((seat) => seat !== view.seat && !view.players[seat].folded);

// Guesses how good each rival's starting hand is from what they did with it.
function readsOf(view, notes) {
  return rivalsOf(view).map((seat) => {
    const { joins, raises } = notes.habits(seat);
    const before = view.history.filter((h) => h.seat === seat && h.street === 'preflop');
    const raised = before.filter((h) => h.action === 'raise').length;
    return raised > 1 ? raises * 0.6 : raised ? raises : before.some((h) => h.action === 'call') ? joins : 1;
  });
}

// ------------------------------------------------------------- deciding
// A raise to a round number, or everything if that is most of the stack anyway.
function raiseTo(view, wanted) {
  const { legal, players, seat, blinds } = view;
  const step = blinds.smallBlind;
  const to = Math.max(legal.minTo, Math.round(wanted / step) * step);
  const mine = players[seat];
  return { type: 'raise', to: to >= legal.maxTo || to - mine.bet > mine.chips * 0.6 ? legal.maxTo : to };
}

const passive = (legal) => ({ type: legal.canCheck ? 'check' : 'call' });
const giveUp = (legal) => ({ type: legal.canCheck ? 'check' : 'fold' });

function beforeFlop(view, who, rng, notes) {
  const { legal, players, seat, blinds, history } = view;
  const rank = startingRank(...view.cards);
  const raises = history.filter((h) => h.action === 'raise').length;
  const mine = players[seat];
  const n = players.length;
  // Acting late is an advantage, so Sharp plays more hands there
  const late = ((view.button - seat + n) % n) <= 1;
  let play = who.play * (who.reads ? (late ? 1.35 : 0.85) : 1) * (0.9 + rng.next() * 0.2);
  // Each raise means better cards are out there. The price matters too.
  const price = legal.call / (mine.chips + mine.bet);
  const raiser = history.findLast((h) => h.action === 'raise')?.seat;
  if (who.reads && raises) {
    // Someone who raises with anything deserves less respect than someone who rarely does
    const theirs = notes.habits(raiser).raises * (raises > 1 ? 0.6 : 1);
    play = theirs * (price > 0.15 ? 0.45 : 0.75);
  } else play *= (who.stubborn > 0.1 ? 0.7 : 0.5) ** raises;
  if (price > 0.15 && !who.reads) play *= 1 - Math.min(0.75, price * (1.1 - who.stubborn * 2));

  const cheap = legal.call <= blinds.bigBlind / 2;
  const limit = cheap ? Math.min(1, play * 1.5) : play;
  const margin = 1 - rank / Math.max(limit, 0.01); // 1 is a dream hand, 0 only just playable
  if (rank > limit) {
    if (legal.canRaise && !raises && late && rng.next() < who.bluff * 0.4) return { ...raiseTo(view, blinds.bigBlind * 3), sure: 0 };
    return { ...giveUp(legal), sure: Math.min(1, -margin) };
  }
  // The better the hand, the likelier the raise
  const eager = raises > 2 ? rank < 0.03 : rank < play * who.raise * (raises ? 0.45 : 1);
  if (legal.canRaise && eager) {
    const limpers = history.filter((h) => h.action === 'call').length;
    const size = raises ? view.currentBet * 3 : blinds.bigBlind * (2 + who.bet + limpers);
    return { ...raiseTo(view, size), sure: margin };
  }
  return { ...passive(legal), sure: margin };
}

function afterFlop(view, who, rng, notes) {
  const { legal, pot, street, history, currentBet } = view;
  const others = rivalsOf(view); const rivals = others.length;
  const limits = who.reads ? readsOf(view, notes) : Array(rivals).fill(1);
  const chance = chanceToWin(view.cards, view.board, limits, rng);
  const fair = 1 / (rivals + 1); // what an average hand would win
  const price = legal.call / (pot + legal.call); // win this often and calling breaks even
  const betBefore = pot - legal.call;
  const pressure = legal.call ? Math.min(1.5, legal.call / Math.max(1, betBefore)) : 0;
  const raisesNow = history.filter((h) => h.street === street && (h.action === 'raise' || h.action === 'bet')).length;
  const feel = chance - who.fear * pressure - (who.reads ? 0.04 * Math.max(0, raisesNow - 1) : 0);
  const size = (share) => currentBet + (pot + legal.call) * share * (0.85 + rng.next() * 0.3);
  const ahead = feel - fair;
  // Bluff people who fold, and charge people who don't
  const folds = who.reads ? others.reduce((n, o) => n + notes.habits(o).folds, 0) / rivals : 0.35;
  const bluff = who.bluff * Math.max(0, Math.min(1.8, 1 + (folds - 0.35) * 4));
  const worth = who.bet * Math.max(0.7, 1 + (0.35 - folds) * 1.2);

  if (legal.canCheck) {
    if (legal.canRaise && ahead > who.value * (1 - fair)) return { ...raiseTo(view, size(worth)), sure: Math.min(1, ahead * 2) };
    // Bluffing works best against few people
    if (legal.canRaise && rng.next() < bluff / rivals) return { ...raiseTo(view, size(who.bet)), sure: 0 };
    return { type: 'check', sure: Math.min(1, Math.abs(ahead - who.value) * 2) };
  }
  const strong = Math.max(0.62, fair + who.value + 0.25);
  if (legal.canRaise && feel > strong + 0.08 * raisesNow && rng.next() < 0.35 + who.raise * 0.6) return { ...raiseTo(view, size(worth)), sure: Math.min(1, ahead * 2) };
  const gain = feel + who.stubborn - price;
  if (gain > 0) return { type: 'call', sure: Math.min(1, gain * 2) };
  if (legal.canRaise && raisesNow === 1 && rivals === 1 && rng.next() < bluff * 0.25) return { ...raiseTo(view, size(who.bet)), sure: 0 };
  return { type: 'fold', sure: Math.min(1, -gain * 2) };
}

// Picks an action from Poker.view(seat), which holds only what that player can
// see, and what they remember. `sure` runs from 0 (torn) to 1 (easy), and sets how long they think.
export function decide(view, who, rng, notes = new Notes(view.players.length)) {
  const action = view.board.length ? afterFlop(view, who, rng, notes) : beforeFlop(view, who, rng, notes);
  return { ...action, sure: Math.max(0, Math.min(1, action.sure)) };
}
