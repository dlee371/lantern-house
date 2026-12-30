import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { SwirlBackground } from './background.js';
import { CameraRig } from './camera.js';
import { ChipSet } from './chips.js';
import { Director } from './director.js';
import { QualityGovernor } from './governor.js';
import { NumberDisplay, Particles } from './payout.js';
import { PostEffects, curvePoint } from './post.js';
import { Sound } from './sound.js';
import { Spring } from './springs.js';
import { tuning } from './tuning.js';

const QUALITY = [
  { ratio: CONFIG.graphics.maxPixelRatio, samples: 2, bloom: true, shadows: true },
  { ratio: 1, samples: 2, bloom: true, shadows: true },
  { ratio: 1, samples: 2, bloom: false, shadows: true },
  { ratio: 0.8, samples: 0, bloom: false, shadows: false },
];
const LOW_EFFECTS_LEVEL = 2;
const SUBSTEP = 1 / 60;

// Everything a table needs to put on a show: screen, camera, sound, chips,
// particles, and the loop that moves it all.
export class Stage {
  constructor(canvas, home) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.background = new SwirlBackground();
    this.scene.add(this.background.mesh);
    // Chips, sparks and numbers live here. It moves to whichever table is in use.
    this.set = new THREE.Group();
    this.scene.add(this.set);
    this.post = new PostEffects(this.renderer);
    this.rig = new CameraRig(new THREE.PerspectiveCamera(36, 1, 0.5, 130), home);
    this.camera = this.rig.camera;

    this.director = new Director();
    this.sound = new Sound();
    this.chips = new ChipSet(this.set);
    this.chips.onLand = (_, impact) => this.sound.chip(impact);
    this.number = new NumberDisplay();
    this.number.group.position.set(0, 2.1, -0.5);
    this.particles = new Particles();
    this.set.add(this.number.group, this.particles.points);

    this.heat = new Spring(tuning.heat, { frequency: 0.7, damping: 1 });
    this.heatBoost = 0; // from wins
    this.betHeat = 0; // from the size of the bet
    this.flashColor = new THREE.Color(0, 0, 0);
    this.flashNow = new THREE.Color();
    this.flashLevel = 0;
    this.tmpColor = new THREE.Color();
    this.mood = 1;

    this.governor = new QualityGovernor({ slowFrameMs: CONFIG.graphics.slowFrameMs, levels: QUALITY.length });
    this.fps = 60;
    this.time = 0;
    this.actors = []; // things with step(dt, time)
    this.pending = null;
    this.onFrame = null;

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  get level() { return Math.max(this.governor.level, tuning.effects === 'low' ? LOW_EFFECTS_LEVEL : 0); }

