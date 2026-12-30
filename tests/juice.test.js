import { afterEach, describe, expect, it } from 'vitest';
import { Bouncer, Spring } from '../src/juice/springs.js';
import { CHECKPOINT, Director } from '../src/juice/director.js';
import { QualityGovernor } from '../src/juice/governor.js';
import { tuning } from '../src/juice/tuning.js';

const defaults = { ...tuning };
afterEach(() => Object.assign(tuning, defaults));

function run(spring, seconds, dt = 1 / 60) {
  let peak = -Infinity;
  for (let t = 0; t < seconds; t += dt) peak = Math.max(peak, spring.step(dt));
  return peak;
}

describe('Spring', () => {
  it('settles on its target', () => {
    const s = new Spring(0); s.target = 1;
    run(s, 3);
    expect(s.value).toBeCloseTo(1, 4);
    expect(s.velocity).toBeCloseTo(0, 3);
  });
  it('overshoots with bounce, and not without', () => {
    tuning.bounce = 0.6;
    const a = new Spring(0); a.target = 1;
    expect(run(a, 2)).toBeGreaterThan(1.05);
    tuning.bounce = 0;
    const b = new Spring(0); b.target = 1;
    expect(run(b, 2)).toBeLessThanOrEqual(1.000001);
  });
  it.each([0, 0.5, 1])('gives the same answer at any frame rate (bounce %f)', (bounce) => {
    tuning.bounce = bounce;
    const fast = new Spring(0); const slow = new Spring(0);
    fast.target = slow.target = 1; fast.velocity = slow.velocity = 5;
    for (let i = 0; i < 30; i++) fast.step(0.01);
    slow.step(0.3);
    expect(slow.value).toBeCloseTo(fast.value, 8);
    expect(slow.velocity).toBeCloseTo(fast.velocity, 7);
  });
});

describe('Bouncer', () => {
  it('lands when asked, bounces, then rests on the floor', () => {
    const b = new Bouncer(2); b.toss(0.5, 0.4);
    let t = 0; let landed = null;
    while (t < 3) { t += 1 / 240; if (b.step(1 / 240) && landed === null) landed = t; }
    expect(landed).toBeCloseTo(0.4, 1);
    expect(b.airborne).toBe(false);
    expect(b.value).toBe(0.5);
  });
});

describe('Director', () => {
  const make = () => {
    const log = [];
    const d = new Director();
    d.play((function* () {
      for (let i = 0; i < 5; i++) { log.push(i); yield 0.2; }
      yield CHECKPOINT;
      log.push('second'); yield 1; log.push('end');
    })());
    return { d, log };
  };
  const tick = (d, frames) => {
    for (let i = 0; i < frames; i++) {
      const dt = (1 / 60) * d.timeScale(1 / 60);
      const n = Math.max(1, Math.ceil(dt * 60));
      for (let k = 0; k < n; k++) d.step(dt / n);
    }
  };
  it('skipping runs every step and stops at the checkpoint', () => {
    const { d, log } = make();
    tick(d, 3); d.skip(); tick(d, 8);
    expect(log).toEqual([0, 1, 2, 3, 4, 'second']);
    expect(d.rushing).toBe(false);
    expect(d.busy).toBe(true);
  });
  it('ends the same whether or not it was skipped', () => {
    const a = make(); const b = make();
    tick(a.d, 200);
    b.d.skip(); tick(b.d, 10); b.d.skip(); tick(b.d, 10);
    expect(b.log).toEqual(a.log);
    expect(a.d.busy || b.d.busy).toBe(false);
  });
  it('refuses a second script while one is running', () => {
    const { d } = make();
    expect(d.play((function* () {})())).toBe(false);
  });
});

describe('QualityGovernor', () => {
  const make = () => new QualityGovernor({ slowFrameMs: 19.5, levels: 3, window: 10 });
  const feed = (g, ms, n) => { for (let i = 0; i < n; i++) g.sample(ms); };
  it('stays put at 60 fps and steps down when slow', () => {
    const g = make();
    feed(g, 16.7, 100); expect(g.level).toBe(0);
    feed(g, 25, 10); expect(g.level).toBe(1);
    feed(g, 25, 100); expect(g.level).toBe(2);
  });
  it('ignores the gap left by a hidden tab', () => {
    const g = make();
    for (let i = 0; i < 50; i++) { g.sample(16.7); g.sample(5000); }
    expect(g.level).toBe(0);
  });
});
