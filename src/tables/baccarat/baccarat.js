import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { Baccarat, SIDES, handPoints } from '../../engine/baccarat.js';
import { chipsFor } from '../../engine/chips.js';
import { createRng } from '../../engine/rng.js';
import { Deck3D } from '../../juice/cards.js';
import { ChipPile } from '../../juice/chips.js';
import { CHECKPOINT } from '../../juice/director.js';
import { celebrate, revealCard, sweepAway } from '../../juice/moments.js';
import { Spring } from '../../juice/springs.js';
import { SqueezeCard } from '../../juice/squeeze.js';
import { TableUi } from '../../ui/tableUi.js';
import { buildTable } from '../table3d.js';
import { RULES } from './rules.js';

const CHIPS = [20, 100, 200, 500];
const CHIP_SIZE = 0.85;
const CARD_Z = -1.2;
const HAND_X = { player: -2.15, banker: 1.95 };
const DISCARD = [-4.6, -1.6];
const NAME = { player: 'Player', banker: 'Banker', tie: 'Tie' };
const PAYS = { player: '1 to 1', banker: '1 to 1, less 5%', tie: '8 to 1' };
const BOX = { // printed betting boxes: middle and size
  player: { x: -2.35, z: 1.1, w: 2.5, d: 1.3, color: '#2f5f9c' },
  tie: { x: 0, z: 1.1, w: 1.8, d: 1.3, color: '#2f7a4d' },
  banker: { x: 2.35, z: 1.1, w: 2.5, d: 1.3, color: '#a3333a' },
};
const TOO_FEW = `Bets here start at ${CONFIG.baccarat.betStep}. Blackjack and roulette take ${CONFIG.blackjack.betStep}, so try one of those.`;
const fmt = (n) => n.toLocaleString('en-US');

function boxMesh(side) {
  const { w, d, color } = BOX[side]; const S = 200;
  const c = document.createElement('canvas'); c.width = w * S; c.height = d * S;
  const g = c.getContext('2d');
  g.fillStyle = color; g.beginPath(); g.roundRect(8, 8, c.width - 16, c.height - 16, 34); g.fill();
  g.strokeStyle = '#f1cf86'; g.lineWidth = 6; g.stroke();
  g.fillStyle = '#fff3dd'; g.textAlign = 'center';
  g.font = '700 66px "Times New Roman", Times, serif'; g.fillText(NAME[side], c.width / 2, 76);
  g.font = '700 32px "Times New Roman", Times, serif'; g.fillText(PAYS[side], c.width / 2, c.height - 26);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map, transparent: true }));
  m.position.set(BOX[side].x, 0.006, BOX[side].z); m.receiveShadow = true;
  return m;
}

