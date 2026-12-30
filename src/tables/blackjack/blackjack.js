import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { Bank } from '../../engine/bank.js';
import { Blackjack, cardValue, handValue } from '../../engine/blackjack.js';
import { chipsFor } from '../../engine/chips.js';
import { createRng } from '../../engine/rng.js';
import { makeDeck } from '../../engine/cards.js';
import { CardFactory, Deck3D } from '../../juice/cards.js';
import { ChipPile } from '../../juice/chips.js';
import { CHECKPOINT } from '../../juice/director.js';
import { blackjackMoment, calmCards, celebrate, revealCard, sweepAway } from '../../juice/moments.js';
import { CardPointer } from '../../juice/pointer.js';
import { Spring } from '../../juice/springs.js';
import { TableUi } from '../../ui/tableUi.js';
import { buildBetSpot, buildTable } from '../table3d.js';
import { RULES } from './rules.js';

const DEALER_Z = -1.75;
const PLAYER_Z = 1.3;
const BET_Z = -0.18;
const SPLIT_X = 1.65;
const DISCARD = [-4.0, -1.6];
const STEP = CONFIG.blackjack.betStep;
const BET_CHIPS = [10, 50, 100, 500];
const LABEL = { blackjack: 'Blackjack!', win: 'You win', push: 'Tie', lose: 'Dealer wins', bust: 'Over 21' };

// Shows what the blackjack engine decided. It never decides anything itself.
export class BlackjackTable {
  constructor(stage, { seed = Math.floor(Math.random() * 2 ** 32), bank = new Bank(), onStand = () => {} } = {}) {
    this.stage = stage;
    this.bank = bank;
    this.game = new Blackjack({ rng: createRng(seed) });
    console.info(`Blackjack seed ${seed}. Add ?seed=${seed} to the address to replay this shoe.`);

    this.home = { position: [0, 9.6, 7.1], look: [0, 0, 0.55] };
    this.group = buildTable();
    stage.scene.add(this.group);
    this.factory = new CardFactory(stage.renderer);
    for (const c of makeDeck()) this.factory.face(c); // draw all faces up front
    this.deck = new Deck3D(this.factory, 3.75, -1.3);
    this.updateDeck();
    stage.scene.add(this.deck.mesh);
    this.rise = new Spring(0, { frequency: 1.9 }); // the deck: 0 = under the table, 1 = up

    this.rings = [0, 1].map(() => {
      const mesh = buildBetSpot(0, BET_Z, 0.62);
      this.group.add(mesh);
      return { mesh, x: new Spring(0, { frequency: 2 }) };
    });
    this.rings[1].mesh.visible = false;
    this.pile = new ChipPile(stage.chips, -4.35, 0.35, { columns: 2, perColumn: 9 });
    this.bets = [0, 1].map(() => new ChipPile(stage.chips, 0, BET_Z, { columns: 1, perColumn: 12 }));

    this.hands = []; // [{ cards: [Card3D], x, outcome }]
    this.dealer = { cards: [], x: 0, outcome: null };
    this.gone = []; // cards on their way to the discard pile
    this.active = -1;
    this.bet = 0;
    this.lastBet = 0;
    this.queued = []; // bet clicks made while something was still moving
    this.revealing = false;

    this.ui = new TableUi({ title: 'Blackjack', rules: RULES, onAction: (a) => this.act(a), onStand });
    this.badges = { dealer: this.ui.createBadge(), hands: [this.ui.createBadge(), this.ui.createBadge()] };
    this.pointer = new CardPointer(stage);
    stage.canvas.addEventListener('pointerdown', () => stage.director.skip());
    stage.actors.push({ step: (dt, time) => this.step(dt, time) });
  }

  get atStake() { return this.game.atStake; }
  get allCards() { return [...this.dealer.cards, ...this.hands.flatMap((h) => h.cards), ...this.gone]; }
  updateDeck() { this.deck.setCount(Math.max(4, Math.ceil(52 * (1 - this.game.dealtFraction)))); }

  step(dt, time) {
    for (const c of this.allCards) c.step(dt, time);
    this.deck.mesh.position.y = (this.rise.step(dt) - 1) * 1.8;
    this.deck.mesh.visible = this.rise.value > 0.02;
    this.rings.forEach((r) => { r.mesh.position.x = r.x.step(dt); });
  }

  // The player sat down: deck and chips come up through the felt.
  open() {
    this.ui.mount();
    this.rise.target = 1;
    this.pile.fill(this.bank.chips, 18);
    this.pile.rise();
    this.stage.sound.deal();
  }

