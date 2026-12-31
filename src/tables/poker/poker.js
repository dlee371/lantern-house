import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { chipsFor } from '../../engine/chips.js';
import { PokerNight } from '../../engine/night.js';
import { Poker } from '../../engine/poker.js';
import { describe, scoreHand } from '../../engine/pokerHands.js';
import { createRng } from '../../engine/rng.js';
import { Notes, decide } from '../../engine/villagers.js';
import { Deck3D } from '../../juice/cards.js';
import { ChipPile } from '../../juice/chips.js';
import { CHECKPOINT } from '../../juice/director.js';
import { celebrate, revealCard } from '../../juice/moments.js';
import { Spring } from '../../juice/springs.js';
import { tuning } from '../../juice/tuning.js';
import { TableUi } from '../../ui/tableUi.js';
import { SEATS } from '../../world/layout.js';
import { LOOKS, Villager } from '../../world/villager.js';
import { buildTable } from '../table3d.js';
import { RULES } from './rules.js';

const { villagers: WHO, bigBlind: BLIND, buyIn: BUY_IN } = CONFIG.poker;
const CHIP_SIZE = 0.72;
const ME = 0; // villagers sit in seats 1 to 4, clockwise from you
// The cards you read are bigger on a phone
const small = () => window.innerHeight <= 500;
const sizes = () => (small() ? { mine: 1.42, myGap: 1.48, myZ: 2.0, board: 1.08, gap: 1.14, z: 0.08 } : { mine: 1.12, myGap: 1.18, myZ: 2.2, board: 0.92, gap: 1, z: -0.22 });
const SMALL = 0.62; // villagers' cards, until they are shown
// Where everything of each seat goes on the felt
const SPOT = [
  { cards: [0, 2.2], pile: [2.75, 2.2], bet: [0, 0.86], button: [-1.75, 2.55] },
  { cards: [-4.55, 0.35], pile: [-4.6, -0.95], bet: [-3.35, 0.75], button: [-4.1, 1.5] },
  { cards: [-2.55, -2.3], pile: [-4.15, -2.2], bet: [-1.6, -1.6], button: [-1.35, -2.75] },
  { cards: [2.55, -2.3], pile: [4.15, -2.2], bet: [1.6, -1.6], button: [1.35, -2.75] },
  { cards: [4.55, 0.35], pile: [4.6, -0.95], bet: [3.35, 0.75], button: [4.1, 1.5] },
];
const POT = [0, -1.75];
const DECK = [-4.0, 2.1];
const fmt = (n) => n.toLocaleString('en-US');
const nameOf = (seat) => (seat === ME ? 'You' : WHO[seat - 1].name);
const lower = (s) => s[0].toLowerCase() + s.slice(1);

function buildButton() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fff6e2'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#5b1425'; g.font = '700 88px "Times New Roman", Times, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('D', 64, 70);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const side = new THREE.MeshLambertMaterial({ color: '#e2d2ae' });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 28), [side, new THREE.MeshLambertMaterial({ map }), side]);
  m.rotation.y = Math.PI / 2;
  m.position.y = 0.04; m.castShadow = m.receiveShadow = true;
  return m;
}

function buildStool(x, z) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.5, 1.6, 20), new THREE.MeshLambertMaterial({ color: '#6b3a24' }));
  m.position.set(x, -1.6, z);
  return m;
}