// Shows what the baccarat engine decided. It never decides anything itself.
export class BaccaratTable {
  constructor(stage, { seed, bank, origin, onStand, factory }) {
    Object.assign(this, { stage, bank, origin, factory });
    this.home = { position: [0, 9.3, 6.9], look: [0, 0, 0.6] };
    this.game = new Baccarat({ rng: createRng(seed) });
    this.group = buildTable({ felt: '#4c2a4f' });
    this.group.position.set(origin.x, 0, origin.z);
    stage.scene.add(this.group);
    this.boxes = Object.fromEntries(SIDES.map((s) => [s, boxMesh(s)]));
    this.deck = new Deck3D(factory, 4.75, -1.25);
    this.squeeze = new SqueezeCard(factory);
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.95), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { k: { value: 0 } },
      vertexShader: 'varying vec2 v; void main() { v = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 v; uniform float k; void main() { vec2 d = max(abs(v) - vec2(0.62, 0.68), 0.0) / vec2(0.38, 0.32); gl_FragColor = vec4(1.0, 0.72, 0.3, k * pow(max(0.0, 1.0 - length(d)), 1.6)); }',
    }));
    this.halo.visible = false;
    this.group.add(...Object.values(this.boxes), this.deck.mesh);
    stage.set.add(this.squeeze.group, this.halo);
    this.rise = new Spring(0, { frequency: 1.9 });

    this.pile = new ChipPile(stage.chips, 0, 2.55, { columns: 6, perColumn: 6 });
    this.stacks = Object.fromEntries(SIDES.map((s) => [s, new ChipPile(stage.chips, BOX[s].x, BOX[s].z + 0.04, { columns: 1, perColumn: 40 })]));
    this.placed = []; this.lastBets = []; this.queued = [];
    this.chip = 20;
    this.phase = 'betting'; // 'dealing' while cards are out, then 'paying'
    this.active = false;
    this.clearHands();
    this.gone = [];

    this.ui = new TableUi({ title: 'Baccarat', rules: RULES, onAction: (a) => this.act(a), onStand });
    this.badges = { player: this.ui.createBadge(), banker: this.ui.createBadge() };
    this.tip = this.ui.createBadge();
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.felt = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.pointer = null;
    const { canvas } = stage;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => { this.pointer = e; if (this.squeeze.held) this.squeeze.drag(this.aim(e)); });
    canvas.addEventListener('pointerup', () => { if (this.squeeze.held) this.squeeze.release(); });
    canvas.addEventListener('pointercancel', () => { if (this.squeeze.held) this.squeeze.release(); });
    canvas.addEventListener('pointerleave', () => { this.pointer = null; });
    canvas.addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    stage.actors.push({ step: (dt, time) => this.step(dt, time) });
  }

  get atStake() { return 0; } // no choices to make, so leaving just finishes the round
  get tooFew() { return this.bank.chips < CONFIG.baccarat.betStep; }
  get holdsClick() { return this.squeeze.active; } // a press belongs to the card, not to "skip"
  get allCards() { return [...this.hands.player.cards, ...this.hands.banker.cards, ...this.gone]; }

  clearHands() { this.hands = { player: { cards: [], done: false }, banker: { cards: [], done: false } }; }

  step(dt, time) {
    for (const c of this.allCards) c.step(dt, time);
    this.deck.mesh.position.y = (this.rise.step(dt) - 1) * 1.8;
    this.deck.mesh.visible = this.rise.value > 0.02;
    const { squeeze, halo } = this;
    const before = squeeze.amount;
    squeeze.step(dt);
    if (squeeze.active && squeeze.held && Math.abs(squeeze.amount - before) > dt * 0.5) this.stage.sound.creak(squeeze.amount);
    halo.visible = squeeze.active;
    if (halo.visible) {
      halo.position.copy(squeeze.group.position); halo.position.y -= 0.02;
      halo.rotation.copy(squeeze.group.rotation);
      halo.material.uniforms.k.value = (squeeze.held ? 0.35 : 0.75 + 0.2 * Math.sin(time * 4)) * Math.max(0, 1 - squeeze.amount);
    }
  }

  // ------------------------------------------------------------- arriving, leaving
  open() {
    this.ui.mount();
    this.stage.chips.size = CHIP_SIZE;
    this.rise.target = 1;
    this.pile.fill(this.bank.chips, 18);
    this.pile.rise();
    this.stage.sound.deal();
    this.active = true;
  }

  * close() {
    this.queued = []; this.placed = [];
    this.game.clear(); // bets not yet dealt simply go back
    for (const p of [this.pile, ...Object.values(this.stacks)]) for (const chip of p.takeAll()) chip.vanish();
    for (const b of [this.tip, ...Object.values(this.badges)]) b.set('');
    this.stage.betHeat = 0;
    this.stage.canvas.style.cursor = '';
    this.rise.target = 0;
    this.active = false;
    yield* this.clearTable();
    yield 0.22;
    this.stage.chips.size = 1;
  }

  // ------------------------------------------------------------- input
  onKey(code) {
    const name = { Space: 'deal', KeyR: 'repeat', KeyZ: 'undo' }[code];
    if (name) this.act(name);
    const digit = /^Digit([1-4])$/.exec(code);
    if (digit) this.act(`chip${CHIPS[digit[1] - 1]}`);
  }

  act(name) {
    if (name.startsWith('chip')) { this.chip = Number(name.slice(4)); return; }
    if (this.phase === 'dealing') { this.stage.director.skip(); return; }
    this.queued.push(name);
    if (this.phase === 'paying') this.stage.director.skip();
  }

  aim(e) {
    this.ray.setFromCamera(this.stage.toPointer(e, this.ndc), this.stage.camera);
    return this.ray.ray;
  }

  down(e) {
    this.pointer = e;
    if (!this.active) return;
    const { squeeze } = this;
    if (squeeze.active) {
      const at = squeeze.touch(this.aim(e), e.pointerType === 'touch' ? 0.6 : 0.3);
      if (at) { squeeze.hold(at); if (e.isTrusted) this.stage.canvas.setPointerCapture(e.pointerId); }
      return;
    }
    if (this.phase === 'dealing') return;
    const side = this.boxUnder(e);
    if (side) this.act(`${e.button === 2 ? 'take' : 'bet'} ${side}`);
  }

  boxUnder(e) {
    const p = this.aim(e).intersectPlane(this.felt, this.tmp);
    if (!p) return null;
    const x = p.x - this.origin.x; const z = p.z - this.origin.z;
    return SIDES.find((s) => Math.abs(x - BOX[s].x) < BOX[s].w / 2 && Math.abs(z - BOX[s].z) < BOX[s].d / 2) ?? null;
  }

  // Runs an action once nothing is in the way.
  perform(name) {
    const [verb, side] = name.split(' ');
    if (verb === 'bet') this.place(side, this.chip, true);
    else if (verb === 'take') this.takeBack(side);
    else if (verb === 'clear') SIDES.forEach((s) => this.takeBack(s));
    else if (verb === 'undo') { const last = this.placed.pop(); if (last) this.giveBack(last.side, last.amount); }
    else if (verb === 'repeat') this.repeat();
    else if (verb === 'deal') {
      if (this.game.total) this.stage.run(() => this.deal());
      else if (this.tooFew) this.ui.say(TOO_FEW, 4);
      else this.ui.say(this.lastBets.length ? 'Place a bet, or press R to repeat the last one.' : 'Pick a chip, then click Player, Banker or Tie.', 3);
    }
  }

  // ------------------------------------------------------------- betting
  place(side, amount, tell = false) {
    if (amount > this.bank.chips - this.game.total) {
      if (tell) this.ui.say(this.tooFew ? TOO_FEW : 'Not enough chips left for that.', this.tooFew ? 4 : 2);
      return;
    }
    this.game.place(side, amount);
    this.placed.push({ side, amount });
    const stack = this.stacks[side];
    stack.receiveAll(this.pile.pay(amount));
    if (stack.chips.length > 8 && chipsFor(stack.total).length < stack.chips.length) {
      const { total } = stack;
      for (const chip of stack.takeAll()) chip.vanish();
      stack.fill(total);
      for (const chip of stack.chips) chip.y.toss(chip.y.floor, 0.22);
    }
    this.warm();
  }

  giveBack(side, amount) {
    this.game.remove(side, amount);
    this.pile.receiveAll(this.stacks[side].pay(amount), 0.03);
    this.warm();
  }

  takeBack(side) {
    const amount = this.game.bets.get(side);
    if (!amount) return;
    this.giveBack(side, amount);
    this.placed = this.placed.filter((p) => p.side !== side);
  }

  repeat() {
    const cost = this.lastBets.reduce((n, b) => n + b.amount, 0);
    if (!cost) { this.ui.say('Nothing to repeat yet.', 2); return; }
    if (cost > this.bank.chips - this.game.total) { this.ui.say(`Those bets cost ${fmt(cost)}. You don't have enough left.`, 3); return; }
    for (const { side, amount } of this.lastBets) this.place(side, amount);
  }

  warm() { this.stage.betHeat = this.game.total ? 0.6 * Math.sqrt(this.game.total / this.bank.chips) : 0; }

  // ------------------------------------------------------------- cards
  addCard(side, data) {
    const { stage } = this; const hand = this.hands[side];
    const card = this.factory.create(null); // blank until it is turned over
    card.hidden = data; card.shown = false;
    card.place(this.deck.x, this.deck.top, this.deck.z, this.deck.yaw - 2.4);
    hand.cards.push(card);
    card.throwTo(0, CARD_Z, { layer: hand.cards.length - 1, yaw: (Math.random() - 0.5) * 0.03 });
    hand.cards.forEach((c, i) => { c.x.target = HAND_X[side] + (i - (hand.cards.length - 1) / 2) * 1.07; });
    card.onLand = (_, impact) => stage.sound.land(Math.min(1, impact / 7));
    stage.set.add(card.object);
    stage.sound.deal();
    this.deck.setCount(Math.max(4, Math.ceil(52 * (1 - this.game.dealtFraction))));
    return card;
  }

  * turnOver(card) {
    card.setFace(card.hidden, this.factory);
    card.flipTo(true, 2.6); card.lift.velocity += 5;
    this.stage.sound.flip();
    yield 0.24;
    card.shown = true;
  }

  // The moment baccarat is about. The player peels the card as slowly as they
  // like. Space, or the button, turns it over straight away.
  * squeezeCard(card, side) {
    const { stage, squeeze } = this; const { rig, sound, director, particles } = stage;
    const x = card.x.target;
    yield 0.12;
    yield CHECKPOINT; // hurrying the deal must not skip the squeeze as well
    card.x.snap(x); card.z.snap(CARD_Z);
    card.step(0, stage.time);
    squeeze.start(card, card.hidden);
    const mid = x + (HAND_X[side] - x) * 0.45; // close, with the rest of the hand still in view
    rig.moveTo([mid, 3.5, CARD_Z + 2.4], [mid, 0.1, CARD_Z + 0.15], 0.95);
    stage.heatBoost = 0.2;
    // Checked many times a second, so skipping works at any moment
    while (!squeeze.ready && !director.rushing) yield 1 / 60;
    card.setFace(card.hidden, this.factory);
    squeeze.finish();
    card.flipTo(true, 2.2); card.lift.velocity += 3;
    sound.flip();
    yield 0.2;
    card.lift.target = 0; card.lift.velocity = -8;
    yield 0.12;
    card.shown = true;
    sound.thud(0.7); rig.kick(0.8); rig.shake(0.3);
    particles.burst(x, 0.1, CARD_Z, 22, { color: '#ffd9a0', speed: 4, up: 1.4, life: 0.45, size: 0.06, bright: 1.2 });
    stage.heatBoost = 0;
    yield 0.4;
    yield CHECKPOINT;
    rig.goHome(1);
  }

  * clearTable() {
    const leaving = [...this.hands.player.cards, ...this.hands.banker.cards];
    if (this.squeeze.active) this.squeeze.finish();
    this.clearHands();
    if (!leaving.length) return;
    this.gone.push(...leaving);
    leaving.forEach((card, i) => {
      card.onLand = null; card.lift.target = 0; card.scale.target = 1;
      card.flipTo(false, 2.2);
      card.throwTo(...DISCARD, { flat: true, floor: 0.03 + i * 0.025, yaw: 0.2, time: 0.28 });
    });
    this.stage.sound.sweep();
    yield 0.3;
    for (const card of leaving) card.scale.target = 0.2;
    yield 0.12;
    for (const card of leaving) card.remove();
    this.gone = this.gone.filter((c) => !leaving.includes(c));
  }

  // ------------------------------------------------------------- the round
  * deal() {
    if (this.phase !== 'betting' || !this.game.total) return;
    const { stage, bank, game, ui } = this;
    this.phase = 'dealing';
    this.lastBets = [...game.bets].map(([side, amount]) => ({ side, amount }));
    this.placed = [];
    // You squeeze the cards of the side you backed most
    const mine = (game.bets.get('banker') ?? 0) > (game.bets.get('player') ?? 0) ? 'banker' : 'player';
    const other = mine === 'player' ? 'banker' : 'player';
    const events = game.deal(); // everything after this line is only showing it
    const result = events.at(-1);
    bank.take(result.bet);
    yield* this.clearTable();

    if (events[0].type === 'shuffle') {
      ui.say('Fresh cards. The deck was shuffled.');
      for (let i = 0; i < 6; i++) { stage.sound.flip(); yield 0.05; }
    }
    for (const e of events.filter((e) => e.type === 'card' && !e.third)) { this.addCard(e.to, e.card); yield 0.13; }
    yield 0.4;
    yield CHECKPOINT;
    for (const card of this.hands[other].cards) yield* this.turnOver(card);
    yield* this.turnOver(this.hands[mine].cards[0]);
    yield 0.15;
    yield* this.squeezeCard(this.hands[mine].cards[1], mine);
    if (result.natural) { ui.say(`${Math.max(result.player, result.banker)} in two cards. The round ends here.`, 2.5); yield 0.3; }

    for (const e of events.filter((e) => e.third)) {
      yield 0.25;
      const card = this.addCard(e.to, e.card);
      yield 0.5;
      if (e.to === mine) yield* this.squeezeCard(card, mine);
      else { card.setFace(card.hidden, this.factory); yield* revealCard(stage, card, 0.7); card.shown = true; }
    }
    yield 0.15;
    this.phase = 'paying';
    yield* this.settle(result);
    this.phase = 'betting';
  }

  * settle({ winner, player, banker, bets, bet, returned }) {
    const { stage, bank, pile, ui, stacks } = this;
    for (const side of ['player', 'banker']) Object.assign(this.hands[side], { done: true, won: side === winner });
    const profit = returned - bet;
    const name = winner === 'tie' ? `A tie, ${player} each` : `${NAME[winner]} wins, ${Math.max(player, banker)} to ${Math.min(player, banker)}`;
    const words = profit > 0 ? `You win ${fmt(profit)}.` : profit === 0 ? 'Your bet comes back.' : returned ? `${fmt(returned)} of your ${fmt(bet)} comes back.` : '';
    ui.say(profit > 0 ? `${name}!` : `${name}. ${words}`, 3.5);
    ui.announce(`${name}. ${words}`);

    const lost = bets.filter((b) => !b.returned).flatMap((b) => stacks[b.side].takeAll());
    if (lost.length) yield* sweepAway(stage, { takeAll: () => lost });
    const back = bets.filter((b) => b.returned);
    const winnings = back.reduce((n, b) => n + b.returned - b.amount, 0);
    const cards = winner === 'tie' ? [] : this.hands[winner].cards;
    if (profit > 0) yield* celebrate(stage, { bet, returned, cards, pile, paid: winnings, center: [0, 0.4], numberAt: [0, 1.5, 0.7], numberSize: 0.85 });
    else if (winnings) { this.fromDealer(winnings); yield 0.5; }
    pile.receiveAll(back.flatMap((b) => stacks[b.side].takeAll()), 0.03);
    bank.give(returned);

    const gift = bank.rescue();
    if (gift) {
      ui.say(`Everyone has nights like this. Here are ${gift} chips, on the house.`, 6);
      this.fromDealer(gift);
      yield 0.6;
    }
    if (this.tooFew) ui.say(TOO_FEW, 6);
    this.warm();
    yield 0.35;
    if (pile.chips.length > 34) yield* pile.tidy(18);
  }

  fromDealer(amount) {
    this.pile.receiveAll(chipsFor(amount, 5).map((v) => this.stage.chips.add(v, 0, 0.3, -2.9)), 0.05);
  }

  // ------------------------------------------------------------- every frame
  update() {
    const { ui, game, stage, squeeze } = this;
    while (this.phase === 'betting' && !stage.director.busy && this.queued.length) this.perform(this.queued.shift());

    ui.setNumber('chips', this.pile.total);
    ui.setNumber('bet', SIDES.reduce((n, s) => n + this.stacks[s].total, 0));
    if (squeeze.active) {
      ui.setBar('<div><span class="cue">Drag a corner of the card to peek</span><button class="main" data-do="deal">Turn it over</button></div>');
    } else {
      const free = this.phase === 'betting'; const off = (yes) => (yes ? 'disabled' : '');
      ui.setBar(`<div class="chips">${CHIPS.map((v) => `<button class="chip c${v}" data-do="chip${v}" aria-pressed="${v === this.chip}" aria-label="Use ${v} chips">${v}</button>`).join('')}</div>
        <div><button data-do="undo" ${off(!free || !this.placed.length)}>Undo</button><button data-do="clear" ${off(!free || !game.total)}>Clear</button><button data-do="repeat" ${off(!free || !this.lastBets.length)}>Repeat</button><button class="main" data-do="deal" ${off(!free || !game.total)}>Deal</button></div>`);
    }

    const side = this.phase === 'betting' && this.pointer ? this.boxUnder(this.pointer) : null;
    for (const s of SIDES) this.boxes[s].material.color.setScalar(s === side ? 1.35 : 1);
    stage.canvas.style.cursor = squeeze.held ? 'grabbing' : squeeze.active ? 'grab' : side ? 'pointer' : '';
    const amount = side && game.bets.get(side);
    this.tip.set(amount ? `${fmt(amount)} on ${NAME[side]}` : '', 'tip');
    if (amount) this.tip.at(...this.onPage(BOX[side].x, 0.05, BOX[side].z - 0.95));

    for (const s of ['player', 'banker']) {
      const hand = this.hands[s]; const up = hand.cards.filter((c) => c.shown);
      const middle = hand.cards.reduce((n, c) => n + c.x.value, 0) / Math.max(1, hand.cards.length);
      const [x, y] = this.onPage(middle, 0.1, CARD_Z - 1.34);
      // Up close, the other hand can slide under the buttons in the top corners
      const clear = !squeeze.active || (x > 190 && x < window.innerWidth - 150);
      this.badges[s].set(up.length && clear ? `${NAME[s]} ${handPoints(up.map((c) => c.hidden))}` : '', hand.won ? 'good' : hand.done ? 'done' : '');
      this.badges[s].at(x, y);
    }
  }

  onPage(x, y, z) { return this.stage.toScreen(this.tmp.set(x + this.origin.x, y, z + this.origin.z)); }

  tmp = new THREE.Vector3();
}
