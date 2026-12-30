import { describe, expect, test } from 'vitest';
import { PENCIL, curl, edgePoint, inward } from '../src/juice/curl.js';

const W = 1; const H = 1.4;
describe('peeling a card', () => {
  test('nothing moves until it is pulled, and the far side stays flat', () => {
    expect(curl(0.2, 0.3, [0.5, -0.7], [0, 0])).toEqual({ x: 0.2, y: 0.3, z: 0, turn: 0 });
    expect(curl(-0.5, 0.7, [0.5, -0.7], [-0.4, 0.4])).toMatchObject({ x: -0.5, y: 0.7, z: 0 });
  });
  test('the held corner follows the finger and shows its underside', () => {
    const c = curl(0.5, -0.7, [0.5, -0.7], [-0.6, 0.5]);
    expect(c.x).toBeCloseTo(-0.1); expect(c.y).toBeCloseTo(-0.2);
    expect(c.turn).toBeCloseTo(Math.PI); expect(c.z).toBeCloseTo(PENCIL * 2);
  });
  test('never tears, stretches or goes through the table', () => {
    for (let far = 0; far <= 1.4; far += 0.05) for (const angle of [2, 2.3, 2.8]) {
      const pull = [Math.cos(angle) * far, Math.sin(angle) * far];
      for (let x = -0.5; x < 0.5; x += 0.05) for (let y = -0.7; y < 0.7; y += 0.05) {
        const a = curl(x, y, [0.5, -0.7], pull); const b = curl(x + 0.01, y, [0.5, -0.7], pull);
        expect(a.z).toBeGreaterThanOrEqual(0);
        expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(0.0101);
      }
    }
  });
  test('grabs the nearest corner or edge, and only peels inwards', () => {
    expect(edgePoint(0.4, -0.6, W, H)).toEqual([0.5, -0.7]);
    expect(edgePoint(0.02, -0.6, W, H)).toEqual([0.02, -0.7]);
    expect(edgePoint(0.45, 0.02, W, H)).toEqual([0.5, 0.02]);
    expect(inward([0.5, -0.7], [0.3, -0.2], W, H)).toEqual([0, 0]);
    expect(inward([0.5, -0.7], [-0.3, 0.2], W, H)).toEqual([-0.3, 0.2]);
  });
});