  // The player is leaving. A hand still in play is given up.
  * close() {
    const { stage, game, pile, bets } = this;
    this.queued = [];
    if (game.forfeit()) for (const b of bets) if (b.total) yield* sweepAway(stage, b);
    for (const b of bets) for (const chip of b.takeAll()) chip.vanish();
    for (const chip of pile.takeAll()) chip.vanish();
    this.bet = this.lastBet = 0;
    stage.betHeat = 0;
    this.rise.target = 0;
    yield* this.clearTable();
  }

  // ------------------------------------------------------------- input
  act(name) {
    if (name.startsWith('bet')) { this.queued.push(Number(name.slice(3))); this.stage.director.skip(); }
    else if (name === 'clear') { this.queued = [-Infinity]; this.stage.director.skip(); }
    else if (name === 'deal') this.stage.run(() => this.deal());
    else this.stage.run(() => this.play(name));
  }

  onKey(code) {
    const key = { KeyH: 'hit', KeyS: 'stand', KeyD: 'double', KeyP: 'split' }[code];
    if (key && this.game.phase === 'player') this.act(key);
    if (code === 'Space' && this.game.phase === 'betting') this.act('deal');
  }

  // Bets go down at once, without waiting in line behind other animation.
  changeBet(by) {
    if (this.game.phase !== 'betting') return;
    const most = Math.floor(this.bank.chips / STEP) * STEP;
    const bet = Math.max(0, Math.min(most, this.bet + by));
    if (by > 0 && bet === this.bet) { this.ui.say('That is every chip you can bet.', 2); return; }
    this.setBet(bet);
  }

  setBet(bet) {
    const change = bet - this.bet;
    if (change > 0) this.bets[0].receiveAll(this.pile.pay(change));
    if (change < 0) this.pile.receiveAll(this.bets[0].pay(-change), 0.04);
    this.bet = bet;
    // The room warms up with how much of your money is at stake
    this.stage.betHeat = bet ? 0.6 * Math.sqrt(bet / this.bank.chips) : 0;
  }

  // ------------------------------------------------------------- cards
  // Side by side while there is room, then overlapping but never hiding a corner.
  layout(hand) {
    const n = hand.cards.length;
    const room = this.hands.length > 1 && hand !== this.dealer ? 1.7 : 3.1;
    const gap = Math.min(1.06, room / Math.max(1, n - 1));
    hand.cards.forEach((card, i) => { card.x.target = hand.x + (i - (n - 1) / 2) * gap; });
  }

  addCard(hand, z, data, faceUp = true) {
    const card = this.factory.create(data);
    card.place(this.deck.x, this.deck.top, this.deck.z, this.deck.yaw - 2.4);
    hand.cards.push(card);
    card.throwTo(0, z, { layer: hand.cards.length - 1, yaw: (Math.random() - 0.5) * 0.04 });
    this.layout(hand);
    if (faceUp) card.flipTo(true, 1.5);
    card.shown = faceUp;
    card.onLand = (c, impact) => { c.landed = true; this.stage.sound.land(Math.min(1, impact / 7)); };
    this.stage.scene.add(card.object);
    this.stage.sound.deal();
    this.updateDeck();
    return card;
  }

