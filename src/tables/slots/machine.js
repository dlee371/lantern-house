import * as THREE from 'three';
import { LINES, REEL } from '../../engine/slots.js';
import { Spring } from '../../juice/springs.js';
import { tuning } from '../../juice/tuning.js';
import { Builder } from '../../world/builder.js';
import { FLOOR } from '../../world/layout.js';
import { drawSymbol } from './symbols.js';

const STOPS = REEL.length;
const CELL = 160; // pixels per picture
const R = 1.35; // reel radius
const TURN = 0.95 / R; // how far the reel turns from one picture to the next
const SPAN = 1.12; // how much of the reel is modelled, either side of the front
const FAST = 21; // stops per second at full speed
const CENTER_Y = 1.78;
export const REEL_X = [-1.3, 0, 1.3];
export const SLOT = [0, 0.3, 0.86]; // where your chips go in
const LEVER = { x: 3.08, y: 1.35, z: 0.3, long: 1.85, down: 1.75 };
const WOOD = '#7a4326'; const DARK = '#4b2817'; const GOLD = '#dca23f'; const RED = '#a8353a';

function texture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// The strip of pictures, and the same strip smeared for when it is a blur.
function reelStrip(blurred) {
  return texture(CELL * 1.2, CELL * STOPS, (g, w, h) => {
    g.fillStyle = '#fff6e2'; g.fillRect(0, 0, w, h);
    const copies = blurred ? 36 : 1;
    g.globalAlpha = blurred ? 0.055 : 1;
    for (let c = 0; c < copies; c++) REEL.forEach((name, i) => {
      const y = (i + 0.5 + (blurred ? (c / (copies - 1) - 0.5) * 1.1 : 0)) * CELL;
      for (const wrap of blurred ? [-h, 0, h] : [0]) if (y + wrap > -CELL && y + wrap < h + CELL) drawSymbol(g, name, w / 2, y + wrap, CELL * 0.82);
    });
    g.globalAlpha = 1;
    if (!blurred) { g.fillStyle = 'rgba(120,80,40,.22)'; for (let i = 0; i < STOPS; i++) g.fillRect(0, i * CELL - 1, w, 2); }
  });
}

// What each line pays, painted on the front of the machine
function payBoard() {
  return texture(1280, 400, (g, w, h) => {
    g.fillStyle = '#5b1425'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e2ab3d'; g.lineWidth = 10; g.strokeRect(12, 12, w - 24, h - 24);
    g.textBaseline = 'middle';
    LINES.forEach((line, i) => {
      const row = i < 3 ? 0 : 1; const across = row ? 4 : 3; const cell = (w - 60) / across;
      const x = 30 + cell * (row ? i - 3 : i); const y = row ? 292 : 112; const size = row ? 52 : 66;
      const text = `×${line.pays}`;
      g.font = `800 ${row ? 54 : 60}px "Avenir Next", system-ui, sans-serif`;
      const wide = size * line.count + 14 + g.measureText(text).width;
      const left = x + (cell - wide) / 2;
      for (let k = 0; k < line.count; k++) {
        g.fillStyle = '#fff3dd'; g.beginPath(); g.roundRect(left + k * size + 3, y - size / 2, size - 6, size, 12); g.fill();
        drawSymbol(g, line.symbol, left + (k + 0.5) * size, y, size * 0.74);
      }
      g.fillStyle = '#ffd98a'; g.textAlign = 'left'; g.fillText(text, left + size * line.count + 14, y + 4);
    });
  });
}

