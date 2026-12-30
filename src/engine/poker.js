import { CONFIG } from '../config.js';
import { makeDeck, shuffle } from './cards.js';
import { bestHand } from './pokerHands.js';

const STREETS = { 0: 'preflop', 3: 'flop', 4: 'turn', 5: 'river' };

// Splits the chips into pots. You can only win from each opponent as much as
// you put in yourself, so every all-in for less closes off a pot of its own.
// `players` is a list of { put, folded }. Folded chips stay in, but win nothing.
export function buildPots(players) {
  const live = players.map((p, seat) => ({ ...p, seat })).filter((p) => p.put > 0 && !p.folded);
  const levels = [...new Set(live.map((p) => p.put))].sort((a, b) => a - b);
  const pots = []; let below = 0;
  for (const level of levels) {
    const amount = players.reduce((n, p) => n + Math.min(p.put, level) - Math.min(p.put, below), 0);
    pots.push({ amount, seats: live.filter((p) => p.put >= level).map((p) => p.seat) });
    below = level;
  }
  // If someone who left had put in more than anyone still here, it joins the last pot
  const extra = players.reduce((n, p) => n + Math.max(0, p.put - below), 0);
  if (pots.length) pots.at(-1).amount += extra;
  return pots;
}

// Shares one pot. Chips that don't divide go one each to the first winners
// clockwise from the dealer button.
export function sharePot(amount, winners, button, seatCount) {
  const order = winners.toSorted((a, b) => ((a - button - 1 + seatCount) % seatCount) - ((b - button - 1 + seatCount) % seatCount));
  const each = Math.floor(amount / order.length); const odd = amount % order.length;
  return order.map((seat, i) => ({ seat, amount: each + (i < odd ? 1 : 0) }));
}

// No-limit Texas Hold'em. startHand() and act() return lists of events, in the
// order they happen at the table. Seats are numbered clockwise.
export class Poker {
  constructor({ rng, chips, blinds = CONFIG.poker, deck = null }) {
    this.rng = rng;
    this.players = chips.map((n) => ({ chips: n, cards: [], bet: 0, put: 0, folded: true, acted: false, seen: 0 }));
    this.setBlinds(blinds);
    this.fixedDeck = deck; // only for tests: cards in the order they are drawn
    this.button = -1;
    this.board = [];
    this.phase = 'waiting'; // 'betting' during a hand, 'over' after one
    this.turn = null;
  }

  get pot() { return this.players.reduce((n, p) => n + p.put, 0); }
  get street() { return STREETS[this.board.length]; }
  get live() { return this.players.filter((p) => !p.folded); }

  // Only between hands: buying in, topping up, or leaving with 0
  setChips(seat, chips) {
    this.betweenHands();
    if (!Number.isInteger(chips) || chips < 0) throw new Error(`Bad chips: ${chips}`);
    this.players[seat].chips = chips;
  }

  setBlinds({ smallBlind, bigBlind }) {
    if (this.phase === 'betting') throw new Error('Blinds change between hands');
    this.blinds = { smallBlind, bigBlind };
  }

  betweenHands() { if (this.phase === 'betting') throw new Error('The hand is not finished'); }

  // The next seat clockwise that passes the test
  after(seat, test) {
    const n = this.players.length;
    for (let i = 1; i <= n; i++) { const s = (seat + i + n) % n; if (test(this.players[s], s)) return s; }
    return null;
  }

