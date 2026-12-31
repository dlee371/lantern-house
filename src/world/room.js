import * as THREE from 'three';
import { bendPoint } from '../juice/bend.js';
import { createFlames } from '../juice/payout.js';
import { tuning } from '../juice/tuning.js';
import { drawSuit } from '../juice/cardFace.js';
import { Builder } from './builder.js';
import * as L from './layout.js';

const WOOD = '#8a5230'; const WOOD_DARK = '#5f3520'; const WOOD_LIGHT = '#b27443';
const PLASTER = '#e0b98a'; const RED = '#a8353a'; const LEAF = '#4f8a4a'; const LEAF_DARK = '#38683d';
const CREAM = '#f4dfb8'; const GOLD = '#dca23f'; const SKY = '#33437f';
const F = L.FLOOR;

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Planks and rugs in one picture, covering the whole floor.
function floorTexture() {
  const W = L.ROOM.right - L.ROOM.left; const D = L.ROOM.front - L.ROOM.back;
  const S = 40;
  return canvasTexture(W * S, D * S, (g) => {
    const at = (x, z) => [(x - L.ROOM.left) * S, (z - L.ROOM.back) * S];
    for (let row = 0; row < D / 1.5; row++) {
      let x = -((row * 37) % 7) * S;
      while (x < W * S) {
        const len = (5 + ((row * 13 + x) % 4)) * S;
        g.fillStyle = ['#a5683c', '#9c6138', '#b07243', '#a86b41'][Math.floor(Math.random() * 4)];
        g.fillRect(x, row * 1.5 * S, len - 3, 1.5 * S - 3);
        g.strokeStyle = 'rgba(80,40,20,.16)'; g.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const y = (row * 1.5 + 0.3 + i * 0.42) * S;
          g.beginPath(); g.moveTo(x + 12, y); g.quadraticCurveTo(x + len / 2, y + 7, x + len - 14, y); g.stroke();
        }
        x += len;
      }
    }
    const rug = (x, z, rx, rz, colors) => {
      const [cx, cy] = at(x, z);
      colors.forEach((c, i) => {
        const k = 1 - i * 0.12;
        g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, rx * S * k, rz * S * k, 0, 0, 7); g.fill();
      });
      g.fillStyle = CREAM; // small diamonds round the edge
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        g.save(); g.translate(cx + Math.cos(a) * rx * S * 0.94, cy + Math.sin(a) * rz * S * 0.94); g.rotate(a + Math.PI / 4);
        g.fillRect(-5, -5, 10, 10); g.restore();
      }
    };
    rug(0, 0.6, 10, 7.6, [RED, '#c4553f', RED, '#8c2833']);
    rug(L.TABLES.roulette.x, L.TABLES.roulette.z + 1.4, 7.2, 6.6, ['#3d6a78', '#55889a', '#3d6a78', '#2f5663']);
    rug(L.TABLES.baccarat.x, L.TABLES.baccarat.z + 1.4, 6.6, 6.6, ['#6b3a5e', '#8f5a7d', '#6b3a5e', '#522b49']);
    rug(L.TABLES.poker.x, L.TABLES.poker.z - 0.2, 9, 6.2, ['#2f5a48', '#4b7d63', '#2f5a48', '#23463a']);
    rug(L.TABLES.slots.x, L.TABLES.slots.z + 3.2, 4, 2.6, ['#a9620f', '#c98a3c', '#a9620f']);
    rug(0, 14, 3.4, 2.1, ['#6d7f3f', '#8c9c52', '#6d7f3f']);
  });
}

function drawWheel(g, x, y, r) {
  for (let i = 0; i < 12; i++) {
    g.fillStyle = i % 2 ? '#2b2f3a' : RED;
    g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, (i * Math.PI) / 6, ((i + 1) * Math.PI) / 6); g.fill();
  }
  g.fillStyle = GOLD; g.beginPath(); g.arc(x, y, r * 0.42, 0, 7); g.fill();
  g.fillStyle = CREAM; g.beginPath(); g.arc(x + r * 0.6, y - r * 0.38, r * 0.14, 0, 7); g.fill();
}

