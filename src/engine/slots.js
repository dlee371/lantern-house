import { CONFIG } from '../config.js';

// One reel, top to bottom. All three reels are the same, and every stop is
// equally likely, so what you see going round is exactly what you can get.
export const REEL = ['leaf', 'teapot', 'koi', 'leaf', 'moon', 'teapot', 'leaf', 'fox', 'koi', 'teapot', 'leaf', 'lantern',
  'teapot', 'koi', 'leaf', 'moon', 'teapot', 'leaf', 'koi', 'fox', 'teapot', 'leaf', 'koi', 'moon'];

// `pays` is how many times the bet comes back, with the bet itself included.
export const LINES = [
  { id: 'lantern', symbol: 'lantern', count: 3, pays: 500, name: 'Three lanterns' },
  { id: 'fox', symbol: 'fox', count: 3, pays: 100, name: 'Three foxes' },
  { id: 'moon', symbol: 'moon', count: 3, pays: 40, name: 'Three moons' },
  { id: 'koi', symbol: 'koi', count: 3, pays: 15, name: 'Three koi' },
  { id: 'teapot', symbol: 'teapot', count: 3, pays: 10, name: 'Three teapots' },
  { id: 'leaf', symbol: 'leaf', count: 3, pays: 5, name: 'Three leaves' },
  { id: 'leaves', symbol: 'leaf', count: 2, pays: 2, name: 'Any two leaves' },
];

// The line these three symbols make, or null.
export function lineFor(symbols) {
  return LINES.find((l) => symbols.filter((s) => s === l.symbol).length === l.count) ?? null;
}

// The true odds, found by trying every way the reels can stop.
export function exactOdds() {
  const ways = Object.fromEntries(LINES.map((l) => [l.id, 0]));
  for (const a of REEL) for (const b of REEL) for (const c of REEL) { const l = lineFor([a, b, c]); if (l) ways[l.id]++; }
  const total = REEL.length ** 3;
  return {
    total, ways,
    wins: Object.values(ways).reduce((n, w) => n + w, 0) / total,
    comesBack: LINES.reduce((n, l) => n + ways[l.id] * l.pays, 0) / total,
  };
}

export class Slots {
  constructor({ rng }) { this.rng = rng; }

  // The result is settled here, before a reel moves.
  spin(bet) {
    if (!CONFIG.slots.bets.includes(bet)) throw new Error(`Bad bet: ${bet}`);
    const stops = [0, 1, 2].map(() => this.rng.int(REEL.length));
    const symbols = stops.map((s) => REEL[s]);
    const line = lineFor(symbols);
    return { stops, symbols, line, bet, returned: line ? bet * line.pays : 0 };
  }
}
