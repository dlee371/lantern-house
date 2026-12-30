import * as THREE from 'three';
import { QUAD_VERTEX } from './background.js';

const CURVE = 0.018;

// Holds light brighter than white in half the memory of the usual format. On
// integrated graphics, memory traffic is what costs the most time.
const COMPACT_HDR = { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type };

// The screen is slightly curved, so the mouse position must be bent the same
// way or clicks near the edge would miss. x and y run from -1 to 1.
export function curvePoint(v, amount) {
  const { x, y } = v;
  v.x = x + x * y * y * amount;
  v.y = y + y * x * x * amount;
  return v;
}

const material = (uniforms, fragmentShader) => new THREE.ShaderMaterial({
  uniforms, vertexShader: QUAD_VERTEX, fragmentShader, depthTest: false, depthWrite: false,
});

// Not every phone can draw into the compact format, so ask before using it.
function pickFormat(renderer) {
  const gl = renderer.getContext();
  for (const format of [COMPACT_HDR, { type: THREE.HalfFloatType }]) {
    const probe = new THREE.WebGLRenderTarget(4, 4, { ...format, samples: 2 });
    renderer.setRenderTarget(probe);
    const works = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    renderer.setRenderTarget(null);
    probe.dispose();
    if (works) return format;
  }
  return {}; // plain colour: no glow, but it runs
}

// Light glow, scanlines, curve, vignette and flash. The glow works on small
// copies of the picture, and everything else happens in one final pass.
export class PostEffects {
  constructor(renderer) {
    this.renderer = renderer;
    this.format = pickFormat(renderer);
    this.scene = new THREE.Scene();
    this.camera = new THREE.Camera();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.bloom = true;

    const small = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.a = small(); this.b = small(); this.c = small(); this.d = small();
    this.main = null;

    // Only light brighter than white (above 1.0) glows, so cards stay crisp.
    this.bright = material({ map: { value: null }, texel: { value: new THREE.Vector2() } }, /* glsl */`
      varying vec2 vUv; uniform sampler2D map; uniform vec2 texel;
      vec3 s(vec2 o) { vec3 c = min(texture2D(map, vUv + o * texel).rgb, vec3(6.0)); float m = max(c.r, max(c.g, c.b)); return c * smoothstep(1.0, 1.5, m); }
      void main() { gl_FragColor = vec4((s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1))) * 0.25, 1.0); }`);
    this.blur = material({ map: { value: null }, dir: { value: new THREE.Vector2() } }, /* glsl */`
      varying vec2 vUv; uniform sampler2D map; uniform vec2 dir;
      void main() {
        vec3 c = texture2D(map, vUv).rgb * 0.227;
        c += (texture2D(map, vUv + dir * 1.385).rgb + texture2D(map, vUv - dir * 1.385).rgb) * 0.316;
        c += (texture2D(map, vUv + dir * 3.231).rgb + texture2D(map, vUv - dir * 3.231).rgb) * 0.0703;
        gl_FragColor = vec4(c, 1.0);
      }`);
    this.final = material({
      map: { value: null }, glowA: { value: this.a.texture }, glowB: { value: this.c.texture },
      glow: { value: 0 }, curve: { value: 0 }, scan: { value: 0 }, lines: { value: 400 },
      flash: { value: new THREE.Color(0, 0, 0) }, time: { value: 0 },
    }, /* glsl */`
      varying vec2 vUv;
      uniform sampler2D map, glowA, glowB; uniform float glow, curve, scan, lines, time; uniform vec3 flash;
      // Colours below 0.88 pass through untouched. Brighter light rolls off gently.
      vec3 shoulder(vec3 c) { vec3 h = max(c - 0.88, 0.0); return min(c, 0.88) + 0.12 * h / (h + 0.12); }
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        p += p * p.yx * p.yx * curve;
        vec2 uv = p * 0.5 + 0.5;
        vec3 c = texture2D(map, uv).rgb;
        c += (texture2D(glowA, uv).rgb * 0.9 + texture2D(glowB, uv).rgb * 1.3) * glow;
        c += flash;
        c *= 1.0 - scan * (0.5 + 0.5 * sin(uv.y * lines * 6.2832));
        float d = dot(p, p);
        c *= 1.0 - 0.28 * smoothstep(0.9, 2.0, d);
        vec2 edge = smoothstep(vec2(1.0), vec2(0.994), abs(p));
        c *= mix(1.0, edge.x * edge.y, smoothstep(0.0, 0.018, curve));
        c = linearToOutputTexel(vec4(shoulder(c), 1.0)).rgb;
        c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        gl_FragColor = vec4(c, 1.0);
      }`);
  }

  setSize(width, height, samples) {
    this.main?.dispose();
    this.main = new THREE.WebGLRenderTarget(width, height, { ...this.format, samples, resolveDepthBuffer: false });
    const w = Math.ceil(width / 4); const h = Math.ceil(height / 4);
    this.a.setSize(w, h); this.b.setSize(w, h);
    this.c.setSize(Math.ceil(w / 3), Math.ceil(h / 3)); this.d.setSize(Math.ceil(w / 3), Math.ceil(h / 3));
    this.bright.uniforms.texel.value.set(1 / width, 1 / height);
  }

  pass(mat, from, to) {
    if (from) mat.uniforms.map.value = from.texture;
    this.quad.material = mat;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.scene, this.camera);
  }

  blurPair(from, a, b, spread) {
    const d = this.blur.uniforms.dir.value;
    d.set(spread / b.width, 0); this.pass(this.blur, from, b);
    d.set(0, spread / b.height); this.pass(this.blur, b, a);
  }

  render(scene, camera, { glow, calm, flash, cssHeight, time, tableLook = 1 }) {
    const r = this.renderer;
    r.setRenderTarget(this.main);
    r.render(scene, camera);
    const u = this.final.uniforms;
    const useBloom = this.bloom && glow > 0;
    if (useBloom) {
      this.pass(this.bright, this.main, this.a);
      this.blurPair(this.a, this.a, this.b, 1);
      this.blurPair(this.a, this.c, this.d, 1.3);
      this.blurPair(this.c, this.c, this.d, 1.6);
    }
    u.glow.value = useBloom ? glow * 1.4 : 0;
    u.curve.value = this.curve = calm ? 0 : CURVE * tableLook;
    u.scan.value = calm ? 0 : 0.05 * tableLook;
    u.lines.value = cssHeight / 3;
    u.flash.value.copy(flash);
    u.time.value = calm ? 0 : time % 10;
    this.pass(this.final, this.main, null);
  }
}
