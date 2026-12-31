import * as THREE from 'three';
import { Spring } from '../juice/springs.js';
import { tuning } from '../juice/tuning.js';
import { Builder } from './builder.js';

const INK = '#2a2028';

// Everything you can wear on your head. `look.cap` is the main colour.
const HATS = {
  'hat-feather': (b, { cap, trim }) => {
    b.spin(cap, [[0.98, 0], [1.06, 0.1], [1, 0.42], [0.72, 0.72], [0, 0.86]], 0, 1.05, -0.06, { rx: -0.16 });
    b.ring(trim, 1, 0.1, 0, 1.08, -0.06, { rx: Math.PI / 2 - 0.16 });
    b.pill('#fff3dd', 0.1, 0.75, 0.78, 1.75, -0.28, { rz: -0.5, rx: -0.3, sz: 0.4 });
  },
  'hat-straw': (b, { cap }) => {
    b.spin(cap, [[1.72, -0.06], [1.75, 0], [1.02, 0.14], [0.95, 0.5], [0.7, 0.78], [0, 0.85]], 0, 1.12, -0.08, { rx: -0.14 });
    b.ring('#a8353a', 0.99, 0.09, 0, 1.32, -0.1, { rx: Math.PI / 2 - 0.14 });
  },
  'hat-flowers': (b, { cap }) => {
    b.ring('#4f8a4a', 0.98, 0.08, 0, 1.2, -0.06, { rx: Math.PI / 2 - 0.16 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2; const x = Math.sin(a) * 1.02; const z = Math.cos(a) * 1.02 - 0.06; const y = 1.22 + Math.cos(a) * 0.16;
      b.ball([cap, '#fff3dd', '#f4c05a'][i % 3], 0.24, x, y, z, { sy: 0.8 }); b.ball('#c98a2c', 0.09, x * 1.17, y + 0.05, z * 1.17);
    }
  },
  'hat-star': (b, { cap }) => {
    b.spin(cap, [[1.35, -0.05], [1.36, 0.02], [0.98, 0.12], [0.62, 0.85], [0.3, 1.5], [0, 2.05]], 0, 1.1, -0.1, { rx: -0.2 });
    b.ring('#ffd767', 0.99, 0.09, 0, 1.25, -0.12, { rx: Math.PI / 2 - 0.2 });
    b.ball('#ffd767', 0.2, 0, 3.1, -0.5);
    for (const [x, y, z] of [[0.35, 1.75, 0.45], [-0.42, 1.6, 0.42], [0.05, 2.2, 0.12]]) b.ball('#fff3dd', 0.09, x, y, z);
  },
};

// A small rounded villager in a robe, matching the people on the cards.
// Faces +z when `heading` is 0. The origin is on the floor between the feet.
export class Villager {
  constructor(look) {
    this.group = new THREE.Group();
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const part = (parent, x, y, z, fill) => {
      const b = new Builder(); fill(b);
      const mesh = b.build(this.material);
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      pivot.add(mesh); parent.add(pivot);
      return pivot;
    };
    const { robe, trim, skin, hair } = look;
    this.body = new THREE.Group();
    this.group.add(this.body);

    this.torso = part(this.body, 0, 0.55, 0, (b) => {
      b.spin(robe, [[0, 0], [0.82, 0], [0.98, 0.16], [0.94, 0.6], [0.74, 1.25], [0.52, 1.72], [0, 1.9]], 0, 0, 0);
      b.ring(trim, 0.95, 0.07, 0, 0.2, 0);
      b.pill(trim, 0.17, 1.05, 0, 0.92, 0.72, { rx: -0.27, sz: 0.5 });
      b.ring(look.scarf ?? trim, 0.5, 0.17, 0, 1.68, 0);
      if (look.scarf) b.pill(look.scarf, 0.15, 0.6, 0.34, 1.25, 0.64, { rx: -0.25, rz: 0.12 });
      if (look.apron) b.ball(look.apron, 0.74, 0, 0.74, 0.3, { sy: 0.95, sz: 0.88 });
    });

    this.head = part(this.torso, 0, 1.85, 0, (b) => {
      b.ball(skin, 0.9, 0, 0.78, 0, { sy: 0.94, sz: 0.95 });
      b.ball(skin, 0.11, 0, 0.68, 0.87);
      for (const s of [-1, 1]) {
        b.ball(skin, 0.17, s * 0.89, 0.72, 0);
        b.ball('#e58d7c', 0.15, s * 0.52, 0.55, 0.7, { sz: 0.35, ry: s * 0.6 });
      }
      b.add(new THREE.TorusGeometry(0.13, 0.032, 6, 12, Math.PI * 0.8), '#8c3b35', 0, 0.57, 0.845, { rz: Math.PI * 1.1, rx: 0.12 }); // a small smile
      const cap = new THREE.SphereGeometry(0.97, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
      b.add(cap, hair, 0, 0.82, -0.05, { rx: -0.42 });
      if (look.bun) { b.ball(hair, 0.42, 0, 1.85, -0.25); b.ball(look.bun, 0.13, 0.28, 1.7, 0.05); }
      if (look.glasses) {
        for (const s of [-1, 1]) b.ring('#5b4630', 0.24, 0.035, s * 0.33, 0.78, 0.86, { rx: 0 });
        b.pill('#5b4630', 0.03, 0.12, 0, 0.8, 0.9, { rz: Math.PI / 2 });
      }
      if (look.cap) (HATS[look.hat] ?? HATS['hat-feather'])(b, look);
    });
    this.eyes = part(this.head, 0, 0.77, 0, (b) => {
      for (const s of [-1, 1]) {
        b.ball(INK, 0.115, s * 0.33, 0, 0.8, { sy: 1.35, sz: 0.5 });
        b.ball('#ffffff', 0.035, s * 0.33 + 0.04, 0.06, 0.865);
      }
    });
    if (look.neck) part(this.torso, 0, 1.44, 0.02, (b) => {
      const pearls = look.neck === 'neck-pearls';
      if (look.neck === 'neck-ice') { // two rows of stones and a fox made of them
        for (const [r, y, size, n] of [[0.73, -0.06, 0.12, 22], [0.66, 0.1, 0.09, 22]]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; b.add(new THREE.OctahedronGeometry(size), i % 2 ? '#ffffff' : '#bfe6ff', Math.sin(a) * r, y - 0.14 * Math.cos(a), Math.cos(a) * r + 0.02, { ry: a }); }
        b.ball('#f2bd45', 0.3, 0, -0.42, 0.84, { sz: 0.4, sy: 0.85 });
        for (const s of [-1, 1]) { b.add(new THREE.ConeGeometry(0.12, 0.26, 4), '#ffffff', s * 0.2, -0.15, 0.86, { rz: -s * 0.3 }); b.ball('#2a2028', 0.045, s * 0.1, -0.4, 0.97); }
        b.add(new THREE.OctahedronGeometry(0.2), '#ffffff', 0, -0.5, 0.92, { sz: 0.5 });
        return;
      }
      if (!pearls) b.ring('#f2bd45', 0.7, 0.055, 0, 0, 0.02, { rx: Math.PI / 2 + 0.2 });
      else for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; b.ball('#fffaf0', 0.115, Math.sin(a) * 0.71, -0.14 * Math.cos(a), Math.cos(a) * 0.71 + 0.02); }
      if (!pearls) { b.ball('#f2bd45', 0.25, 0, -0.3, 0.83, { sz: 0.45 }); b.ball('#e0203c', 0.18, 0, -0.3, 0.9, { sz: 0.6 }); }
    });
    const arm = (s) => part(this.torso, s * 0.62, 1.38, 0, (b) => {
      b.pill(robe, 0.22, 0.55, s * 0.14, -0.35, 0, { rz: s * 0.3 });
      b.ball(skin, 0.21, s * 0.27, -0.8, 0);
      if (s < 0 && look.wrist) { // on the arm without the lantern
        const ice = look.wrist === 'watch-ice'; const gold = look.wrist !== 'watch-steel';
        const metal = gold ? '#f2bd45' : '#cfd8df';
        b.ring(metal, 0.245, 0.07, s * 0.22, -0.6, 0, { rx: Math.PI / 2, ry: s * 0.3 });
        b.tube(metal, 0.21, 0.21, 0.12, s * 0.22, -0.6, 0.27, { rx: Math.PI / 2 });
        b.tube(ice ? '#0f9b62' : gold ? '#26305e' : '#fff6e2', 0.15, 0.15, 0.14, s * 0.22, -0.6, 0.275, { rx: Math.PI / 2 });
        if (ice) { // a bigger case, ringed with stones, and stones all round the strap
          b.tube(metal, 0.29, 0.29, 0.1, s * 0.22, -0.6, 0.265, { rx: Math.PI / 2 });
          for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.add(new THREE.OctahedronGeometry(0.07), '#ffffff', s * 0.22 + Math.sin(a) * 0.235, -0.6 + Math.cos(a) * 0.235, 0.34); b.add(new THREE.OctahedronGeometry(0.065), '#d8f0ff', s * 0.22 + Math.sin(a) * 0.31, -0.6, Math.cos(a) * 0.31); }
        }
      }
    });
    this.arms = [arm(-1), arm(1)];
    const leg = (s) => part(this.body, s * 0.38, 0.62, 0, (b) => {
      b.pill(look.legs ?? '#4a3428', 0.2, 0.3, 0, -0.22, 0);
      b.ball('#3a2620', 0.29, 0, -0.45, 0.1, { sy: 0.62, sz: 1.3 });
    });
    this.legs = [leg(-1), leg(1)];

    if (look.lantern) {
      this.lantern = new THREE.Group();
      this.lantern.position.set(0.3, -0.85, 0.1);
      const trimPart = new Builder().tube(INK, 0.02, 0.02, 0.45, 0, -0.2, 0).tube(trim, 0.15, 0.15, 0.09, 0, -0.42, 0).tube(trim, 0.15, 0.15, 0.09, 0, -0.98, 0);
      this.lanternGlow = new THREE.MeshBasicMaterial();
      this.lantern.add(trimPart.build(this.material), new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 10), this.lanternGlow));
      this.lantern.children[1].position.y = -0.7;
      this.arms[1].add(this.lantern);
    }
    this.swing = new Spring(0, { frequency: 1.4, damping: 0.25 });
    this.heading = new Spring(0, { frequency: 2.6, damping: 0.75 });
    this.squash = new Spring(1, { frequency: 3.4, damping: 0.35 });
    // Leaning in or back, and tilting the head: used at the poker table
    this.lean = new Spring(0, { frequency: 1.6, damping: 0.7 });
    this.tilt = new Spring(0, { frequency: 1.5, damping: 0.6 });
    this.arm = new Spring(0, { frequency: 2.4, damping: 0.6 });
    this.wrist = new Spring(0, { frequency: 2, damping: 0.55 }); // 1 = holding the watch up to look at it
    this.stride = 0; this.pace = 0; this.time = Math.random() * 9; this.blinkIn = 2;
    this.talking = 0; this.seated = false; this.onStep = null; this.waving = false;
    this.glowColor = new THREE.Color(look.glow ?? '#ffb347');
    this.setLight(1);
  }

  setLight(k) {
    const s = 0.12 + 0.88 * k;
    this.material.color.setRGB(s, s, s);
    this.lanternGlow?.color.copy(this.glowColor).multiplyScalar(1.9 * k + 0.04);
  }

  // Turn the short way round.
  face(angle) {
    const turn = Math.atan2(Math.sin(angle - this.heading.value), Math.cos(angle - this.heading.value));
    this.heading.target = this.heading.value + turn;
  }

  // Where a piece of jewellery is in the village right now, give or take a little.
  jewel(where) {
    const near = () => (Math.random() - 0.5) * 0.5;
    this.group.updateMatrixWorld(true);
    return where === 'wrist' ? this.arms[0].localToWorld(new THREE.Vector3(-0.22 + near(), -0.6 + near(), 0.35)) : this.torso.localToWorld(new THREE.Vector3(near() * 2.4, 1.3 + near(), 0.95));
  }

  // Push chips forward, or throw the arms up after a win
  reach() { this.arm.velocity -= 9; }
  cheer() { this.arm.velocity -= 22; this.squash.velocity -= 4; this.lean.target = 0; }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => o.geometry?.dispose());
    this.material.dispose(); this.lanternGlow?.dispose();
  }

  // speed is 0 (still) to 1 (full walk).
  step(dt, speed) {
    this.time += dt;
    this.pace += (speed - this.pace) * Math.min(1, dt * 12);
    const before = Math.floor(this.stride / Math.PI);
    this.stride += dt * 11.5 * (0.25 + 0.75 * this.pace) * (this.pace > 0.05 ? 1 : 0);
    if (this.pace > 0.3 && Math.floor(this.stride / Math.PI) !== before) { this.onStep?.(); this.squash.velocity -= 0.9; }

    const p = this.pace; const swing = Math.sin(this.stride);
    const calm = tuning.reducedMotion ? 0.35 : 1;
    this.heading.step(dt);
    this.group.rotation.y = this.heading.value;
    const breath = Math.sin(this.time * 2.1) * 0.012;
    const s = this.squash.step(dt) + breath + (this.talking > 0 ? Math.sin(this.time * 17) * 0.018 : 0);
    this.body.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
    this.body.position.y = Math.abs(Math.cos(this.stride)) * 0.26 * p * calm;
    this.body.rotation.z = swing * 0.075 * p * calm;
    this.body.rotation.x = 0.1 * p + this.lean.step(dt);
    this.legs[0].rotation.x = this.seated ? -1.35 : swing * 0.85 * p;
    this.legs[1].rotation.x = this.seated ? -1.35 : -swing * 0.85 * p;
    this.arms[0].rotation.x = this.seated ? -0.7 : -swing * 0.75 * p;
    this.arms[1].rotation.x = this.seated ? -0.7 : this.lantern ? -0.55 + swing * 0.2 * p : swing * 0.75 * p;
    this.arm.step(dt);
    if (this.seated) for (const a of this.arms) a.rotation.x += this.arm.value * calm;
    if (this.waving) this.arms.forEach((a, i) => { a.rotation.x = -2.7 + Math.sin(this.time * 5 * calm + i) * 0.25; });
    if (this.wrist.step(dt) > 0.001 || this.wrist.target) { this.arms[0].rotation.x += (-1.25 - this.arms[0].rotation.x) * this.wrist.value; this.arms[0].rotation.z = 0.25 * this.wrist.value; }
    this.head.rotation.z = this.tilt.step(dt) - swing * 0.05 * p * calm + Math.sin(this.time * 0.7) * 0.03;
    this.head.rotation.x = this.talking > 0 ? Math.sin(this.time * 8) * 0.06 : 0;
    this.talking = Math.max(0, this.talking - dt);

    if (this.lantern) {
      this.swing.target = -0.15 * p;
      this.swing.velocity += swing * p * dt * 9;
      this.lantern.rotation.x = 0.55 + this.swing.step(dt);
    }
    this.blinkIn -= dt;
    if (this.blinkIn < 0) this.blinkIn = 1.8 + Math.random() * 3;
    this.eyes.scale.y = this.blinkIn < 0.1 ? 0.12 : 1;
  }
}

