import * as THREE from 'three';
import { Spring } from './springs.js';
import { tuning } from './tuning.js';

const wobble = (t, seed) => Math.sin(t * 1.0 + seed) * 0.6 + Math.sin(t * 2.3 + seed * 1.7) * 0.4;

// The camera is on springs too. Moves ask for a place to be, and it swings there.
export class CameraRig {
  constructor(camera, home) {
    this.camera = camera;
    this.home = home; // { position: [x,y,z], look: [x,y,z] }
    this.soft = { frequency: 0.9, damping: 0.85 };
    this.pos = home.position.map((v) => new Spring(v, this.soft));
    this.look = home.look.map((v) => new Spring(v, this.soft));
    this.punch = new Spring(0, { frequency: 3.2, damping: 0.4 });
    this.trauma = 0;
    this.time = 0;
    this.pullBack = 1;
    this.origin = [0, 0, 0]; // where the current table stands; springs are measured from it
    this.override = null; // { position, look } while something else is steering
  }

  moveTo(position, look, frequency = 0.9) {
    position.forEach((v, i) => { this.pos[i].target = v; this.pos[i].frequency = frequency; });
    look.forEach((v, i) => { this.look[i].target = v; this.look[i].frequency = frequency; });
  }

  // Lean in toward a point: 0 = stay home, 1 = arrive at it. `look` is what to
  // keep in the middle of the screen.
  pushTo(point, amount, frequency = 0.9, look = null) {
    const mix = (from, to, k) => from.map((v, i) => v + (to[i] - v) * k);
    this.moveTo(mix(this.home.position, point, amount), look ? mix(this.home.look, look, 0.85) : mix(this.home.look, point, amount), frequency);
  }

  goHome(frequency = 0.8) { this.moveTo(this.home.position, this.home.look, frequency); }

  shake(amount) { if (!tuning.reducedMotion) this.trauma = Math.min(1, this.trauma + amount); }
  kick(amount) { if (!tuning.reducedMotion) this.punch.velocity -= amount * tuning.shake * 14; }

  // Wide screens see the whole table as is. Narrow ones need to stand further back.
  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.pullBack = Math.max(1, 1.62 / aspect);
    this.camera.updateProjectionMatrix();
  }

  step(dt, realDt) {
    for (const s of [...this.pos, ...this.look]) s.step(dt);
    this.punch.step(realDt);
    this.time += realDt;
    this.trauma = Math.max(0, this.trauma - realDt * 1.5);

    const c = this.camera;
    const drift = tuning.reducedMotion ? 0 : 0.12;
    const t = this.time * 0.35;
    const [px, py, pz] = this.override?.position ?? this.pos.map((s, i) => s.value + this.origin[i]);
    const [lx, ly, lz] = this.override?.look ?? this.look.map((s, i) => s.value + this.origin[i]);
    const zoom = this.pullBack * (1 + this.punch.value * 0.02);
    c.position.set(
      lx + (px - lx) * zoom + wobble(t, 1) * drift * 1.6,
      ly + (py - ly) * zoom + wobble(t, 4) * drift,
      lz + (pz - lz) * zoom + wobble(t, 7) * drift,
    );
    c.lookAt(lx, ly, lz);
    const s = tuning.reducedMotion ? 0 : this.trauma ** 2 * tuning.shake * 0.055;
    const n = this.time * 34;
    c.rotateX(wobble(n, 2) * s); c.rotateY(wobble(n, 5) * s); c.rotateZ(wobble(n, 8) * s * 1.4);
  }
}
