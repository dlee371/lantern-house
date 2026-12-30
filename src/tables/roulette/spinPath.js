import { WHEEL } from '../../engine/roulette.js';

export const POCKET = (Math.PI * 2) / WHEEL.length;
export const pocketAngle = (number) => WHEEL.indexOf(number) * POCKET;
// Which number is under an angle, measured on the turning wheel itself.
export const numberAt = (angle) => WHEEL[((Math.round(angle / POCKET) % WHEEL.length) + WHEEL.length) % WHEEL.length];

export const TRACK = { r: 2.06, y: 0.53 }; // where the ball runs at first
export const REST = { r: 1.09, y: 0.205 }; // sitting in a pocket
export const SPIN_TIME = 3.9;
const SWEEP = Math.PI * 2 * 3.3;
const SLOWING = 2.4;
const DROP = 0.62; // leaves the track
const HITS = [0.8, 0.9, 0.96]; // moments it strikes the wheel
const HOPS = [0.26, 0.09];

const smooth = (k) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };

// The ball's whole journey, worked out backwards from the winning number.
// Angles are measured on the wheel, not the room, so however fast the wheel is
// turning, the journey ends in exactly the right pocket. Nothing is nudged:
// only the place where the ball is first thrown in depends on the number.
export function ballAt(number, t) {
  const u = Math.max(0, Math.min(1, t / SPIN_TIME));
  const angle = pocketAngle(number) - SWEEP * (1 - u) ** SLOWING;
  if (u < DROP) return { angle, ...TRACK, u };
  if (u < HITS[0]) {
    const k = (u - DROP) / (HITS[0] - DROP);
    return { angle, r: TRACK.r + (1.2 - TRACK.r) * k ** 1.7, y: TRACK.y + (REST.y + 0.08 - TRACK.y) * smooth(k), u };
  }
  let y = REST.y;
  let base = 0.08 * (1 - smooth((u - HITS[0]) / (HITS[1] - HITS[0])));
  HOPS.forEach((height, i) => {
    const k = (u - HITS[i]) / (HITS[i + 1] - HITS[i]);
    if (k > 0 && k < 1) y += 4 * k * (1 - k) * height;
  });
  return { angle, r: 1.2 + (REST.r - 1.2) * smooth((u - HITS[0]) / (1 - HITS[0])), y: y + base, u };
}

// Times when it clicks against the wheel, for sound.
export const HIT_TIMES = HITS.map((h) => h * SPIN_TIME);
