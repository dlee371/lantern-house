import { CONFIG } from './config.js';
import { Progress } from './engine/progress.js';
import { bend } from './juice/bend.js';
import { CHECKPOINT } from './juice/director.js';
import { Flight } from './juice/flight.js';
import { tuning } from './juice/tuning.js';
import { CardFactory } from './juice/cards.js';
import { BaccaratTable } from './tables/baccarat/baccarat.js';
import { BlackjackTable } from './tables/blackjack/blackjack.js';
import { PokerTable } from './tables/poker/poker.js';
import { RouletteTable } from './tables/roulette/roulette.js';
import { eraseSave, readSave, writeSave } from './ui/save.js';
import { Shop } from './ui/shop.js';
import { SlotMachine } from './tables/slots/slots.js';
import { WorldUi } from './ui/worldUi.js';
import { SPOTS } from './world/luxury.js';
import { FLOOR, TABLES, stoolOf } from './world/layout.js';
import { World } from './world/world.js';

const SHOT = 1.5; // seconds from standing to seated
const SEAT = 0.95; // how high the stool lifts you
const smooth = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

// Joins the two halves of the game. There is one scene and one camera, so going
// from the room to the table is a camera move, not a change of screen.
export class Game {
  constructor(stage, { seed = Math.floor(Math.random() * 2 ** 32), tryOut = false } = {}) {
    this.stage = stage;
    this.progress = new Progress(tryOut ? { chips: 3000000, met: true, shown: Object.keys(CONFIG.opensAt) } : readSave());
    this.erased = this.tryOut = tryOut; // true = never write a save
    this.bank = this.progress.bank;
    const factory = this.factory = new CardFactory(stage.renderer);
    const shared = { seed, bank: this.bank, onStand: () => this.askToStand(), factory };
    this.tables = {
      blackjack: new BlackjackTable(stage, shared),
      roulette: new RouletteTable(stage, { ...shared, origin: TABLES.roulette }),
      slots: new SlotMachine(stage, { ...shared, origin: TABLES.slots }),
      baccarat: new BaccaratTable(stage, { ...shared, origin: TABLES.baccarat }),
      poker: new PokerTable(stage, { ...shared, origin: TABLES.poker, progress: this.progress, onNightWon: () => this.festival() }),
    };
    this.table = this.tables.blackjack; // the one last sat at
    this.stool = stoolOf(TABLES.blackjack);
    // A click hurries things along, unless the table wants it for itself
    stage.canvas.addEventListener('pointerdown', () => { if (!(this.mode === 'table' && this.table.holdsClick)) stage.director.skip(); });
    // In the village a click or tap walks there, and holding keeps walking
    const walk = (e) => { if (this.mode === 'world' && !this.ui.talking) { this.world.walkTo(e); this.ui.hideHint(); } };
    stage.canvas.addEventListener('pointerdown', walk);
    stage.canvas.addEventListener('pointermove', (e) => { if (e.buttons) walk(e); });
    this.world = new World(stage, this.tables);
    this.ui = new WorldUi({ title: CONFIG.title, onInteract: () => this.interact() });
    this.world.aimCamera(true);
    this.toShow = []; // just bought, and not yet admired
    this.shop = new Shop({
      progress: this.progress, onRefuse: () => stage.sound.thud(0.2),
      onChange: (item) => { this.wear(item.slot); stage.sound.chip(4); stage.sound.note(3, 0.2); this.save(); },
      onLuxury: (item, what) => {
        this.toShow = this.toShow.filter((i) => i.where !== item.where);
        if (what === 'bought') this.toShow.push(item);
        if (what === 'sold') for (let i = 0; i < 5; i++) setTimeout(() => stage.sound.chip(4), i * 60);
        else { stage.sound.chip(4); stage.sound.note(4, 0.2); }
        this.wear('luxury'); this.save();
      },
      onClose: () => this.showOff(),
    });
    if (this.progress.met) this.world.greeted = true;
    this.wear('all');
    this.refreshTables();
    if (this.progress.won) this.lightTheSky();
    this.setMode('world');
    this.sinceSave = 0;
    window.addEventListener('pagehide', () => this.save());
    this.news();
  }

  // -------------------------------------------------------------- progress
  isOpen(id) { return tuning.openAll || this.progress.isOpen(id); }

  // Bets on the table are saved as already spent, so closing the page in the
  // middle of a hand is the same as leaving it.
  save() {
    if (this.erased) return;
    this.progress.night = this.tables.poker.safeNight;
    const text = JSON.stringify(this.progress.toJSON(this.table === this.tables.poker ? this.table.safeChips : this.bank.chips));
    if (text === this.savedText) return;
    this.savedText = text;
    writeSave(text);
  }

