// A path through the air. It leaves at the speed the object already has and
// arrives exactly on time, on target, at a chosen speed. Because the starting
// speed is kept, something can change course mid-air without a visible kink.
// Points and speeds are [x, y, z].
export class Flight {
  constructor(from, fromSpeed, to, toSpeed, time) {
    Object.assign(this, { from, fromSpeed, to, toSpeed, time });
    this.t = 0;
  }

  get done() { return this.t >= this.time - 1e-9; }
  step(dt) { this.t = Math.min(this.time, this.t + dt); }

  position() {
    const s = this.t / this.time; const s2 = s * s; const s3 = s2 * s;
    return this.from.map((p, i) => (2 * s3 - 3 * s2 + 1) * p + (s3 - 2 * s2 + s) * this.time * this.fromSpeed[i]
      + (3 * s2 - 2 * s3) * this.to[i] + (s3 - s2) * this.time * this.toSpeed[i]);
  }

  speed() {
    const s = this.t / this.time; const s2 = s * s;
    return this.from.map((p, i) => ((6 * s2 - 6 * s) * (p - this.to[i])) / this.time
      + (3 * s2 - 4 * s + 1) * this.fromSpeed[i] + (3 * s2 - 2 * s) * this.toSpeed[i]);
  }
}

// A real throw: steady speed across, gravity up and down.
export function throwPath(from, to, time, gravity = 28) {
  const vx = (to[0] - from[0]) / time; const vz = (to[2] - from[2]) / time;
  const up = (to[1] - from[1]) / time + (gravity * time) / 2;
  return new Flight(from, [vx, up, vz], to, [vx, up - gravity * time, vz], time);
}