// Shows what the poker engine decided, and asks the villagers for their moves.
export class PokerTable {
  constructor(stage, { seed, bank, origin, onStand, factory, progress = null, onNightWon = () => {} }) {
    Object.assign(this, { stage, bank, origin, factory, progress, onNightWon });
    this.night = progress?.night ? new PokerNight(progress.night) : null; // a poker night you left halfway
    this.nightEnd = null;
    this.home = { position: [0, 11.2, 8.7], look: [0, 0, -0.35] };
    this.game = new Poker({ rng: createRng(seed), chips: [0, ...WHO.map(() => BUY_IN)] });
    this.mind = createRng((seed ^ 0x9e3779b9) >>> 0); // villagers' own dice, separate from the deck
    this.notes = new Notes(5);

    this.group = buildTable({ felt: '#1f5a45' });
    this.group.position.set(origin.x, 0, origin.z);
    this.people = WHO.map((who, i) => {
      const v = new Villager(LOOKS[who.id]); const { x, z, turn } = SEATS[i];
      v.group.position.set(x, -1.2, z); v.group.scale.setScalar(0.82);
      v.heading.snap(turn); v.home = turn; v.seated = true;
      this.group.add(v.group, buildStool(x, z));
      return v;
    });
    stage.scene.add(this.group);
    this.deck = new Deck3D(factory, ...DECK);
    this.deck.setCount(12);
    this.button = buildButton();
    this.buttonAt = [new Spring(0, { frequency: 1.8 }), new Spring(0, { frequency: 1.8 })];
    this.button.visible = false;
    this.group.add(this.deck.mesh, this.button);
    this.rise = new Spring(0, { frequency: 1.9 });
    this.dark = new Spring(0, { frequency: 0.9, damping: 1 });

    const pile = ([x, z], columns, perColumn) => new ChipPile(stage.chips, x, z, { columns, perColumn });
    this.piles = SPOT.map((s, i) => pile(s.pile, i ? 2 : 4, 6));
    this.bets = SPOT.map((s) => pile(s.bet, 2, 6));
    this.pot = pile(POT, 5, 6);
    this.active = false;
    this.hands = SPOT.map(() => []); this.board = []; this.gone = [];
    this.words = SPOT.map(() => null); // what each player just did, or holds
    this.playing = false; this.folded = new Set(); this.inPot = 0; this.pots = null;
    this.amount = 0; this.asked = null; this.hurry = false;

    this.ui = new TableUi({ title: 'Poker', rules: RULES, onAction: (a) => this.act(a), onStand, extra: '<p class="night" id="night"></p>' });
    this.invite = this.buildInvite();
    this.tags = SPOT.map(() => this.ui.createBadge());
    this.says = SPOT.map(() => this.ui.createBadge());
    this.potTag = this.ui.createBadge();
    this.ui.bar.addEventListener('input', (e) => { if (this.active && e.target.id === 'raise') { this.amount = this.fromSlider(Number(e.target.value)); this.showAmount(); } });
    this.ui.bar.addEventListener('change', (e) => { if (e.target.id === 'raise') e.target.blur(); });
    stage.actors.push({ step: (dt, time) => this.step(dt, time) });
  }

  get atStake() { return this.game.phase === 'betting' && !this.game.players[ME].folded ? this.game.players[ME].put : 0; }
  // What would be yours if the page closed right now. Bets in the pot are not.
  get safeChips() { return this.playing && !this.night ? this.reserve + this.game.players[ME].chips : this.bank.chips; }
  get safeNight() { return this.night ? this.night.save(this.game, this.playing) : null; }
  get allCards() { return [...this.hands.flat(), ...this.board, ...this.gone]; }
  get myTurn() { return this.playing && this.game.turn === ME && !this.stage.director.busy; }

  step(dt, time) {
    if (!this.group.visible) return;
    this.people.forEach((v) => v.step(dt, 0));
    for (const c of this.allCards) c.step(dt, time);
    this.deck.mesh.position.y = (this.rise.step(dt) - 1) * 1.8;
    this.deck.mesh.visible = this.rise.value > 0.02;
    this.button.position.x = this.buttonAt[0].step(dt); this.button.position.z = this.buttonAt[1].step(dt);
    if (this.active) { // the lamps go down for an all-in
      const k = this.dark.step(dt);
      this.stage.sky.intensity = 1.5 * (1 - 0.6 * k); this.stage.sun.intensity = 1.75 * (1 - 0.2 * k);
      this.stage.background.mesh.material.uniforms.dim.value = 0.88 * k;
    }
  }

  // ------------------------------------------------------------- arriving, leaving
  open() {
    this.ui.mount();
    this.stage.chips.size = CHIP_SIZE;
    this.rise.target = 1;
    this.active = true;
    if (this.night) this.setNightChips(); else this.setUsualChips();
    this.piles.forEach((p, s) => { p.fill(this.game.players[s].chips, s ? 10 : 16); p.rise(); });
    this.stage.sound.deal();
    if (this.night) this.ui.say('Everyone waited for you. Poker night goes on.', 4);
    else if (this.bank.chips > BUY_IN) this.ui.say(`You sit down with ${fmt(BUY_IN)} chips, the most this table allows. The rest stay safe.`, 4);
  }

  setUsualChips() {
    this.game.setBlinds(CONFIG.poker);
    this.buyIn();
    // Very short or very tall stacks start again when you come back
    this.game.players.forEach((p, s) => { if (s !== ME && (p.chips < BLIND || p.chips > BUY_IN * 3)) this.game.setChips(s, BUY_IN); });
  }

