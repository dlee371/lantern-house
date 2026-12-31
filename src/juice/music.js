import { BPM, STEPS, barNotes } from './song.js';
import { tuning } from './tuning.js';

const STEP = 60 / BPM / 4; // seconds
const AHEAD = 0.35; // notes are handed over this early, so a slow frame is never heard
const LAYERS = ['village', 'table', 'festival'];
const pitch = (note) => 440 * 2 ** ((note - 69) / 12);

// Plays the song from song.js with simple waves. Layers fade in and out while
// the beat carries on, so sitting down never cuts the music.
export class Music {
  constructor() { this.ctx = null; this.layer = 'village'; this.hush = 1; this.low = 1; }

  start(ctx, out, noise) {
    if (this.ctx) return;
    Object.assign(this, { ctx, noise });
    this.out = ctx.createGain(); this.out.gain.value = 0;
    this.out.connect(out);
    this.buses = Object.fromEntries(LAYERS.map((name) => {
      const g = ctx.createGain(); g.gain.value = name === this.layer ? 1 : 0; g.connect(this.out);
      return [name, g];
    }));
    this.step = 0; this.next = ctx.currentTime + 0.1;
    this.follow();
    this.timer = setInterval(() => this.tick(), 90);
  }

  // Which layer should be heard: 'village', 'table' or 'festival'.
  play(layer) { if (layer !== this.layer) { this.layer = layer; this.follow(); } }

  // 0 = silent, 1 = normal. Held down for a whole big moment.
  duck(k) { if (k !== this.hush) { this.hush = k; this.follow(); } }

  // Softer for a few seconds, then back.
  dip(seconds) {
    this.low = 0.3; this.follow();
    clearTimeout(this.rise);
    this.rise = setTimeout(() => { this.low = 1; this.follow(); }, seconds * 1000);
  }

  follow() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.volume = tuning.music;
    this.out.gain.setTargetAtTime(tuning.music * 0.5 * this.hush * this.low, t, 0.25);
    for (const name of LAYERS) this.buses[name].gain.setTargetAtTime(name === this.layer ? 1 : 0, t, name === this.layer ? 0.5 : 0.35);
  }

  tick() {
    const { ctx } = this;
    if (ctx.state !== 'running') return;
    if (this.volume !== tuning.music) this.follow();
    if (this.next < ctx.currentTime - 0.2) this.next = ctx.currentTime + 0.05; // the page was asleep
    while (this.next < ctx.currentTime + AHEAD) {
      if (tuning.music > 0) this.playStep(this.step, this.next);
      this.step++; this.next += STEP;
    }
  }

  playStep(step, at) {
    const bar = Math.floor(step / STEPS); const s = step % STEPS;
    for (const name of LAYERS) {
      if (name !== this.layer && this.buses[name].gain.value < 0.02) continue;
      for (const n of barNotes(name, bar)) if (n.step === s) this[n.voice](this.buses[name], at, pitch(n.note), n.length * STEP, n.loud);
    }
  }

  // ------------------------------------------------------------- instruments
  gain(bus, at, loud, attack, length, release) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(loud, at + attack);
    g.gain.setTargetAtTime(0.0001, at + Math.max(attack, length), release);
    g.connect(bus);
    return g;
  }

  osc(type, freq, at, end, to, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    o.connect(to); o.start(at); o.stop(end);
    return o;
  }

  filter(type, freq, to) { const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.connect(to); return f; }

  pad(bus, at, f, length, loud) {
    const g = this.filter('lowpass', 900, this.gain(bus, at, loud * 0.075, 0.5, length, 0.35));
    this.osc('triangle', f, at, at + length + 1.6, g, -5); this.osc('sawtooth', f, at, at + length + 1.6, g, 6);
  }
  bass(bus, at, f, length, loud) { this.osc('sine', f, at, at + length + 0.6, this.gain(bus, at, loud * 0.3, 0.02, length * 0.6, 0.12)); }
  // A plucked string: bright at first, then quickly soft
  pluck(bus, at, f, length, loud) {
    const g = this.gain(bus, at, loud * 0.17, 0.006, 0.01, 0.2 + length * 0.25);
    const end = at + 1.4 + length;
    this.osc('triangle', f, at, end, g);
    this.osc('sine', f * 2, at, at + 0.7, this.gain(bus, at, loud * 0.045, 0.004, 0.01, 0.09));
  }
  bell(bus, at, f, length, loud) {
    this.osc('sine', f, at, at + 2.4, this.gain(bus, at, loud * 0.09, 0.004, 0.01, 0.45));
    this.osc('sine', f * 2.76, at, at + 0.9, this.gain(bus, at, loud * 0.03, 0.003, 0.01, 0.13));
  }
  pulse(bus, at, f, length, loud) {
    this.osc('sawtooth', f, at, at + length + 0.4, this.filter('lowpass', 320, this.gain(bus, at, loud * 0.24, 0.008, length * 0.5, 0.05)));
  }
  mute(bus, at, f, length, loud) { this.osc('triangle', f, at, at + 0.6, this.filter('lowpass', 1400, this.gain(bus, at, loud * 0.15, 0.004, 0.02, 0.07))); }
  kick(bus, at, f, length, loud) {
    const o = this.osc('sine', 110, at, at + 0.4, this.gain(bus, at, loud * 0.42, 0.004, 0.03, 0.07));
    o.frequency.setValueAtTime(110, at); o.frequency.exponentialRampToValueAtTime(44, at + 0.12);
  }
  air(bus, at, type, freq, loud, release) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    s.connect(this.filter(type, freq, this.gain(bus, at, loud, 0.004, 0.01, release)));
    s.start(at, (at * 7.3) % 0.8); s.stop(at + 0.5);
  }
  brush(bus, at, f, length, loud) { this.air(bus, at, 'bandpass', 1900, loud * 0.16, 0.05); }
  hat(bus, at, f, length, loud) { this.air(bus, at, 'highpass', 7000, loud * 0.09, 0.02); }
}
