import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { makeDeck, shuffle } from '../../engine/cards.js';
import { createRng } from '../../engine/rng.js';
import { CardFactory, Deck3D } from '../../juice/cards.js';
import { ChipPile } from '../../juice/chips.js';
import { CHECKPOINT } from '../../juice/director.js';
import { celebrate, revealCard, sweepAway } from '../../juice/moments.js';
import { TABLE, buildBetSpot, buildTable } from '../table3d.js';

const SLOTS = [1.3, -0.95].flatMap((z) => [-2, -1, 0, 1, 2].map((i) => [i * 1.14, z]));
const BET_SPOT = [4.25, 1.2];
const MY_PILE = [-4.2, 1.0];

// Phase 1 playground: all the toys, no rules.
export class Lab {
  constructor(stage) {
    this.stage = stage;
    this.rng = createRng(Date.now());
    this.cards = [];
    stage.scene.add(buildTable(), buildBetSpot(...BET_SPOT));
    this.factory = new CardFactory(stage.renderer);
    for (const c of makeDeck()) this.factory.face(c); // draw all faces up front
    this.deck = new Deck3D(this.factory, 3.75, -1.2);
    stage.scene.add(this.deck.mesh);
    this.reshuffle();
    this.pile = new ChipPile(stage.chips, ...MY_PILE, { columns: 3, perColumn: 8 });
    this.bet = new ChipPile(stage.chips, ...BET_SPOT, { columns: 2, perColumn: 5 });
    for (const v of [500, 100, 100, 100, 50, 50, 50, 10, 10, 10, 10, 10]) this.pile.fill(v);
    stage.actors.push({ step: (dt, time) => { for (const c of this.cards) c.step(dt, time); } });
    this.listen();
  }

  reshuffle() { this.stack = shuffle(makeDeck(), this.rng); this.deck.setCount(this.stack.length); }

  // ------------------------------------------------------------- scripts
  freeSlot() { return SLOTS.findIndex((_, i) => !this.cards.some((c) => c.slot === i)); }

  dealOne(slot, faceUp = true) {
    const card = this.factory.create(this.stack.pop());
    this.deck.setCount(this.stack.length);
    card.slot = slot;
    card.place(this.deck.x, this.deck.top, this.deck.z, this.deck.yaw - 2.4);
    card.throwTo(...SLOTS[slot], { yaw: (Math.random() - 0.5) * 0.05 });
    if (faceUp) card.flipTo(true, 1.5);
    card.onLand = (c, impact) => this.stage.sound.land(Math.min(1, impact / 7));
    this.cards.push(card);
    this.stage.scene.add(card.object);
    this.stage.sound.deal();
    return card;
  }

  * deal(count) {
    if (SLOTS.length - this.cards.filter((c) => c.slot >= 0).length < count) yield* this.gather();
    for (let i = 0; i < count; i++) {
      this.dealOne(this.freeSlot());
      yield CONFIG.cards.dealGap;
    }
    yield 0.35;
    yield CHECKPOINT;
  }

  * gather() {
    const leaving = this.cards.slice();
    for (const card of leaving) {
      card.flipTo(false, 2);
      card.tiltX.target = card.tiltZ.target = card.lift.target = 0;
      card.throwTo(this.deck.x, this.deck.z, { flat: true, floor: this.deck.top, yaw: this.deck.yaw, time: 0.3 });
      card.onLand = null;
      this.stage.sound.deal();
      yield 0.03;
    }
    yield 0.34;
    for (const card of leaving) this.stage.scene.remove(card.object);
    this.cards = this.cards.filter((c) => !leaving.includes(c));
    this.reshuffle();
  }

  * reveal() {
    let card = this.cards.findLast((c) => !c.faceUp);
    if (!card) {
      if (this.freeSlot() < 0) yield* this.gather();
      card = this.dealOne(this.freeSlot(), false);
      yield 0.55;
    }
    yield* revealCard(this.stage, card);
  }

  * tossBet() {
    if (this.bet.chips.length >= 20) yield* sweepAway(this.stage, this.bet);
    if (this.pile.chips.length < 6) this.pile.fill(1000, 20);
    for (const chip of this.pile.takeTop(5).reverse()) {
      this.bet.receive(chip);
      yield 0.07;
    }
    yield 0.65;
    yield CHECKPOINT;
  }

  // bet and returned go through the same tier logic that real games will use.
  * result(bet, returned) {
    if (!this.bet.chips.length) yield* this.tossBet();
    if (returned < bet) { yield* sweepAway(this.stage, this.bet); return; }
    if (!this.cards.length) yield* this.deal(3);
    yield* celebrate(this.stage, { bet, returned, cards: this.cards.filter((c) => c.faceUp).slice(0, 5), pile: this.pile });
    for (const chip of this.bet.takeAll().reverse()) { this.pile.receive(chip); yield 0.05; }
    yield 0.6;
    if (this.pile.chips.length > 64) yield* this.tidyPile();
  }

