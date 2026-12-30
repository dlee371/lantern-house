import * as THREE from 'three';
import { bend, bendPoint } from '../juice/bend.js';
import { Spring } from '../juice/springs.js';
import { moveCircle } from './collide.js';
import * as L from './layout.js';
import { Room } from './room.js';
import { LOOKS, Villager } from './villager.js';

const SPEED = 11; // walking, in units per second
const CAMERA = { up: 17.5, back: 23 };
const BEND = 0.0042;
const KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

// The village room: walking, who and what is nearby, and the follow camera.
export class World {
  // `tables` maps a name to { group }: the real card and wheel tables.
  constructor(stage, tables) {
    this.tables = tables;
    this.current = null; // the table being sat at
    this.stage = stage;
    this.room = new Room(stage.scene);
    this.held = new Set();
    this.canWalk = true;
    this.pos = { ...L.START };
    this.vel = { x: 0, z: 0 };

    const add = (look, spot, heading) => {
      const v = new Villager(LOOKS[look]);
      v.group.position.set(spot.x, L.FLOOR, spot.z);
      v.heading.snap(heading);
      stage.scene.add(v.group);
      return v;
    };
    this.player = add('player', L.START, Math.PI);
    this.host = add('host', L.HOST, 0.7);
    this.dealers = [add('dealer', L.dealerOf(L.TABLES.blackjack), 0), add('croupier', L.dealerOf(L.TABLES.roulette), 0), add('banker', L.dealerOf(L.TABLES.baccarat), 0)];
    this.player.onStep = () => stage.sound.step();
    this.greeted = false;
    this.focus = [new Spring(0, { frequency: 0.8, damping: 1 }), new Spring(L.START.z - 3, { frequency: 0.8, damping: 1 })];

    this.places = [
      ...Object.entries(L.TABLES).map(([id, t]) => ({ kind: 'table', id, spot: L.stoolOf(t), height: 1.2, reach: 4.8, label: `Play ${t.name}` })),
      { kind: 'host', spot: L.HOST, height: 2.6, reach: 4, label: 'Talk' },
      ...L.COVERED.map((t) => ({ kind: 'covered', name: t.name, spot: t, height: 1.2, reach: 5.3, label: 'Look' })),
    ];
    this.near = null;
    this.setMix(0);
  }

  key(code, down) {
    if (!KEYS[code]) return false;
    if (down) this.held.add(code); else this.held.delete(code);
    return true;
  }

  // 0 = cozy room, 1 = nothing but the table. Drives the whole change of mood.
  setMix(mix, presence = 1 - mix) {
    this.stage.setMood(mix);
    this.room.setPresence(presence);
    bend.amount.value = BEND * (1 - mix);
    const fall = Math.max(0, 1 - presence - 0.3) / 0.7;
    for (const v of [this.player, this.host, ...this.dealers]) {
      v.group.visible = presence > 0.02;
      v.fallen = 46 * fall ** 3;
      v.setLight(Math.max(0, 1 - (1 - presence) * 1.8));
    }
    // The other tables leave with the room. The one you sit at stays.
    for (const [id, { group }] of Object.entries(this.tables)) {
      const here = id === this.current;
      group.visible = here || presence > 0.02;
      group.position.y = here ? 0 : -46 * fall ** 3;
    }
  }

  // Where the follow camera wants to be right now.
  cameraSpot() {
    const x = this.focus[0].value; const z = this.focus[1].value;
    return { position: [x, L.FLOOR + CAMERA.up, z + CAMERA.back], look: [x, L.FLOOR + 1.6, z] };
  }

  aimCamera(snap = false) {
    this.focus[0].target = Math.max(-8.5, Math.min(8.5, this.pos.x));
    this.focus[1].target = Math.max(-4.5, Math.min(23, this.pos.z - 1.5));
    if (snap) for (const f of this.focus) f.snap(f.target);
  }

  // Called every frame in real time. `walking` is false during a camera shot.
  step(dt, time, walking) {
    this.room.step(dt, time);
    if (!this.room.group.visible) return;
    let speed = 0;
    if (walking) {
      let dx = 0; let dz = 0;
      if (this.canWalk) for (const k of this.held) { dx += KEYS[k][0]; dz += KEYS[k][1]; }
      const len = Math.hypot(dx, dz);
      const ease = Math.min(1, dt * (len ? 11 : 15));
      this.vel.x += ((len ? dx / len : 0) * SPEED - this.vel.x) * ease;
      this.vel.z += ((len ? dz / len : 0) * SPEED - this.vel.z) * ease;
      const before = this.pos;
      this.pos = moveCircle(before, this.vel.x * dt, this.vel.z * dt, L.PLAYER_RADIUS, L.OBSTACLES, L.BOUNDS);
      if (len) this.player.face(Math.atan2(dx, dz));
      // Legs match real movement, so pushing against a wall does not moonwalk
      speed = dt > 0 ? Math.min(1, Math.hypot(this.pos.x - before.x, this.pos.z - before.z) / dt / SPEED) : 0;
      this.player.group.position.set(this.pos.x, L.FLOOR, this.pos.z);
      this.aimCamera();
      for (const f of this.focus) f.step(dt);
      bend.origin.value.set(this.focus[0].value, this.focus[1].value);
      this.stage.rig.override = this.cameraSpot();
    }
    this.player.step(dt, speed);

    const toPlayer = Math.hypot(this.pos.x - L.HOST.x, this.pos.z - L.HOST.z);
    this.host.face(toPlayer < 14 ? Math.atan2(this.pos.x - L.HOST.x, this.pos.z - L.HOST.z) : 0.7);
    this.host.step(dt, 0);
    if (!this.greeted && toPlayer < 16 && toPlayer > 4) { // a wave from across the room
      this.host.arms[1].rotation.x = -2.6;
      this.host.arms[1].rotation.z = Math.sin(time * 8) * 0.35;
    } else this.host.arms[1].rotation.z = 0;
    for (const d of this.dealers) d.step(dt, 0);
    this.host.group.position.y = L.FLOOR - this.host.fallen;
    for (const d of this.dealers) d.group.position.y = L.FLOOR + 1.1 - d.fallen; // stands on a step to see over the table

    this.near = null;
    let best = Infinity;
    if (walking) for (const p of this.places) {
      const d = Math.hypot(this.pos.x - p.spot.x, this.pos.z - p.spot.z);
      if (d < p.reach && d < best) { best = d; this.near = p; }
    }
  }

  // Page position just above a place, for the prompt.
  screenSpot(place) {
    return this.stage.toScreen(bendPoint(new THREE.Vector3(place.spot.x, place.height, place.spot.z)));
  }

  // Hop between the floor and the stool. k runs from 0 to 1.
  hop(from, to, fromY, toY, k) {
    const e = k * k * (3 - 2 * k);
    this.pos = { x: from.x + (to.x - from.x) * e, z: from.z + (to.z - from.z) * e };
    const y = fromY + (toY - fromY) * e + Math.sin(k * Math.PI) * 1.3;
    this.player.group.position.set(this.pos.x, L.FLOOR + y - this.player.fallen, this.pos.z);
  }
}