  // ------------------------------------------------------------- poker night
  buildInvite() {
    const { stake, handsPerLevel } = CONFIG.night;
    const el = document.createElement('dialog');
    el.className = 'rules';
    el.innerHTML = `<h2>Poker night</h2>
      <p>All five of you bring <strong>${fmt(stake)} chips</strong>. Whoever ends up with every chip wins the lot: ${fmt(stake * SPOT.length)}.</p>
      <p>Nobody buys back in, and the blinds go up every ${handsPerLevel} hands. You can stand up between hands. The others will wait.</p>
      <form method="dialog"><button value="go" class="main">Bring ${fmt(stake)} chips</button> <button value="stay">Not tonight</button></form>`;
    el.onclose = () => { if (el.returnValue === 'go' && !this.playing && !this.night) this.stage.run(() => this.startNight()); };
    document.body.append(el);
    return el;
  }

  setNightChips() {
    this.night.chips.forEach((n, s) => this.game.setChips(s, n));
    this.game.button = this.night.button;
    this.game.setBlinds(this.night.blinds);
  }

  * startNight() {
    this.bank.take(CONFIG.night.stake);
    this.night = new PokerNight(); this.nightEnd = null;
    this.people.forEach((v) => this.relax(v));
    this.words.fill(null); this.folded.clear();
    yield* this.clearCards();
    this.setNightChips();
    for (let s = 0; s < 5; s++) { this.refill(s, 12); this.people[s - 1]?.cheer(); this.stage.sound.note(s, 0.2); yield 0.14; }
    yield 0.35;
    yield* this.newHand();
  }

  * endNight() {
    const won = this.nightEnd === 'won'; const { prize } = this.night;
    this.night = null; this.nightEnd = null;
    this.ending = won;
    if (won) {
      this.bank.give(prize);
      if (this.progress) this.progress.won = true;
      this.ui.say(`Every chip on the table is yours. You win poker night, and ${fmt(prize)} chips!`, 5);
      for (const v of this.people) v.cheer();
      this.stage.sound.chord(5);
      yield 2.6;
      yield CHECKPOINT;
      this.ending = false;
      this.onNightWon();
      return;
    }
    this.ui.say('That was your last chip tonight. A good game! Come back for another night whenever you like.', 6);
    yield 1.6;
    yield CHECKPOINT;
    this.people.forEach((v) => this.relax(v));
    this.words.fill(null); this.folded.clear();
    yield* this.clearCards();
    this.setUsualChips();
    if (!this.rescue()) this.refill(ME, 16);
    for (let s = 1; s < 5; s++) this.refill(s, 10);
    yield 0.3;
  }

  // Your chips on this table are part of the bank. `reserve` is the part that isn't.
  buyIn() {
    const stack = Math.min(this.bank.chips, BUY_IN);
    this.reserve = this.bank.chips - stack;
    this.game.setChips(ME, stack);
  }

  // Make the bank agree with what the engine says you have.
  settleBank() {
    const change = this.reserve + this.game.players[ME].chips - this.bank.chips;
    if (change > 0) this.bank.give(change); else if (change < 0) this.bank.take(-change);
  }

  // Play the rest of the hand out of sight.
  finishQuietly() {
    const { game } = this;
    while (game.phase === 'betting') game.act(decide(game.view(game.turn), WHO[game.turn - 1], this.mind, this.notes));
    this.handOver();
  }

  handOver() {
    if (!this.playing) return;
    this.playing = false;
    this.notes.record(this.game.history);
    if (this.night) this.nightEnd = this.night.finish(this.game); else this.settleBank();
  }

  * close() {
    if (this.game.phase === 'betting') { this.game.leave(ME); this.finishQuietly(); }
    this.handOver();
    for (const p of [...this.piles, ...this.bets, this.pot]) for (const chip of p.takeAll()) chip.vanish();
    for (const b of [...this.tags, ...this.says, this.potTag]) b.set('');
    this.words.fill(null); this.pots = null; this.inPot = 0; this.folded.clear();
    this.button.visible = false;
    this.stage.betHeat = 0; this.stage.heatBoost = 0;
    this.stage.sound.music.duck(1);
    this.dark.snap(0); this.allIn = false; this.hush = false;
    this.stage.background.mesh.material.uniforms.dim.value = 0;
    this.rise.target = 0;
    this.people.forEach((v) => this.relax(v));
    yield* this.clearCards();
    yield 0.22;
    this.active = false;
    this.stage.chips.size = 1;
  }

  // ------------------------------------------------------------- input
  onKey(code) { const name = { KeyF: 'fold', KeyC: 'call', KeyR: 'raise', Space: 'deal' }[code]; if (name) this.act(name); }

