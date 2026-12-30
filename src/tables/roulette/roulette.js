import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { chipsFor } from '../../engine/chips.js';
import { createRng } from '../../engine/rng.js';
import { BETS, Roulette, colorOf } from '../../engine/roulette.js';
import { ChipPile } from '../../juice/chips.js';
import { CHECKPOINT } from '../../juice/director.js';
import { celebrate, sweepAway } from '../../juice/moments.js';
import { Spring } from '../../juice/springs.js';
import { tuning } from '../../juice/tuning.js';
import { TableUi } from '../../ui/tableUi.js';
import { buildTable } from '../table3d.js';
import { betAt, cellOf, spotOf } from './board.js';
import { Layout3D } from './layout3d.js';
import { RULES } from './rules.js';
import { SPIN_TIME } from './spinPath.js';
import { WHEEL_AT, Wheel } from './wheel.js';

const CHIPS = [10, 50, 100, 500];
const CHIP_SIZE = 0.58; // small enough to sit on one number
const STACK = 6; // more chips than this on one bet are swapped for bigger ones
const CENTER = [2.1, 0]; // middle of the betting area
const OVERVIEW = { position: [WHEEL_AT[0], 6.6, 3.5], look: [WHEEL_AT[0], 0.2, 0] };
const smooth = (k) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
const fmt = (n) => n.toLocaleString('en-US');