  startHand() {
    this.betweenHands();
    if (this.players.filter((p) => p.chips > 0).length < 2) throw new Error('Poker needs two players with chips');
    for (const p of this.players) Object.assign(p, { cards: [], bet: 0, put: 0, folded: p.chips === 0, acted: false, seen: 0 });
    this.deck = this.fixedDeck ? [...this.fixedDeck] : shuffle(makeDeck(1), this.rng);
    this.next = 0;
    this.board = []; this.history = []; this.lastRaiser = null; this.shown = false;
    this.phase = 'betting';

    const playing = (p) => !p.folded;
    this.button = this.after(this.button, playing);
    // With only two players, the button is the small blind
    const small = this.live.length === 2 ? this.button : this.after(this.button, playing);
    const big = this.after(small, playing);
    const { smallBlind, bigBlind } = this.blinds;
    const events = [{ type: 'start', button: this.button }];
    for (const [seat, amount, name] of [[small, smallBlind, 'small'], [big, bigBlind, 'big']]) {
      const paid = this.putIn(this.players[seat], amount);
      events.push({ type: 'blind', seat, amount: paid, name, allIn: this.players[seat].chips === 0 });
    }
    this.currentBet = bigBlind; // even if the big blind could not pay all of it
    this.minRaise = bigBlind;

    for (let round = 0; round < 2; round++) {
      let seat = this.button;
      for (let i = 0; i < this.live.length; i++) {
        seat = this.after(seat, playing);
        const card = this.draw();
        this.players[seat].cards.push(card);
        events.push({ type: 'card', to: seat, card });
      }
    }
    this.turn = big;
    this.moveOn(events);
    return events;
  }

  draw() { return this.deck[this.next++]; }

  putIn(p, amount) {
    const paid = Math.min(amount, p.chips);
    p.chips -= paid; p.bet += paid; p.put += paid;
    return paid;
  }

  // What the player whose turn it is may do. `to` amounts are the total bet
  // for this street, the way players say it: "raise to 80".
  legal() {
    if (this.phase !== 'betting') return null;
    const p = this.players[this.turn];
    const owed = this.currentBet - p.bet;
    const call = Math.min(owed, p.chips);
    const maxTo = p.bet + p.chips;
    // An all-in smaller than a full raise does not let someone who has already
    // acted raise again. They may only call or fold.
    const reopened = !p.acted || this.currentBet - p.seen >= this.minRaise;
    const someoneCanAnswer = this.live.some((o) => o !== p && o.chips > 0);
    const canRaise = p.chips > owed && reopened && someoneCanAnswer;
    return { seat: this.turn, canCheck: owed === 0, call, canRaise, minTo: canRaise ? Math.min(this.currentBet + this.minRaise, maxTo) : null, maxTo: canRaise ? maxTo : null };
  }

  // A raise sized by the pot, as the pot would stand after calling
  raiseBy(fraction) {
    const { call, canRaise, minTo, maxTo } = this.legal();
    if (!canRaise) return null;
    return Math.max(minTo, Math.min(maxTo, this.currentBet + Math.round((this.pot + call) * fraction)));
  }

  act({ type, to }) {
    const legal = this.legal();
    if (!legal) throw new Error('No hand is being played');
    const { seat } = legal; const p = this.players[seat];
    const event = { type: 'act', seat, action: type, amount: 0 };
    if (type === 'fold') p.folded = true;
    else if (type === 'check') { if (!legal.canCheck) throw new Error('There is a bet to call'); }
    else if (type === 'call') {
      if (legal.canCheck) throw new Error('There is nothing to call');
      event.amount = this.putIn(p, legal.call);
    } else if (type === 'raise') {
      if (!legal.canRaise) throw new Error('No raise allowed');
      if (!Number.isInteger(to) || to < legal.minTo || to > legal.maxTo) throw new Error(`Raise to ${to} is outside ${legal.minTo} to ${legal.maxTo}`);
      if (this.currentBet === 0) event.action = 'bet';
      event.amount = this.putIn(p, to - p.bet);
      this.minRaise = Math.max(this.minRaise, to - this.currentBet);
      this.currentBet = to;
      this.lastRaiser = seat;
    } else throw new Error(`Unknown action: ${type}`);
    p.acted = true;
    p.seen = this.currentBet;
    event.bet = p.bet;
    event.allIn = !p.folded && p.chips === 0;
    this.history.push({ street: this.street, seat, action: event.action, amount: event.amount, bet: p.bet, allIn: event.allIn });
    const events = [event];
    this.moveOn(events);
    return events;
  }

  // Someone gets up in the middle of a hand. Their bets stay in the pot.
  leave(seat) {
    const p = this.players[seat];
    if (this.phase !== 'betting' || p.folded) return [];
    if (seat === this.turn) return this.act({ type: 'fold' });
    p.folded = true;
    this.history.push({ street: this.street, seat, action: 'fold', amount: 0, bet: p.bet, allIn: false });
    const events = [{ type: 'act', seat, action: 'fold', amount: 0, bet: p.bet, allIn: false }];
    if (this.live.length === 1 || !this.mustAct(this.players[this.turn])) this.moveOn(events);
    return events;
  }

