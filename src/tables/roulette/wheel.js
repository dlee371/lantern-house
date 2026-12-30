import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WHEEL, colorOf } from '../../engine/roulette.js';
import { Spring } from '../../juice/springs.js';
import { HIT_TIMES, POCKET, REST, SPIN_TIME, TRACK, ballAt, pocketAngle } from './spinPath.js';

export const WHEEL_AT = [-3.25, -0.1]; // on the felt: x, z
const BALL = 0.085;
const PAINT = { red: '#b3262e', black: '#1d1b22', green: '#1d7a4c' };
const ROTOR = 1.66; // outer edge of the turning part

const lathe = (points, segments = 72) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);

function rotorTexture() {
  const S = 1024; const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); const k = S / 2 / ROTOR;
  g.fillStyle = '#5b2f1b'; g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  WHEEL.forEach((n, i) => {
    const a = i * POCKET;
    g.fillStyle = PAINT[colorOf(n)];
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 1.61 * k, a - POCKET / 2, a + POCKET / 2); g.fill();
    g.save();
    g.rotate(a); g.translate(1.43 * k, 0); g.rotate(Math.PI / 2);
    g.fillStyle = '#fff3dd'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 50px "Times New Roman", Times, serif';
    g.fillText(String(n), 0, 3);
    g.restore();
  });
  g.strokeStyle = '#dca23f'; g.lineWidth = 5;
  for (const r of [1.61, 1.255]) { g.beginPath(); g.arc(0, 0, r * k, 0, 7); g.stroke(); }
  g.fillStyle = '#7a4326'; g.beginPath(); g.arc(0, 0, 0.92 * k, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// The wheel: a fixed wooden bowl, a turning middle, and the ball.
export class Wheel {
  constructor() {
    this.group = new THREE.Group();
    this.group.position.set(WHEEL_AT[0], 0, WHEEL_AT[1]);
    const wood = new THREE.MeshStandardMaterial({ color: '#7a4326', roughness: 0.35, side: THREE.DoubleSide });
    const gold = new THREE.MeshStandardMaterial({ color: '#e0ab4c', roughness: 0.3 });
    const mesh = (geometry, material, parent = this.group) => {
      const m = new THREE.Mesh(geometry, material);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    mesh(lathe([[2.36, 0], [2.44, 0.42], [2.4, 0.62], [2.3, 0.66], [2.2, 0.6], [2.16, 0.47], [2, 0.42], [1.68, 0.3], [1.68, 0.02]]), wood);
    mesh(new THREE.TorusGeometry(2.3, 0.03, 8, 72).rotateX(Math.PI / 2).translate(0, 0.66, 0), gold);
    const studs = Array.from({ length: 8 }, (_, i) => {
      const a = (i + 0.5) * (Math.PI / 4);
      return new THREE.OctahedronGeometry(0.07).scale(i % 2 ? 1.7 : 0.7, 0.6, i % 2 ? 0.7 : 1.7).rotateY(-a).translate(Math.cos(a) * 1.86, 0.39, Math.sin(a) * 1.86);
    });
    mesh(mergeGeometries(studs), gold);

    this.rotor = new THREE.Group();
    this.group.add(this.rotor);
    const disc = lathe([[ROTOR, 0.31], [1.26, 0.25], [1.23, 0.12], [0.95, 0.12], [0.92, 0.27], [0.5, 0.36], [0.2, 0.44]], 111);
    const p = disc.attributes.position; const uv = disc.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 2 / ROTOR, 0.5 - p.getZ(i) / 2 / ROTOR);
    mesh(disc, new THREE.MeshStandardMaterial({ map: rotorTexture(), roughness: 0.4, side: THREE.DoubleSide }), this.rotor).castShadow = false;
    // Thin walls between the pockets
    mesh(mergeGeometries(WHEEL.map((_, i) => new THREE.BoxGeometry(0.31, 0.12, 0.016).translate(1.09, 0.18, 0).rotateY(-(i + 0.5) * POCKET))), gold, this.rotor).castShadow = false;
    const arms = [0, 1, 2, 3].flatMap((i) => {
      const a = (i * Math.PI) / 2;
      return [new THREE.CylinderGeometry(0.035, 0.045, 0.52, 10).rotateZ(Math.PI / 2).translate(0.28, 0.66, 0).rotateY(a),
        new THREE.SphereGeometry(0.085, 14, 10).translate(0.56, 0.66, 0).rotateY(a)];
    });
    mesh(mergeGeometries([lathe([[0.26, 0.4], [0.2, 0.5], [0.1, 0.56], [0.1, 0.74], [0.16, 0.8], [0.13, 0.92], [0.001, 1]], 28), ...arms]), gold, this.rotor);

    this.ball = mesh(new THREE.SphereGeometry(BALL, 20, 14), new THREE.MeshStandardMaterial({ color: '#fffdf6', roughness: 0.2, emissive: '#fff3dd', emissiveIntensity: 0.25 }));
    this.turned = 0; // how far the wheel has turned, in radians
    this.speed = new Spring(0.3, { frequency: 0.35, damping: 1 });
    this.number = 0; // where the ball rests, or is heading
    this.t = SPIN_TIME;
    this.onTick = null; this.onHit = null;
    this.step(0);
  }

  get spinning() { return this.t < SPIN_TIME; }

  // `number` has already been decided by the engine.
  spin(number) { this.number = number; this.t = 0; this.speed.target = 1.5; this.ticks = 0; }

  step(dt) {
    this.turned -= this.speed.step(dt) * dt;
    this.rotor.rotation.y = -this.turned;
    const before = this.t;
    this.t = Math.min(SPIN_TIME, this.t + dt);
    let b = { angle: pocketAngle(this.number), ...REST, u: 1 };
    if (before < SPIN_TIME) {
      b = ballAt(this.number, this.t);
      if (this.t > SPIN_TIME * 0.6) this.speed.target = 0.45;
      HIT_TIMES.forEach((t, i) => { if (before < t && this.t >= t) this.onHit?.(i); });
      const ticks = Math.floor((this.turned + b.angle) / (Math.PI / 4));
      if (ticks !== this.ticks && b.r > 1.75) { this.ticks = ticks; this.onTick?.(b.u); }
    }
    this.angle = this.turned + b.angle; // the ball's direction as seen in the room
    this.r = b.r;
    this.ball.position.set(Math.cos(this.angle) * b.r, b.y, Math.sin(this.angle) * b.r);
  }

  // Where the camera sits when it rides along: behind the ball, looking past it.
  ridingCamera(close) {
    const [x, z] = WHEEL_AT;
    const behind = this.angle - 0.85 + 0.3 * close;
    const far = 3.7 - 1.05 * close;
    const b = this.ball.position;
    return {
      position: [x + Math.cos(behind) * far, 2.35 - 0.6 * close, z + Math.sin(behind) * far],
      look: [x + b.x * (0.6 + 0.4 * close), 0.25, z + b.z * (0.6 + 0.4 * close)],
    };
  }
}
