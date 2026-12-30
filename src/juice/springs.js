import { tuning } from './tuning.js';

// A Spring chases `target`. `frequency` is how eagerly (swings per second).
// `damping` below 1 overshoots and settles; exactly 1 arrives with no overshoot.
// If damping is not given, it follows the "bounce" slider.
//
// step() uses the exact formula for a damped spring, not small guesses added up,
// so it cannot blow up on a slow frame.
export class Spring {
  constructor(value = 0, { frequency = 4, damping = null } = {}) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
    this.frequency = frequency;
    this.damping = damping;
  }

  snap(value) {
    this.value = this.target = value;
    this.velocity = 0;
  }

  step(dt) {
    const w = this.frequency * Math.PI * 2;
    const z = Math.min(1, this.damping ?? 1 - tuning.bounce * 0.75);
    const x = this.value - this.target;
    const v = this.velocity;
    const decay = Math.exp(-z * w * dt);
    if (z > 0.999) {
      const b = v + w * x;
      this.value = this.target + (x + b * dt) * decay;
      this.velocity = (v - b * w * dt) * decay;
    } else {
      const wd = w * Math.sqrt(1 - z * z);
      const b = (v + z * w * x) / wd;
      const c = Math.cos(wd * dt);
      const s = Math.sin(wd * dt);
      this.value = this.target + decay * (x * c + b * s);
      this.velocity = decay * (v * c - (z * w * b + wd * x) * s);
    }
    return this.value;
  }
}

// Height for things that are thrown: gravity plus a floor that they bounce on.
export class Bouncer {
  constructor(value = 0) {
    this.value = value;
    this.floor = value;
    this.velocity = 0;
    this.gravity = 30;
    this.airborne = false;
    this.bounces = 0;
  }

  // Leave now and touch `floor` after `time` seconds.
  toss(floor, time, gravity = 30) {
    this.floor = floor;
    this.gravity = gravity;
    this.velocity = (floor - this.value + 0.5 * gravity * time * time) / time;
    this.airborne = true;
    this.bounces = 0;
  }

  // Returns the impact speed if it hit the floor during this step, else 0.
  step(dt) {
    if (!this.airborne) return 0;
    this.value += this.velocity * dt - 0.5 * this.gravity * dt * dt;
    this.velocity -= this.gravity * dt;
    if (this.value > this.floor || this.velocity > 0) return 0;
    const impact = -this.velocity;
    this.value = this.floor;
    this.velocity = impact * (0.12 + tuning.bounce * 0.4);
    this.bounces++;
    if (this.velocity < 0.6 || this.bounces > 4) {
      this.velocity = 0;
      this.airborne = false;
    }
    return impact;
  }
}
