import { tuning } from './tuning.js';
import { chipsFor } from '../engine/chips.js';
import { classifyPayout, countSteps } from '../engine/payout.js';
import { CONFIG } from '../config.js';
import { Flight, throwPath } from './flight.js';
import { CHECKPOINT } from './director.js';

// Shared scripts that every game can use. Each `yield` is a wait in seconds.

// The slow flip: lift, pause, turn, slam. About 1.6 seconds at full drama.
// Lower drama shortens the wait and softens the slam.
export function* revealCard(stage, card, drama = 1) {
  const { sound, rig, director, particles } = stage;
  const x = card.x.target; const z = card.z.target;
  sound.tension(1.15 * drama);
  if (!tuning.reducedMotion) rig.pushTo([x, 1.8, z + 1.8], 0.45 * drama, 0.75 / drama, [x, 1.25, z + 0.2]);
  card.lift.frequency = 1.3 / drama;
  card.lift.target = 1.15 * (0.4 + 0.6 * drama);
  card.tiltX.target = 0.3;
  yield 0.6 * drama;
  card.tiltZ.velocity = 1.6; // a nervous twitch while we wait
  yield 0.42 * drama;
  card.flipTo(true, 1.5);
  yield 0.24;
  sound.flip();
  card.lift.frequency = 5;
  card.lift.target = 0;
  card.lift.velocity = -11;
  card.tiltX.target = 0;
  yield 0.11;
  card.flip.frequency = 4;
  sound.thud(0.5 + 0.5 * drama);
  director.hitstop(0.07);
  rig.kick(drama);
  rig.shake(0.5 * drama);
  particles.burst(x, 0.1, z, 34, { color: '#ffd9a0', speed: 5, up: 1.4, life: 0.5, size: 0.07, bright: 1.2 });
  card.scale.velocity = 3;
  yield 0.2;
  rig.goHome();
  yield 0.15;
  yield CHECKPOINT;
}

const CHIP_COUNT = { small: 7, medium: 12, big: 22, huge: 36 };

// Show a win. `returned` includes the stake, exactly as the engine reports it.
// `paid` is the chips to hand over when that differs from the overall profit,
// as when one split hand wins and the other loses.
// `center` is where on the table it happens.
// If there was no profit this does nothing, so a loss cannot be celebrated.
export function* celebrate(stage, { bet, returned, cards = [], pile, paid = null, center = [0, 0], numberAt = [center[0], 2.1, center[1] - 0.5], numberSize = 1 }) {
  const { tier, profit } = classifyPayout(bet, returned);
  if (!tier) return;
  const { sound, rig, director, particles, number, chips } = stage;
  const spectacular = tier === 'big' || tier === 'huge';
  const huge = tier === 'huge';

  // 1. The winning cards pop one at a time
  let note = 0;
  for (const card of cards) {
    card.pop(spectacular ? 1.15 : 0.9);
    sound.note(note++);
    particles.burst(card.x.value, 0.4, card.z.value, 8, { speed: 2.4, up: 2.5, life: 0.5, size: 0.06 });
    yield Math.max(0.1, 0.17 - note * 0.012);
  }

  // 2. The amount climbs, in quick steps that get quicker
  const [cx, cz] = center;
  number.group.position.set(...numberAt);
  number.start(tier);
  const steps = countSteps(profit, CONFIG.payoutTiers.find((t) => t.name === tier).steps);
  const grown = { small: 0.8, medium: 1, big: 1.25, huge: 1.5 }[tier];
  if (spectacular) { rig.pushTo([cx, 2, cz + 0.5], 0.13, 0.8); sound.fire(huge ? 2.6 : 1.7); }
  for (let i = 0; i < steps.length; i++) {
    const k = (i + 1) / steps.length;
    number.show(steps[i]);
    number.size.target = (0.55 + (grown - 0.55) * k) * numberSize;
    sound.note(note + i, 0.13 + 0.1 * k);
    if (spectacular) {
      number.fire.target = k * (huge ? 1.2 : 0.8);
      stage.heatBoost = k * (huge ? 0.9 : 0.6);
      rig.shake(0.05 * k);
    }
    yield 0.1 - 0.055 * k;
  }

  // 3. It lands
  yield 0.07;
  number.slam();
  sound.thud(spectacular ? 1 : 0.55);
  sound.chord({ small: 2, medium: 3, big: 4, huge: 5 }[tier]);
  if (spectacular) {
    director.hitstop(huge ? 0.1 : 0.06);
    rig.kick(huge ? 1.8 : 1.1);
    rig.shake(huge ? 0.95 : 0.65);
    stage.flash(huge ? '#ff9a3c' : '#ffc46b', huge ? 0.5 : 0.28);
    particles.burst(cx, 1.9, cz - 0.4, huge ? 170 : 80, { speed: huge ? 9 : 6.5, up: 5, life: 1.2, size: 0.12, bright: 2.2 });
  }
  yield CHECKPOINT;

  // 4. Chips burst up and stream to the pile
  const won = chipsFor(paid ?? profit, CHIP_COUNT[tier]);
  const gap = Math.min(0.045, 0.7 / won.length);
  const stream = 0.44;
  won.forEach((value, i) => {
    const chip = chips.add(value, cx, 0.4, cz + 0.2);
    const a = i * 2.4; const r = 1.1 + (i % 6) * 0.38;
    chip.scale.snap(0.3); chip.scale.target = 1;
    // A fountain: up and out, then each one peels away toward the pile
    chip.fly(throwPath([cx, 0.4, cz + 0.2], [cx + Math.cos(a) * r, 0.3, cz + 0.2 + Math.sin(a) * r * 0.6], 1.05 + (i % 5) * 0.05, 8 + (i % 3) * 1.5));
    pile.chips.push(chip); // owned straight away; only the picture is late
    pile.spot(chip, pile.chips.length - 1);
    chip.at(0.36 + i * gap, () => chip.swoop(...pile.slot(chip.place), stream));
  });
  yield spectacular ? 0.75 : 0.45;
  number.hide();
  stage.heatBoost = 0;
  rig.goHome();
  yield Math.max(0.1, won.length * gap + 0.36 + stream - (spectacular ? 0.75 : 0.45));
  yield CHECKPOINT;
}

