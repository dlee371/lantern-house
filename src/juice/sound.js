import { Music } from './music.js';
import { tuning } from './tuning.js';

// Every sound is made on the spot from simple waves and noise. No audio files.
const SCALE = [0, 2, 4, 7, 9]; // a five-note scale: any order sounds pleasant

export class Sound {
  constructor() { this.ctx = null; this.last = {}; this.music = new Music(); }

  // Browsers only allow sound after a click or key press.
  wake() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      const limiter = this.ctx.createDynamicsCompressor();
      this.out.connect(limiter).connect(this.ctx.destination);
      const n = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, n, n);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.music.start(this.ctx, limiter, this.noise);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  // Quiet while the page is in the background
  sleep() { if (this.ctx?.state === 'running') this.ctx.suspend(); }

  // Stops thirty chips landing at once from becoming a roar.
  ready(name, gap) {
    if (!this.ctx || tuning.sound <= 0) return false;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -1) < gap) return false;
    this.last[name] = now;
    this.out.gain.value = tuning.sound;
    return true;
  }

  envelope(volume, length, attack = 0.002, delay = 0) {
    const g = this.ctx.createGain();
    const t = this.ctx.currentTime + delay;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + length);
    g.connect(this.out);
    return g;
  }

  tone(type, from, to, volume, length, attack, delay = 0) {
    const o = this.ctx.createOscillator();
    const t = this.ctx.currentTime + delay;
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length);
    o.connect(this.envelope(volume, length, attack, delay));
    o.start(t); o.stop(t + length + 0.1);
  }

  hiss(filter, from, to, volume, length, attack, sharpness = 1) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = this.ctx.createBiquadFilter();
    const t = this.ctx.currentTime;
    f.type = filter; f.Q.value = sharpness;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + length);
    s.connect(f).connect(this.envelope(volume, length, attack));
    s.start(t, Math.random() * 0.8); s.stop(t + length + 0.1);
  }

  deal() { if (this.ready('deal', 0.03)) this.hiss('bandpass', 1700 + Math.random() * 500, 4200, 0.4, 0.09, 0.012, 0.8); }
  land(hard = 1) {
    if (!this.ready('land', 0.03)) return;
    this.hiss('lowpass', 1500, 300, 0.35 * hard, 0.06);
    this.tone('sine', 170, 90, 0.22 * hard, 0.07);
  }
  flip() { if (this.ready('flip', 0.04)) this.hiss('bandpass', 2600, 1100, 0.35, 0.08, 0.01, 1.2); }
  chip(hard = 1) {
    if (!this.ready('chip', 0.022)) return;
    const f = 2500 + Math.random() * 1100;
    const v = Math.min(0.13, 0.05 + hard * 0.012);
    this.tone('sine', f, f * 0.98, v, 0.07);
    this.tone('sine', f * 1.71, f * 1.69, v * 0.55, 0.045);
    this.hiss('highpass', 4000, 5000, v * 0.6, 0.015);
  }
  // Each step climbs the scale, however many there are.
  note(step, volume = 0.22) {
    if (!this.ready('note', 0.02)) return;
    const f = 330 * 2 ** ((SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12);
    this.tone('triangle', f, f, volume, 0.28);
    this.tone('sine', f * 2, f * 2, volume * 0.35, 0.18);
  }
  thud(power = 1) {
    if (!this.ready('thud', 0.05)) return;
    this.tone('sine', 150, 38, 0.75 * power, 0.38);
    this.hiss('lowpass', 900, 120, 0.55 * power, 0.14);
  }
  tension(length) {
    this.music.dip(length); // the music holds its breath too
    if (!this.ready('tension', 0.2)) return;
    this.tone('triangle', 82, 123, 0.16, length, length * 0.8);
    this.hiss('bandpass', 300, 1400, 0.1, length, length * 0.9, 3);
  }
  chord(size) {
    if (!this.ready('chord', 0.1)) return;
    [0, 4, 7, 12, 16].slice(0, size).forEach((n, i) => this.tone('triangle', 330 * 2 ** (n / 12), 330 * 2 ** (n / 12), 0.15, 0.9, 0.01, i * 0.035));
  }
  fire(length) { if (this.ready('fire', 0.2)) this.hiss('lowpass', 500, 1100, 0.3, length, 0.15, 0.7); }
  // The ball ticking round the track, and clattering into the wheel
  tick(speed) { if (this.ready('tick', 0.03)) { const f = 900 + speed * 900; this.tone('sine', f, f * 0.8, 0.05 + speed * 0.05, 0.035); this.hiss('bandpass', 1500 + speed * 1500, 900, 0.09, 0.09, 0.01, 1.4); } }
  clack(hard) { if (this.ready('clack', 0.03)) { this.tone('triangle', 1300, 700, 0.25 * hard, 0.06); this.hiss('highpass', 2500, 1800, 0.22 * hard, 0.04); this.tone('sine', 220, 120, 0.2 * hard, 0.08); } }
  // Two soft beats, low enough to feel
  heartbeat(power = 1) {
    if (!this.ready('heart', 0.2)) return;
    this.tone('sine', 78, 42, 0.8 * power, 0.16, 0.012);
    this.tone('sine', 66, 36, 0.55 * power, 0.2, 0.012, 0.19);
  }
  // Stiff paper bending
  creak(k) { if (this.ready('creak', 0.055)) this.hiss('bandpass', 700 + k * 900 + Math.random() * 300, 500, 0.1, 0.05, 0.01, 3); }
  step() { if (this.ready('step', 0.08)) { this.hiss('lowpass', 420, 160, 0.13, 0.05); this.tone('sine', 120 + Math.random() * 25, 70, 0.07, 0.05); } }
  // Soft syllables while someone talks
  rev() {
    if (!this.ready('rev', 0.5)) return;
    for (const [from, to, length, wait] of [[60, 210, 0.35, 0], [90, 330, 0.8, 0.4]]) for (const n of [1, 1.51]) this.tone('sawtooth', from * n, to * n, 0.09, length, 0.05, wait);
    this.hiss('lowpass', 300, 1400, 0.25, 1.1, 0.2, 0.8);
  }
  honk(low) { if (this.ready('honk', 0.3)) for (const [f, wait] of [[1, 0], [1, 0.2]]) for (const n of low ? [196, 247] : [330, 415]) this.tone('sawtooth', n * f, n * f * 0.98, 0.07, wait ? 0.32 : 0.12, 0.015, wait); }
  blip() { if (this.ready('blip', 0.05)) { const f = 300 + SCALE[Math.floor(Math.random() * 5)] * 16; this.tone('triangle', f, f * 1.06, 0.08, 0.06, 0.008); } }
  swoop(length, down) {
    if (!this.ready('swoop', 0.2)) return;
    this.hiss('bandpass', down ? 1500 : 260, down ? 220 : 1300, 0.3, length * 0.8, length * 0.25, 0.9);
    this.tone('sine', down ? 260 : 82, down ? 65 : 220, 0.16, length * 0.9, 0.15);
  }
  sweep() { if (this.ready('sweep', 0.1)) this.hiss('bandpass', 1300, 380, 0.25, 0.25, 0.05, 0.8); }
}
