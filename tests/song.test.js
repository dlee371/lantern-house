import { expect, it } from 'vitest';
import { BARS, CHORDS, STEPS, TUNE, barNotes } from '../src/juice/song.js';

const KEY = new Set([5, 7, 9, 10, 0, 2, 4]); // the notes of F major

it('keeps every note in the key and inside its bar', () => {
  for (const layer of ['village', 'table', 'festival']) for (let bar = 0; bar < BARS * 3; bar++) {
    const notes = barNotes(layer, bar);
    expect(notes.length).toBeGreaterThan(4);
    for (const n of notes) {
      expect(n.step).toBeGreaterThanOrEqual(0); expect(n.step).toBeLessThan(STEPS);
      if (n.note) expect(KEY.has(n.note % 12)).toBe(true);
    }
  }
});
it('never has the tune talking over itself', () => {
  for (let i = 1; i < TUNE.length; i++) {
    const [b0, s0, , len] = TUNE[i - 1]; const [b1, s1] = TUNE[i];
    expect(b1 * STEPS + s1).toBeGreaterThanOrEqual(b0 * STEPS + s0 + len - 1);
  }
  expect(CHORDS).toHaveLength(BARS);
});
