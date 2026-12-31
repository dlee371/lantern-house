import * as THREE from 'three';
import { Bouncer, Spring } from '../juice/springs.js';
import { tuning } from '../juice/tuning.js';
import { Builder } from './builder.js';
import * as L from './layout.js';

const GOLD = '#f2bd45'; const DARK = '#2a2028'; const CREAM = '#fff3dd'; const GLASS = '#9fd0df';

function wheel(b, x, z, r, hub) {
  b.tube(DARK, r, r, 0.34, x, r, z, { rx: Math.PI / 2 });
  b.tube(hub, r * 0.62, r * 0.62, 0.38, x, r, z, { rx: Math.PI / 2 });
  b.ball(GOLD, r * 0.24, x, r, z + Math.sign(z) * 0.2);
}

// Every car faces +x and stands on the ground at 0,0.
const MODELS = {
  // A small open two-seater, round as a bun
  'car-runabout': (b) => {
    const paint = '#f0b43c'; const trim = '#8a4a2a';
    b.box(DARK, 4.2, 0.3, 1.5, 0, 0.62, 0);
    b.box(paint, 2.3, 0.95, 1.8, -0.75, 1.15, 0, { round: 0.38 });
    b.box(paint, 1.7, 0.8, 1.35, 1.1, 1.12, 0, { round: 0.36 });
    b.box(GOLD, 0.16, 0.8, 1.1, 1.95, 1.1, 0, { round: 0.07 });
    for (let i = -2; i <= 2; i++) b.box(DARK, 0.06, 0.6, 0.07, 2.04, 1.1, i * 0.19, { round: 0 });
    b.box(trim, 0.5, 0.75, 1.45, -1.35, 1.85, 0, { round: 0.2 }); b.box(trim, 0.9, 0.3, 1.45, -0.75, 1.62, 0, { round: 0.14 });
    b.box(GLASS, 0.07, 0.75, 1.4, 0.3, 1.98, 0, { rz: 0.2, round: 0.03 }); b.box(GOLD, 0.1, 0.08, 1.5, 0.23, 2.36, 0, { rz: 0.2, round: 0.03 });
    b.ring(DARK, 0.27, 0.05, -0.1, 1.9, 0.35, { rx: 0, ry: Math.PI / 2 - 0.3 });
    for (const s of [-1, 1]) {
      wheel(b, 1.35, s * 0.95, 0.56, CREAM); wheel(b, -1.35, s * 0.95, 0.56, CREAM);
      for (const x of [1.35, -1.35]) b.ball(trim, 0.72, x, 0.88, s * 0.92, { sy: 0.62, sz: 0.42 });
      b.box(trim, 1.7, 0.12, 0.42, 0, 0.55, s * 0.95, { round: 0.05 });
      b.ball(GOLD, 0.25, 1.95, 1.5, s * 0.62); b.ball('#fff0b8', 0.2, 2.07, 1.5, s * 0.62);
    }
    b.tube(CREAM, 0.42, 0.42, 0.2, -2.0, 1.25, 0, { rz: Math.PI / 2 }); b.tube(DARK, 0.52, 0.52, 0.16, -1.95, 1.25, 0, { rz: Math.PI / 2 });
  },
  // A very long bonnet with a small cabin at the end of it
  'car-tourer': (b) => {
    const paint = '#a3263a'; const low = '#6d1628';
    b.box(DARK, 6.4, 0.3, 1.6, 0, 0.62, 0);
    b.box(paint, 6.2, 0.72, 1.8, 0, 1.0, 0, { round: 0.34 });
    b.box(paint, 3.3, 0.62, 1.3, 1.35, 1.42, 0, { round: 0.28 }); b.box(GOLD, 3.2, 0.05, 0.08, 1.35, 1.75, 0, { round: 0 });
    b.ball(paint, 1.25, -2.1, 1.15, 0, { sx: 1.1, sy: 0.62, sz: 0.7 });
    b.box(GLASS, 1.75, 0.72, 1.32, -1.05, 1.85, 0, { round: 0.26 }); b.box(low, 1.6, 0.2, 1.36, -1.1, 2.24, 0, { round: 0.1 });
    for (const x of [-1.95, -1.05, -0.2]) b.box(low, 0.1, 0.7, 1.35, x, 1.88, 0, { round: 0.03 });
    b.box(GOLD, 0.16, 0.95, 1.15, 3.06, 1.25, 0, { round: 0.07 });
    for (let i = -2; i <= 2; i++) b.box(DARK, 0.06, 0.74, 0.07, 3.15, 1.25, i * 0.2, { round: 0 });
    b.box(GOLD, 0.14, 0.16, 2.1, 3.35, 0.7, 0, { round: 0.06 }); b.box(GOLD, 0.14, 0.16, 2, -3.3, 0.8, 0, { round: 0.06 });
    b.ball(GOLD, 0.13, 3.0, 1.85, 0); b.pill(GOLD, 0.06, 0.3, 2.85, 1.98, 0, { rz: 1.1 });
    for (const s of [-1, 1]) {
      wheel(b, 2.15, s * 0.98, 0.62, CREAM); wheel(b, -2.1, s * 0.98, 0.62, CREAM);
      for (const x of [2.15, -2.1]) b.ball(low, 0.95, x, 0.95, s * 0.95, { sy: 0.6, sz: 0.42 });
      b.box(low, 3.2, 0.12, 0.42, 0, 0.56, s * 0.98, { round: 0.05 });
      b.ball(GOLD, 0.32, 2.95, 1.45, s * 0.78); b.ball('#fff0b8', 0.26, 3.1, 1.45, s * 0.78);
      for (let i = 0; i < 3; i++) b.tube(GOLD, 0.07, 0.07, 0.5, 0.8 + i * 0.45, 1.25, s * 0.86, { rz: 0.7 });
    }
  },
  // A wedge on wheels. Low, wide and completely unreasonable.
  'car-super': (b) => {
    const paint = '#7a2cff'; const dark = '#1b1526';
    const slab = (color, points, wide) => {
      const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
      b.add(new THREE.ExtrudeGeometry(shape, { depth: wide, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 2 }).translate(0, 0, -wide / 2), color);
    };
    slab(dark, [[-2.75, 0.3], [2.9, 0.26], [2.95, 0.38], [-2.75, 0.5]], 2.1);
    slab(paint, [[-2.7, 0.48], [2.85, 0.42], [2.8, 0.56], [1.35, 0.98], [-0.4, 1.12], [-2.45, 1.22], [-2.75, 1.02]], 1.86);
    slab('#15303c', [[1.3, 0.96], [0.15, 1.6], [-0.95, 1.63], [-2.1, 1.2]], 1.22);
    slab(paint, [[0.1, 1.6], [-0.95, 1.64], [-1.05, 1.7], [0.05, 1.67]], 1.16);
    for (let i = 0; i < 3; i++) b.box(dark, 0.16, 0.06, 1.1, -1.45 - i * 0.3, 1.5 - i * 0.1, 0, { rz: 0.35, round: 0.02 }); // slats over the engine
    b.box(GOLD, 1.7, 0.03, 0.12, 1.95, 0.86, 0, { rz: -0.29, round: 0 });
    b.box(dark, 0.62, 0.08, 2.5, -2.55, 1.86, 0, { rz: -0.12, round: 0.03 }); // the wing
    for (const s of [-1, 1]) {
      b.box(paint, 0.7, 0.34, 0.07, -2.55, 1.9, s * 1.25, { round: 0.03 }); b.box(dark, 0.14, 0.7, 0.08, -2.35, 1.5, s * 0.7, { rz: 0.2, round: 0.02 });
      wheel(b, 1.75, s * 1.0, 0.5, GOLD); wheel(b, -1.75, s * 1.0, 0.54, GOLD);
      b.box(dark, 0.7, 0.34, 0.12, -0.95, 0.82, s * 0.99, { rz: 0.25, round: 0.05 }); // air intakes
      b.tube(GOLD, 0.11, 0.11, 0.3, -2.85, 0.62, s * 0.3, { rz: Math.PI / 2 });
    }
  },
  'gold-teapot': (b) => {
    const shine = '#ffd76a';
    b.box('#7a2f36', 1.5, 0.18, 1.1, 0, 0.09, 0, { round: 0.08 });
    b.ball(GOLD, 0.66, 0, 0.78, 0, { sy: 0.88 }); b.ball(shine, 0.2, -0.24, 1.06, 0.47, { sz: 0.4 });
    b.tube(shine, 0.3, 0.38, 0.12, 0, 1.34, 0); b.ball(shine, 0.13, 0, 1.5, 0);
    b.tube(GOLD, 0.09, 0.17, 0.72, 0.8, 0.98, 0, { rz: -0.85 });
    b.ring(GOLD, 0.34, 0.075, -0.72, 0.84, 0, { rx: 0 });
  },
};