// Shows what the roulette engine decided. It never decides anything itself.
export class RouletteTable {
  constructor(stage, { seed, bank, origin, onStand }) {
    Object.assign(this, { stage, bank, origin });
    this.home = { position: [1.35, 7.5, 5.7], look: [1.35, 0, 0.5] };
    this.game = new Roulette({ rng: createRng(seed) });
    console.info(`Roulette seed ${seed}.`);

    this.group = buildTable({ felt: '#1d4f5e' });
    this.group.position.set(origin.x, 0, origin.z);
    this.wheel = new Wheel();
    this.layout = new Layout3D();
    this.group.add(this.wheel.group, this.layout.group);
    stage.scene.add(this.group);
    this.wheel.onTick = (u) => stage.sound.tick(1 - u);
    this.wheel.onHit = (i) => {
      stage.sound.clack(1 - i * 0.3);
      if (i === 0) { const p = this.wheel.ball.position; stage.particles.burst(p.x + WHEEL_AT[0], p.y, p.z + WHEEL_AT[1], 12, { color: '#ffe3b0', speed: 1.6, up: 1.6, life: 0.4, size: 0.045 }); }
    };

    this.pile = new ChipPile(stage.chips, 2.2, 2.42, { columns: 8, perColumn: 6 });
    this.stacks = new Map(); // bet id -> ChipPile
    this.placed = []; // for undo: [{ id, amount }]
    this.lastBets = [];
    this.chip = 10;
    this.phase = 'betting'; // 'spinning' while the ball rolls, then 'paying'
    this.queued = [];
    this.active = false;
    this.winners = null;
    this.ride = new Spring(0, { frequency: 0.55, damping: 1 }); // 0 = normal camera, 1 = with the ball
    this.markerY = new Spring(0, { frequency: 2.6 });

    this.ui = new TableUi({ title: 'Roulette', rules: RULES, onAction: (a) => this.act(a), onStand, extra: '<div class="history" id="history" aria-label="Last ten results"></div>' });
    this.tip = this.ui.createBadge();
    this.result = this.ui.createBadge();
    this.pointer = null;
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.felt = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    stage.canvas.addEventListener('pointermove', (e) => { this.pointer = e; });
    stage.canvas.addEventListener('pointerleave', () => { this.pointer = null; });
    // A mouse bets on press. A finger hides what is under it, so it can slide to
    // the right spot, watch the lit numbers, and bet when it lifts.
    stage.canvas.addEventListener('pointerdown', (e) => {
      this.pointer = e;
      if (!this.active) return;
      if (e.pointerType === 'touch') this.touching = this.phase !== 'spinning'; else this.click(e);
    });
    stage.canvas.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'touch') return;
      if (this.active && this.touching) this.click(e);
      this.touching = false; this.pointer = null;
    });
    stage.canvas.addEventListener('pointercancel', () => { this.touching = false; this.pointer = null; });
    stage.canvas.addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    stage.actors.push({ step: (dt) => this.step(dt) });
  }

  get atStake() { return 0; } // bets not yet spun still belong to the player

  step(dt) {
    this.wheel.step(dt);
    if (!this.active) return;
    const { rig } = this.stage;
    this.ride.step(dt);
    this.layout.marker.position.y = this.markerY.step(dt);
    const k = this.ride.value;
    if (k < 0.002 || this.leaving) { if (!this.leaving) rig.override = null; return; }
    // Blend from the normal camera to one that travels with the ball
    const with_ = this.wheel.ridingCamera(smooth((this.wheel.t / SPIN_TIME - 0.55) / 0.35));
    const mix = (springs, to, o) => springs.map((s, i) => s.value + (to[i] - s.value) * k + o[i]);
    const o = [this.origin.x, 0, this.origin.z];
    rig.override = { position: mix(rig.pos, with_.position, o), look: mix(rig.look, with_.look, o) };
  }

  // ------------------------------------------------------------- arriving, leaving
  open() {
    this.ui.mount();
    this.leaving = false;
    this.stage.chips.size = CHIP_SIZE;
    this.pile.fill(this.bank.chips, 20);
    this.pile.rise();
    this.active = true;
    this.showHistory();
  }

  * close() {
    this.leaving = true;
    this.ride.snap(0);
    this.queued = [];
    this.game.clear(); // unspun bets simply go back
    this.placed = [];
    for (const s of this.stacks.values()) for (const chip of s.takeAll()) chip.vanish();
    this.stacks.clear();
    for (const chip of this.pile.takeAll()) chip.vanish();
    this.layout.light(null, []);
    this.layout.marker.visible = false;
    this.winners = null;
    this.tip.set(''); this.result.set('');
    this.stage.betHeat = 0;
    this.stage.canvas.style.cursor = '';
    this.active = false;
    yield 0.22;
    this.stage.chips.size = 1;
  }

  // ------------------------------------------------------------- input
  onKey(code) {
    const name = { Space: 'spin', KeyR: 'repeat', KeyZ: 'undo' }[code];
    if (name) this.act(name);
    const digit = /^Digit([1-4])$/.exec(code);
    if (digit) this.act(`chip${CHIPS[digit[1] - 1]}`);
  }

  act(name) {
    if (name.startsWith('chip')) { this.chip = Number(name.slice(4)); return; }
    if (this.phase === 'spinning') { this.stage.director.skip(); return; }
    this.queued.push(name);
    if (this.phase === 'paying') this.stage.director.skip();
  }

  click(e) {
    if (this.phase === 'spinning') return; // the click already means "skip"
    const id = this.betUnder(e);
    if (id) this.act(`${e.button === 2 ? 'take' : 'bet'} ${id}`);
  }

  // Runs an action once nothing is in the way.
  perform(name) {
    const [verb, id] = name.split(' ');
    if (verb === 'bet') this.place(id, this.chip, true);
    else if (verb === 'take') this.takeBack(id);
    else if (verb === 'undo') this.undo();
    else if (verb === 'clear') for (const bet of [...this.game.bets.keys()]) this.takeBack(bet);
    else if (verb === 'repeat') this.repeat();
    else if (verb === 'spin') {
      if (!this.game.total) this.ui.say(this.lastBets.length ? 'Place a bet, or press R to repeat the last ones.' : 'Pick a chip, then click the table to place a bet.', 3);
      else this.stage.run(() => this.spin());
    }
  }

  betUnder(e) {
    this.ray.setFromCamera(this.stage.toPointer(e, this.ndc), this.stage.camera);
    const p = this.ray.ray.intersectPlane(this.felt, this.tmp);
    return p && betAt(p.x - this.origin.x, p.z - this.origin.z);
  }

  // ------------------------------------------------------------- betting
  place(id, amount, tell = false) {
    if (amount > this.bank.chips - this.game.total) {
      if (tell) this.ui.say('Not enough chips left for that.', 2);
      return false;
    }
    this.forgetResult();
    this.game.place(id, amount);
    this.placed.push({ id, amount });
    if (!this.stacks.has(id)) { const { x, z } = spotOf(id); this.stacks.set(id, new ChipPile(this.stage.chips, x, z, { columns: 1, perColumn: 40 })); }
    const stack = this.stacks.get(id);
    stack.receiveAll(this.pile.pay(amount));
    if (stack.chips.length > STACK && chipsFor(stack.total).length < stack.chips.length) {
      const { total } = stack;
      for (const chip of stack.takeAll()) chip.vanish();
      stack.fill(total);
      for (const chip of stack.chips) chip.y.toss(chip.y.floor, 0.22);
    }
    this.warm();
    return true;
  }

  giveBack(id, amount) {
    const stack = this.stacks.get(id);
    this.game.remove(id, amount);
    this.pile.receiveAll(stack.pay(amount), 0.03);
    if (!stack.chips.length) this.stacks.delete(id);
    this.warm();
  }

  takeBack(id) {
    const amount = this.game.bets.get(id);
    if (!amount) return;
    this.giveBack(id, amount);
    this.placed = this.placed.filter((p) => p.id !== id);
  }

  undo() { const last = this.placed.pop(); if (last) this.giveBack(last.id, last.amount); }

  repeat() {
    const cost = this.lastBets.reduce((n, b) => n + b.amount, 0);
    if (!cost) { this.ui.say('Nothing to repeat yet.', 2); return; }
    if (cost > this.bank.chips - this.game.total) { this.ui.say(`Those bets cost ${fmt(cost)}. You don't have enough left.`, 3); return; }
    for (const { id, amount } of this.lastBets) this.place(id, amount);
  }

  // The room warms up with how much of your money is at stake
  warm() { this.stage.betHeat = this.game.total ? 0.6 * Math.sqrt(this.game.total / this.bank.chips) : 0; }

  forgetResult() {
    if (this.winners) { this.winners = null; this.result.set(''); this.layout.marker.visible = false; }
  }

  // ------------------------------------------------------------- the spin
  * spin() {
    if (this.phase !== 'betting' || !this.game.total) return;
    const { stage, wheel, bank, game, ui } = this;
    const { rig, sound } = stage;
    this.forgetResult();
    this.phase = 'spinning';
    this.lastBets = [...game.bets].map(([id, amount]) => ({ id, amount }));
    this.placed = [];
    const spun = game.spin(); // everything after this line is only showing it
    bank.take(spun.bet);

    // 1. Lean over the wheel as the ball is thrown in
    wheel.spin(spun.number);
    rig.moveTo(OVERVIEW.position, OVERVIEW.look, 0.75);
    sound.deal();
    yield SPIN_TIME * 0.3;
    // 2. Drop down behind the ball and ride with it
    if (!tuning.reducedMotion) this.ride.target = 1;
    yield SPIN_TIME * 0.32;
    // 3. It leaves the track. Hold on until it settles.
    sound.tension(SPIN_TIME * 0.3);
    stage.heatBoost = 0.25;
    yield SPIN_TIME * 0.38 + 0.03;
    sound.thud(0.45);
    rig.kick(0.5);
    this.winners = spun;
    this.showHistory();
    yield CHECKPOINT;
    yield 0.75;
    yield CHECKPOINT;

    // 4. Back to the bets
    this.phase = 'paying';
    this.ride.target = 0;
    stage.heatBoost = 0;
    rig.goHome(1);
    const cell = cellOf(spun.number);
    const { marker } = this.layout;
    marker.position.set(cell.x, 1.6, cell.z - cell.d / 2 + 0.13); // far edge, so the number stays readable
    this.markerY.snap(1.8); this.markerY.target = 0.01;
    marker.visible = true;
    yield 0.6;
    sound.land(1);
    yield* this.settle(spun);
    this.phase = 'betting';
  }

  * settle({ number, color, bets, bet, returned }) {
    const { stage, bank, pile, ui, stacks } = this;
    const name = number === 0 ? 'Zero' : `${number} ${color}`;
    const profit = returned - bet;
    const words = profit > 0 ? `You win ${fmt(profit)}.` : profit === 0 ? 'You break even.' : returned ? `${fmt(returned)} of your ${fmt(bet)} comes back.` : `No win this time.`;
    ui.say(profit > 0 ? `${name}!` : `${name}. ${words}`, 3); // a win is counted up on the table
    ui.announce(`${name}. ${words}`);

    const lost = bets.filter((b) => !b.returned).flatMap((b) => stacks.get(b.id).takeAll());
    if (lost.length) yield* sweepAway(stage, { takeAll: () => lost });

    const won = bets.filter((b) => b.returned);
    won.forEach((b, i) => {
      for (const chip of stacks.get(b.id).chips) chip.at(i * 0.08, () => chip.y.toss(chip.y.floor, 0.34));
      const { x, z } = spotOf(b.id);
      stage.particles.burst(x, 0.3, z, 10, { speed: 2, up: 2.2, life: 0.5, size: 0.05 });
    });
    if (won.length) yield 0.3;
    const winnings = won.reduce((n, b) => n + b.returned - b.amount, 0);
    if (profit > 0) yield* celebrate(stage, { bet, returned, pile, paid: winnings, center: CENTER, numberAt: [CENTER[0], 1.2, 0.35], numberSize: 0.68 });
    else if (winnings) { this.fromDealer(winnings); yield 0.5; }
    pile.receiveAll(won.flatMap((b) => stacks.get(b.id).takeAll()), 0.03);
    stacks.clear();
    bank.give(returned);

    const gift = bank.rescue();
    if (gift) {
      ui.say(`Everyone has nights like this. Here are ${gift} chips, on the house.`, 6);
      this.fromDealer(gift);
      yield 0.6;
    }
    this.warm();
    yield 0.35;
    if (pile.chips.length > 40) yield* pile.tidy(20);
  }

  fromDealer(amount) {
    this.pile.receiveAll(chipsFor(amount, 5).map((v) => this.stage.chips.add(v, CENTER[0], 0.3, -2.9)), 0.05);
  }

  // ------------------------------------------------------------- every frame
  showHistory() {
    const el = document.getElementById('history');
    if (el) el.innerHTML = `<span>Last 10 spins</span><ol>${this.game.history.map((n) => `<li class="${colorOf(n)}">${n}</li>`).join('')}</ol>`;
  }

  update() {
    const { ui, game, stage, wheel } = this;
    if (this.phase === 'betting' && !stage.director.busy) while (this.queued.length && this.phase === 'betting' && !stage.director.busy) this.perform(this.queued.shift());

    let onTable = 0;
    for (const s of this.stacks.values()) onTable += s.total;
    ui.setNumber('chips', this.pile.total);
    ui.setNumber('bet', onTable);
    const free = this.phase === 'betting';
    const off = (yes) => (yes ? 'disabled' : '');
    ui.setBar(`<div class="chips">${CHIPS.map((v) => `<button class="chip c${v}" data-do="chip${v}" aria-pressed="${v === this.chip}" aria-label="Use ${v} chips">${v}</button>`).join('')}</div>
      <div><button data-do="undo" ${off(!free || !this.placed.length)}>Undo</button><button data-do="clear" ${off(!free || !game.total)}>Clear</button><button data-do="repeat" ${off(!free || !this.lastBets.length)}>Repeat</button><button class="main" data-do="spin" ${off(!free || !game.total)}>Spin</button></div>`);

    const id = free && this.pointer ? this.betUnder(this.pointer) : null;
    stage.canvas.style.cursor = id ? 'pointer' : '';
    if (id) {
      const bet = BETS.get(id); const spot = spotOf(id); const amount = game.bets.get(id);
      this.layout.light(id, bet.numbers);
      this.tip.set(`${bet.label} · pays ${bet.pays} to 1${amount ? ` · ${fmt(amount)} bet` : ''}`, 'tip');
      this.tip.at(...this.onPage(spot.x, 0.1, spot.z, -46));
    } else {
      this.tip.set('');
      const w = this.winners;
      this.layout.light(null, w && this.phase !== 'spinning' ? [w.number] : []);
    }
    if (this.winners && this.phase === 'spinning') {
      const { number, color } = this.winners; const p = wheel.ball.position;
      this.result.set(number === 0 ? '0' : `${number} ${color}`, `number ${color}`);
      this.result.at(...this.onPage(p.x + WHEEL_AT[0], p.y + 0.2, p.z + WHEEL_AT[1], -58));
    } else this.result.set('');
  }

  onPage(x, y, z, up = 0) {
    const [px, py] = this.stage.toScreen(this.tmp.set(x + this.origin.x, y, z + this.origin.z));
    return [px, py + up];
  }

  tmp = new THREE.Vector3();
}
