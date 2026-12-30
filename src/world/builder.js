import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Collects many simple coloured shapes and melts them into one mesh, so a whole
// corner of the room costs the graphics card a single draw.
export class Builder {
  constructor() { this.parts = []; }

  add(geometry, color, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.clearGroups();
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz),
    ));
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  box(color, w, h, d, x, y, z, { round = 0.12, ...turn } = {}) {
    const r = Math.min(round, w / 2, h / 2, d / 2);
    return this.add(r > 0 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), color, x, y, z, turn);
  }

  // A flat wall with many vertices, so lantern light can fade across it.
  panel(color, w, h, x, y, z, turn) {
    return this.add(new THREE.PlaneGeometry(w, h, Math.ceil(w / 1.4), Math.ceil(h / 1.4)), color, x, y, z, turn);
  }

  ball(color, r, x, y, z, turn) { return this.add(new THREE.SphereGeometry(r, 18, 12), color, x, y, z, turn); }
  tube(color, top, bottom, h, x, y, z, turn) { return this.add(new THREE.CylinderGeometry(top, bottom, h, 18), color, x, y, z, turn); }
  pill(color, r, len, x, y, z, turn) { return this.add(new THREE.CapsuleGeometry(r, len, 5, 12), color, x, y, z, turn); }
  ring(color, r, thick, x, y, z, turn) { return this.add(new THREE.TorusGeometry(r, thick, 8, 24), color, x, y, z, { rx: Math.PI / 2, ...turn }); }

  // Lathe: spin a side profile of [radius, height] pairs into a round object.
  spin(color, profile, x, y, z, turn) {
    return this.add(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), 24), color, x, y, z, turn);
  }

  // Paint the glow of nearby lights straight onto the shapes. It looks like a
  // dozen real lights and costs nothing while playing.
  build(material, lights = []) {
    const g = mergeGeometries(this.parts);
    const { position: p, normal: n, color: c } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      let r = 0; let gr = 0; let b = 0;
      for (const l of lights) {
        const dx = l.x - p.getX(i); const dy = l.y - p.getY(i); const dz = l.z - p.getZ(i);
        const d = Math.hypot(dx, dy, dz) || 1;
        const facing = Math.max(0, (dx * n.getX(i) + dy * n.getY(i) + dz * n.getZ(i)) / d);
        const k = (l.power * (0.2 + 0.8 * facing)) / (1 + (d / l.reach) ** 2.4);
        r += l.color.r * k; gr += l.color.g * k; b += l.color.b * k;
      }
      c.setXYZ(i, c.getX(i) * (1 + r), c.getY(i) * (1 + gr), c.getZ(i) * (1 + b));
    }
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = mesh.receiveShadow = true;
    this.parts = [];
    return mesh;
  }
}