export const LOOKS = {
  player: { robe: '#2f7f8a', trim: '#e7b24a', skin: '#f0c39c', hair: '#5b3524', cap: '#d9643f', scarf: '#f4dfb8', lantern: true },
  host: { robe: '#7d3f5e', trim: '#e7b24a', skin: '#c98d62', hair: '#e8e2da', apron: '#f4dfb8', glasses: true, bun: '#d9643f' },
  croupier: { robe: '#7a2f36', trim: '#e7b24a', skin: '#e3b088', hair: '#c9793f', scarf: '#1d4f5e', bun: '#e7b24a' },
  keeper: { robe: '#c98a3c', trim: '#fff3dd', skin: '#f0c39c', hair: '#3a2a4a', cap: '#5a7f3c', hat: 'hat-straw', apron: '#5a7f3c', scarf: '#e88a8a' },
  // The four at the poker table
  careful: { robe: '#7a6aa0', trim: '#f4dfb8', skin: '#f3cba8', hair: '#d9d3cc', bun: '#7a6aa0', glasses: true, apron: '#efe3f2' },
  bold: { robe: '#c4553c', trim: '#ffd767', skin: '#c98d62', hair: '#2a1a16', cap: '#2b2f3a', scarf: '#ffd767' },
  curious: { robe: '#5f8f4a', trim: '#fff3dd', skin: '#f0c39c', hair: '#c9793f', scarf: '#e88a8a' },
  sharp: { robe: '#2b3a5c', trim: '#9fc3d6', skin: '#6f4630', hair: '#1f1a1d', bun: '#9fc3d6', scarf: '#9fc3d6' },
  banker: { robe: '#3f6b4f', trim: '#f4dfb8', skin: '#6f4630', hair: '#d9d3cc', scarf: '#e7b24a', glasses: true },
  dealer: { robe: '#2b3a5c', trim: '#f4dfb8', skin: '#8f5d3f', hair: '#241a1c', scarf: '#c4553c' },
};