  resize() {
    const w = Math.max(1, window.innerWidth); const h = Math.max(1, window.innerHeight);
    const quality = QUALITY[this.level];
    this.appliedLevel = this.level;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.ratio));
    this.renderer.setSize(w, h, false);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.post.setSize(size.x, size.y, quality.samples);
    this.post.bloom = quality.bloom;
    if (this.sun) this.sun.castShadow = quality.shadows;
    this.particles.points.material.uniforms.scale.value = size.y * 1.5;
    this.rig.setAspect(w / h);
    this.governor.clear();
  }

  addLights() {
    this.sky = new THREE.HemisphereLight();
    const sun = this.sun = new THREE.DirectionalLight();
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    sun.shadow.radius = 3;
    this.scene.add(this.sky, sun, sun.target);
    this.setMood(1);
  }

  // Everything at a table is measured from its middle.
  setTable({ x, z }, home) {
    this.set.position.set(x, 0, z);
    this.rig.origin = [x, 0, z];
    this.rig.home = home;
  }

  // 0 = warm evening room, 1 = crisp light on the card table.
  setMood(k) {
    const mix = (a, b) => a + (b - a) * k;
    const blend = (color, a, b) => color.set(a).lerp(this.tmpColor.set(b), k);
    this.mood = k;
    blend(this.sky.color, '#ffe6cc', '#fff1dc'); blend(this.sky.groundColor, '#6a4358', '#3a2c4a');
    this.sky.intensity = mix(1.55, 1.5);
    blend(this.sun.color, '#ffd9ab', '#fff2dd');
    this.sun.intensity = mix(1.5, 1.75);
    // The shadow picture stretches to cover the room, or tightens on the table
    const far = mix(3.6, 1);
    const { x, z } = this.set.position;
    this.sun.position.set(-4 * far + x * k, 11 * far, 4 * far + mix(5, z));
    this.sun.target.position.set(x * k, 0, mix(5, z));
    const c = this.sun.shadow.camera;
    Object.assign(c, { left: mix(-27, -8), right: mix(27, 8), top: mix(23, 6), bottom: mix(-23, -6), near: 2, far: mix(80, 22) });
    c.updateProjectionMatrix();
    this.sun.shadow.normalBias = mix(0.08, 0.02);
    this.background.uniforms.swirl.value = k;
  }

  // Start a script now, or hurry the current one along and start this next.
  run(makeScript) {
    if (this.director.play(makeScript())) return;
    this.pending = makeScript;
    this.director.skip();
  }

  flash(color, level) {
    if (tuning.reducedMotion) return;
    this.flashColor.set(color); this.flashLevel = level;
  }

  // Screen position to a ray direction, allowing for the curved screen.
  toPointer(event, out) {
    out.set((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
    return curvePoint(out, this.post.curve ?? 0);
  }

  // Draw one hidden frame with everything switched on. Graphics programs are
  // built on first use, and that would otherwise stutter the first big win.
  warmUp() {
    const { number } = this;
    number.start('huge'); number.show(1); number.flames.visible = true;
    this.particles.burst(0, 1, 0, 2);
    this.particles.step(0.001);
    this.draw(0);
    number.group.visible = false;
    this.particles.items = [];
  }

  // The other way round: a point in the room to a place on the page.
  toScreen(point) {
    const p = point.project(this.camera); const c = this.post.curve ?? 0;
    const x = p.x - p.x * p.y * p.y * c; const y = p.y - p.y * p.x * p.x * c;
    return [((x + 1) / 2) * window.innerWidth, ((1 - y) / 2) * window.innerHeight];
  }

  start() {
    this.warmUp();
    let last = performance.now();
    const loop = (now) => {
      requestAnimationFrame(loop);
      const ms = now - last; last = now;
      if (ms <= 0) return;
      if (ms < 250) this.fps += (1000 / ms - this.fps) * 0.05;
      if (!document.hidden && this.time > 2) this.governor.sample(ms);
      if (this.level !== this.appliedLevel) this.resize();
      this.frame(Math.min(ms / 1000, 0.05));
    };
    requestAnimationFrame(loop);
  }

  frame(realDt) {
    this.time += realDt;
    const dt = realDt * tuning.speed * this.director.timeScale(realDt);
    // Small equal steps keep the motion identical when time runs fast.
    const n = Math.ceil(dt / SUBSTEP);
    for (let i = 0; i < n; i++) this.advance(dt / n);

    this.heat.target = Math.min(1, tuning.heat + this.betHeat + this.heatBoost);
    this.heat.step(realDt);
    this.flashLevel *= Math.exp(-realDt * 7);
    this.rig.step(dt, realDt);
    this.number.step(dt, this.camera);
    this.onFrame?.(realDt);
    this.draw(realDt);
  }

  advance(dt) {
    this.director.step(dt);
    if (this.pending) {
      if (this.director.play(this.pending())) this.pending = null;
      else this.director.skip();
    }
    for (const a of this.actors) a.step(dt, this.time);
    this.chips.step(dt);
    this.particles.step(dt);
  }

  draw(realDt) {
    const calm = tuning.reducedMotion;
    this.background.render(this.renderer, calm ? realDt * 0.25 : realDt, this.heat.value, this.rig.camera.aspect);
    this.post.render(this.scene, this.camera, {
      glow: tuning.glow, calm, tableLook: this.mood, time: this.time, cssHeight: window.innerHeight,
      flash: this.flashNow.copy(this.flashColor).multiplyScalar(this.flashLevel),
    });
  }
}