  act(name) {
    const { stage, game } = this;
    if (name === 'night') {
      if (this.playing || this.night || stage.director.busy) return;
      if (this.bank.chips < CONFIG.night.stake) { this.ui.say(`Everyone brings ${fmt(CONFIG.night.stake)} chips to poker night. Come back when you have them.`, 4); return; }
      this.invite.returnValue = 'stay'; this.invite.showModal();
      return;
    }
    if (name === 'skip') { if (this.playing && this.folded.has(ME)) { this.hurry = true; stage.director.skip(); } return; }
    if (stage.director.busy) { stage.director.skip(); return; }
    if (!this.playing) { if (name === 'deal') stage.run(() => this.newHand()); return; }
    if (!this.myTurn) return;
    const legal = game.legal();
    if (['half', 'pot', 'all'].includes(name)) {
      if (legal.canRaise) this.amount = name === 'all' ? legal.maxTo : this.round(game.raiseBy(name === 'pot' ? 1 : 0.5));
      return;
    }
    const move = name === 'fold' ? { type: legal.canCheck ? 'check' : 'fold' } // never give up a hand that costs nothing
      : name === 'call' ? { type: legal.canCheck ? 'check' : 'call' }
        : name === 'raise' && legal.canRaise ? { type: 'raise', to: this.amount } : null;
    if (move) stage.run(() => this.carryOn(game.act(move)));
  }

  // Raises go in tens, except the very smallest and everything you have.
  round(n) {
    const { minTo, maxTo } = this.game.legal();
    const step = CONFIG.poker.smallBlind; const to = Math.round(n / step) * step;
    return to > maxTo - step / 2 ? maxTo : Math.max(minTo, Math.min(maxTo, to));
  }

  // The slider moves gently through small raises and faster through big ones.
  fromSlider(v) { const { minTo, maxTo } = this.game.legal(); return v >= 1000 ? maxTo : this.round(minTo * (maxTo / minTo) ** (v / 1000)); }
  toSlider(n) { const { minTo, maxTo } = this.game.legal(); return maxTo === minTo ? 1000 : Math.round((1000 * Math.log(n / minTo)) / Math.log(maxTo / minTo)); }

  // ------------------------------------------------------------- people
  relax(v) { v.lean.target = 0; v.tilt.target = 0; v.setLight(1); v.face(v.home); }

  // Everyone thinks in their own way. How long depends on how hard the choice is.
  * think(seat, action) {
    const v = this.people[seat - 1]; const { id } = WHO[seat - 1];
    if (id === 'careful') { v.lean.target = -0.14; v.tilt.target = 0.05; }
    if (id === 'bold') { v.lean.target = 0.2; v.squash.velocity -= 1.5; }
    if (id === 'curious') { v.lean.target = 0.12; v.tilt.target = 0.28; }
    if (id === 'sharp') v.face(Math.atan2(-v.group.position.x, 6 - v.group.position.z)); // looks at you
    const quick = { careful: 1.25, bold: 0.55, curious: 0.8, sharp: 1 }[id];
    yield (0.3 + 0.75 * (1 - action.sure) * quick) * (this.folded.has(ME) ? 0.6 : 1);
  }

  // ------------------------------------------------------------- cards
  addCard(seat, data) {
    const card = this.factory.create(seat === ME ? data : null);
    card.place(this.deck.x, this.deck.top, this.deck.z, this.deck.yaw - 2.4);
    const by = sizes();
    card.size = seat === ME ? by.mine : SMALL; card.scale.target = card.size; card.scale.damping = 0.8;
    const hand = this.hands[seat]; const i = hand.push(card) - 1;
    const [x, z] = SPOT[seat].cards;
    card.throwTo(x + (seat === ME ? (i - 0.5) * by.myGap : (i - 0.5) * 0.42), seat === ME ? by.myZ : z, { layer: i, yaw: (Math.random() - 0.5) * 0.05 });
    card.onLand = (_, impact) => this.stage.sound.land(Math.min(0.7, impact / 8));
    this.stage.set.add(card.object);
    this.stage.sound.deal();
    return card;
  }

  addBoardCard(data) {
    const card = this.factory.create(null); card.hidden = data;
    card.place(this.deck.x, this.deck.top, this.deck.z, this.deck.yaw - 2.4);
    const by = sizes();
    card.size = by.board; card.scale.target = card.size;
    card.throwTo((this.board.length - 2) * by.gap, by.z, { yaw: (Math.random() - 0.5) * 0.03 });
    card.onLand = (_, impact) => this.stage.sound.land(Math.min(1, impact / 7));
    this.board.push(card);
    this.stage.set.add(card.object);
    this.stage.sound.deal();
    return card;
  }

