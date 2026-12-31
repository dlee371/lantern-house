import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { FACE_H, FACE_W, drawCardBack, drawCardFace } from './cardFace.js';
import { createFlames } from './payout.js';
import { Bouncer, Spring } from './springs.js';
import { tuning } from './tuning.js';

export const CARD_W = 1;
export const CARD_H = FACE_H / FACE_W;
export const CARD_T = 0.024;
export const REST_TILT = 0.2; // cards lean toward the camera so they read clearly
const REST_HEIGHT = Math.sin(REST_TILT) * CARD_H * 0.5 + 0.03;

// Slightly cool and bright, to cancel the warm lamp: cards should look white.
const CARD_TINT = new THREE.Color(0.95, 1.01, 1.16);

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const LAY_FLAT = new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2);
const q = new THREE.Quaternion();

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = w / 2; const y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

// One geometry with three material slots: 0 = edge, 1 = face, 2 = back.
function buildCardGeometry() {
  const bevel = 0.007;
  const body = new THREE.ExtrudeGeometry(roundedRect(CARD_W - bevel * 2, CARD_H - bevel * 2, 0.065), {
    depth: CARD_T - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 5,
  });
  body.translate(0, 0, -CARD_T / 2 + bevel);
  const face = new THREE.ShapeGeometry(roundedRect(CARD_W - bevel, CARD_H - bevel, 0.068), 6);
  const p = face.attributes.position;
  for (let i = 0; i < p.count; i++) {
    face.attributes.uv.setXY(i, p.getX(i) / CARD_W + 0.5, p.getY(i) / CARD_H + 0.5);
  }
  const back = face.clone().rotateY(Math.PI);
  face.translate(0, 0, CARD_T / 2 + 0.001);
  back.translate(0, 0, -CARD_T / 2 - 0.001);

  const merged = new THREE.BufferGeometry();
  const parts = [body, face, back].map((g) => (g.index ? g.toNonIndexed() : g));
  for (const name of ['position', 'normal', 'uv']) {
    const size = name === 'uv' ? 2 : 3;
    const data = new Float32Array(parts.reduce((n, g) => n + g.attributes[name].array.length, 0));
    let at = 0;
    for (const g of parts) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
    merged.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  let start = 0;
  parts.forEach((g, i) => { merged.addGroup(start, g.attributes.position.count, i); start += g.attributes.position.count; });
  return merged;
}

export class CardFactory {
  constructor(renderer) {
    this.renderer = renderer;
    this.geometry = buildCardGeometry();
    this.edge = new THREE.MeshStandardMaterial({ color: '#efe4cb', roughness: 0.35 });
    this.back = this.material((g) => drawCardBack(g));
    this.faces = new Map();
  }

  material(draw) {
    const canvas = document.createElement('canvas');
    canvas.width = FACE_W; canvas.height = FACE_H;
    draw(canvas.getContext('2d'));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.renderer.initTexture(map); // upload now, not in the middle of a deal
    return new THREE.MeshStandardMaterial({ map, color: CARD_TINT, roughness: 0.55 });
  }

  // Repaints the one picture every card back shares, so all cards change at once
  setBack(design) {
    const { map } = this.back;
    drawCardBack(map.image.getContext('2d'), design);
    map.needsUpdate = true;
  }

  face(card) {
    const key = card.rank + card.suit;
    if (!this.faces.has(key)) this.faces.set(key, this.material((g) => drawCardFace(g, card)));
    return this.faces.get(key);
  }

  create(card) { return new Card3D(card, this); }
}

let phaseSeed = 0;

export class Card3D {
  constructor(card, factory) {
    this.card = card;
    this.object = new THREE.Mesh(factory.geometry, [factory.edge, card ? factory.face(card) : factory.back, factory.back]);
    this.object.castShadow = true;
    this.object.receiveShadow = true;
    this.object.userData.card = this;

    this.x = new Spring(0, { frequency: 5 });
    this.z = new Spring(0, { frequency: 5 });
    this.height = new Bouncer(0); // thrown height
    this.lift = new Spring(0, { frequency: 3.6 }); // extra height: hover, drag, reveal
    this.yaw = new Spring(0, { frequency: 2.2 });
    this.flip = new Spring(Math.PI, { frequency: 2.4 }); // 0 = face up, PI = face down
    this.tiltX = new Spring(0, { frequency: 4 });
    this.tiltZ = new Spring(0, { frequency: 4 });
    this.scale = new Spring(1, { frequency: 4.5 });
    this.lean = new Spring(0, { frequency: 3 });
    this.fire = new Spring(0, { frequency: 1.4, damping: 1 });
    this.flames = null; // only made if this card ever burns

    this.phase = ++phaseSeed * 2.399; // spreads idle sway so no two cards match
    this.onLand = null;
    this.flightLeft = 0;
  }

  // A hidden card is made without a face. It gets one when it is revealed.
  setFace(card, factory) { this.card = card; this.object.material = [factory.edge, factory.face(card), factory.back]; }

  get faceUp() { return this.flip.target === 0; }

  // Put it somewhere instantly (used when it leaves the deck).
  place(x, y, z, yaw = 0) {
    this.x.snap(x); this.z.snap(z); this.yaw.snap(yaw);
    this.height.value = this.height.floor = y;
    this.lean.snap(0);
  }

  // Fly in an arc and bounce on landing.
  throwTo(x, z, { layer = 0, yaw = 0, time = CONFIG.cards.flightTime, flat = false, floor = null, gravity = 26 } = {}) {
    this.x.frequency = this.z.frequency = 0.62 / time;
    this.x.target = x; this.z.target = z;
    this.yaw.value -= Math.round(this.yaw.value / (Math.PI * 2)) * Math.PI * 2; // drop finished full spins
    this.yaw.target = yaw;
    this.lean.target = flat ? 0 : 1;
    this.flightLeft = time;
    this.height.toss(floor ?? REST_HEIGHT + layer * 0.03, time, gravity);
  }

  flipTo(faceUp, frequency = 2.4) {
    this.flip.frequency = frequency;
    this.flip.target = faceUp ? 0 : Math.PI;
  }

  pop(strength = 1) {
    this.scale.velocity += 5 * strength;
    this.lift.velocity += 7 * strength;
  }

  step(dt, time) {
    for (const s of [this.x, this.z, this.lift, this.yaw, this.flip, this.tiltX, this.tiltZ, this.scale, this.lean]) s.step(dt);
    const impact = this.height.step(dt);
    if (this.flightLeft > 0) {
      this.flightLeft -= dt;
      if (this.flightLeft <= 0) this.x.frequency = this.z.frequency = 4.5;
    }

    const lean = this.lean.value;
    const sway = tuning.reducedMotion ? 0 : CONFIG.cards.sway * lean;
    const a = time * 1.1 + this.phase;
    const rx = REST_TILT * lean + this.tiltX.value + Math.sin(a) * sway;
    const rz = this.tiltZ.value + Math.cos(a * 0.8) * sway;

    const o = this.object;
    // A card on its side needs room, or its lower edge would cut the table.
    const room = Math.abs(Math.sin(this.flip.value)) * CARD_W * 0.5;
    o.position.set(this.x.value, Math.max(this.height.value, 0.02) + Math.max(this.lift.value, -0.05) + room, this.z.value);
    o.quaternion.setFromAxisAngle(X, rx)
      .multiply(q.setFromAxisAngle(Z, rz))
      .multiply(q.setFromAxisAngle(Y, this.yaw.value))
      .multiply(LAY_FLAT)
      .multiply(q.setFromAxisAngle(Y, this.flip.value));
    this.burn(dt);
    o.scale.setScalar(Math.max(0.2, this.scale.value));
    if (impact > 1) this.onLand?.(this, impact);
  }

  // Fire stands behind the card, so the face always stays readable.
  burn(dt) {
    this.fire.step(dt);
    if (this.fire.value < 0.01 && this.fire.target === 0) { if (this.flames) this.flames.visible = false; return; }
    if (!this.flames) {
      this.flames = createFlames();
      this.flames.material.uniforms.wide.value = 2.4;
      this.object.parent.add(this.flames);
    }
    const f = this.flames; const p = this.object.position;
    f.visible = true;
    f.material.uniforms.time.value += dt;
    f.material.uniforms.power.value = this.fire.value * 1.1;
    f.scale.set(2.2, 2.6, 1);
    // Same angle as the card, tucked just underneath and reaching past its top
    f.quaternion.setFromAxisAngle(X, REST_TILT + this.tiltX.value).multiply(LAY_FLAT);
    f.position.set(0, 0.42, -0.07).applyQuaternion(f.quaternion).add(p);
  }

  remove() {
    this.object.removeFromParent();
    this.flames?.removeFromParent();
    this.flames?.geometry.dispose(); this.flames?.material.dispose();
  }
}

// The face-down stack that cards come from.
export class Deck3D {
  constructor(factory, x, z) {
    this.x = x; this.z = z; this.yaw = -0.22;
    this.mesh = new THREE.InstancedMesh(factory.geometry, [factory.edge, factory.back, factory.back], 52);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < 52; i++) {
      p.set(x + Math.sin(i * 7.1) * 0.012, 0.02 + i * CARD_T, z + Math.cos(i * 4.3) * 0.012);
      const turn = new THREE.Quaternion().setFromAxisAngle(Y, this.yaw + Math.sin(i * 3.7) * 0.012);
      this.mesh.setMatrixAt(i, m.compose(p, turn.multiply(LAY_FLAT), one));
    }
    this.mesh.computeBoundingSphere();
    this.mesh.userData.deck = this;
  }

  get top() { return 0.02 + this.mesh.count * CARD_T; }
  setCount(n) { this.mesh.count = Math.max(0, Math.min(52, n)); }
}