// Losing is quick and quiet: the bet slides off and that is all.
export function* sweepAway(stage, pile) {
  const lost = pile.takeAll();
  if (lost.length) stage.sound.sweep();
  // Raked away: starts gently, leaves fast, and lifts over the rim
  lost.forEach((chip, i) => chip.at(i * 0.01, () => {
    const [x, y, z] = chip.position;
    chip.fly(new Flight([x, y, z], [0, 0, 0], [x * 0.75, y + 0.9, -5], [-x * 0.6, 4, -26], 0.36));
    chip.at(0.36, () => { chip.dead = true; });
  }));
  yield 0.4;
  yield CHECKPOINT;
}

// Two cards, 21: both rise, spin right round, slam down and burn.
export function* blackjackMoment(stage, cards) {
  const { sound, rig, director, particles } = stage;
  const x = cards.reduce((n, c) => n + c.x.target, 0) / cards.length;
  const z = cards[0].z.target;
  rig.pushTo([x, 1.8, z + 2], 0.32, 0.9, [x, 0.8, z]);
  sound.tension(0.7);
  stage.heatBoost = 0.6;
  cards.forEach((card, i) => {
    card.lift.frequency = 1.6;
    card.lift.target = 1 + i * 0.12;
    card.tiltX.target = 0.25;
    card.home ??= card.x.target;
    card.x.target = card.home + (i ? 0.45 : -0.45);
  });
  yield 0.38;
  cards.forEach((card, i) => {
    card.flip.frequency = 1.5; // one full turn, ending face up again
    card.flip.value = i ? -Math.PI * 2 : Math.PI * 2;
    card.flip.velocity = 0;
    card.fire.target = 1;
  });
  sound.fire(1.6);
  sound.flip();
  yield 0.5;
  sound.flip();
  for (const card of cards) {
    // Stay just off the felt, so the fire has room underneath
    card.lift.frequency = 4.5; card.lift.target = 0.14; card.lift.velocity = -9;
    card.tiltX.target = 0;
  }
  yield 0.12;
  sound.thud(1);
  sound.chord(4);
  director.hitstop(0.08);
  rig.kick(1.2); rig.shake(0.55);
  stage.flash('#ffb04a', 0.25);
  for (const card of cards) particles.burst(card.x.value, 0.3, z, 40, { speed: 5, up: 4, life: 0.9, size: 0.1 });
  yield 0.45;
  rig.goHome();
  yield CHECKPOINT;
}

// After the fire: let the cards settle back to where they were.
export function calmCards(cards) {
  for (const card of cards) {
    card.fire.target = 0;
    card.lift.target = 0;
    if (card.home !== undefined) { card.x.target = card.home; delete card.home; }
  }
}