  turnUp(card, data = card.hidden) {
    card.card = data; card.setFace(data, this.factory);
    card.flipTo(true, 2.6); card.lift.velocity += 5;
    this.stage.sound.flip();
  }

  showHand({ seat, cards }) {
    const [x, z] = SPOT[seat].cards;
    this.hands[seat].forEach((card, i) => {
      if (seat === ME) { card.pop(0.6); return; }
      this.turnUp(card, cards[i]);
      card.size = 0.9; card.scale.target = card.size;
      card.x.target = x + (i - 0.5) * 0.93; card.z.target = z;
    });
  }

  throwAway(cards, time = 0.28) {
    this.gone.push(...cards);
    cards.forEach((card, i) => {
      card.onLand = null; card.lift.target = 0; card.scale.target = 0.5; card.tiltX.target = 0;
      card.flipTo(false, 2.2);
      card.throwTo(DECK[0], DECK[1] - 0.2, { flat: true, floor: 0.05 + i * 0.02, yaw: 0.4, time });
    });
  }

  dropGone() { for (const card of this.gone) card.remove(); this.gone = []; }

  * clearCards() {
    const cards = [...this.hands.flat(), ...this.board];
    this.hands = SPOT.map(() => []); this.board = [];
    if (cards.length) { this.throwAway(cards); this.stage.sound.sweep(); yield 0.34; }
    this.dropGone();
  }

  // ------------------------------------------------------------- a hand
  * newHand() {
    const { game, ui } = this;
    this.hurry = false; this.playing = true;
    this.words.fill(null); this.pots = null; this.inPot = 0; this.folded.clear();
    this.dark.target = 0; this.allIn = false; this.hush = false;
    this.people.forEach((v) => this.relax(v));
    yield* this.clearCards();

    if (this.night) {
      // Only after closing the page in the middle of the very last hand
      if (this.night.chips.slice(1).every((n) => !n)) { this.playing = false; this.nightEnd = 'won'; yield* this.endNight(); return; }
      if (this.night.begin(game)) { ui.say(`The blinds go up to ${fmt(game.blinds.smallBlind)} and ${fmt(game.blinds.bigBlind)}.`, 3); this.stage.sound.note(4, 0.2); }
    }
    // On usual nights, anyone out of chips buys back in
    if (!this.night) for (let s = 1; s < 5; s++) if (game.players[s].chips < BLIND) {
      game.setChips(s, BUY_IN); this.refill(s, 10);
      this.words[s] = ['Buys back in', ''];
      yield 0.25;
    }
    if (!this.night && game.players[ME].chips < BLIND && this.reserve) {
      this.buyIn(); this.refill(ME, 16);
      ui.say(`You buy back in. You now have ${fmt(game.players[ME].chips)} chips here.`);
    }
    for (let s = 0; s < 5; s++) if (this.piles[s].chips.length > 26) this.refill(s, 12);
    yield* this.carryOn(game.startHand());
  }

  // Swap a stack for a tidy one worth what the engine says.
  refill(seat, count) {
    for (const chip of this.piles[seat].takeAll()) chip.vanish();
    this.piles[seat].fill(this.game.players[seat].chips, count);
    for (const chip of this.piles[seat].chips) { chip.scale.snap(0.3); chip.scale.target = 1; chip.y.toss(chip.y.floor, 0.3); }
  }

  // Shows what happened, then lets the villagers act until it is your turn.
  * carryOn(events) {
    const { game } = this;
    this.asked = null;
    yield* this.show(events);
    while (game.phase === 'betting' && game.turn !== ME && !this.hurry) {
      const seat = game.turn;
      const action = decide(game.view(seat), WHO[seat - 1], this.mind, this.notes);
      yield* this.think(seat, action);
      yield* this.show(game.act(action));
      yield CHECKPOINT;
    }
    if (this.hurry && this.playing) yield* this.skipAhead();
  }

  // You folded and want the next hand: settle this one at once, then deal.
  * skipAhead() {
    this.finishQuietly();
    for (const p of [...this.bets, this.pot]) for (const chip of p.takeAll()) chip.vanish();
    for (let s = 0; s < 5; s++) if (this.piles[s].total !== this.game.players[s].chips) this.refill(s, s ? 10 : 16);
    this.rescue();
    yield 0.15;
    yield* this.newHand();
  }

  * show(events) {
    for (let i = 0; i < events.length; i++) {
      if (this.hurry) return;
      const e = events[i];
      yield* this[`on_${e.type}`]?.(e, events) ?? [];
    }
  }