class Reel {
  constructor(x, sharp, blurred) {
    // A slice of a drum. u runs across, v runs round it.
    const rows = 28; const pos = []; const uv = []; const col = []; const index = [];
    for (let i = 0; i <= rows; i++) {
      const a = -SPAN + (i / rows) * SPAN * 2; const shade = Math.max(0.12, Math.cos(a * 1.18)) ** 0.8;
      for (const s of [0, 1]) { pos.push((s - 0.5) * 1.2, R * Math.sin(a), R * Math.cos(a)); uv.push(s, a / TURN / STOPS); col.push(shade, shade, shade); }
      if (i) { const k = i * 2; index.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    this.maps = [sharp, blurred].map((t) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; return c; });
    this.material = new THREE.MeshBasicMaterial({ map: this.maps[0], vertexColors: true });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.position.set(x, CENTER_Y, 0.5 - R);
    this.at = new Spring(0, { frequency: 2.6, damping: 0.42 }); // which stop is in the middle
    this.speed = 0; this.state = 'still'; // 'spinning', then 'landing'
    this.glow = new Spring(0, { frequency: 3, damping: 0.6 });
    this.onLand = () => {}; this.onPass = () => {};
  }

  spin() { this.state = 'spinning'; this.speed = 7; } // kicks back a little first

  // Jump to just before the chosen stop, while everything is a blur, and drop in.
  stop(target) {
    const at = this.at;
    at.value = target + 2.2; at.target = target; at.velocity = -FAST;
    this.state = 'landing'; this.hit = false;
  }

  step(dt) {
    const { at } = this;
    const before = Math.floor(at.value);
    if (this.state === 'spinning') { this.speed = Math.max(-FAST, this.speed - dt * 130); at.value += this.speed * dt; at.velocity = this.speed; }
    if (this.state === 'landing') {
      at.step(dt);
      if (!this.hit && at.value <= at.target + 0.02) { this.hit = true; at.velocity *= 0.42; this.onLand(); }
      if (this.hit && Math.abs(at.value - at.target) < 0.002 && Math.abs(at.velocity) < 0.02) { at.snap(((at.target % STOPS) + STOPS) % STOPS); this.state = 'still'; }
    }
    if (Math.floor(at.value) !== before && this.state !== 'still') this.onPass();
    const map = this.maps[Math.abs(at.velocity) > 13 && this.state === 'spinning' ? 1 : 0];
    this.material.map = map;
    map.offset.y = 1 - (at.value + 0.5) / STOPS;
    this.material.color.setScalar(0.86 + this.glow.step(dt) * 0.16);
  }
}

// The cabinet, its three reels, the lever and the lights.
export class Machine {
  constructor() {
    this.group = new THREE.Group();
    this.wood = new THREE.MeshLambertMaterial({ vertexColors: true });
    const b = new Builder();
    // Stand, shelf and cabinet
    b.box(DARK, 5.2, 1.9, 2.6, 0, FLOOR + 1, 0.4, { round: 0.2 });
    b.box(WOOD, 6, 0.34, 4, 0, -0.17, 0.45, { round: 0.14 });
    b.box(GOLD, 5.5, 0.03, 1.5, 0, 0.002, 1.55, { round: 0 }); b.box('#17604f', 5.4, 0.03, 1.4, 0, 0.006, 1.55, { round: 0 });
    b.box(DARK, 4.9, 4.4, 0.4, 0, 2.2, -1.1);
    for (const s of [-1, 1]) {
      b.box(WOOD, 0.62, 3.1, 2, s * 2.3, 1.55, -0.15, { round: 0.16 });
      b.box(GOLD, 0.1, 2.5, 0.12, s * 0.65, CENTER_Y, 0.62, { round: 0.04 });
      b.add(new THREE.ConeGeometry(0.17, 0.34, 4), RED, s * 2.05, CENTER_Y, 0.78, { rz: s * Math.PI / 2 }); // points at the middle row
    }
    b.box(WOOD, 4.4, 0.56, 1.9, 0, 0.28, -0.15, { round: 0.1 });
    b.box(GOLD, 1.3, 0.3, 0.12, 0, 0.3, 0.82, { round: 0.06 }); b.box('#1b0f0a', 0.95, 0.09, 0.06, 0, 0.3, 0.88, { round: 0.02 });
    for (const y of [0.62, 2.94]) b.box(GOLD, 4.1, 0.1, 0.16, 0, y, 0.72, { round: 0.04 });
    b.box(WOOD, 5.3, 1.75, 1.9, 0, 3.85, -0.15, { round: 0.24 });
    b.box(DARK, 3.6, 0.35, 1.6, 0, 4.85, -0.15, { round: 0.14 });
    b.tube(GOLD, 0.34, 0.42, 0.2, 0, 5.1, -0.15); b.tube(GOLD, 0.3, 0.3, 0.14, 0, 6.42, -0.15);
    b.tube(GOLD, 0.34, 0.34, 0.75, LEVER.x - 0.15, LEVER.y, LEVER.z, { rz: Math.PI / 2 });
    for (const y of [-0.36, -0.12, 0.12, 0.36]) b.add(new THREE.TorusGeometry(0.6 * Math.sqrt(1 - (y / 0.63) ** 2) + 0.005, 0.018, 6, 28), '#8a4a1c', 0, 5.77 + y, -0.15, { rx: Math.PI / 2 });
    const cabinet = b.build(this.wood);
    this.group.add(cabinet);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.53), new THREE.MeshBasicMaterial({ map: payBoard(), color: '#d8d8d8' }));
    board.position.set(0, 3.85, 0.83);
    this.group.add(board);

