import { CONFIG } from './config.js';
import { Bank } from './engine/bank.js';
import { CHECKPOINT } from './juice/director.js';
import { Flight } from './juice/flight.js';
import { tuning } from './juice/tuning.js';
import { CardFactory } from './juice/cards.js';
import { BaccaratTable } from './tables/baccarat/baccarat.js';
import { BlackjackTable } from './tables/blackjack/blackjack.js';
import { PokerTable } from './tables/poker/poker.js';
import { RouletteTable } from './tables/roulette/roulette.js';
import { WorldUi } from './ui/worldUi.js';
import { TABLES, stoolOf } from './world/layout.js';
import { World } from './world/world.js';

const SHOT = 1.5; // seconds from standing to seated
const SEAT = 0.95; // how high the stool lifts you
const smooth = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

// Joins the two halves of the game. There is one scene and one camera, so going
// from the room to the table is a camera move, not a change of screen.
export class Game {
  constructor(stage, { seed = Math.floor(Math.random() * 2 ** 32) } = {}) {
    this.stage = stage;
    this.bank = new Bank();
    const shared = { seed, bank: this.bank, onStand: () => this.askToStand(), factory: new CardFactory(stage.renderer) };
    this.tables = {
      blackjack: new BlackjackTable(stage, shared),
      roulette: new RouletteTable(stage, { ...shared, origin: TABLES.roulette }),
      baccarat: new BaccaratTable(stage, { ...shared, origin: TABLES.baccarat }),
      poker: new PokerTable(stage, { ...shared, origin: TABLES.poker }),
    };
    this.table = this.tables.blackjack; // the one last sat at
    this.stool = stoolOf(TABLES.blackjack);
    // A click hurries things along, unless the table wants it for itself
    stage.canvas.addEventListener('pointerdown', () => { if (!(this.mode === 'table' && this.table.holdsClick)) stage.director.skip(); });
    this.world = new World(stage, this.tables);
    this.ui = new WorldUi({ title: CONFIG.title, onInteract: () => this.interact() });
    this.world.aimCamera(true);
    this.setMode('world');
  }

  // 'world', 'moving' or 'table'. The stylesheet shows the right buttons.
  setMode(mode) { this.mode = mode; document.body.dataset.mode = mode; }

  // -------------------------------------------------------------- input
  onKey(code) {
    if (this.mode === 'table') {
      if (code === 'Escape') this.askToStand(); else this.table.onKey(code);
      return;
    }
    if (this.mode !== 'world') return;
    if (this.ui.talking) { if (['KeyE', 'Space', 'Enter', 'Escape'].includes(code)) this.ui.next(); return; }
    if (this.world.key(code, true)) this.ui.hideHint();
    if (code === 'KeyE') this.interact();
  }

  onKeyUp(code) { this.world.key(code, false); }
  onBlur() { this.world.held.clear(); }

  interact() {
    const { near } = this.world;
    if (this.mode !== 'world' || this.ui.talking || !near) return;
    if (near.kind === 'table') this.sit(near.id);
    if (near.kind === 'host') this.talkToHost();
  }

  say(name, lines, speaker = null) {
    this.world.canWalk = false;
    this.ui.talk(name, lines, {
      onBlip: () => { if (speaker) { speaker.talking = 0.16; this.stage.sound.blip(); } },
      onDone: () => { this.world.canWalk = true; },
    });
  }

  talkToHost() {
    const { chips } = this.bank; const { start } = CONFIG.bank;
    let lines;
    if (!this.world.greeted) {
      lines = ['Come in, come in, out of the dark! Welcome to Lantern House.',
        'I keep the lamps lit and the tea warm. The cards look after themselves.',
        'Blackjack is in the middle, with roulette to the left and baccarat to the right. Four friends play poker at the back. Hop on a stool when you like.'];
    } else if (chips > start) lines = [`${(chips - start).toLocaleString('en-US')} chips up! The lanterns are burning brighter for you.`];
    else if (chips < start) lines = ['A quiet run of cards, was it? The next hand never knows about the last one.'];
    else lines = ['Take your time. Nobody is ever hurried out of Lantern House.'];
    lines = lines.map((l) => l.replaceAll('Lantern House', CONFIG.title));
    this.world.greeted = true;
    this.say('Marrow', lines, this.world.host);
  }

  startAt(id) {
    if (!Object.hasOwn(this.tables, id ?? '')) return;
    const stool = stoolOf(TABLES[id]);
    this.world.pos = { x: stool.x, z: stool.z + 2.4 };
    this.world.aimCamera(true);
    this.sit(id);
  }

  // -------------------------------------------------------------- the join
  sit(id) {
    this.setMode('moving');
    this.table = this.tables[id];
    this.stool = stoolOf(TABLES[id]);
    this.world.current = id;
    this.stage.setTable(TABLES[id], this.table.home);
    this.world.held.clear();
    this.stage.run(() => (tuning.reducedMotion ? this.fadeTo('table') : this.sitDown()));
  }

  askToStand() {
    if (this.mode !== 'table') return;
    const { atStake } = this.table;
    if (!atStake) { this.stand(); return; }
    this.table.ui.confirmLeave(atStake, () => this.stand());
  }