  * on_start({ button }) {
    const [x, z] = SPOT[button].button;
    if (!this.button.visible) { this.buttonAt[0].snap(x); this.buttonAt[1].snap(z); this.button.visible = true; }
    this.buttonAt[0].target = x; this.buttonAt[1].target = z;
    yield 0.1;
  }

  * putChips(seat, amount) {
    if (!amount) return;
    const chips = this.piles[seat].pay(amount);
    this.bets[seat].receiveAll(chips, Math.min(0.045, 0.3 / chips.length));
    if (seat === ME) { this.inPot += amount; this.stage.betHeat = 0.6 * Math.sqrt(this.inPot / (this.inPot + this.piles[ME].total)); }
  }

  * on_blind({ seat, amount, name }) {
    yield* this.putChips(seat, amount);
    this.words[seat] = [`${name === 'small' ? 'Small' : 'Big'} blind`, ''];
    yield 0.12;
  }

  * on_card({ to, card }) {
    const c = this.addCard(to, card);
    if (to === ME) c.flipTo(true, 2.2);
    yield 0.075;
  }

  * on_turn({ seat }) {
    if (seat === ME) { this.stage.sound.note(2, 0.12); this.words[ME] = null; yield 0.05; }
  }

  * on_act({ seat, action, amount, bet, allIn }) {
    const { stage } = this;
    const text = allIn ? `All-in, ${fmt(bet)}` : { fold: 'Folds', check: 'Checks', call: `Calls ${fmt(amount)}`, bet: `Bets ${fmt(bet)}`, raise: `Raises to ${fmt(bet)}` }[action];
    this.words[seat] = [seat === ME ? text.replace(/^(Fold|Check|Call|Bet)s/, '$1').replace('Raises', 'Raise') : text, allIn ? 'hot' : ''];
    const v = this.people[seat - 1];
    if (v && action !== 'fold') v.reach();
    if (action === 'fold') {
      this.folded.add(seat);
      this.throwAway(this.hands[seat]); this.hands[seat] = [];
      stage.sound.deal();
      if (v) { this.relax(v); v.setLight(0.45); }
    } else if (action === 'check') { stage.sound.thud(0.22); } else yield* this.putChips(seat, amount);
    if (allIn) { stage.rig.kick(0.6); stage.sound.thud(0.6); }
    yield action === 'fold' ? 0.22 : 0.38;
    if (v && action !== 'fold') this.relax(v);
  }

  * on_uncalled({ seat, amount }) {
    this.piles[seat].receiveAll(this.bets[seat].pay(amount), 0.03);
    if (seat === ME) this.inPot -= amount;
    yield 0.25;
  }

  * gather() {
    const chips = this.bets.flatMap((b) => b.takeAll());
    if (!chips.length) return;
    this.pot.receiveAll(chips, Math.min(0.03, 0.35 / chips.length));
    yield 0.45;
  }

  * on_street({ cards, name }) {
    const { stage } = this; const { sound, rig, particles } = stage;
    yield* this.gather();
    if (!this.allIn) this.words = this.words.map((w, s) => (this.folded.has(s) ? w : null));
    const thrown = [];
    for (const c of cards) { thrown.push(this.addBoardCard(c)); yield 0.09; }
    yield 0.26;
    if (!this.allIn) {
      for (const c of thrown) { this.turnUp(c); yield 0.09; }
      yield 0.18;
      return;
    }
    // All-in: every card lands on a heartbeat
    if (name === 'river') { sound.heartbeat(1); yield 0.35; this.turnFace(thrown[0]); this.hush = true; yield* revealCard(stage, thrown[0], 0.95); this.hush = false; return; }
    for (const c of thrown) {
      sound.heartbeat(name === 'turn' ? 0.85 : 0.6);
      yield name === 'turn' ? 0.7 : 0.3;
      this.turnUp(c);
      yield 0.16;
      sound.thud(0.4); rig.kick(0.4); rig.shake(0.18);
      particles.burst(c.x.value, 0.1, c.z.value, 12, { color: '#ffd9a0', speed: 3.4, up: 1.2, life: 0.4, size: 0.055, bright: 1.1 });
    }
    yield 0.45;
    yield CHECKPOINT;
  }

  turnFace(card) { card.card = card.hidden; card.setFace(card.hidden, this.factory); }

