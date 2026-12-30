import { describe, expect, it } from 'vitest';
import { Flight, throwPath } from '../src/juice/flight.js';

const close = (a, b, digits = 6) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], digits));

describe('Flight', () => {
  it('a throw follows gravity, moves steadily across, and lands on target', () => {
    const f = throwPath([0, 1, 0], [6, 0.2, -3], 0.5, 28);
    const up = -0.8 / 0.5 + 7;
    f.step(0.2);
    close(f.position(), [2.4, 1 + up * 0.2 - 14 * 0.04, -1.2]);
    f.step(1);
    expect(f.done).toBe(true);
    close(f.position(), [6, 0.2, -3]);
  });
  it('changing course mid-air keeps position and speed', () => {
    const a = throwPath([0, 0, 0], [1, 0, 1], 1);
    a.step(0.4);
    const b = new Flight(a.position(), a.speed(), [-4, 0.5, 1], [0, -7, 0], 0.44);
    close(b.position(), a.position());
    close(b.speed(), a.speed());
    b.step(0.44);
    close(b.position(), [-4, 0.5, 1]);
    close(b.speed(), [0, -7, 0]);
  });
});
