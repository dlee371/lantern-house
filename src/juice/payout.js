import * as THREE from 'three';
import { NOISE } from './noise.js';
import { Spring } from './springs.js';
import { tuning } from './tuning.js';

const GLYPHS = '0123456789+,';
const CELL = 128;

function glyphTexture() {
  const c = document.createElement('canvas');
  c.width = CELL * GLYPHS.length; c.height = 192;
  const g = c.getContext('2d');
  g.font = '900 168px "Arial Black", "Avenir Next", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  [...GLYPHS].forEach((ch, i) => {
    g.save();
    g.translate(i * CELL + CELL / 2, 100);
    g.scale(Math.min(1, 100 / g.measureText(ch).width), 1);
    g.lineWidth = 22; g.strokeStyle = '#000'; g.strokeText(ch, 0, 0);
    g.fillStyle = '#fff'; g.fillText(ch, 0, 0);
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

const TIER_COLOR = { small: '#fff4d8', medium: '#ffe08a', big: '#ffdc6e', huge: '#ffe58c' };

// A sheet of fire. `power` is how strong it burns, `wide` its width in table units.
export function createFlames({ depthTest = true } = {}) {
  return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { time: { value: Math.random() * 50 }, power: { value: 0 }, wide: { value: 3 } }, transparent: true, depthTest, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform float time, power, wide;
        ${NOISE}
        void main() {
          vec2 p = vec2((vUv.x - 0.5) * wide, vUv.y);
          float n = noise(vec2(p.x * 2.2, p.y * 2.6 - time * 2.6)) * 0.6 + noise(vec2(p.x * 5.0, p.y * 5.0 - time * 4.4)) * 0.4;
          float sides = smoothstep(0.5, 0.2, abs(vUv.x - 0.5));
          float body = sides * smoothstep(0.0, 0.3, vUv.y) * pow(1.0 - vUv.y, 1.2);
          float f = smoothstep(0.2, 0.72, body * (0.1 + 1.3 * n) * (0.65 + 0.45 * power));
          vec3 c = mix(vec3(0.55, 0.04, 0.01), vec3(1.25, 0.26, 0.03), smoothstep(0.1, 0.6, f));
          c = mix(c, vec3(1.5, 0.66, 0.12), smoothstep(0.65, 1.0, f));
          gl_FragColor = vec4(c * f * min(power, 1.0), 1.0);
        }`,
    }));
}

// The big number. Every digit is its own little springy tile.
export class NumberDisplay {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.size = new Spring(0, { frequency: 3.2 });
    this.fire = new Spring(0, { frequency: 1.5, damping: 1 });
    this.color = new THREE.Color();
    this.shine = new Spring(1, { frequency: 2, damping: 1 });

    const map = glyphTexture();
    this.digits = Array.from({ length: 9 }, () => {
      const geometry = new THREE.PlaneGeometry(0.8, 1.2);
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
      mesh.renderOrder = 52;
      this.group.add(mesh);
      return { mesh, char: '', hop: new Spring(0, { frequency: 4.5, damping: 0.45 }) };
    });

    this.flames = createFlames({ depthTest: false });
    this.flameUniforms = this.flames.material.uniforms;
    this.flames.renderOrder = 51;
    this.group.add(this.flames);
  }

  start(tier) {
    this.color.set(TIER_COLOR[tier]);
    this.size.snap(0.3); this.size.target = 0.7;
    this.fire.snap(0);
    for (const d of this.digits) d.char = '';
    this.group.visible = true;
  }

  show(amount) {
    const text = `+${amount.toLocaleString('en-US')}`;
    const width = [...text].reduce((w, ch) => w + (ch === ',' ? 0.4 : 0.74), 0);
    let x = -width / 2;
    this.digits.forEach((d, i) => {
      const ch = text[i] ?? '';
      d.mesh.visible = ch !== '';
      if (!ch) return;
      const w = ch === ',' ? 0.4 : 0.74;
      d.mesh.position.x = x + w / 2; x += w;
      if (ch === d.char) return;
      d.char = ch;
      d.hop.velocity += 2.2;
      const at = GLYPHS.indexOf(ch); const uv = d.mesh.geometry.attributes.uv;
      const l = at / GLYPHS.length; const r = (at + 1) / GLYPHS.length;
      uv.setX(0, l); uv.setX(1, r); uv.setX(2, l); uv.setX(3, r);
      uv.needsUpdate = true;
    });
    const spread = Math.max(width * 1.5, 3.4);
    this.flames.scale.set(spread, 2.8, 1);
    this.flames.position.y = 0.55;
    this.flameUniforms.wide.value = spread;
  }

  slam() { this.size.velocity += 7; this.shine.value = 2.6; }
  hide() { this.size.target = 0; this.size.frequency = 4; this.fire.target = 0; }

  step(dt, camera) {
    if (!this.group.visible) return;
    this.size.step(dt); this.fire.step(dt); this.shine.step(dt);
    if (this.size.target === 0 && this.size.value < 0.05) {
      this.group.visible = false; this.size.frequency = 3.2; return;
    }
    this.group.quaternion.copy(camera.quaternion);
    this.group.scale.setScalar(Math.max(0.01, this.size.value));
    for (const d of this.digits) {
      d.mesh.position.y = d.hop.step(dt);
      d.mesh.material.color.copy(this.color).multiplyScalar(tuning.reducedMotion ? 1 : this.shine.value);
    }
    this.flameUniforms.time.value += dt;
    this.flameUniforms.power.value = this.fire.value;
    this.flames.visible = this.fire.value > 0.01;
  }
}

const MAX = 360;

// Sparks, embers and dust. One draw call for all of them.
export class Particles {
  constructor() {
    this.items = [];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(MAX), 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { scale: { value: 900 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float scale; void main() { vC = color; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / -p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC * smoothstep(1.0, 0.2, d), 1.0); }',
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 53;
  }

  burst(x, y, z, count, { color = '#ffb14a', speed = 4, up = 3, life = 0.8, size = 0.09, gravity = 6, bright = 1.8 } = {}) {
    const c = new THREE.Color(color).multiplyScalar(bright);
    const n = tuning.effects === 'low' ? Math.ceil(count * 0.4) : count;
    for (let i = 0; i < n && this.items.length < MAX; i++) {
      const a = Math.random() * 6.283; const s = speed * (0.3 + Math.random() * 0.7);
      const l = life * (0.5 + Math.random() * 0.7);
      this.items.push({ x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: up * (0.3 + Math.random()), life: l, full: l, size: size * (0.5 + Math.random()), gravity, c });
    }
  }

  step(dt) {
    this.items = this.items.filter((p) => (p.life -= dt) > 0);
    const { position, color, size } = this.points.geometry.attributes;
    this.items.forEach((p, i) => {
      const drag = Math.exp(-2 * dt);
      p.vx *= drag; p.vz *= drag; p.vy -= p.gravity * dt;
      p.x += p.vx * dt; p.y = Math.max(0.03, p.y + p.vy * dt); p.z += p.vz * dt;
      const k = p.life / p.full;
      position.setXYZ(i, p.x, p.y, p.z);
      color.setXYZ(i, p.c.r * k, p.c.g * k, p.c.b * k);
      size.setX(i, p.size * (0.4 + 0.6 * k));
    });
    position.needsUpdate = color.needsUpdate = size.needsUpdate = true;
    this.points.geometry.setDrawRange(0, this.items.length);
  }
}