function signTexture(kind, opensAt = 0) {
  return canvasTexture(256, 300, (g, w, h) => {
    g.fillStyle = CREAM; g.fillRect(0, 0, w, h);
    g.strokeStyle = GOLD; g.lineWidth = 10; g.strokeRect(12, 12, w - 24, h - 24);
    if (kind === 'blackjack') drawSuit(g, 'spades', w / 2, 112, 130);
    else if (kind === 'baccarat') { g.fillStyle = '#6b3a5e'; g.font = '700 150px "Times New Roman", Times, serif'; g.textAlign = 'center'; g.fillText('9', w / 2, 162); }
    else if (kind === 'poker') { drawSuit(g, 'hearts', w / 2 - 38, 112, 92); drawSuit(g, 'spades', w / 2 + 38, 112, 92); }
    else drawWheel(g, w / 2, 112, 70);
    g.fillStyle = '#3a2010'; g.textAlign = 'center'; g.font = '700 46px "Times New Roman", Times, serif';
    g.fillText(kind[0].toUpperCase() + kind.slice(1), w / 2, opensAt ? 228 : 244, w - 50);
    if (opensAt) { g.fillStyle = '#a03a2c'; g.font = '700 27px "Times New Roman", Times, serif'; g.fillText(`Opens at ${opensAt.toLocaleString('en-US')}`, w / 2, 268, w - 40); }
  });
}

function plant(b, x, z, big = 1) {
  b.spin('#c0673f', [[0, 0], [0.75, 0], [0.95, 1.25], [1.05, 1.3], [1.05, 1.5], [0.85, 1.5], [0.8, 1.3]], x, F, z, { sx: big, sy: big, sz: big });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4; const r = 0.35 + (i % 3) * 0.32; const y = 2.5 + (i % 4) * 0.42;
    b.ball(i % 2 ? LEAF : LEAF_DARK, 0.62, x + Math.cos(a) * r * big, F + y * big, z + Math.sin(a) * r * big,
      { sx: 0.62 * big, sy: 1.35 * big, sz: 0.62 * big, rz: -Math.cos(a) * 0.55, rx: Math.sin(a) * 0.55 });
  }
}