  startOver() { this.erased = true; if (!this.tryOut) eraseSave(); location.reload(); }

  // Put on what the shop says you are wearing.
  wear(slot) {
    const { progress } = this;
    if (slot === 'back' || slot === 'all') this.factory.setBack(progress.wearing.back);
    if (slot !== 'back') this.world.dress({ robe: progress.item('robe').color, cap: progress.item('hat').color, hat: progress.wearing.hat, glow: progress.item('lantern').color, wrist: progress.wearing.wrist, neck: progress.wearing.neck });
    this.showLuxury();
  }

  // Everything big you own stands in the village, except what is still on its way.
  showLuxury(coming = null) {
    const waiting = new Set(this.toShow.map((i) => i.id));
    this.world.setLuxury(CONFIG.luxury.items.filter((i) => this.progress.owned.has(i.id) && (i.id === coming || !waiting.has(i.id))), coming);
  }

  // After shopping: a close look at the new thing, and what the village thinks.
  showOff() {
    const item = this.toShow.shift();
    this.world.player.wrist.target = 0;
    if (!item) { this.showing = false; this.world.watch = null; this.world.canWalk = true; return; }
    this.showing = true;
    this.stage.run(() => this.showOffScript(item));
  }

  * showOffScript(item) {
    const { stage, world } = this; const { sound, particles, rig } = stage;
    const calm = tuning.reducedMotion; const cover = document.getElementById('fade');
    const spot = SPOTS[item.where];
    const burst = (x, y, z, n, color) => particles.burst(x - rig.origin[0], y, z - rig.origin[2], n, { color, speed: 3.4, up: 2.8, life: 0.8, size: 0.1 });
    world.canWalk = false; world.held.clear();
    if (calm) { cover.classList.add('on'); yield 0.28; }
    world.watch = spot ? { x: spot.x, z: spot.z, up: spot.y - FLOOR } : { ...world.pos, up: 0.6 };
    world.aimCamera(calm);
    this.showLuxury(calm ? null : spot && item.id);
    if (calm) { cover.classList.remove('on'); yield 0.25; }
    if (!spot) { // something you wear: turn round and let everyone see
      yield calm ? 0.1 : 0.7;
      world.player.face(0); yield 0.25;
      world.player.squash.velocity = -5; sound.chord(3);
      if (item.where === 'wrist') world.player.wrist.target = 1;
      burst(world.pos.x, FLOOR + 2.4, world.pos.z + 0.9, 26, '#ffe08a');
    } else if (!calm) {
      yield 1.15;
      let first = true;
      sound.swoop(0.6, true);
      world.luxury.drop(item.id, (hit) => {
        sound.thud(Math.min(1, hit / 16)); sound.land(1);
        if (!first) return;
        first = false; sound.chord(4);
        if (item.where === 'stage') { sound.rev(); stage.flash('#b58cff', 0.35); burst(spot.x, spot.y + 0.6, spot.z + 1.5, 90, '#7fe9ff'); }
        burst(spot.x, spot.y + 0.4, spot.z + 1, 60, item.where === 'mantel' ? '#ffd76a' : '#e8dcc0');
      });
      yield item.where === 'stage' ? 2.2 : 1;
    } else sound.chord(4);
    yield 0.75;
    yield CHECKPOINT;
    this.say(item.by, [item.remark], item.by === 'Pip' ? world.keeper : world.host, () => this.showOff());
  }

  // Diamonds glitter as you walk about.
  twinkle(dt) {
    const { wrist, neck } = this.progress.wearing; const { rig, particles } = this.stage;
    this.nextGlint = (this.nextGlint ?? 0) - dt;
    if (this.nextGlint > 0 || tuning.reducedMotion) return;
    this.nextGlint = 0.04 + Math.random() * 0.08;
    const spots = [wrist === 'watch-ice' && 'wrist', neck === 'neck-ice' && 'neck'].filter(Boolean);
    if (!spots.length) return;
    const p = this.world.player.jewel(spots[Math.floor(Math.random() * spots.length)]);
    particles.burst(p.x - rig.origin[0], p.y, p.z - rig.origin[2], 1, { color: '#eaf6ff', speed: 0.5, up: 0.5, life: 0.4, size: 0.2, gravity: 0, bright: 3.5 });
  }

  // Covers and signs. Never called while you are sitting at a table.
  refreshTables() {
    for (const id of Object.keys(TABLES)) {
      const waiting = this.progress.isOpen(id) && !tuning.openAll && !this.progress.shown.has(id) && CONFIG.opensAt[id] > 0;
      this.world.setOpen(id, this.isOpen(id) && !waiting, CONFIG.opensAt[id]);
    }
  }