    const sharp = reelStrip(false); const blurred = reelStrip(true);
    this.reels = REEL_X.map((x) => new Reel(x, sharp, blurred));
    this.reels.forEach((r, i) => { r.at.snap([11, 7, 15][i]); this.group.add(r.mesh); });

    // The lever swings on a spring, or follows your hand
    this.lever = new THREE.Group(); this.lever.position.set(LEVER.x, LEVER.y, LEVER.z);
    const arm = new Builder().tube('#d8d2c8', 0.095, 0.12, LEVER.long, 0, LEVER.long / 2, 0).ball(RED, 0.3, 0, LEVER.long, 0).ball('#e8807c', 0.08, -0.1, LEVER.long + 0.16, 0.18);
    this.lever.add(arm.build(this.wood));
    this.group.add(this.lever);
    this.pull = new Spring(0, { frequency: 2.4, damping: 0.4 }); // 0 = up, 1 = down
    this.held = null; // set while a hand is on it

    // A lantern on top and little bulbs round the board
    this.lampLight = new Spring(0.8, { frequency: 1.6, damping: 0.7 });
    this.lampMaterial = new THREE.MeshBasicMaterial();
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.6, 18, 12).scale(1, 1.05, 1), this.lampMaterial);
    this.lamp.position.set(0, 5.77, -0.15);
    this.group.add(this.lamp);
    const spots = [];
    for (let i = 0; i < 11; i++) for (const y of [3.02, 4.68]) spots.push([(i / 10 - 0.5) * 5, y]);
    for (const x of [-2.58, 2.58]) for (const y of [3.45, 3.85, 4.25]) spots.push([x, y]);
    spots.sort((p, q) => Math.atan2(p[1] - 3.85, p[0]) - Math.atan2(q[1] - 3.85, q[0]));
    this.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial(), spots.length);
    const m = new THREE.Matrix4(); this.tint = new THREE.Color();
    spots.forEach(([x, y], i) => { this.bulbs.setMatrixAt(i, m.makeTranslation(x, y, 0.86)); this.bulbs.setColorAt(i, this.tint.set('#ffb347')); });
    this.bulbs.frustumCulled = false;
    this.group.add(this.bulbs);
    this.party = 0; // seconds of celebrating left
  }

  // Where the red ball is, for grabbing it with the pointer.
  ball(out, pull = this.pull.value) {
    const a = -0.12 + pull * LEVER.down;
    return out.set(LEVER.x, LEVER.y + LEVER.long * Math.cos(a), LEVER.z + LEVER.long * Math.sin(a));
  }

  step(dt, time) {
    for (const r of this.reels) r.step(dt);
    if (this.held !== null) { this.pull.velocity = 0; this.pull.value += (this.held - this.pull.value) * Math.min(1, dt * 30); } else this.pull.step(dt);
    this.lever.rotation.x = -0.12 + this.pull.value * LEVER.down;
    this.party = Math.max(0, this.party - dt);
    this.lampLight.target = this.party ? 1.6 : 0.8;
    const k = Math.max(0.1, this.lampLight.step(dt));
    this.lampMaterial.color.setRGB(1.5 * k, 0.86 * k, 0.34 * k);
    const calm = tuning.reducedMotion;
    for (let i = 0; i < this.bulbs.count; i++) {
      const on = calm ? 0.8 : this.party ? (Math.floor(time * 7) + i) % 2 : Math.max(0, Math.cos(time * 1.6 - (i / this.bulbs.count) * Math.PI * 6));
      this.bulbs.setColorAt(i, this.tint.setRGB(0.35 + 1.4 * on, 0.18 + 0.85 * on, 0.07 + 0.35 * on));
    }
    this.bulbs.instanceColor.needsUpdate = true;
  }
}