  * on_show({ reason, hands }, events) {
    const { stage } = this;
    yield* this.gather();
    this.allIn = reason === 'all-in';
    const mine = !this.folded.has(ME);
    if (this.allIn) {
      this.pots = events.find((e) => e.type === 'result').pots;
      this.allIn = mine; // only a hand you are in gets the full show
      if (mine) { // the room goes dark around the table
        this.dark.target = 1; stage.sound.music.duck(0.08);
        if (!tuning.reducedMotion) stage.rig.pushTo([0, 2.5, 1.6], 0.22, 0.6, [0, 0, -0.35]);
        stage.sound.heartbeat(0.6);
        yield 0.55;
      }
    }
    for (const hand of hands) {
      this.showHand(hand);
      if (this.allIn && mine) { yield 0.15; stage.sound.thud(0.5); stage.rig.shake(0.2); yield 0.3; } else yield 0.3;
    }
    yield 0.25;
    yield CHECKPOINT;
  }

  * on_result(result) {
    const { stage, ui, pot } = this;
    yield* this.gather();
    this.handOver();
    this.allIn = false;
    this.dark.target = 0; stage.heatBoost = 0; stage.sound.music.duck(1);
    stage.rig.goHome();
    const { contested, pots, won, put, hands } = result;
    if (contested) hands.forEach((h, s) => { if (h) this.words[s] = [h.name, won[s] ? 'good' : 'done']; });
    const winners = won.map((n, s) => (n ? s : -1)).filter((s) => s >= 0);
    const profit = won[ME] - put[ME];

    // Lift the five cards that made the best hand
    const best = contested ? hands[winners[0]].cards : [];
    const used = best.map((c) => c.rank + c.suit);
    const lit = [...this.board, ...winners.flatMap((s) => this.hands[s])].filter((c) => c.card && used.includes(c.card.rank + c.card.suit));
    for (const c of lit) { c.lift.target = 0.16; c.scale.target = c.size * 1.06; }
    if (contested) yield 0.35;

    const head = winners.length > 1 ? `${winners.map(nameOf).join(' and ')} share the pot` : `${nameOf(winners[0])} ${winners[0] === ME ? 'win' : 'wins'} ${fmt(won[winners[0]])}`;
    const line = contested && winners.length === 1 ? `${head} with ${lower(hands[winners[0]].name).replace(/^(pair|full|straight|flush|royal)/, 'a $1')}` : head;
    if (!(winners[0] === ME && winners.length === 1 && contested && profit > 0)) ui.say(`${line}.`, 3.5);
    ui.announce(`${line}.`);

    // Side pots are settled first, the main pot last
    this.pots = pots.length > 1 ? pots : null;
    for (let i = pots.length - 1; i >= 0; i--) {
      for (const w of pots[i].winners) {
        const chips = pot.pay(w.amount);
        if (w.seat === ME && contested && profit > 0) for (const c of chips) c.vanish(); // the celebration hands these over
        else this.piles[w.seat].receiveAll(chips, Math.min(0.03, 0.4 / chips.length));
      }
      if (this.pots) { this.pots = pots.slice(0, i); if (i) yield 0.5; }
    }
    this.pots = null;
    if (winners.some((s) => s !== ME)) { for (const s of winners) this.people[s - 1]?.cheer(); stage.sound.sweep(); }
    if (contested && profit > 0) {
      yield* celebrate(stage, { bet: put[ME], returned: won[ME], cards: lit, pile: this.piles[ME], paid: won[ME], center: [0, 0.6], numberAt: [0, 1.7, 0.9], numberSize: 0.85 });
    } else { if (won[ME] && !contested) stage.sound.chord(2); yield 0.6; }
    stage.betHeat = 0; this.inPot = 0;

    if (this.nightEnd) { yield 0.5; yield CHECKPOINT; yield* this.endNight(); return; }
    if (this.rescue()) yield 0.6;
    yield CHECKPOINT;
  }

  rescue() {
    if (this.night) return false; // your chips are all in front of you
    const gift = this.bank.rescue();
    if (!gift) return false;
    this.buyIn();
    this.ui.say(`Everyone has nights like this. Here are ${gift} chips, on the house.`, 6);
    this.piles[ME].receiveAll(chipsFor(gift, 6).map((v) => this.stage.chips.add(v, 0, 0.3, -2.9)), 0.05);
    return true;
  }