// The show stage: a turning platform with lights, for the one car that needs it.
const STAGE = { r: 3.3, h: 0.45, bulbs: 28 };

export const SPOTS = {
  stage: { x: 7.4, y: L.FLOOR + STAGE.h, z: 30.6, turn: 2.5, size: 1.05 },
  left: { x: -10.9, y: L.FLOOR, z: 23.6, turn: 0.32, size: 1.15 },
  right: { x: 11.4, y: L.FLOOR, z: 23.6, turn: Math.PI - 0.26, size: 1.1 },
  mantel: { x: L.FIREPLACE.x, y: L.FLOOR + 5.7, z: L.FIREPLACE.z + 0.85, turn: 0, size: 1.15 },
};

// The big things you own, standing where the whole village can see them.
export class Luxury {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.things = new Map();
    this.bulbLight = new THREE.MeshBasicMaterial(); this.tint = new THREE.Color();
  }

  // Lights and lifting doors for the supercar, and the stage it turns on.
  dressSuper(thing) {
    const { mesh, spot } = thing;
    const glow = (color, w, h, d, x, y, z, turn = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.7) }));
      m.position.set(x, y, z); m.rotation.y = turn; m.frustumCulled = false; mesh.add(m); return m;
    };
    thing.lights = [glow('#5fe8ff', 4.6, 0.05, 1.9, 0, 0.24, 0), glow('#ff3355', 0.06, 0.1, 1.7, -2.84, 0.92, 0)];
    for (const s of [-1, 1]) thing.lights.push(glow('#dffaff', 0.55, 0.07, 0.12, 2.38, 0.74, s * 0.72, s * 0.35));
    // The underglow: a soft pool of light on the stage
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const fade = g.createRadialGradient(64, 64, 18, 64, 64, 64); fade.addColorStop(0, '#fff'); fade.addColorStop(0.55, 'rgba(255,255,255,.55)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade; g.fillRect(0, 0, 128, 128);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 4.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#38c8ff').multiplyScalar(1.5), map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    pool.position.y = 0.05; pool.frustumCulled = false; mesh.add(pool); thing.lights.push(pool);
    for (const l of thing.lights) l.userData.full = l.material.color.clone();
    thing.doors = [-1, 1].map((s) => {
      const b = new Builder();
      b.box('#7a2cff', 1.3, 0.5, 0.08, -0.65, -0.17, 0, { round: 0.03 }); b.box('#15303c', 0.95, 0.4, 0.06, -0.78, 0.25, -s * 0.12, { rx: -s * 0.35, round: 0.03 }); b.box(GOLD, 0.2, 0.05, 0.05, -1.05, -0.05, s * 0.05, { round: 0.02 });
      const door = b.build(this.material); door.frustumCulled = false;
      door.position.set(0.95, 0.98, s * 1.02); mesh.add(door);
      return door;
    });
    thing.open = new Spring(0, { frequency: 0.9, damping: 0.5 });
    const b = new Builder();
    b.add(new THREE.CylinderGeometry(STAGE.r, STAGE.r + 0.2, STAGE.h, 56), '#2b2038', 0, STAGE.h / 2, 0); b.add(new THREE.CylinderGeometry(STAGE.r - 0.25, STAGE.r - 0.25, 0.04, 56), '#4a3a63', 0, STAGE.h, 0);
    b.add(new THREE.TorusGeometry(STAGE.r, 0.06, 8, 56), GOLD, 0, STAGE.h, 0, { rx: Math.PI / 2 });
    const base = b.build(this.material); base.position.set(spot.x, L.FLOOR, spot.z); base.frustumCulled = false;
    thing.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 8), this.bulbLight, STAGE.bulbs);
    const m = new THREE.Matrix4();
    for (let i = 0; i < STAGE.bulbs; i++) { const a = (i / STAGE.bulbs) * Math.PI * 2; thing.bulbs.setMatrixAt(i, m.makeTranslation(Math.cos(a) * (STAGE.r + 0.14), 0.26, Math.sin(a) * (STAGE.r + 0.14))); thing.bulbs.setColorAt(i, this.tint.set('#ffffff')); }
    thing.bulbs.frustumCulled = false; base.add(thing.bulbs);
    this.group.add(base); thing.base = base;
  }

  stepSuper(thing, dt, time) {
    if (!thing.waiting && !thing.y.airborne) thing.open.target = 1;
    const k = thing.open.step(dt); const calm = tuning.reducedMotion;
    for (const d of thing.doors) d.rotation.z = -1.05 * k;
    if (!calm) thing.mesh.rotation.y += dt * 0.35 * Math.max(0, Math.min(1, k));
    for (let i = 0; i < STAGE.bulbs; i++) {
      const on = calm ? 0.7 : Math.max(0, Math.cos(time * 3 - (i / STAGE.bulbs) * Math.PI * 8));
      thing.bulbs.setColorAt(i, this.tint.setRGB(0.4 + 1.1 * on, 0.25 + 0.75 * on, 0.5 + 1.3 * on));
    }
    thing.bulbs.instanceColor.needsUpdate = true;
  }

  // `falling` starts it high above, ready to drop.
  add(item, falling = false) {
    if (this.things.has(item.id)) return this.things.get(item.id);
    const b = new Builder(); MODELS[item.id](b);
    const mesh = b.build(this.material); const s = SPOTS[item.where];
    mesh.frustumCulled = false; // the curved ground moves it into view, which three.js can't know
    mesh.position.set(s.x, s.y, s.z); mesh.rotation.y = s.turn;
    this.group.add(mesh);
    const thing = { mesh, spot: s, y: new Bouncer(0), squash: new Spring(1, { frequency: 3, damping: 0.28 }), onLand: null };
    if (falling) { thing.y.value = 13; thing.waiting = true; mesh.visible = false; }
    if (item.where === 'stage') this.dressSuper(thing);
    this.things.set(item.id, thing);
    return thing;
  }

  remove(id) {
    const thing = this.things.get(id);
    if (!thing) return;
    for (const o of [thing.mesh, thing.base]) { o?.removeFromParent(); o?.traverse((c) => c.geometry?.dispose()); }
    this.things.delete(id);
  }

  drop(id, onLand) {
    const t = this.things.get(id);
    Object.assign(t, { waiting: false, onLand }); t.mesh.visible = true; t.y.toss(0, 0.62);
  }

  honk(id) { this.things.get(id).squash.velocity = -3.2; }

  setPresence(k, fallen) {
    this.group.visible = k > 0.02; this.group.position.y = -fallen;
    const shade = 0.1 + 0.9 * Math.max(0, 1 - (1 - k) * 1.7);
    this.material.color.setScalar(shade); this.bulbLight.color.setScalar(shade);
    for (const t of this.things.values()) for (const l of t.lights ?? []) l.material.color.copy(l.userData.full).multiplyScalar(shade);
  }

  step(dt, time) {
    for (const t of this.things.values()) {
      if (t.doors) this.stepSuper(t, dt, time);
      const hit = t.y.step(dt);
      if (hit > 2) { t.squash.velocity = -hit * 0.32; t.onLand?.(hit); }
      const s = Math.max(0.5, t.squash.step(dt)); const wide = 1 / Math.sqrt(s);
      t.mesh.scale.set(t.spot.size * wide, t.spot.size * s, t.spot.size * wide);
      t.mesh.position.y = t.spot.y + t.y.value;
    }
  }
}
