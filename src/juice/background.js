import * as THREE from 'three';
import { NOISE } from './noise.js';

export const QUAD_VERTEX = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Slow lantern smoke: noise that is pushed around by more noise, wound into a
// loose spiral. Drawn very small and stretched, which is cheap and stays soft.
const FRAGMENT = /* glsl */`
  varying vec2 vUv;
  uniform float time, heat, aspect, swirl;
  uniform vec3 deep, mid, bright, hotMid, hotBright;
  ${NOISE}
  // Each layer is turned a little, so the noise grid never shows.
  float fbm(vec2 p) { float v = 0.0, a = 0.57; for (int i = 0; i < 3; i++) { v += a * noise(p); p = mat2(0.8, 0.6, -0.6, 0.8) * p * 1.9 + 7.0; a *= 0.45; } return v; }
  void main() {
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 2.0;
    float r = length(p);
    float turn = 2.6 / (r + 0.5) + time * 0.05;
    p = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p;
    vec2 q = vec2(fbm(p * 2.1 + time * 0.07), fbm(p * 2.1 + 9.0 - time * 0.06));
    float n = fbm(p * 1.7 + q * 2.6 + time * 0.03);
    float ribbon = smoothstep(0.55, 0.85, n + 0.2 * sin(q.x * 16.0 + r * 5.0 - time * 0.35));
    vec3 m = mix(mid, hotMid, heat), b = mix(bright, hotBright, heat);
    vec3 c = mix(deep, m, smoothstep(0.25, 0.62, n));
    c = mix(c, b, ribbon * (0.55 + 0.45 * heat));
    c *= 0.75 + 0.45 * heat;
    c *= 1.0 - 0.35 * smoothstep(0.7, 2.0, r);
    // In the village this is just an evening sky
    vec3 dusk = mix(vec3(0.20, 0.10, 0.16), vec3(0.018, 0.024, 0.085), smoothstep(0.55, 1.0, vUv.y));
    gl_FragColor = vec4(mix(dusk, c, swirl), 1.0);
  }`;

// Each game gets its own row. Roulette, baccarat and poker arrive later.
export const PALETTES = {
  blackjack: { deep: '#0b1030', mid: '#1d3a78', bright: '#2e8f9e', hotMid: '#8a1f3f', hotBright: '#f08a2c' },
};

export class SwirlBackground {
  constructor(palette = PALETTES.blackjack) {
    this.target = new THREE.WebGLRenderTarget(320, 200, { type: THREE.HalfFloatType, depthBuffer: false });
    const colors = Object.fromEntries(Object.entries(palette).map(([k, v]) => [k, { value: new THREE.Color(v) }]));
    this.uniforms = { time: { value: 0 }, heat: { value: 0 }, aspect: { value: 1.6 }, swirl: { value: 1 }, ...colors };
    const quad = new THREE.PlaneGeometry(2, 2);
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.Mesh(quad, new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: QUAD_VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false,
    })));
    this.camera = new THREE.Camera();
    // What the main scene shows: the small picture, stretched behind everything.
    this.mesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({
      uniforms: { map: { value: this.target.texture }, dim: { value: 0 } },
      // Placed at the far distance and drawn last, so hidden parts cost nothing.
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: 'varying vec2 vUv; uniform sampler2D map; uniform float dim; void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb * (1.0 - dim), 1.0); }',
      depthWrite: false,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 100; // still before anything transparent
  }

  render(renderer, dt, heat, aspect) {
    this.uniforms.time.value += dt * (1 + heat * 2.5);
    this.uniforms.heat.value = heat;
    this.uniforms.aspect.value = aspect;
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null);
  }
}