  // Good news to share when you are back on your feet.
  news() {
    this.refreshTables();
    const gift = this.bank.rescue();
    const opened = Object.keys(TABLES).filter((id) => CONFIG.opensAt[id] > 0 && this.progress.isOpen(id) && !this.progress.shown.has(id));
    for (const id of opened) { this.progress.shown.add(id); this.world.setOpen(id, true, 0, true); }
    const lines = [];
    if (gift) lines.push(`Everyone has nights like this. Here are ${gift} chips, on the house.`);
    if (opened.length && !tuning.openAll) {
      this.stage.sound.sweep(); this.stage.sound.chord(4);
      const names = opened.map((id) => TABLES[id].name);
      lines.push(`Look at that, the cloth is off! The ${new Intl.ListFormat('en', { type: 'conjunction' }).format(names)} ${names.length > 1 ? 'tables are' : 'table is'} open to you now, for good.`);
      if (opened.includes('poker')) lines.push('And whenever you feel ready, ask the four of them about poker night.');
    }
    if (lines.length) this.say('Marrow', lines, this.world.host);
    this.save();
  }

  // 'world', 'moving' or 'table'. The stylesheet shows the right buttons.
  setMode(mode) { this.mode = mode; document.body.dataset.mode = mode; }

  // -------------------------------------------------------------- input
  onKey(code) {
    if (this.mode === 'table') {
      if (code === 'Escape') this.askToStand(); else this.table.onKey(code);
      return;
    }
    if (this.mode === 'festival') { if (['KeyE', 'Space', 'Enter', 'Escape'].includes(code)) this.endFestival(); return; }
    if (this.mode !== 'world') return;
    if (this.ui.talking) { if (['KeyE', 'Space', 'Enter', 'Escape'].includes(code)) this.ui.next(); return; }
    if (this.world.key(code, true)) this.ui.hideHint();
    if (code === 'KeyE') this.interact();
  }

  onKeyUp(code) { this.world.key(code, false); }
  onBlur() { this.world.held.clear(); }

  interact() {
    const { near } = this.world;
    if (this.mode !== 'world' || this.ui.talking || this.showing || !near) return;
    this.world.goal = null;
    if (near.kind === 'table') { if (this.isOpen(near.id)) this.sit(near.id); else this.lookAtCloth(near.id); }
    if (near.kind === 'shop') { this.world.held.clear(); this.world.keeper.talking = 0.5; this.stage.sound.blip(); this.shop.open(); }
    if (near.kind === 'car') { if (near.id === 'car-super') this.stage.sound.rev(); else this.stage.sound.honk(near.id === 'car-tourer'); this.world.luxury.honk(near.id); return; }
    if (near.kind === 'sky') this.festival(true);
    if (near.kind === 'host') this.talkToHost();
  }

  say(name, lines, speaker = null, then = () => {}) {
    this.world.canWalk = false;
    this.ui.talk(name, lines, {
      onBlip: () => { if (speaker) { speaker.talking = 0.16; this.stage.sound.blip(); } },
      onDone: () => { this.world.canWalk = true; then(); },
    });
  }

  lookAtCloth(id) {
    const need = CONFIG.opensAt[id].toLocaleString('en-US'); const best = this.bank.best.toLocaleString('en-US');
    this.say('A note on the cloth', [`The ${TABLES[id].name} table opens once you have held ${need} chips at the same time. Your best so far is ${best}.`]);
  }

  talkToHost() {
    const { chips } = this.bank; const { start } = CONFIG.bank;
    let lines;
    if (!this.world.greeted) {
      lines = ['Come in, come in, out of the dark! Welcome to Lantern House.',
        'I keep the lamps lit and the tea warm. The cards look after themselves.',
        'Blackjack is in the middle, and the old slot machine stands by the fire. The other tables come out from under their cloths as your chips grow. Hop on a stool when you like.',
        'And if you want a new hat, Pip keeps the counter at the back.'];
    } else if (this.tables.poker.night) lines = ['The four of them kept your seat warm. Poker night is waiting for you.'];
    else if (this.isOpen('poker') && !this.progress.won) lines = ['They hold a poker night here, you know. One table, five players, no second chances.', 'Nobody has ever beaten all four of them. I keep a few hundred lanterns ready, just in case.'];
    else if (this.progress.won) lines = ['I can still see those lanterns when I close my eyes. Step outside if you want to watch them again.'];
    else if (chips > start) lines = [`${(chips - start).toLocaleString('en-US')} chips up! The lanterns are burning brighter for you.`];
    else if (chips < start) lines = ['A quiet run of cards, was it? The next hand never knows about the last one.'];
    else lines = ['Take your time. Nobody is ever hurried out of Lantern House.'];
    lines = lines.map((l) => l.replaceAll('Lantern House', CONFIG.title));
    this.world.greeted = true; this.progress.met = true;
    this.say('Marrow', lines, this.world.host);
  }

