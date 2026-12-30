import { CONFIG } from '../config.js';
import { makeDeck, shuffle } from './cards.js';

export function cardValue({ rank }) {
  if (rank === 'A') return 11;
  return 'JQK'.includes(rank) ? 10 : Number(rank);
}

// Count aces as 11, then drop them to 1 while the hand is over 21.
// "Soft" means an ace is still counting as 11.
export function handValue(cards) {
  let total = cards.reduce((n, c) => n + cardValue(c), 0);
  let aces = cards.filter((c) => c.rank === 'A').length;
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return { total, soft: aces > 0 };
}

// One player against the dealer. No graphics and no chip balance in here:
// deal() and act() return a list of events saying what happened, in order,
// and the table plays them back as animation.
export class Blackjack {
  constructor({ rng, shoe = null }) {
    this.rng = rng;
    this.shoe = shoe ?? this.newShoe(); // cards are taken from the front
    this.next = 0;
    this.phase = 'betting'; // 'betting' or 'player'
    this.hands = [];
    this.dealer = [];
    this.active = 0;
  }

  newShoe() { return shuffle(makeDeck(CONFIG.blackjack.decks), this.rng); }
  get dealtFraction() { return this.next / this.shoe.length; }
  get hand() { return this.phase === 'player' ? this.hands[this.active] : null; }

  draw(cards, to, events, extra = {}) {
    const card = this.shoe[this.next++];
    cards.push(card);
    events.push({ type: 'card', to, card, faceUp: true, ...extra });
  }

  deal(bet) {
    if (this.phase !== 'betting') throw new Error('A hand is already being played');
    if (!Number.isInteger(bet) || bet <= 0 || bet % CONFIG.blackjack.betStep) throw new Error(`Bad bet: ${bet}`);
    const events = [];
    if (this.dealtFraction >= CONFIG.blackjack.reshuffleAt) {
      this.shoe = this.newShoe();
      this.next = 0;
      events.push({ type: 'shuffle' });
    }
    const hand = { cards: [], bet, done: false, fromSplit: false };
    this.hands = [hand];
    this.dealer = [];
    this.active = 0;
    this.phase = 'player';
    this.draw(hand.cards, 'player', events, { hand: 0 });
    this.draw(this.dealer, 'dealer', events);
    this.draw(hand.cards, 'player', events, { hand: 0 });
    this.draw(this.dealer, 'dealer', events, { faceUp: false });
    // Never tell the outside world what the hidden card is.
    events.at(-1).card = null;

    // With an ace or ten showing, the dealer checks for blackjack first.
    const dealerHasIt = handValue(this.dealer).total === 21;
    if (cardValue(this.dealer[0]) >= 10) events.push({ type: 'peek', blackjack: dealerHasIt });
    if (dealerHasIt || this.isBlackjack(hand)) this.finish(events);
    return events;
  }

  isBlackjack(hand) {
    return !hand.fromSplit && hand.cards.length === 2 && handValue(hand.cards).total === 21;
  }

  // Chips that would be lost by walking away right now.
  get atStake() { return this.phase === 'player' ? this.hands.reduce((n, h) => n + h.bet, 0) : 0; }

  // Leaving in the middle of a hand gives up every bet on the table.
  forfeit() {
    const lost = this.atStake;
    this.phase = 'betting';
    this.hands = []; this.dealer = []; this.active = 0;
    return lost;
  }

  // What the player may do now, given the chips they have left.
  legalActions(chips) {
    const hand = this.hand;
    if (!hand) return [];
    const actions = ['hit', 'stand'];
    if (hand.cards.length === 2 && chips >= hand.bet) {
      actions.push('double');
      if (this.hands.length === 1 && cardValue(hand.cards[0]) === cardValue(hand.cards[1])) actions.push('split');
    }
    return actions;
  }

  // Extra chips an action costs.
  costOf(action) { return action === 'double' || action === 'split' ? this.hand.bet : 0; }

  act(action, chips) {
    if (!this.legalActions(chips).includes(action)) throw new Error(`Cannot ${action} now`);
    const events = [];
    const hand = this.hand;
    const to = { hand: this.active };
    if (action === 'stand') hand.done = true;
    if (action === 'hit') this.draw(hand.cards, 'player', events, to);
    if (action === 'double') {
      events.push({ type: 'double', hand: this.active, bet: hand.bet });
      hand.bet *= 2;
      this.draw(hand.cards, 'player', events, { ...to, doubled: true });
      hand.done = true;
    }
    if (action === 'split') {
      const aces = hand.cards[0].rank === 'A';
      const second = { cards: [hand.cards.pop()], bet: hand.bet, done: aces, fromSplit: true };
      Object.assign(hand, { done: aces, fromSplit: true });
      this.hands.push(second);
      events.push({ type: 'split', bet: hand.bet });
      this.draw(hand.cards, 'player', events, { hand: 0 });
      this.draw(second.cards, 'player', events, { hand: 1 });
    }

    // 21 stands by itself and a bust is over, so move past finished hands.
    for (const h of this.hands) if (handValue(h.cards).total >= 21) h.done = true;
    const next = this.hands.findIndex((h) => !h.done);
    if (next < 0) this.finish(events);
    else if (next !== this.active) {
      this.active = next;
      events.push({ type: 'turn', hand: next });
    }
    return events;
  }

  finish(events) {
    this.phase = 'betting';
    const live = this.hands.some((h) => handValue(h.cards).total <= 21 && !this.isBlackjack(h));
    const dealerBlackjack = this.dealer.length === 2 && handValue(this.dealer).total === 21;
    events.push({ type: 'reveal', card: this.dealer[1], live: live || dealerBlackjack });
    // Dealer stands on every 17, and does not draw if nobody is left to beat.
    if (live) while (handValue(this.dealer).total < 17) this.draw(this.dealer, 'dealer', events);

    const dealer = handValue(this.dealer).total;
    const hands = this.hands.map((h) => {
      const { total } = handValue(h.cards);
      const { bet } = h;
      if (total > 21) return { outcome: 'bust', bet, returned: 0 };
      if (this.isBlackjack(h)) {
        return dealerBlackjack ? { outcome: 'push', bet, returned: bet } : { outcome: 'blackjack', bet, returned: bet + (bet * 3) / 2 };
      }
      if (dealerBlackjack) return { outcome: 'lose', bet, returned: 0 };
      if (dealer > 21 || total > dealer) return { outcome: 'win', bet, returned: bet * 2 };
      if (total === dealer) return { outcome: 'push', bet, returned: bet };
      return { outcome: 'lose', bet, returned: 0 };
    });
    const sum = (key) => hands.reduce((n, h) => n + h[key], 0);
    events.push({ type: 'result', hands, bet: sum('bet'), returned: sum('returned') });
  }
}
