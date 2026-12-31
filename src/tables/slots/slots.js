import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { chipsFor } from '../../engine/chips.js';
import { createRng } from '../../engine/rng.js';
import { Slots } from '../../engine/slots.js';
import { ChipPile } from '../../juice/chips.js';
import { CHECKPOINT } from '../../juice/director.js';
import { celebrate } from '../../juice/moments.js';
import { tuning } from '../../juice/tuning.js';
import { TableUi } from '../../ui/tableUi.js';
import { Machine, REEL_X, SLOT } from './machine.js';
import { RULES } from './rules.js';

const { bets: BETS } = CONFIG.slots;
const CHIP_SIZE = 0.62;
const ENOUGH = 0.72; // how far down the lever has to come
const fmt = (n) => n.toLocaleString('en-US');

// Shows what the slot engine decided. The reels only act it out.
export class SlotMachine {
  constructor(stage, { seed, bank, origin, onStand }) {
    Object.assign(this, { stage, bank, origin });
    this.game = new Slots({ rng: createRng((seed ^ 0x51075) >>> 0) });
    this.machine = new Machine();
    this.group = this.machine.group;
    this.group.position.set(origin.x, 0, origin.z);
    stage.scene.add(this.group);
    this.machine.reels.forEach((reel, i) => {
      reel.onPass = () => stage.sound.tick(0.15);
      reel.onLand = () => {
        stage.sound.thud(0.42 + i * 0.08); stage.sound.clack(0.8);
        stage.rig.kick(0.25 + i * 0.12); stage.rig.shake(0.1);
      };
    });

    this.pile = new ChipPile(stage.chips, 0, 1.55, { columns: 5, perColumn: 5 });
    this.bet = BETS[0];
    this.spinning = false; this.active = false; this.grab = null;
    this.ui = new TableUi({ title: 'Slot machine', rules: RULES, onAction: (a) => this.act(a), onStand });
    this.shout = this.ui.createBadge();

    // Drag the lever down, or just tap it
    const { canvas } = stage;
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.free || !this.overLever(e)) return;
      this.grab = { id: e.pointerId, y: e.clientY, moved: 0 };
      this.machine.held = 0;
      if (e.isTrusted) canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.active && !this.grab) canvas.style.cursor = this.free && this.overLever(e) ? 'grab' : '';
      if (!this.grab || e.pointerId !== this.grab.id) return;
      canvas.style.cursor = 'grabbing';
      const k = Math.max(0, Math.min(1, (e.clientY - this.grab.y) / (window.innerHeight * 0.3)));
      if (Math.floor(k * 9) !== Math.floor(this.machine.held * 9)) stage.sound.creak(k);
      this.grab.moved = Math.max(this.grab.moved, k); this.machine.held = k;
      if (k >= ENOUGH) { this.letGo(); this.start(true); }
    });
    const release = (e) => {
      if (!this.grab || e.pointerId !== this.grab.id) return;
      const tapped = this.grab.moved < 0.05 && e.type === 'pointerup';
      this.letGo();
      if (tapped) this.start();
    };
    canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
    stage.actors.push({ step: (dt, time) => { if (this.group.visible) this.machine.step(dt, time); } });
  }

  // On a phone held sideways, stand further back so the buttons don't hide your chips.
  get home() {
    const short = window.innerHeight < 500;
    return {
      position: short ? [0, 2.9, 14] : [0, 3.3, 11.6], look: short ? [0, 1.95, 0] : [0, 2.55, 0],
      // Gentler than at the tables: you end up looking across, not down
      swoop: { leave: [0, -15, -6], arrive: [0, -1, -4], rise: [0, 5, 6] },
    };
  }

  get atStake() { return 0; } // the bet is only spent once the lever is down
  get free() { return this.active && !this.spinning && !this.stage.director.busy; }
  get holdsClick() { return !!this.grab; }

  letGo() { this.grab = null; this.machine.held = null; this.machine.pull.target = 0; this.stage.canvas.style.cursor = ''; }

  overLever(e) {
    const [x, y] = this.onPage(...this.machine.ball(this.tmp).toArray());
    return Math.hypot(e.clientX - x, e.clientY - y) < Math.max(44, window.innerHeight * 0.075);
  }

  // ------------------------------------------------------------- arriving, leaving
  open() {
    this.ui.mount();
    this.stage.chips.size = CHIP_SIZE;
    this.pile.fill(this.bank.chips, 18);
    this.pile.rise();
    this.active = true;
    this.fitBet();
  }

  * close() {
    if (this.grab) this.letGo();
    for (const chip of this.pile.takeAll()) chip.vanish();
    for (const r of this.machine.reels) r.glow.target = 0;
    this.machine.party = 0;
    this.shout.set('');
    this.stage.betHeat = 0; this.stage.canvas.style.cursor = '';
    this.active = false;
    yield 0.22;
    this.stage.chips.size = 1;
  }

  // ------------------------------------------------------------- input
  onKey(code) { if (code === 'Space') this.act('pull'); }

  act(name) {
    if (name === 'pull') { if (!this.stage.director.skip()) this.start(); return; }
    const bet = Number(name.slice(3));
    if (name.startsWith('bet') && this.free && bet <= this.bank.chips) { this.bet = bet; this.stage.sound.chip(3); this.warm(); }
  }

  // Never leave a bet selected that you can't pay for.
  fitBet() { if (this.bet > this.bank.chips) this.bet = BETS.findLast((b) => b <= this.bank.chips) ?? BETS[0]; this.warm(); }
  warm() { this.stage.betHeat = 0.6 * Math.sqrt(Math.min(1, this.bet / Math.max(1, this.bank.chips))); }

  start(byHand = false) { if (this.free && this.bank.chips >= this.bet) this.stage.run(() => this.spin(byHand)); }

  // ------------------------------------------------------------- one spin
  * spin(byHand) {
    const { stage, machine, bank, bet, pile, ui } = this; const { sound, rig } = stage; const { reels } = machine;
    this.spinning = true;
    this.shout.set('');
    for (const r of reels) r.glow.target = 0;
    const result = this.game.spin(bet); // everything after this line is only showing it
    bank.take(bet);

    const paid = pile.pay(bet);
    paid.forEach((chip, i) => { chip.queue = []; chip.at(i * 0.03, () => chip.swoop(...SLOT, 0.2)); chip.at(0.2 + i * 0.03, () => { sound.chip(2); chip.vanish(); }); });
    if (!byHand) { machine.pull.target = 1; sound.creak(0.4); yield 0.2; }
    sound.clack(1); rig.kick(0.35);
    machine.pull.target = 0;
    for (const r of reels) { r.spin(); yield 0.07; }
    yield 0.62;

    for (let i = 0; i < 3; i++) {
      // Two of a kind already? Then the last reel is worth waiting for.
      if (i === 2 && result.symbols[0] === result.symbols[1] && result.symbols[0] !== 'leaf') {
        sound.tension(1.1); stage.heatBoost = 0.3;
        reels[0].glow.target = reels[1].glow.target = 0.45;
        if (!tuning.reducedMotion) rig.pushTo([0.5, 1.9, 1.5], 0.2, 0.7, [0.5, 1.9, 0]);
        yield 1.1;
      }
      reels[i].stop(result.stops[i]);
      yield 0.34;
    }
    yield 0.14;
    stage.heatBoost = 0; rig.goHome();
    for (const r of reels) r.glow.target = 0;
    yield CHECKPOINT;

    const { line, returned, symbols } = result;
    if (line) {
      machine.party = line.pays >= 40 ? 6 : 2;
      const lit = reels.filter((_, i) => symbols[i] === line.symbol);
      lit.forEach((r) => { r.glow.target = 1; r.glow.velocity = 6; });
      symbols.forEach((s, i) => { if (s === line.symbol) stage.particles.burst(REEL_X[i], 1.78, 0.9, 10, { speed: 2.4, up: 1.6, life: 0.5, size: 0.06 }); });
      this.shout.set(`${line.name}! ×${line.pays}`, 'good');
      ui.announce(`${line.name}. You win ${fmt(returned - bet)}.`);
      sound.note(4, 0.2);
      yield 0.25;
      yield* celebrate(stage, { bet, returned, pile, paid: returned, center: [0, 1.5], numberAt: [0, 3.8, 1.5], numberSize: 0.62 });
    } else { ui.announce('No win this time.'); yield 0.12; }
    bank.give(returned);

    const gift = bank.rescue();
    if (gift) {
      ui.say(`Everyone has nights like this. Here are ${gift} chips, on the house.`, 6);
      pile.receiveAll(chipsFor(gift, 6).map((v) => stage.chips.add(v, 2, 1.4, 1.4)), 0.05);
      yield 0.6;
    }
    if (pile.chips.length > 40) yield* pile.tidy(18);
    this.fitBet();
    this.spinning = false;
  }

  // ------------------------------------------------------------- every frame
  update() {
    const { ui, bank } = this;
    ui.setNumber('chips', this.pile.total);
    ui.setNumber('bet', this.bet);
    const have = this.spinning ? Infinity : bank.chips; // so buttons don't flicker during a spin
    ui.setBar(`<div class="chips">${BETS.map((v) => `<button class="chip c${v}" data-do="bet${v}" aria-pressed="${v === this.bet}" aria-label="Bet ${v} chips" ${v > have ? 'disabled' : ''}>${v}</button>`).join('')}</div>
      <div><button class="main" data-do="pull">Pull</button></div>`);
    this.shout.at(...this.onPage(0, 3.02, 0.9));
  }

  onPage(x, y, z) { return this.stage.toScreen(this.spot.set(x + this.origin.x, y, z + this.origin.z)); }

  tmp = new THREE.Vector3();
  spot = new THREE.Vector3();
}
