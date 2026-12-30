import * as THREE from 'three';
import { FACE_H, FACE_W, drawCardFace } from './cardFace.js';
import { CARD_H, CARD_W, REST_TILT } from './cards.js';
import { curl, edgePoint, inward } from './curl.js';
import { Spring } from './springs.js';

const ENOUGH = 1.25; // pulled this far, the card turns over by itself
const CORNER = 0.068;

// A flat grid with rounded corners that can be bent.
function sheet() {
  const xs = Array.from({ length: 37 }, (_, i) => (i / 36 - 0.5) * CARD_W);
  const near = [0, 0.004, 0.012, 0.025, 0.042, CORNER];
  const middle = Array.from({ length: 45 }, (_, i) => -CARD_H / 2 + CORNER + ((i + 1) / 46) * (CARD_H - CORNER * 2));
  const ys = [...near.map((d) => -CARD_H / 2 + d), ...middle, ...near.toReversed().map((d) => CARD_H / 2 - d)];
  const flat = []; const index = []; const n = xs.length;
  for (const y of ys) {
    const over = Math.max(0, Math.abs(y) - (CARD_H / 2 - CORNER));
    const half = CARD_W / 2 - CORNER + Math.sqrt(CORNER ** 2 - over ** 2);
    for (const x of xs) flat.push([(x / (CARD_W / 2)) * half, y]);
  }
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i;
    index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
  }
  return { flat, index };
}

// A face-down card that can be peeled back to peek at its underside.
export class SqueezeCard {
  constructor(factory) {
    const { flat, index } = sheet();
    this.flat = flat;
    const position = new THREE.BufferAttribute(new Float32Array(flat.length * 3), 3);
    const normal = new THREE.BufferAttribute(new Float32Array(flat.length * 3), 3);
    const make = (material, uvOf) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', position); g.setAttribute('normal', normal);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(flat.flatMap(uvOf), 2));
      g.setIndex(index);
      const m = new THREE.Mesh(g, material);
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
      return m;
    };
    this.position = position; this.normal = normal;

    // One spare picture, repainted for each squeeze. It has the
    // number and suit in all four corners, so any corner you peel tells you the card.
    this.canvas = document.createElement('canvas');
    this.canvas.width = FACE_W; this.canvas.height = FACE_H;
    const paper = factory.material((g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, FACE_W, FACE_H); });
    paper.map = new THREE.CanvasTexture(this.canvas);
    paper.map.colorSpace = THREE.SRGBColorSpace; paper.map.anisotropy = 8;
    paper.side = THREE.BackSide;
    this.paper = paper;

    this.group = new THREE.Group();
    this.group.add(make(factory.back, ([x, y]) => [x / CARD_W + 0.5, y / CARD_H + 0.5]), make(paper, ([x, y]) => [0.5 - x / CARD_W, y / CARD_H + 0.5]));
    this.group.visible = false;
    this.group.rotation.x = -Math.PI / 2 + REST_TILT;
    this.plane = new THREE.Plane(); this.p = new THREE.Vector3();
    this.pull = [new Spring(0, { frequency: 3 }), new Spring(0, { frequency: 3 })];
    this.card = null; this.held = null;
  }

  get active() { return this.card !== null; }
  get amount() { return Math.hypot(this.pull[0].value, this.pull[1].value); }
  get ready() { return this.amount > ENOUGH; }

  // Take the place of a face-down card.
  start(card3d, card) {
    this.card = card3d;
    drawCardFace(this.canvas.getContext('2d'), card, { allCorners: true });
    this.paper.map.needsUpdate = true;
    card3d.object.visible = false;
    this.group.position.copy(card3d.object.position);
    this.group.visible = true;
    this.held = null; this.grab = [CARD_W / 2, -CARD_H / 2];
    for (const s of this.pull) s.snap(0);
    this.shape();
  }

  // Hand the place back, already part way through turning over.
  finish() {
    const c = this.card;
    c.object.visible = true;
    if (this.amount > 0.3) { c.flip.value = Math.PI * 0.6; c.lift.value = 0.45; c.lift.velocity = 1; }
    this.group.visible = false; this.card = null; this.held = null;
  }

  // Where a ray meets the card, measured on the card itself.
  local(ray) {
    this.group.updateWorldMatrix(true, false);
    this.plane.setFromNormalAndCoplanarPoint(this.p.set(0, 0, 1).transformDirection(this.group.matrixWorld), new THREE.Vector3().setFromMatrixPosition(this.group.matrixWorld));
    const hit = ray.intersectPlane(this.plane, this.p);
    if (!hit) return null;
    this.group.worldToLocal(hit);
    return [hit.x, hit.y];
  }

  touch(ray, room = 0.3) {
    const at = this.local(ray);
    return at && Math.abs(at[0]) < CARD_W / 2 + room && Math.abs(at[1]) < CARD_H / 2 + room ? at : null;
  }

  hold(at) {
    this.held = at;
    this.grab = edgePoint(at[0], at[1], CARD_W, CARD_H);
    for (const s of this.pull) { s.snap(s.value); s.frequency = 9; s.damping = 1; }
  }

  drag(ray) {
    const at = this.local(ray);
    if (!at) return;
    const pull = inward(this.grab, [at[0] - this.held[0], at[1] - this.held[1]], CARD_W, CARD_H);
    this.pull[0].target = pull[0]; this.pull[1].target = pull[1];
  }

  // Let go and it springs flat again.
  release() { this.held = null; for (const s of this.pull) { s.target = 0; s.frequency = 2.6; s.damping = 0.8; } }

  step(dt) {
    if (!this.active) return;
    for (const s of this.pull) s.step(dt);
    if (!this.held) { // no springing past flat, into the table
      const back = inward(this.grab, this.pull.map((s) => s.value), CARD_W, CARD_H);
      this.pull.forEach((s, i) => { if (back[i] !== s.value) s.snap(0); });
    }
    this.shape();
  }

  shape() {
    const pull = this.pull.map((s) => s.value); const far = Math.hypot(...pull) || 1;
    const nx = pull[0] / far; const ny = pull[1] / far;
    this.flat.forEach(([x, y], i) => {
      const c = curl(x, y, this.grab, pull);
      this.position.setXYZ(i, c.x, c.y, c.z + 0.004);
      const s = Math.sin(c.turn);
      this.normal.setXYZ(i, nx * s, ny * s, Math.cos(c.turn));
    });
    this.position.needsUpdate = this.normal.needsUpdate = true;
  }
}