  // ------------------------------------------------------------- every frame
  update() {
    const { ui, game, stage } = this;
    ui.setNumber('chips', this.piles[ME].total);
    ui.setNumber('bet', this.inPot);
    this.drawBar();
    const line = this.night ? `Poker night · blinds ${fmt(game.blinds.smallBlind)}/${fmt(game.blinds.bigBlind)}` : '';
    const el = document.getElementById('night');
    if (el && el.textContent !== line) el.textContent = line;

    const narrow = small();
    WHO.forEach((who, i) => {
      const seat = i + 1; const { x, z } = SEATS[i];
      const turn = this.playing && game.phase === 'betting' && game.turn === seat;
      const out = this.ending ? true : this.night && !this.playing ? !game.players[seat].chips : this.night && !this.night.chips[seat];
      this.tags[seat].set(out ? `${who.name} is out` : `${who.name} ${fmt(this.piles[seat].total)}`, `seat ${turn ? 'active' : out || this.folded.has(seat) ? 'done' : ''}`);
      this.tags[seat].at(...this.onPage(x * (i % 3 ? 1 : 0.97), i % 3 ? 0.55 : 0.3, z + (i % 3 ? 0.9 : 0.4)));
      const w = this.words[seat]; const [cx, cz] = SPOT[seat].cards;
      this.says[seat].set(w && !this.hush ? w[0] : '', `say ${w ? w[1] : ''}`);
      // Under the cards, or where they were once they are gone
      this.says[seat].at(...this.onPage(cx, 0.1, cz + (this.folded.has(seat) ? 0 : seat === 2 || seat === 3 ? 0.8 : 0.85)));
    });
    const mine = this.hands[ME];
    if (mine.length === 2 && this.words[ME]?.[1] !== 'good' && this.words[ME]?.[1] !== 'done') {
      // Name your hand, using only the shared cards already turned up
      const up = this.board.filter((c) => c.card && c.flip.value < 1.2).map((c) => c.card);
      this.says[ME].set(describe(scoreHand([...mine.map((c) => c.card), ...up])), 'say');
    } else this.says[ME].set(this.words[ME]?.[0] ?? '', `say ${this.words[ME]?.[1] ?? ''}`);
    this.says[ME].at(...this.onPage(narrow ? -1.6 : -1.3, 0.1, 1.7), 100);

    const total = this.pot.total + this.bets.reduce((n, b) => n + b.total, 0);
    const names = this.pots?.length > 1 ? this.pots.map((p, i) => `${i ? (this.pots.length > 2 ? `Side pot ${i}` : 'Side pot') : 'Main pot'} ${fmt(p.amount)}`).join('  ·  ') : `Pot ${fmt(total)}`;
    this.potTag.set(total ? names : '', 'pot');
    this.potTag.at(...this.onPage(0, 0.1, POT[1] - 0.72));
    stage.canvas.style.cursor = '';
  }

  drawBar() {
    const { ui, game } = this;
    if (!this.myTurn) {
      this.asked = null;
      if (this.allIn || this.ending) { ui.setBar(''); return; } // nothing to decide, so nothing in the way
      ui.setBar(!this.playing ? `<div><button class="main" data-do="deal">${this.night ? 'Next hand' : 'Deal'}</button>${this.night ? '' : '<button data-do="night">Poker night</button>'}</div>`
        : this.folded.has(ME) ? '<div><span class="cue">You folded</span><button class="main" data-do="skip">Next hand</button></div>'
          : '<div><span class="cue">Waiting for the others</span></div>');
      return;
    }
    const legal = game.legal();
    const key = `${game.history.length}`;
    if (this.asked !== key) { this.asked = key; this.amount = legal.minTo ?? 0; }
    const pass = legal.canCheck ? 'Check' : `Call ${fmt(legal.call)}`;
    ui.setBar(`<div>${legal.canCheck ? '' : '<button data-do="fold">Fold</button>'}<button data-do="call" ${legal.canRaise ? '' : 'class="main"'}>${pass}</button></div>
      ${legal.canRaise ? `<div class="raise"><button class="size" data-do="half">Half pot</button><button class="size" data-do="pot">Pot</button><button class="size" data-do="all">All-in</button>
      <input id="raise" type="range" min="0" max="1000" value="0" aria-label="How much to raise"><button class="main" data-do="raise" id="raise-go"></button></div>` : ''}<!--${key}-->`);
    if (legal.canRaise) this.showAmount();
  }

  showAmount() {
    const go = document.getElementById('raise-go'); const slider = document.getElementById('raise');
    if (!go || !this.myTurn) return;
    const { maxTo } = this.game.legal();
    const text = this.amount >= maxTo ? `All-in ${fmt(maxTo)}` : `${this.game.currentBet ? 'Raise to' : 'Bet'} ${fmt(this.amount)}`;
    if (go.textContent !== text) go.textContent = text;
    if (document.activeElement !== slider) { const v = String(this.toSlider(this.amount)); if (slider.value !== v) slider.value = v; }
  }

  onPage(x, y, z) { return this.stage.toScreen(this.tmp.set(x + this.origin.x, y, z + this.origin.z)); }

  tmp = new THREE.Vector3();
}
