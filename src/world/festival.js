import * as THREE from 'three';
import { FLOOR } from './layout.js';

const COUNT = 150;
const TOP = 34;
const TINTS = ['#ffb347', '#ff8a5c', '#ffd27a', '#ff7f96'];

// Paper lanterns drifting up into the night. They share a single draw.
export class SkyLanterns {
  constructor(scene) {
    this.material = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.62, 0.44, 1.15, 12), this.material, COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.amount = 0; // how many are flying: 0 to 1
    this.presence = 1;
    this.items = Array.from({ length: COUNT }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      this.mesh.setColorAt(i, new THREE.Color(TINTS[i % 4]).multiplyScalar(1.5));
      return {
        // Outside the walls: behind the house, and over the hedges
        x: i % 3 ? ((i * 13.7) % 64) - 32 : side * (10 + ((i * 7.3) % 20)), z: i % 3 ? -20 - ((i * 3.7) % 22) : 12 + ((i * 5.1) % 14),
        y: (i * 11.3) % TOP, floor: i % 3 ? 8 : -1, // those behind the house come into view above its wall
        speed: 0.9 + ((i * 37) % 10) * 0.08, phase: i * 1.7, size: 0.75 + ((i * 53) % 10) * 0.05,
      };
    });
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.e = new THREE.Euler();
  }

  // Let them all go from the ground at once.
  release() { this.amount = 1; this.items.forEach((l, i) => { l.y = l.floor - ((i * 7) % 40) * 0.12; }); this.rush = 1;  }

  step(dt, time) {
    this.mesh.visible = this.amount > 0 && this.presence > 0.02;
    if (!this.mesh.visible) return;
    this.mesh.count = Math.round(COUNT * this.amount);
    this.rush = Math.max(0, (this.rush ?? 0) - dt / 14);
    this.items.forEach((l, i) => {
      l.y += l.speed * dt * (1 + this.rush);
      if (l.y > TOP) l.y = l.floor;
      const fade = Math.min(1, Math.max(0, l.y - l.floor) / 1.5, (TOP - l.y) / 6);
      this.p.set(l.x + Math.sin(time * 0.4 + l.phase) * 0.9, FLOOR + l.y, l.z);
      this.q.setFromEuler(this.e.set(Math.sin(time * 0.7 + l.phase) * 0.08, l.phase, Math.cos(time * 0.6 + l.phase) * 0.08));
      this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s.setScalar(l.size * Math.max(0.001, fade * this.presence))));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
