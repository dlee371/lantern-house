import { describe, expect, it } from 'vitest';
import { createRng } from '../src/engine/rng.js';
import { moveCircle } from '../src/world/collide.js';
import * as L from '../src/world/layout.js';

const overlap = (p, o, r) => {
  if (!o.box) return o.r + r - Math.hypot(p.x - o.x, p.z - o.z);
  const dx = Math.max(Math.abs(p.x - o.x) - o.hw, 0); const dz = Math.max(Math.abs(p.z - o.z) - o.hd, 0);
  return r - Math.hypot(dx, dz);
};
const go = (p, dx, dz) => moveCircle(p, dx, dz, L.PLAYER_RADIUS, L.OBSTACLES, L.BOUNDS);

describe('walking', () => {
  it('never ends up inside anything, even with huge steps', () => {
    const rng = createRng(12);
    let p = L.START; let worst = 0;
    for (let i = 0; i < 30000; i++) {
      const a = rng.next() * Math.PI * 2; const d = rng.next() * (i % 50 ? 0.8 : 9);
      p = go(p, Math.cos(a) * d, Math.sin(a) * d);
      for (const o of L.OBSTACLES) worst = Math.max(worst, overlap(p, o, L.PLAYER_RADIUS));
    }
    expect(worst).toBeLessThan(0.02);
  });
  it('slides along a wall instead of sticking', () => {
    const wall = [{ box: true, x: 0, z: -5, hw: 20, hd: 1 }];
    const p = moveCircle({ x: 0, z: -3 }, 2, -2, 1, wall, { left: -99, right: 99, back: -99, front: 99 });
    expect(p.x).toBeCloseTo(2, 5);
    expect(p.z).toBeCloseTo(-3, 5);
  });
  it('can reach every stool, the host and every covered table from the front door', () => {
    const seen = new Set(); const queue = [L.START]; const spots = [];
    while (queue.length) {
      const p = queue.pop();
      const k = `${Math.round(p.x)},${Math.round(p.z)}`;
      if (seen.has(k)) continue;
      seen.add(k); spots.push(p);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) queue.push(go(p, dx, dz));
    }
    for (const t of [...Object.values(L.TABLES).map(L.stoolOf), L.HOST]) expect(Math.min(...spots.map((p) => Math.hypot(p.x - t.x, p.z - t.z)))).toBeLessThan(3);
    for (const t of L.COVERED) expect(Math.min(...spots.map((p) => Math.hypot(p.x - t.x, p.z - t.z)))).toBeLessThan(5.5);
  });
});