  // Swap lots of chips for fewer big ones. The total stays the same.
  * tidyPile() {
    const total = this.pile.total;
    for (const chip of this.pile.takeAll()) {
      chip.scale.damping = 1; chip.scale.target = 0;
      chip.at(0.2, () => { chip.dead = true; });
    }
    yield 0.15;
    const from = this.pile.chips.length;
    this.pile.fill(total, 20);
    this.pile.chips.slice(from).forEach((chip) => { chip.scale.snap(0.3); chip.scale.target = 1; chip.y.toss(chip.y.floor, 0.3); });
    yield 0.3;
  }

  // --------------------------------------------------------------- mouse
  listen() {
    const { canvas } = this.stage;
    this.pointer = new THREE.Vector2(9, 9);
    this.ray = new THREE.Raycaster();
    this.point = new THREE.Vector3();
    this.held = null;
    this.hovered = null;
    const move = (e) => this.stage.toPointer(e, this.pointer);

    canvas.addEventListener('pointermove', (e) => {
      move(e);
      if (this.held && Math.hypot(e.clientX - this.held.sx, e.clientY - this.held.sy) > 7) this.held.dragging = true;
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      move(e);
      if (this.stage.director.skip()) return;
      const hit = this.pick();
      if (hit?.card) {
        canvas.setPointerCapture(e.pointerId);
        this.held = { card: hit.card, sx: e.clientX, sy: e.clientY, dragging: false };
      } else if (hit?.deck) this.stage.run(() => this.deal(1));
    });
    const release = () => {
      const held = this.held; this.held = null;
      if (!held) return;
      if (held.dragging) this.throwCard(held.card);
      else { held.card.flipTo(!held.card.faceUp); held.card.lift.velocity += 5; this.stage.sound.flip(); }
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointerleave', () => { if (!this.held) this.pointer.set(9, 9); });
  }

  pick() {
    this.ray.setFromCamera(this.pointer, this.stage.camera);
    const hit = this.ray.intersectObjects([...this.cards.map((c) => c.object), this.deck.mesh], false)[0];
    return hit && { card: hit.object.userData.card, deck: hit.object.userData.deck, point: hit.point };
  }

  throwCard(card) {
    const vx = card.x.velocity; const vz = card.z.velocity;
    const speed = Math.hypot(vx, vz);
    const clamp = (v, max) => Math.max(-max, Math.min(max, v));
    const x = clamp(card.x.value + vx * 0.2, TABLE.width / 2 - 1.1);
    const z = clamp(card.z.value + vz * 0.2, TABLE.depth / 2 - 0.95);
    const under = this.cards.filter((c) => c !== card && Math.abs(c.x.target - x) < 1 && Math.abs(c.z.target - z) < 1.4);
    // A hard throw adds a full spin.
    const spin = speed > 9 ? Math.PI * 2 * -Math.sign(vx || 1) : 0;
    card.height.value += card.lift.value; card.lift.snap(0); card.lift.frequency = 3.6;
    card.tiltX.target = card.tiltZ.target = 0;
    card.throwTo(x, z, { layer: Math.max(0, ...under.map((c) => (c.layer ?? 0) + 1)), yaw: spin + (Math.random() - 0.5) * 0.16, time: 0.38 });
    card.layer = Math.max(0, ...under.map((c) => (c.layer ?? 0) + 1));
    this.stage.sound.deal();
  }

  update() {
    const busy = this.stage.director.busy;
    if (this.held?.dragging) {
      const { card } = this.held;
      this.ray.setFromCamera(this.pointer, this.stage.camera);
      const { origin, direction } = this.ray.ray;
      this.point.copy(origin).addScaledVector(direction, (1 - origin.y) / direction.y);
      card.slot = -1;
      card.x.frequency = card.z.frequency = 3.6;
      card.x.target = this.point.x; card.z.target = this.point.z;
      card.lift.frequency = 3.6; card.lift.target = 0.8;
      const lean = (v) => Math.max(-0.6, Math.min(0.6, v * 0.045));
      card.tiltX.target = lean(card.z.velocity); card.tiltZ.target = -lean(card.x.velocity);
      this.stage.canvas.style.cursor = 'grabbing';
      return;
    }
    const hit = busy ? null : this.pick();
    const card = hit?.card ?? null;
    if (this.hovered && this.hovered !== card && !busy) {
      this.hovered.lift.target = this.hovered.tiltX.target = this.hovered.tiltZ.target = 0;
    }
    this.hovered = card ?? (busy ? this.hovered : null);
    if (card) {
      card.lift.frequency = 3.6;
      card.lift.target = CONFIG.cards.hoverLift;
      card.tiltX.target = (hit.point.z - card.object.position.z) * 0.42;
      card.tiltZ.target = -(hit.point.x - card.object.position.x) * 0.55;
    }
    this.stage.canvas.style.cursor = hit ? 'pointer' : 'default';
  }
}
