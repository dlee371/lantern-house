import { CONFIG } from '../config.js';

// European wheel: one zero. This is the real order of the numbers round it.
export const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5,
  24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const colorOf = (n) => (n === 0 ? 'green' : RED.has(n) ? 'red' : 'black');

// What each kind of bet pays for every chip staked, on top of the stake itself.
export const PAYS = { straight: 35, split: 17, street: 11, corner: 8, six: 5, dozen: 2, column: 2, even: 1 };

const range = (from, to, step = 1) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
export const insideId = (numbers) => [...numbers].sort((a, b) => a - b).join('-');

// Every legal bet, by id. Inside bets are named by their numbers, like "17-20".
export const BETS = new Map();
{
  const add = (type, numbers, label, id = insideId(numbers)) => BETS.set(id, { id, type, numbers, label, pays: PAYS[type] });
  const all = range(1, 36);
  for (const n of range(0, 36)) add('straight', [n], `${n}`);
  for (const n of all) {
    if (n % 3) add('split', [n, n + 1], `${n} or ${n + 1}`);
    if (n <= 33) add('split', [n, n + 3], `${n} or ${n + 3}`);
    if (n % 3 && n <= 33) add('corner', [n, n + 1, n + 3, n + 4], `Four numbers, ${n} to ${n + 4}`);
  }
  for (const n of range(1, 34, 3)) {
    add('street', range(n, n + 2), `Row of ${n} to ${n + 2}`);
    if (n < 34) add('six', range(n, n + 5), `Two rows, ${n} to ${n + 5}`);
  }
  // Next to zero
  for (const n of [1, 2, 3]) add('split', [0, n], `0 or ${n}`);
  add('street', [0, 1, 2], '0, 1 or 2');
  add('street', [0, 2, 3], '0, 2 or 3');
  add('corner', [0, 1, 2, 3], '0 to 3');
  // Outside bets
  ['1 to 12', '13 to 24', '25 to 36'].forEach((label, i) => add('dozen', range(i * 12 + 1, i * 12 + 12), label, `dozen${i + 1}`));
  for (const i of [1, 2, 3]) add('column', range(i, 36, 3), `Column of ${i} to ${i + 33}`, `column${i}`);
  add('even', range(1, 18), '1 to 18', 'low');
  add('even', all.filter((n) => n % 2 === 0), 'Even', 'even');
  add('even', all.filter((n) => RED.has(n)), 'Red', 'red');
  add('even', all.filter((n) => !RED.has(n)), 'Black', 'black');
  add('even', all.filter((n) => n % 2), 'Odd', 'odd');
  add('even', range(19, 36), '19 to 36', 'high');
}

// Chips that come back for one bet, stake included. 0 if it lost.
export function returnFor(id, amount, number) {
  const bet = BETS.get(id);
  return bet.numbers.includes(number) ? amount * (bet.pays + 1) : 0;
}

export class Roulette {
  constructor({ rng }) {
    this.rng = rng;
    this.bets = new Map(); // id -> chips
    this.history = []; // newest first
  }

  get total() { return [...this.bets.values()].reduce((a, b) => a + b, 0); }

  place(id, amount) {
    if (!BETS.has(id)) throw new Error(`No such bet: ${id}`);
    const { betStep } = CONFIG.roulette;
    if (!Number.isInteger(amount) || amount <= 0 || amount % betStep) throw new Error(`Bad bet: ${amount}`);
    this.bets.set(id, (this.bets.get(id) ?? 0) + amount);
  }

  remove(id, amount = this.bets.get(id)) {
    const left = (this.bets.get(id) ?? 0) - amount;
    if (!(left >= 0)) throw new Error(`Cannot take ${amount} from ${id}`);
    if (left) this.bets.set(id, left); else this.bets.delete(id);
  }

  clear() { this.bets.clear(); }

  // The number is settled here, before anything moves on screen.
  spin() {
    if (!this.bets.size) throw new Error('No bets placed');
    const number = this.rng.int(WHEEL.length);
    const bets = [...this.bets].map(([id, amount]) => ({ id, amount, returned: returnFor(id, amount, number) }));
    const bet = this.total;
    this.clear();
    this.history = [number, ...this.history].slice(0, CONFIG.roulette.history);
    return { number, color: colorOf(number), bets, bet, returned: bets.reduce((n, b) => n + b.returned, 0) };
  }
}
