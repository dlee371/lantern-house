import { CONFIG } from '../config.js';
import { makeDeck, shuffle } from './cards.js';

export const SIDES = ['player', 'banker', 'tie'];

// Aces count 1, tens and faces 0. Only the last digit of the sum matters.
export const points = ({ rank }) => (rank === 'A' ? 1 : '10JQK'.includes(rank) ? 0 : Number(rank));
export const handPoints = (cards) => cards.reduce((n, c) => n + points(c), 0) % 10;

export const playerDraws = (total) => total <= 5;

// `third` is what the Player's third card is worth, or null if they stood.
export function bankerDraws(total, third) {
  if (third === null) return total <= 5;
  if (total <= 2) return true;
  if (total === 3) return third !== 8;
  if (total === 4) return third >= 2 && third <= 7;
  if (total === 5) return third >= 4 && third <= 7;
  if (total === 6) return third === 6 || third === 7;
  return false;
}

// Chips that come back for one bet, stake included.
export function returnFor(side, amount, winner) {
  if (side !== winner) return winner === 'tie' ? amount : 0; // a tie hands Player and Banker bets back
  if (side === 'tie') return amount * 9;
  if (side === 'player') return amount * 2;
  return amount * 2 - (amount * CONFIG.baccarat.commission) / 100;
}

// Nobody makes any choices in baccarat, so a whole round is worked out at once.
// deal() returns a list of events in the order they happen at the table.
export class Baccarat {
  constructor({ rng, shoe = null }) {
    this.rng = rng;
    this.shoe = shoe ?? this.newShoe();
    this.next = 0;
    this.bets = new Map(); // side -> chips
  }

  newShoe() { return shuffle(makeDeck(CONFIG.baccarat.decks), this.rng); }
  get dealtFraction() { return this.next / this.shoe.length; }
  get total() { return [...this.bets.values()].reduce((a, b) => a + b, 0); }

  place(side, amount) {
    if (!SIDES.includes(side)) throw new Error(`No such bet: ${side}`);
    if (!Number.isInteger(amount) || amount <= 0 || amount % CONFIG.baccarat.betStep) throw new Error(`Bad bet: ${amount}`);
    this.bets.set(side, (this.bets.get(side) ?? 0) + amount);
  }

  remove(side, amount = this.bets.get(side)) {
    const left = (this.bets.get(side) ?? 0) - amount;
    if (!(left >= 0)) throw new Error(`Cannot take ${amount} from ${side}`);
    if (left) this.bets.set(side, left); else this.bets.delete(side);
  }

  clear() { this.bets.clear(); }

  deal() {
    if (!this.bets.size) throw new Error('No bets placed');
    const events = [];
    if (this.dealtFraction >= CONFIG.baccarat.reshuffleAt) {
      this.shoe = this.newShoe();
      this.next = 0;
      events.push({ type: 'shuffle' });
    }
    const hands = { player: [], banker: [] };
    const draw = (to) => {
      const card = this.shoe[this.next++];
      hands[to].push(card);
      events.push({ type: 'card', to, card, third: hands[to].length === 3 });
      return card;
    };
    draw('player'); draw('banker'); draw('player'); draw('banker');

    const natural = Math.max(handPoints(hands.player), handPoints(hands.banker)) >= 8;
    if (!natural) {
      const third = playerDraws(handPoints(hands.player)) ? points(draw('player')) : null;
      if (bankerDraws(handPoints(hands.banker), third)) draw('banker');
    }
    const player = handPoints(hands.player); const banker = handPoints(hands.banker);
    const winner = player > banker ? 'player' : banker > player ? 'banker' : 'tie';
    const bets = [...this.bets].map(([side, amount]) => ({ side, amount, returned: returnFor(side, amount, winner) }));
    const bet = this.total;
    this.clear();
    events.push({ type: 'result', winner, player, banker, natural, bets, bet, returned: bets.reduce((n, b) => n + b.returned, 0) });
    return events;
  }
}