  startAt(id) {
    if (!Object.hasOwn(this.tables, id ?? '')) return;
    const stool = stoolOf(TABLES[id]);
    this.world.pos = { x: stool.x, z: stool.z + 2.4 };
    this.world.aimCamera(true);
    if (this.isOpen(id)) this.sit(id); else this.lookAtCloth(id);
  }

  // -------------------------------------------------------------- the join
  sit(id) {
    this.ui.close();
    this.stage.sound.music.play('table');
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
    this.stage.sound.music.play('village');
    this.stage.run(() => (tuning.reducedMotion ? this.fadeTo('world') : this.standUp()));
  }

  * sitDown() {
    const { stage, world, table } = this;
    const { rig } = stage;
    const from = { ...world.pos };
    const start = world.cameraSpot();
    const { home, origin } = rig; const { leave = [0, -31, -7], arrive = [0, 9, -4] } = home.swoop ?? {};
    const seat = this.stool;
    const there = (p) => p.map((v, i) => v + origin[i]);
    world.player.face(Math.PI);
    // Down low behind the player, past the shoulder, then up over the felt.
    const fly = new Flight(start.position, leave, there(home.position), arrive, SHOT);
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
    const fly = new Flight(from(rig.pos), rig.home.swoop?.rise ?? [0, -10, 5], end.position, [0, 9, 5], SHOT);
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
    this.world.current = null;
    this.news();
  }

  // -------------------------------------------------------------- the ending
  // A few lanterns stay in the sky for good, and you can go out to watch again.
  lightTheSky() {
    this.world.sky.amount = 0.35;
    if (!this.world.places.some((p) => p.kind === 'sky')) this.world.places.push({ kind: 'sky', spot: { x: 0, z: 21 }, height: 1.4, reach: 2.6, label: 'Watch the lanterns' });
  }

  festival(again = false) {
    this.setMode('moving');
    this.stage.sound.music.play('festival');
    this.stage.run(() => this.festivalScript(again));
  }

  * festivalScript(again) {
    const { stage, world } = this;
    const cover = document.getElementById('fade');
    this.setMode('moving');
    if (!again) { this.table.ui.quiet(); yield* this.table.close(); }
    cover.classList.add('on');
    yield 0.5;
    world.setMix(0, 1);
    world.player.seated = false; world.player.fallen = 0; world.current = null;
    world.gather(true);
    world.sky.release();
    bend.origin.value.set(0, 22);
    const from = { position: [0, 1.6, 40], look: [0, 0.6, 24] }; const to = { position: [0, 5.2, 47], look: [0, 7, 18] };
    stage.rig.override = tuning.reducedMotion ? to : from;
    cover.classList.remove('on');
    stage.sound.chord(5);
    for (let t = 0; t < 7; t += 1 / 60) {
      const k = tuning.reducedMotion ? 1 : smooth((t - 1.2) / 5.5);
      const mix = (key) => from[key].map((v, i) => v + (to[key][i] - v) * k);
      stage.rig.override = { position: mix('position'), look: mix('look') };
      yield 1 / 60;
    }
    this.setMode('festival');
    this.ui.ending(again ? ['The lantern festival', 'Every lantern carries a good evening. Quite a few of them are yours.', 'Back to the village']
      : ['The lantern festival', `You beat all four of them, so tonight the whole village lets its lanterns go. Thank you for playing ${CONFIG.title}.`, 'Stay a while'], () => this.endFestival());
    yield CHECKPOINT;
  }

  endFestival() {
    if (this.mode !== 'festival') return;
    this.setMode('moving');
    this.ui.ending(null);
    this.stage.sound.music.play('village');
    this.stage.run(() => this.leaveFestival());
  }

  * leaveFestival() {
    const cover = document.getElementById('fade');
    cover.classList.add('on');
    yield 0.4;
    this.world.gather(false);
    this.lightTheSky();
    this.finishStanding({ x: 0, z: 24 });
    cover.classList.remove('on');
    yield 0.2;
    yield CHECKPOINT;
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
    this.sinceSave += dt;
    if (this.sinceSave > 0.5) { this.sinceSave = 0; this.save(); }
    world.step(dt, stage.time, inWorld);
    if (inWorld) this.twinkle(dt);
    if (this.mode === 'table') this.table.update();
    else {
      ui.setChips(this.bank.chips);
      const show = inWorld && !ui.talking && !this.showing ? world.near : null;
      ui.prompt(show, show && world.screenSpot(show));
      ui.step(dt);
    }
  }
}