// The whole village room. `setPresence(k)` brings it in (1) or lets it fall
// away into the dark (0).
export class Room {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.solid = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.floorMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, map: floorTexture() });
    this.glow = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.pieces = [];

    const warm = new THREE.Color(1, 0.74, 0.46); const fire = new THREE.Color(1, 0.42, 0.14);
    this.lights = [
      ...[...L.LANTERNS, ...L.PORCH_LANTERNS].map(([x, y, z]) => ({ x, y, z, power: 0.62, reach: 5.5, color: warm })),
      { x: L.FIREPLACE.x, y: F + 1.6, z: L.FIREPLACE.z + 2.6, power: 1.5, reach: 6, color: fire },
    ];
    this.build();
  }

  // Each piece falls on its own, a little after the one before.
  piece(object, delay) {
    this.group.add(object);
    this.pieces.push({ object, delay, lean: ((this.pieces.length * 37) % 10) / 10 - 0.5 });
  }

  build() {
    const { left, right, back, front, wallHeight: H } = L.ROOM;
    const W = right - left; const D = front - back; const midZ = (front + back) / 2;
    const make = (delay, fill) => { const b = new Builder(); fill(b); this.piece(b.build(this.solid, this.lights), delay); };

    // Floor
    const plane = new THREE.PlaneGeometry(W, D, 44, 30);
    const fb = new Builder(); fb.add(plane, '#ffffff', 0, F, midZ, { rx: -Math.PI / 2 });
    const floor = fb.build(this.floorMaterial, this.lights);
    floor.geometry.setAttribute('uv', plane.toNonIndexed().attributes.uv);
    floor.castShadow = false;
    this.piece(floor, 0.22);

    // Back wall: wooden boards below, plaster above, windows onto the dusk
    make(0.05, (b) => {
      b.panel(PLASTER, W, H, 0, F + H / 2, back);
      b.panel(WOOD, W, 3.2, 0, F + 1.6, back + 0.06);
      for (let x = left + 1; x < right; x += 2) b.box(WOOD_DARK, 0.09, 3.1, 0.08, x, F + 1.6, back + 0.1, { round: 0 });
      b.box(WOOD_LIGHT, W, 0.28, 0.4, 0, F + 3.3, back + 0.2);
      b.box(WOOD_DARK, W + 1, 0.8, 0.9, 0, F + H, back + 0.2);
      for (const x of [left + 0.4, -8.6, 0.4, 11.4, right - 0.4]) b.box(WOOD_DARK, 0.8, H, 0.7, x, F + H / 2, back + 0.2);
      for (const x of [-3.9, 15.8]) {
        b.box(WOOD_LIGHT, 5, 4.2, 0.35, x, F + 6.2, back + 0.15, { round: 0.2 });
        b.box(SKY, 4.3, 3.5, 0.2, x, F + 6.2, back + 0.3, { round: 0 });
        b.box(WOOD_LIGHT, 0.2, 3.5, 0.16, x, F + 6.2, back + 0.42, { round: 0 });
        b.box(WOOD_LIGHT, 4.3, 0.2, 0.16, x, F + 6.2, back + 0.42, { round: 0 });
        b.box(WOOD_LIGHT, 5.5, 0.25, 0.9, x, F + 4.1, back + 0.5);
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.pill(RED, 0.3, 3.7, x + s * (2.3 + i * 0.42), F + 6.3, back + 0.6);
        b.tube(WOOD_DARK, 0.1, 0.1, 7.4, x, F + 8.6, back + 0.7, { rz: Math.PI / 2 });
      }
    });
    // Side walls
    for (const s of [-1, 1]) {
      make(0.1 + (s > 0 ? 0.04 : 0), (b) => {
        const x = s * right;
        b.panel(PLASTER, D, H, x, F + H / 2, midZ, { ry: -s * Math.PI / 2 });
        b.panel(WOOD, D, 3.2, x - s * 0.06, F + 1.6, midZ, { ry: -s * Math.PI / 2 });
        b.box(WOOD_LIGHT, 0.4, 0.28, D, x - s * 0.2, F + 3.3, midZ);
        b.box(WOOD_DARK, 0.9, 0.8, D, x - s * 0.2, F + H, midZ);
        for (const z of [-4, 5.5, 14.8]) b.box(WOOD_DARK, 0.6, H, 0.7, x - s * 0.2, F + H / 2, z);
        // Framed suits, simple as paper cut-outs
        for (const z of [0.6, 10]) {
          b.box(GOLD, 0.2, 2.9, 2.3, x - s * 0.15, F + 6.2, z);
          b.box(CREAM, 0.2, 2.5, 1.9, x - s * 0.2, F + 6.2, z);
          b.box(s > 0 ? RED : '#2b2f3a', 0.12, 1, 1, x - s * 0.32, F + 6.2, z, { rx: Math.PI / 4, round: 0.05 });
        }
      });
    }
    // Low front wall and gateposts, so nothing blocks the camera inside
    make(0, (b) => {
      const w = right - L.DOOR.half;
      for (const s of [-1, 1]) {
        b.box(WOOD, w, 1.5, 0.6, s * (L.DOOR.half + w / 2), F + 0.75, front);
        b.box(WOOD_LIGHT, w + 0.2, 0.25, 0.95, s * (L.DOOR.half + w / 2), F + 1.6, front);
        b.box(WOOD_DARK, 0.85, 3.6, 0.85, s * (L.DOOR.half + 0.4), F + 1.8, front);
        b.box(RED, 1.25, 0.3, 1.25, s * (L.DOOR.half + 0.4), F + 3.65, front);
      }
    });
    // Outside: grass, path, hedges, flowers
    make(0, (b) => {
      b.add(new THREE.PlaneGeometry(110, 46, 40, 18), '#4d7c46', 0, F - 0.06, front + 22, { rx: -Math.PI / 2 });
      for (let i = 0; i < 7; i++) {
        b.tube(i % 2 ? '#b9a88c' : '#a8977c', 1.35, 1.4, 0.14, Math.sin(i * 2.1) * 0.35 + (i % 2 ? 0.75 : -0.75), F - 0.04, front + 1.6 + i * 1.75, { sx: 1.15, sz: 0.8, ry: i });
      }
      for (const s of [-1, 1]) {
        b.box('#a8977c', 8.4, 0.14, 5.4, s * 11.3, F - 0.02, 23.6, { round: 0.06 }); // a gravel bay, in case of a car
        for (let i = 0; i < 16; i++) {
          if (i === 15 || (i >= 5 && i % 5 < 3)) continue;
          const x = s * (8.6 + (i % 5) * 2.9); const z = 19.4 + Math.floor(i / 5) * 2.9;
          b.ball(i % 3 ? LEAF : LEAF_DARK, 1.75, x + Math.sin(i) * 0.4, F + 1, z, { sy: 0.9 });
          if (i % 2) b.ball(['#f4c05a', '#e88a8a', CREAM][i % 3], 0.24, x + Math.sin(i * 5), F + 2.4, z + Math.cos(i * 3) * 0.7);
        }
        b.tube(WOOD_DARK, 0.16, 0.2, 3.2, s * 6.4, F + 1.6, 23.6);
      }
    });
    // Counter with shelves and a kettle
    make(0.14, (b) => {
      const { x, z } = L.COUNTER;
      b.box(WOOD, 9, 2.6, 2, x, F + 1.3, z);
      b.box(WOOD_LIGHT, 9.6, 0.3, 2.6, x, F + 2.7, z);
      for (let i = -3; i <= 3; i++) b.box(WOOD_DARK, 0.12, 2.1, 0.1, x + i * 1.25, F + 1.25, z + 1.02, { round: 0 });
      for (const y of [4.6, 6.4]) {
        b.box(WOOD_DARK, 9, 0.22, 1.2, x + 0.6, F + y, back + 0.8);
        for (let i = 0; i < 9; i++) {
          const c = ['#c4553c', '#3c7fb8', GOLD, LEAF, CREAM][(i + y * 5 | 0) % 5];
          if (i % 3 === 0) b.ball(c, 0.42, x - 3.3 + i * 0.95, F + y + 0.5, back + 0.8);
          else b.tube(c, 0.3, 0.36, 0.85 + (i % 2) * 0.3, x - 3.3 + i * 0.95, F + y + 0.6, back + 0.8);
        }
      }
      b.ball('#3d6a78', 0.62, x - 2.4, F + 3.4, z); b.tube('#3d6a78', 0.1, 0.16, 0.8, x - 1.7, F + 3.55, z, { rz: -0.9 });
      b.ring('#2b4b55', 0.45, 0.07, x - 2.4, F + 3.95, z, { rx: 0 });
      for (const i of [0, 1, 2]) b.tube(CREAM, 0.27, 0.2, 0.42, x + 0.4 + i * 0.85, F + 3.05, z + 0.2);
    });
    // Fireplace
    make(0.12, (b) => {
      const { x, z } = L.FIREPLACE;
      const stone = ['#9a8b80', '#8a7c73', '#a89a8d'];
      for (let row = 0; row < 5; row++) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
        b.box(stone[(row + i + (s > 0 ? 1 : 0)) % 3], 1.15, 0.86, 2.4, x + s * (2.1 + i * 1.15 + (row % 2) * 0.05), F + 0.45 + row * 0.88, z, { round: 0.18 });
      }
      b.box('#2a1a1a', 3.3, 4.2, 0.4, x, F + 2.1, z - 0.7, { round: 0 });
      b.box(stone[1], 7, 1.1, 2.4, x, F + 4.8, z, { round: 0.2 });
      b.box(WOOD_LIGHT, 7.8, 0.4, 3, x, F + 5.5, z);
      for (let i = 0; i < 5; i++) b.box(stone[i % 3], 4.6 - i * 0.35, 1, 1.7, x, F + 6.2 + i, z - 0.2, { round: 0.18 });
      for (const [dx, r] of [[-0.6, 0.3], [0.6, -0.3], [0, 0.05]]) b.pill(WOOD_DARK, 0.28, 1.7, x + dx * 0.4, F + 0.4 + Math.abs(dx) * 0.2, z + 0.4, { rz: Math.PI / 2 + r });
      b.tube(CREAM, 0.16, 0.16, 0.8, x - 2.6, F + 6.1, z + 0.6); b.tube(CREAM, 0.16, 0.16, 0.55, x - 2, F + 5.95, z + 0.6);
      b.ball(GOLD, 0.42, x + 2.4, F + 6.1, z + 0.6);
    });
    L.PLANTS.forEach((p, i) => make(0.08 + i * 0.03, (b) => plant(b, p.x, p.z, 0.95 + (i % 3) * 0.12)));

    // Table legs and stools: the last to go
    for (const t of Object.values(L.TABLES)) make(0.3, (b) => {
      if (!t.machine) b.box(WOOD_DARK, 9.4, 0.5, 4.6, t.x, -0.42, t.z);
      if (!t.machine) for (const s of [-1, 1]) b.spin(WOOD, [[1.5, 0], [1.4, 0.25], [0.6, 0.5], [0.5, 1.3], [0.9, 1.9]], t.x + s * 3.4, F, t.z);
      const { x, z } = L.stoolOf(t);
      b.spin(WOOD, [[0.8, 0], [0.7, 0.15], [0.22, 0.3], [0.22, 1.2], [0.7, 1.3]], x, F, z);
      b.tube(RED, 0.85, 0.85, 0.34, x, F + 1.45, z);
      b.ring(GOLD, 0.84, 0.05, x, F + 1.32, z);
    });
    this.signFaces = L.SIGNS.map((sign) => this.buildSign(sign));
    this.signs = Object.fromEntries(L.SIGNS.map((sign, i) => [sign.table, this.signFaces[i]]));
    this.buildLanterns();

    this.fire = createFlames();
    this.fire.material.uniforms.wide.value = 2.6;
    this.fire.scale.set(3, 3.2, 1);
    this.fire.position.set(L.FIREPLACE.x, F + 0.85, L.FIREPLACE.z + 0.9);
    this.piece(this.fire, 0.12);
  }

  buildSign({ x, z, turn, table }) {
    const group = new THREE.Group();
    const b = new Builder();
    b.box(WOOD_DARK, 2.3, 2.7, 0.16, 0, 1.6, 0, { round: 0.06 });
    b.box(WOOD_DARK, 0.16, 2.8, 0.16, 0, 1.3, -0.55, { rx: 0.35, round: 0.04 });
    group.add(b.build(this.solid));
    const paint = new THREE.MeshLambertMaterial({ map: signTexture(table) });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 2.4), paint);
    face.position.set(0, 1.62, 0.09);
    group.add(face);
    const holder = new THREE.Group();
    group.position.set(x, F, z); group.rotation.set(-0.16, turn, 0);
    holder.add(group);
    this.piece(holder, 0.18);
    return paint;
  }

  // A sign with the total that opens its table, or without once it is open.
  paintSign(table, opensAt) {
    const paint = this.signs[table];
    paint.map.dispose();
    paint.map = signTexture(table, opensAt);
  }

  // A cloth for a table that isn't open yet. Built around the table's middle.
  buildCloth({ x, z, bump }, color, dark) {
    const b = new Builder(); const W = 12.9; const D = 7.9; const r = 2.6;
    b.box(color, W, 0.5, D, 0, 0.3, 0, { round: 0.24 });
    for (let i = 0; i < 44; i++) { // folds hanging round a rounded rectangle
      const a = (i / 44) * Math.PI * 2;
      const px = Math.sign(Math.cos(a)) * Math.min(W / 2, Math.abs(Math.cos(a)) * 9.2); const pz = Math.sign(Math.sin(a)) * Math.min(D / 2, Math.abs(Math.sin(a)) * 6.2);
      b.pill(i % 2 ? color : dark, 0.52, 1.05 + (i % 3) * 0.12, px * 0.985, -0.5, pz * 0.985, { rx: Math.sin(a) * 0.08, rz: -Math.cos(a) * 0.08 });
    }
    if (bump) b.spin(color, [[2.75, 0.45], [2.5, 0.62], [2.3, 0.95], [1.9, 1.08], [0.6, 1.2], [0, 1.2]], bump.x, 0, bump.z); // something round is hiding under here
    b.tube(CREAM, 0.42, 0.5, 0.5, 0, 0.8, 0); b.ball('#ffcf7a', 0.2, 0, 1.12, 0, { sy: 1.5 }); // a tea light waiting on top
    return b.build(this.solid, this.lights.map((l) => ({ ...l, x: l.x - x, z: l.z - z })));
  }

  // Paper lanterns: glowing bodies share one draw, caps and cords another.
  buildLanterns() {
    const all = [...L.LANTERNS, ...L.PORCH_LANTERNS];
    this.lanternSpots = all;
    const body = new THREE.SphereGeometry(0.72, 18, 12).scale(1, 1.18, 1);
    const frame = () => new Builder()
      .tube(WOOD_DARK, 0.36, 0.36, 0.18, 0, 0.84, 0).tube(WOOD_DARK, 0.36, 0.36, 0.18, 0, -0.84, 0)
      .ring(GOLD, 0.7, 0.025, 0, 0.3, 0).ring(GOLD, 0.7, 0.025, 0, -0.3, 0);
    const trimMesh = frame().tube(WOOD_DARK, 0.03, 0.03, 4, 0, 2.8, 0).tube(RED, 0.07, 0.03, 0.7, 0, -1.25, 0).build(this.solid);
    const standing = frame().build(this.solid);
    this.standingTrim = new THREE.InstancedMesh(standing.geometry, this.solid, L.PORCH_LANTERNS.length);
    this.lanternBodies = new THREE.InstancedMesh(body, this.glow, all.length);
    this.lanternTrim = new THREE.InstancedMesh(trimMesh.geometry, this.solid, L.LANTERNS.length);
    for (const m of [this.lanternBodies, this.lanternTrim, this.standingTrim]) m.frustumCulled = false;
    const holder = new THREE.Group();
    holder.add(this.lanternBodies, this.lanternTrim, this.standingTrim);
    this.piece(holder, 0.02);
  }

  setPresence(k) {
    this.presence = k;
    this.group.visible = k > 0.001;
    const away = 1 - k;
    for (const { object, delay, lean } of this.pieces) {
      const t = Math.max(0, away - delay) / (1 - delay);
      object.position.y = -46 * t * t * t;
      object.rotation.z = lean * 0.25 * t * t;
    }
    // Lanterns go out first, then the room follows them into the dark
    const lit = Math.max(0, 1 - away * 2.6);
    this.glow.color.setRGB(1.5 * lit + 0.05, 0.86 * lit + 0.03, 0.36 * lit + 0.03);
    const shade = 0.1 + 0.9 * Math.max(0, 1 - away * 1.7);
    for (const m of [this.solid, this.floorMaterial, ...this.signFaces]) m.color.setRGB(shade, shade, shade);
    this.fire.material.uniforms.power.value = 0.95 * lit;
    this.fireY = this.fire.position.y;
  }

  step(dt, time) {
    if (!this.group.visible) return;
    this.fire.material.uniforms.time.value += dt * 0.8;
    // Flames don't bend with the ground by themselves, so sink them to match the hearth
    this.fire.position.y = bendPoint({ x: L.FIREPLACE.x, y: this.fireY, z: L.FIREPLACE.z }).y;
    const sway = tuning.reducedMotion ? 0 : 0.045;
    const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const one = new THREE.Vector3(1, 1, 1); const p = new THREE.Vector3();
    const axis = new THREE.Vector3(0, 0, 1);
    const hanging = L.LANTERNS.length;
    this.lanternSpots.forEach(([x, y, z], i) => {
      m.compose(p.set(x, y, z), q.setFromAxisAngle(axis, i < hanging ? Math.sin(time * 0.9 + i * 1.9) * sway : 0), one);
      this.lanternBodies.setMatrixAt(i, m);
      if (i < hanging) this.lanternTrim.setMatrixAt(i, m); else this.standingTrim.setMatrixAt(i - hanging, m);
    });
    this.lanternBodies.instanceMatrix.needsUpdate = this.lanternTrim.instanceMatrix.needsUpdate = this.standingTrim.instanceMatrix.needsUpdate = true;
  }
}