  * clearTable() {
    const leaving = [...this.hands.flatMap((h) => h.cards), ...this.dealer.cards];
    this.hands = []; this.dealer = { cards: [], x: 0, outcome: null };
    this.setActive(-1);
    this.rings[0].x.target = 0; this.rings[1].mesh.visible = false;
    if (!leaving.length) return;
    this.pointer.release();
    this.gone.push(...leaving);
    leaving.forEach((card, i) => {
      card.onLand = null;
      card.fire.target = 0;
      card.lift.target = card.tiltX.target = card.tiltZ.target = 0;
      card.scale.target = 1;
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

  setActive(index) {
    this.active = index;
    this.hands.forEach((h, i) => {
      const resting = index >= 0 && this.hands.length > 1 && i !== index;
      for (const c of h.cards) c.scale.target = resting ? 0.86 : 1;
    });
  }

  // ------------------------------------------------------------- playing
  * deal() {
    if (this.game.phase !== 'betting') return;
    if (this.bet < STEP) { this.ui.say('Place a bet first.', 2); return; }
    yield* this.clearTable();
    this.lastBet = this.bet;
    this.bank.take(this.bet);
    this.hands = [{ cards: [], x: 0, outcome: null }];
    yield* this.show(this.game.deal(this.bet), true);
  }

  * play(action) {
    const { game, bank } = this;
    if (!game.legalActions(bank.chips).includes(action)) return;
    const cost = game.costOf(action);
    const events = game.act(action, bank.chips);
    bank.take(cost);
    yield* this.show(events);
  }

  // Turn the engine's list of events into a show, one after another.
  * show(events, opening = false) {
    for (const e of events) {
      if (e.type === 'result') yield* this.settle(e);
      else yield* this[e.type](e, opening);
      if (e.type !== 'card') opening = false;
    }
    yield CHECKPOINT;
  }

  * shuffle() {
    this.ui.say('Fresh cards. The deck was shuffled.');
    this.updateDeck();
    for (let i = 0; i < 6; i++) { this.stage.sound.flip(); yield 0.05; }
  }

  * card(e, opening) {
    const toDealer = e.to === 'dealer';
    const hand = toDealer ? this.dealer : this.hands[e.hand];
    if (e.doubled) {
      // One card, all or nothing: it lands face down first
      const card = this.addCard(hand, PLAYER_Z, e.card, false);
      yield 0.45;
      yield* revealCard(this.stage, card, 0.6);
      card.shown = true;
      return;
    }
    this.addCard(hand, toDealer ? DEALER_Z : PLAYER_Z, e.card, e.faceUp);
    const last = opening && toDealer && !e.faceUp;
    if (opening && !last) yield CONFIG.cards.dealGap;
    else yield last ? 0.45 : toDealer ? 0.55 : 0.4;
  }

  * peek({ blackjack }) {
    const hole = this.dealer.cards[1];
    hole.tiltX.target = 0.55; hole.lift.target = 0.12;
    this.stage.sound.flip();
    yield blackjack ? 0.6 : 0.42;
    hole.tiltX.target = 0; hole.lift.target = 0;
    yield 0.12;
  }

  * reveal({ card, live }) {
    const hole = this.dealer.cards[1];
    this.setActive(-1);
    hole.setFace(card, this.factory);
    if (live) yield* revealCard(this.stage, hole, this.drama());
    else { hole.flipTo(true); hole.lift.velocity += 5; this.stage.sound.flip(); yield 0.35; }
    hole.shown = true;
  }

  // The more that hangs on the hidden card, the longer it is drawn out.
  drama() {
    const total = Math.max(...this.game.hands.map((h) => handValue(h.cards).total).filter((t) => t <= 21));
    const stake = this.game.hands.reduce((n, h) => n + h.bet, 0);
    let d = 0.6;
    if (cardValue(this.dealer.cards[0].card) >= 10 && total >= 17) d += 0.2;
    if (stake >= (this.bank.chips + stake) * 0.25) d += 0.3;
    return Math.min(1, d);
  }

  * double({ hand, bet }) {
    this.bets[hand].receiveAll(this.pile.pay(bet));
    yield 0.35;
  }

  * split({ bet }) {
    const [first] = this.hands;
    const second = { cards: [first.cards.pop()], x: SPLIT_X, outcome: null };
    first.x = -SPLIT_X;
    this.hands.push(second);
    this.layout(first); this.layout(second);
    for (const h of this.hands) h.cards[0].lift.velocity += 6;
    this.stage.sound.deal();
    this.bets[0].moveTo(-SPLIT_X, BET_Z);
    this.bets[1].moveTo(SPLIT_X, BET_Z);
    this.rings[1].mesh.visible = true;
    this.rings[1].x.snap(0);
    this.rings[0].x.target = -SPLIT_X; this.rings[1].x.target = SPLIT_X;
    yield 0.25;
    this.bets[1].receiveAll(this.pile.pay(bet));
    yield 0.35;
    this.setActive(0);
  }

  * turn({ hand }) { this.setActive(hand); yield 0.15; }

  * settle({ hands, bet, returned }) {
    const { stage, bank, pile } = this;
    this.setActive(-1);
    hands.forEach((h, i) => { this.hands[i].outcome = h.outcome; });
    this.announce(hands);
    const cardsOf = (test) => this.hands.filter((_, i) => test(hands[i])).flatMap((h) => h.cards);

    // Losing bets leave first, quickly and quietly
    const lost = hands.map((h, i) => (h.returned === 0 ? i : -1)).filter((i) => i >= 0);
    for (const i of lost) yield* sweepAway(stage, this.bets[i]);

    const winnings = hands.reduce((n, h) => n + Math.max(0, h.returned - h.bet), 0);
    const winners = cardsOf((h) => h.returned > h.bet);
    if (hands.some((h) => h.outcome === 'blackjack')) yield* blackjackMoment(stage, winners);
    if (returned > bet) yield* celebrate(stage, { bet, returned, cards: winners, pile, paid: winnings });
    else if (winnings) { this.fromDealer(winnings); yield 0.6; } // one hand won, but not overall
    bank.give(returned);
    calmCards(winners);

    const gift = bank.rescue();
    if (gift) {
      this.ui.say(`Everyone has nights like this. Here are ${gift} chips, on the house.`, 6);
      this.fromDealer(gift);
      yield 0.8;
    }
    yield* this.nextBet();
  }

  fromDealer(amount) {
    const chips = chipsFor(amount, 5).map((v) => this.stage.chips.add(v, 0, 0.3, -2.9));
    this.pile.receiveAll(chips, 0.05);
  }

  // Leave the same bet ready, so playing on is one click.
  * nextBet() {
    const { bets, pile, bank } = this;
    if (bets[1].total) pile.receiveAll(bets[1].takeAll(), 0.04);
    if (this.rings[1].mesh.visible) {
      bets[0].moveTo(0, BET_Z);
      this.rings[0].x.target = 0; this.rings[1].mesh.visible = false;
    }
    this.bet = bets[0].total;
    this.setBet(Math.min(this.lastBet, Math.floor(bank.chips / STEP) * STEP));
    yield 0.35;
    if (pile.chips.length > 40) yield* pile.tidy(18);
  }

  announce(hands) {
    const dealer = handValue(this.game.dealer).total;
    this.ui.announce(hands.map((h, i) => `You ${handValue(this.game.hands[i].cards).total}, dealer ${dealer}. ${LABEL[h.outcome]}.`).join(' '));
  }

  // ------------------------------------------------------------- every frame
  update() {
    const { stage, ui, game, bank } = this;
    const busy = stage.director.busy;
    if (!busy) while (this.queued.length) this.changeBet(this.queued.shift());

    // While betting, the bet still belongs to you but is shown separately.
    const betting = game.phase === 'betting';
    const onTable = this.bets[0].total + this.bets[1].total;
    ui.setNumber('chips', this.pile.total);
    ui.setNumber('bet', onTable);

    const canBet = betting && (!this.hands.length || this.hands.some((h) => h.outcome));
    if (canBet) {
      ui.setBar(`<div class="chips">${BET_CHIPS.map((v) => `<button class="chip c${v}" data-do="bet${v}" aria-label="Add ${v} to bet">${v}</button>`).join('')}</div>
        <div><button data-do="clear" ${onTable ? '' : 'disabled'}>Clear</button><button class="main" data-do="deal" ${onTable || busy ? '' : 'disabled'}>Deal</button></div>`);
    } else {
      const can = game.legalActions(bank.chips);
      const b = (name, label, main = '') => `<button class="${main}" data-do="${name}" ${can.includes(name) ? '' : 'disabled'}>${label}</button>`;
      ui.setBar(`<div>${b('hit', 'Hit', 'main')}${b('stand', 'Stand', 'main')}${b('double', 'Double')}${b('split', 'Split')}</div>`);
    }

    this.placeBadge(this.badges.dealer, this.dealer, DEALER_Z - 1.12);
    this.badges.hands.forEach((b, i) => this.placeBadge(b, this.hands[i], PLAYER_Z + 1.02, i === this.active));

    if (!busy) {
      const hit = this.pointer.pick(this.allCards.map((c) => c.object));
      this.pointer.hover(hit);
    } else this.pointer.release();
  }

  // Totals count only cards that have landed face up, never what is hidden.
  placeBadge(badge, hand, z, active = false) {
    const cards = hand?.cards.filter((c) => c.landed && c.shown).map((c) => c.card) ?? [];
    if (!cards.length) { badge.set(''); return; }
    const { total, soft } = handValue(cards);
    const count = soft && total < 21 && !hand.outcome ? `${total - 10} or ${total}` : `${total}`;
    const text = hand.outcome ? `${count} · ${LABEL[hand.outcome]}` : count;
    const good = hand.outcome === 'win' || hand.outcome === 'blackjack';
    badge.set(text, good ? 'good' : hand.outcome ? 'done' : active && this.hands.length > 1 ? 'active' : '');
    const x = hand.cards.reduce((n, c) => n + c.x.value, 0) / hand.cards.length;
    badge.at(...this.stage.toScreen(this.tmp.set(x, 0.1, z)));
  }

  tmp = new THREE.Vector3();
}
