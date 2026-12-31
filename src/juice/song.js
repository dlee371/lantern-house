// The music, written down. One song in F with a D minor side, 16 bars long.
// The village, the tables and the festival are layers of that same song, so
// they always share a beat and can fade into each other at any moment.
export const BPM = 88;
export const BARS = 16;
export const STEPS = 16; // sixteenth notes in a bar

// Chords as note numbers (60 = middle C). `low` is the bass note.
const F = { low: 41, notes: [57, 60, 64, 65] };
const Am = { low: 45, notes: [55, 57, 60, 64] };
const Bb = { low: 46, notes: [57, 58, 62, 65] };
const C = { low: 48, notes: [55, 60, 62, 64] };
const Dm = { low: 38, notes: [57, 60, 62, 65] };
const Gm = { low: 43, notes: [58, 62, 65, 67] };
export const CHORDS = [F, Am, Bb, C, Dm, Am, Gm, C, F, Dm, Bb, F, Gm, Am, Bb, C];

// The tune: [bar, step, note, length in steps]. Rests are what make it sleepy.
export const TUNE = [
  [0, 4, 72, 3], [0, 8, 77, 5], [0, 14, 76, 2], [1, 0, 72, 6], [1, 10, 69, 5],
  [2, 2, 70, 3], [2, 6, 74, 3], [2, 10, 77, 5], [3, 2, 76, 9],
  [4, 4, 74, 3], [4, 8, 77, 3], [4, 12, 81, 4], [5, 2, 79, 4], [5, 8, 76, 7],
  [6, 2, 74, 3], [6, 6, 70, 3], [6, 10, 74, 4], [7, 0, 72, 12],
  [8, 6, 69, 2], [8, 8, 72, 3], [8, 12, 77, 4], [9, 2, 74, 8],
  [10, 0, 70, 3], [10, 4, 74, 3], [10, 8, 82, 5], [10, 14, 81, 2], [11, 0, 77, 10],
  [12, 4, 79, 3], [12, 8, 77, 3], [12, 12, 74, 4], [13, 2, 76, 4], [13, 8, 72, 7],
  [14, 2, 74, 3], [14, 6, 77, 3], [14, 10, 74, 3], [15, 0, 72, 5], [15, 8, 67, 6],
];

// Every note of one bar for one layer: { voice, step, note, length, loud }
export function barNotes(layer, bar) {
  const b = bar % BARS; const pass = Math.floor(bar / BARS); const { low, notes } = CHORDS[b];
  const out = [];
  const add = (voice, step, note, length, loud) => out.push({ voice, step, note, length, loud });
  if (layer === 'village') {
    notes.forEach((n, i) => add('pad', i, n, 15, 0.5)); // rolled gently, like a soft organ
    add('bass', 0, low, 7, 0.7); add('bass', 10, low + 7, 4, 0.4);
    if (pass % 3 !== 2) for (const [at, step, note, length] of TUNE) if (at === b) add('pluck', step, note, length, step % 8 === 0 ? 0.8 : 0.6);
    if (pass % 3 === 2) [4, 7, 10, 13].forEach((step, i) => add('pluck', step, notes[(i + b) % 4] + 12, 3, 0.4)); // a verse without the tune
    for (const step of [4, 12]) add('brush', step, 0, 1, 0.35);
  }
  if (layer === 'table') {
    for (let step = 0; step < 16; step += 2) add('pulse', step, low - (low > 45 ? 12 : 0), 1.6, step % 8 === 0 ? 0.9 : 0.5);
    for (const [i, step] of [0, 3, 6, 9, 12, 14].entries()) add('mute', step, notes[(i * 3 + b) % 4], 1.5, i % 3 ? 0.35 : 0.6);
    add('kick', 0, 0, 1, 0.8); add('kick', 8, 0, 1, 0.6); if (b % 4 === 3) add('kick', 14, 0, 1, 0.4);
    for (const step of [4, 12]) add('brush', step, 0, 1, 0.6);
    for (let step = 2; step < 16; step += 4) add('hat', step, 0, 1, 0.35);
  }
  if (layer === 'festival') {
    notes.forEach((n) => add('pad', 0, n, 15, 0.45));
    for (const step of [0, 6, 8, 14]) add('bass', step, step % 8 ? low + 7 : low, 3, 0.7);
    for (const [at, step, note, length] of TUNE) if (at === b) { add('bell', step, note + 12, length, 0.7); add('pluck', step, note, length, 0.5); }
    for (let step = 0; step < 16; step += 2) add('pluck', step, notes[(step / 2) % 4] + 12, 1.5, 0.22);
    add('kick', 0, 0, 1, 0.7); add('kick', 8, 0, 1, 0.7);
    for (const step of [4, 12]) add('brush', step, 0, 1, 0.7);
    for (let step = 2; step < 16; step += 4) add('hat', step, 0, 1, 0.5);
  }
  return out;
}
