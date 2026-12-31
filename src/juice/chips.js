import * as THREE from 'three';
import { Bouncer, Spring } from './springs.js';
import { Flight, throwPath } from './flight.js';
import { tuning } from './tuning.js';
import { chipsFor, payFrom } from '../engine/chips.js';

export const CHIP_R = 0.33;
export const CHIP_H = 0.1;
const PER_VALUE = 90;

const COLORS = {
  1: ['#e9e2d3', '#6d6a75'], 5: ['#c4553c', '#fff3dd'], 10: ['#3c7fb8', '#fff3dd'],
  50: ['#d98a2b', '#fff3dd'], 100: ['#2b2f3a', '#f1c45c'], 500: ['#7a3f9d', '#ffe3a1'], 1000: ['#c22a45', '#ffd767'],
  5000: ['#e88aa8', '#5b1f3a'], 25000: ['#2f8f5b', '#fff3dd'], 100000: ['#1f2f66', '#9fe3ff'], 1000000: ['#e9b93c', '#5b1425'],
};

function topTexture(value, [base, accent]) {
  const S = 256; const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.translate(S / 2, S / 2);
  g.fillStyle = base; g.fillRect(-S, -S, S * 2, S * 2);
  g.fillStyle = accent;
  for (let i = 0; i < 8; i++) {
    g.save(); g.rotate((i / 8) * Math.PI * 2); g.fillRect(-15, -S / 2, 30, 30); g.restore();
  }
  g.strokeStyle = accent; g.lineWidth = 5;
  g.beginPath(); g.arc(0, 0, 82, 0, 7); g.stroke();
  g.fillStyle = accent; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${value >= 100000 ? 70 : value >= 1000 ? 66 : value >= 100 ? 78 : 92}px "Times New Roman", Times, serif`;
  g.fillText(value >= 1e6 ? `${value / 1e6}M` : value >= 5000 ? `${value / 1000}K` : String(value), 0, 6);
  return finish(c);
}

function sideTexture([base, accent]) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 16;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 512, 16);
  g.fillStyle = accent;
  for (let i = 0; i < 8; i++) g.fillRect(i * 64 - 11 + 0, 0, 22, 16);
  g.fillRect(501, 0, 11, 16);
  return finish(c);
}

function finish(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const random = (size) => (Math.random() - 0.5) * 2 * size;

// Life of a tossed chip: fly on a real arc, hit slightly off centre, rattle
// like a dropped coin, and shuffle the last bit into its place in the stack.
class Chip {
  constructor(value) {
    this.value = value;
    this.x = new Spring(0, { frequency: 6, damping: 0.6 });
    this.z = new Spring(0, { frequency: 6, damping: 0.6 });
    this.y = new Bouncer();
    this.flight = null;
    this.home = null; // where it should end up after landing
    this.lean = 0; // how far it is tipped, in radians
    this.leanDir = Math.random() * 6.28;
    this.turn = Math.random() * 6.28;
    this.turnSpeed = 0;
    this.scale = new Spring(1, { frequency: 5 });
    this.queue = []; // [secondsFromNow, action]
    this.dead = false;
  }

  at(delay, action) { this.queue.push([delay, action]); return this; }
  get position() { return [this.x.value, this.y.value, this.z.value]; }

  fly(flight, home = null) {
    this.flight = flight;
    this.home = home;
    this.turnSpeed = 7 + Math.random() * 5;
  }

  // Further throws take a little longer, like real ones.
  timeTo(x, z) { return 0.3 + Math.hypot(x - this.x.value, z - this.z.value) * 0.022; }

  toss(x, y, z, time = this.timeTo(x, z)) {
    this.fly(throwPath(this.position, [x + random(0.06), y, z + random(0.06)], time), [x, y, z]);
  }

  // Change course in mid-air, keeping the current speed, and drop onto a stack.
  swoop(x, y, z, time) {
    const v = this.flight ? this.flight.speed() : [0, 4, 0];
    v[1] = Math.max(v[1], -1); // never dive through the table
    const drop = [(x - this.x.value) * 0.9, -7, (z - this.z.value) * 0.9];
    this.fly(new Flight(this.position, v, [x + random(0.05), y, z + random(0.05)], drop, time), [x, y, z]);
  }

  // Shuffle over to a new place in the stack.
  slideTo(x, y, z) {
    if (this.queue.length) return; // about to be thrown to its new place anyway
    if (this.flight) { this.swoop(x, y, z, 0.3); return; }
    this.x.target = x; this.z.target = z;
    this.y.toss(y, 0.16);
  }

  vanish() {
    this.queue = [];
    this.scale.damping = 1; this.scale.target = 0;
    this.at(0.2, () => { this.dead = true; });
  }

  // Someone landed on or near this chip.
  jolt(power) {
    if (this.flight) return;
    this.lean = Math.max(this.lean, 0.05 * power);
    this.x.velocity += random(0.35 * power); this.z.velocity += random(0.35 * power);
  }

  land() {
    const [vx, vy, vz] = this.flight.speed();
    this.flight = null;
    if (!this.home) return 0;
    // Nearly all the speed is lost on impact. A trace carries it forward.
    this.x.target = this.home[0]; this.z.target = this.home[2];
    this.x.velocity = vx * 0.07; this.z.velocity = vz * 0.07;
    const impact = -vy;
    this.y.floor = this.home[1]; this.y.gravity = 28; this.y.bounces = 1; this.y.airborne = true;
    this.y.velocity = Math.min(1.9, impact * (0.08 + tuning.bounce * 0.22));
    this.lean = 0.1 + tuning.bounce * 0.22;
    this.turnSpeed *= 0.3;
    return impact;
  }

  step(dt) {
    if (this.queue.length) {
      for (const item of this.queue) item[0] -= dt;
      const due = this.queue.filter((i) => i[0] <= 0);
      this.queue = this.queue.filter((i) => i[0] > 0);
      for (const [, action] of due) action(this);
    }
    this.scale.step(dt);
    this.turn += this.turnSpeed * dt;
    let impact = 0;
    if (this.flight) {
      this.flight.step(dt);
      const [x, y, z] = this.flight.position();
      this.x.snap(x); this.z.snap(z); this.y.value = Math.max(CHIP_H / 2, y);
      this.lean += (0.3 - this.lean) * Math.min(1, dt * 9); // tips over a little in the air
      this.leanDir += dt * 5;
      if (this.flight.done) impact = this.land();
    } else {
      this.x.step(dt); this.z.step(dt); this.y.step(dt);
      // The rattle runs round the rim faster and faster as it dies away
      this.lean *= Math.exp(-dt * 9);
      if (this.lean < 0.002) this.lean = 0;
      this.leanDir += dt * (18 + 26 * Math.exp(-this.lean * 14)) * (this.lean > 0 ? 1 : 0);
      this.turnSpeed *= Math.exp(-dt * 10);
    }
    return impact;
  }
}

// All chips in the game. Each value is a single draw call however many there are.
export class ChipSet {
  constructor(scene) {
    this.size = 1; // roulette uses smaller chips
    this.chips = [];
    this.onLand = null;
    const h = CHIP_H / 2; const b = 0.018;
    const body = new THREE.LatheGeometry([
      new THREE.Vector2(CHIP_R - b, -h), new THREE.Vector2(CHIP_R, -h + b),
      new THREE.Vector2(CHIP_R, h - b), new THREE.Vector2(CHIP_R - b, h),
    ], 32);
    const cap = new THREE.CircleGeometry(CHIP_R - b, 32).rotateX(-Math.PI / 2).translate(0, h, 0);
    this.meshes = new Map();
    for (const [value, colors] of Object.entries(COLORS)) {
      const make = (geometry, map) => {
        const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ map, roughness: 0.4 }), PER_VALUE);
        mesh.count = 0;
        mesh.castShadow = geometry === body;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        scene.add(mesh);
        return mesh;
      };
      this.meshes.set(Number(value), [make(body, sideTexture(colors)), make(cap, topTexture(value, colors))]);
    }
    this.m = new THREE.Matrix4(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3();
    this.q = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.axis = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
  }

  add(value, x, y, z) {
    const c = new Chip(value);
    c.x.snap(x); c.z.snap(z); c.y.value = c.y.floor = y;
    this.chips.push(c);
    return c;
  }

  step(dt) {
    const counts = new Map();
    for (const c of this.chips) {
      const impact = c.step(dt);
      if (impact > 1) {
        this.onLand?.(c, impact);
        // The stack it lands on feels the hit
        for (const o of this.chips) {
          if (o !== c && Math.abs(o.x.value - c.x.value) < 0.3 * this.size && Math.abs(o.z.value - c.z.value) < 0.3 * this.size && c.y.value - o.y.value < CHIP_H * 3.5) o.jolt(Math.min(1, impact / 9));
        }
      }
      const n = counts.get(c.value) ?? 0;
      if (c.dead || n >= PER_VALUE) continue;
      const t = c.lean;
      this.axis.set(Math.cos(c.leanDir), 0, Math.sin(c.leanDir));
      this.q.setFromAxisAngle(this.axis, t).multiply(this.q2.setFromAxisAngle(this.up, c.turn));
      this.p.set(c.x.value, c.y.value + (c.flight ? 0 : Math.sin(t) * CHIP_R * this.size), c.z.value);
      this.s.setScalar(Math.max(0.001, c.scale.value * this.size));
      this.m.compose(this.p, this.q, this.s);
      for (const mesh of this.meshes.get(c.value)) mesh.setMatrixAt(n, this.m);
      counts.set(c.value, n + 1);
    }
    this.chips = this.chips.filter((c) => !c.dead);
    for (const [value, pair] of this.meshes) {
      for (const mesh of pair) { mesh.count = counts.get(value) ?? 0; mesh.instanceMatrix.needsUpdate = true; }
    }
  }
}

// A place where chips stack up in a few neat columns.
export class ChipPile {
  constructor(set, x, z, { columns = 4, perColumn = 10 } = {}) {
    Object.assign(this, { set, x, z, columns, perColumn, chips: [] });
  }

  get total() { return this.chips.reduce((n, c) => n + c.value, 0); }

  slot(i) {
    const col = Math.floor(i / this.perColumn);
    const row = Math.floor(col / this.columns);
    const { size } = this.set;
    return [
      this.x + (((col % this.columns) - (this.columns - 1) / 2) * 0.74 + (Math.random() - 0.5) * 0.05) * size,
      (CHIP_H / 2 + (i % this.perColumn) * CHIP_H) * size + 0.008,
      this.z + (row * 0.74 + (Math.random() - 0.5) * 0.05) * size,
    ];
  }

  // Reserve the next place in the stack and send a chip there.
  receive(chip, time) {
    chip.queue = [];
    this.chips.push(chip);
    chip.toss(...this.spot(chip, this.chips.length - 1), time);
  }

  fill(amount, minCount = 1) {
    for (const v of chipsFor(amount, minCount)) {
      const chip = this.set.add(v, 0, 0, 0);
      const [x, y, z] = this.spot(chip, this.chips.length);
      chip.x.snap(x); chip.z.snap(z); chip.y.value = chip.y.floor = y;
      this.chips.push(chip);
    }
  }

  // Take several chips, thrown one after another.
  receiveAll(chips, gap = 0.06) {
    chips.forEach((chip, i) => {
      chip.queue = []; // forget any earlier plans, or it would fly back later
      this.chips.push(chip);
      this.spot(chip, this.chips.length - 1);
      // Look the place up when it leaves: the stack may have shifted by then
      chip.at(i * gap, () => chip.toss(...this.slot(chip.place)));
    });
  }

  moveTo(x, z) {
    this.x = x; this.z = z;
    this.chips.forEach((chip, i) => chip.slideTo(...this.spot(chip, i)));
  }

  // Hand over chips worth exactly `amount`, changing one if needed.
  pay(amount) {
    const { pay, change } = payFrom(this.chips.map((c) => c.value), amount);
    const out = pay.map((i) => this.chips[i]);
    const appear = (value, from) => {
      const chip = this.set.add(value, ...from.position);
      chip.scale.snap(0.5); chip.scale.target = 1;
      return chip;
    };
    if (change) {
      const old = this.chips[change.index];
      out.push(...change.hand.map((v) => appear(v, old)));
      this.chips.push(...change.keep.map((v) => appear(v, old)));
      old.vanish();
      this.chips = this.chips.filter((c) => c !== old);
    }
    this.chips = this.chips.filter((c) => !out.includes(c));
    this.restack();
    return out.sort((a, b) => b.value - a.value);
  }

  // Close gaps after chips were taken from the middle.
  restack() {
    this.chips.forEach((chip, i) => { if (chip.place !== i) chip.slideTo(...this.spot(chip, i)); });
  }

  // Chips come up through the felt, one after another.
  rise() {
    this.chips.forEach((chip, i) => {
      chip.y.value = -1.4;
      chip.y.airborne = false;
      const { floor } = chip.y;
      chip.at(0.1 + i * 0.018, () => chip.y.toss(floor, 0.34));
    });
  }

  spot(chip, i) { chip.place = i; return this.slot(i); }

  // Swap lots of chips for fewer big ones. The total stays the same.
  * tidy(count = 20) {
    const { total } = this;
    for (const chip of this.takeAll()) chip.vanish();
    yield 0.12;
    this.fill(total, count);
    for (const chip of this.chips) { chip.scale.snap(0.3); chip.scale.target = 1; chip.y.toss(chip.y.floor, 0.3); }
    yield 0.3;
  }

  takeAll() { const all = this.chips; this.chips = []; return all; }
  takeTop(n) { return this.chips.splice(Math.max(0, this.chips.length - n)); }
}