  stand() {
    if (this.mode !== 'table') return;
    this.stage.run(() => (tuning.reducedMotion ? this.fadeTo('world') : this.standUp()));
  }

  * sitDown() {
    const { stage, world, table } = this;
    const { rig } = stage;
    const from = { ...world.pos };
    const start = world.cameraSpot();
    const { home, origin } = rig;
    const seat = this.stool;
    const there = (p) => p.map((v, i) => v + origin[i]);
    world.player.face(Math.PI);
    // Down low behind the player, past the shoulder, then up over the felt.
    const fly = new Flight(start.position, [0, -31, -7], there(home.position), [0, 9, -4], SHOT);
    const look = new Flight(start.look, [0, 0, 0], there(home.look), [0, 0, -2], SHOT);
    stage.sound.swoop(SHOT, true);
    let opened = false; let seated = false;
    for (let t = 0; t < SHOT;) {
      const dt = 1 / 60;
      t += dt; fly.step(dt); look.step(dt);
      const hop = Math.min(1, t / 0.42);
      if (hop < 1) world.hop(from, seat, 0, SEAT, hop);
      else {
        if (!seated) { seated = true; world.player.seated = true; world.player.squash.velocity = -5; stage.sound.land(1); }
        world.hop(seat, seat, SEAT, SEAT, 1);
      }
      world.setMix(smooth((t - 0.2) / 1.15), 1 - Math.max(0, Math.min(1, (t - 0.16) / 1.2)));
      rig.override = { position: fly.position(), look: look.position() };
      if (!opened && t > 0.8) { opened = true; table.open(); }
      yield dt;
    }
    this.finishSitting(fly.speed(), look.speed());
    yield 0.2;
    yield CHECKPOINT;
  }

  finishSitting(velocity = [0, 0, 0], lookVelocity = [0, 0, 0]) {
    const { rig } = this.stage;
    this.world.setMix(1, 0);
    // The springs take over at the speed the shot ended with, so there is no seam
    rig.pos.forEach((s, i) => { s.snap(rig.home.position[i]); s.velocity = velocity[i]; });
    rig.look.forEach((s, i) => { s.snap(rig.home.look[i]); s.velocity = lookVelocity[i]; });
    rig.override = null;
    this.setMode('table');
  }

  * standUp() {
    const { stage, world, table } = this;
    const { rig } = stage;
    const seat = this.stool;
    const from = (springs) => springs.map((s, i) => s.value + rig.origin[i]);
    this.setMode('moving');
    yield* table.close();
    world.player.seated = true;
    const beside = { x: seat.x, z: seat.z + 2.4 };
    world.pos = beside; world.aimCamera(true);
    const end = world.cameraSpot();
    const fly = new Flight(from(rig.pos), [0, -10, 5], end.position, [0, 9, 5], SHOT);
    const look = new Flight(from(rig.look), [0, 0, 0], end.look, [0, 0, 0], SHOT);
    stage.sound.swoop(SHOT, false);
    let hopping = false;
    for (let t = 0; t < SHOT;) {
      const dt = 1 / 60;
      t += dt; fly.step(dt); look.step(dt);
      world.setMix(1 - smooth(t / 1.15), Math.min(1, (t - 0.05) / 1.1));
      const hop = Math.max(0, Math.min(1, (t - 1.05) / 0.4));
      if (hop > 0 && !hopping) { hopping = true; world.player.seated = false; world.player.face(0); }
      world.hop(seat, beside, SEAT, 0, hop);
      rig.override = { position: fly.position(), look: look.position() };
      yield dt;
    }
    stage.sound.land(1); world.player.squash.velocity = -4;
    this.finishStanding(beside);
  }

  finishStanding(spot) {
    this.world.setMix(0, 1);
    this.world.player.seated = false;
    this.world.pos = { ...spot };
    this.world.vel = { x: 0, z: 0 };
    this.world.aimCamera(true);
    this.setMode('world');
    // Leaving a hand can cost your last chips, so check here as well
    const gift = this.bank.rescue();
    if (gift) this.say('Marrow', [`Everyone has nights like this. Here are ${gift} chips, on the house.`], this.world.host);
  }

  // Reduced motion: a short fade through dark instead of a flying camera.
  * fadeTo(place) {
    const cover = document.getElementById('fade');
    this.setMode('moving');
    if (place === 'world') yield* this.table.close();
    cover.classList.add('on');
    yield 0.28;
    if (place === 'table') { this.finishSitting(); this.table.open(); } else this.finishStanding({ x: this.stool.x, z: this.stool.z + 2.4 });
    cover.classList.remove('on');
    yield 0.25;
    yield CHECKPOINT;
  }

  // -------------------------------------------------------------- frames
  update(dt) {
    const { world, ui, stage } = this;
    const inWorld = this.mode === 'world';
    world.step(dt, stage.time, inWorld);
    if (this.mode === 'table') this.table.update();
    else {
      ui.setChips(this.bank.chips);
      const show = inWorld && !ui.talking ? world.near : null;
      ui.prompt(show, show && world.screenSpot(show));
      ui.step(dt);
    }
  }
}