  mustAct(p) {
    if (p.folded || p.chips === 0) return false;
    const others = this.live.filter((o) => o !== p);
    // Everyone else is all-in and this bet already covers them: nothing to decide
    if (others.every((o) => o.chips === 0 && o.bet <= p.bet)) return false;
    return !p.acted || p.bet < this.currentBet;
  }

  // Passes the turn on, deals the next street, or finishes the hand.
  moveOn(events) {
    for (;;) {
      if (this.live.length === 1) { this.finish(events); return; }
      const seat = this.after(this.turn, (p) => this.mustAct(p));
      if (seat !== null) { this.turn = seat; events.push({ type: 'turn', seat }); return; }

      this.returnUncalled(events);
      if (this.board.length === 5) { this.finish(events); return; }
      if (!this.shown && this.live.filter((p) => p.chips > 0).length <= 1) this.show(events, 'all-in');
      for (const p of this.players) { p.bet = 0; p.acted = false; p.seen = 0; }
      this.currentBet = 0; this.minRaise = this.blinds.bigBlind; this.lastRaiser = null;
      this.draw(); // one card is put aside before each street, as in a real game
      const cards = Array.from({ length: this.board.length ? 1 : 3 }, () => this.draw());
      this.board.push(...cards);
      events.push({ type: 'street', name: this.street, cards });
      this.turn = this.button; // so the first to act is on the button's left
    }
  }

  // Chips nobody matched were never really bet, so they go back first.
  returnUncalled(events) {
    const [first, second] = this.players.toSorted((a, b) => b.put - a.put);
    const spare = first.put - second.put;
    if (!spare || first.folded) return;
    first.put -= spare; first.bet = Math.max(0, first.bet - spare); first.chips += spare;
    events.push({ type: 'uncalled', seat: this.players.indexOf(first), amount: spare });
  }

  // Turns the hands face up. The last to bet or raise shows first.
  show(events, reason) {
    const first = this.lastRaiser !== null && !this.players[this.lastRaiser].folded ? this.lastRaiser : this.after(this.button, (p) => !p.folded);
    const hands = []; let seat = first;
    do { hands.push({ seat, cards: [...this.players[seat].cards] }); seat = this.after(seat, (p) => !p.folded); } while (seat !== first);
    this.shown = true;
    events.push({ type: 'show', reason, hands });
  }

  finish(events) {
    this.returnUncalled(events);
    const contested = this.live.length > 1;
    const best = this.players.map((p) => (contested && !p.folded ? bestHand([...p.cards, ...this.board]) : null));
    if (contested && !this.shown) this.show(events, 'showdown');
    const pots = buildPots(this.players).map(({ amount, seats }) => {
      const top = contested ? Math.max(...seats.map((s) => best[s].score)) : 0;
      const winners = contested ? seats.filter((s) => best[s].score === top) : seats;
      return { amount, seats, winners: sharePot(amount, winners, this.button, this.players.length) };
    });
    const won = this.players.map(() => 0);
    for (const pot of pots) for (const w of pot.winners) { won[w.seat] += w.amount; this.players[w.seat].chips += w.amount; }
    const put = this.players.map((p) => p.put);
    for (const p of this.players) { p.bet = 0; p.put = 0; }
    this.phase = 'over'; this.turn = null;
    events.push({ type: 'result', contested, pots, put, won, hands: best.map((b) => b && { name: b.name, cards: b.cards }) });
  }

  // Everything one player can see, and nothing more. The villagers decide from
  // this alone, so they cannot peek at your cards or the deck.
  view(seat) {
    const legal = this.phase === 'betting' && this.turn === seat ? this.legal() : null;
    return {
      seat, legal, street: this.street, button: this.button, pot: this.pot, currentBet: this.currentBet, blinds: { ...this.blinds },
      cards: this.players[seat].cards.map((c) => ({ ...c })),
      board: this.board.map((c) => ({ ...c })),
      players: this.players.map(({ chips, bet, put, folded }) => ({ chips, bet, put, folded })),
      history: this.history.map((h) => ({ ...h })),
    };
  }
}
