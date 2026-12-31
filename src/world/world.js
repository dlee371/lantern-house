import * as THREE from 'three';
import { bend, bendPoint } from '../juice/bend.js';
import { Spring } from '../juice/springs.js';
import { moveCircle } from './collide.js';
import * as L from './layout.js';
import { Room } from './room.js';
import { SkyLanterns } from './festival.js';
import { Luxury, SPOTS } from './luxury.js';
import { LOOKS, Villager } from './villager.js';

const SPEED = 11; // walking, in units per second
const CAMERA = { up: 17.5, back: 23 };
const BEND = 0.0042;
const CLOTHS = { blackjack: ['#8c2833', '#7a2029'], roulette: ['#3d6a78', '#335a66'], baccarat: ['#6b3a5e', '#5c3050'], poker: ['#4b7d63', '#3f6b54'] };
const CROWD = [[-3.3, 25.6], [3.3, 25.6], [-1.7, 22.6], [1.9, 22.4], [-5, 23], [5.2, 23.1], [-3.6, 20.4], [0.1, 19.9], [3.8, 20.2]];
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

    this.goal = null; // where a click or tap sent you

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
    this.keeper = add('keeper', L.KEEPER, 0);
    this.player.onStep = () => stage.sound.step();
    this.sky = new SkyLanterns(stage.scene);
    this.luxury = new Luxury(stage.scene);
    this.watch = null; // a spot the camera should look at instead of you
    this.closer = new Spring(0, { frequency: 0.8, damping: 1 }); // 0 = normal distance, 1 = close up
    this.party = null; // everyone outside, during the festival
    this.cloths = {};
    this.greeted = false;
    this.focus = [new Spring(0, { frequency: 0.8, damping: 1 }), new Spring(L.START.z - 3, { frequency: 0.8, damping: 1 })];

    this.places = [
      ...Object.entries(L.TABLES).map(([id, t]) => ({ kind: 'table', id, spot: L.stoolOf(t), height: 1.2, reach: 4.8, label: `Play ${t.name}` })),
      { kind: 'shop', spot: L.SHOP, height: 2.2, reach: 3.6, label: 'Look at the shop' },
      { kind: 'host', spot: L.HOST, height: 2.6, reach: 4, label: 'Talk' },
    ];
    this.near = null;
    this.setMix(0);
  }

  key(code, down) {
    if (!KEYS[code]) return false;
    if (down) { this.held.add(code); this.goal = null; } else this.held.delete(code);
    return true;
  }

  // Dress the player. The old figure is swapped for a new one in the same spot.
  dress(look) {
    const old = this.player;
    const v = new Villager({ ...LOOKS.player, ...look });
    v.group.position.copy(old.group.position); v.heading.snap(old.heading.value);
    v.onStep = old.onStep; v.seated = old.seated; v.fallen = old.fallen;
    this.stage.scene.add(v.group);
    old.dispose();
    this.player = v;
  }

  // Put out the big things you own. `coming` is one that is about to drop in.
  setLuxury(items, coming = null) {
    const big = items.filter((i) => SPOTS[i.where]); const keep = new Set(big.map((i) => i.id));
    for (const id of [...this.luxury.things.keys()]) if (!keep.has(id)) this.luxury.remove(id);
    for (const item of big) this.luxury.add(item, item.id === coming);
    this.places = this.places.filter((p) => p.kind !== 'car');
    for (const i of big) if (i.where !== 'mantel') this.places.push({ kind: 'car', id: i.id, spot: i.where === 'stage' ? { x: 5.2, z: 26.6 } : { x: Math.sign(SPOTS[i.where].x) * 6.6, z: 23 }, height: 1.4, reach: 2.4, label: i.where === 'stage' ? 'Rev the engine' : 'Honk the horn' });
  }

  // Cover a table, or take its cloth off with a flourish.
  setOpen(id, open, opensAt, flourish = false) {
    const cloth = this.cloths[id];
    if (!open && !cloth) {
      const mesh = this.room.buildCloth(L.TABLES[id], ...CLOTHS[id]);
      this.tables[id].group.add(mesh);
      this.cloths[id] = { mesh, lift: new Spring(0, { frequency: 0.55, damping: 1 }), leaving: false };
      this.room.paintSign(id, opensAt);
    } else if (open && cloth) {
      this.room.paintSign(id, 0);
      if (flourish) { cloth.leaving = true; cloth.lift.target = 1; } else this.dropCloth(id);
    }
    const place = this.places.find((p) => p.id === id);
    place.label = `${open ? 'Play' : 'Look at'} ${L.TABLES[id].name}`;
  }

  dropCloth(id) { const { mesh } = this.cloths[id]; mesh.removeFromParent(); mesh.geometry.dispose(); delete this.cloths[id]; }

  // Everyone out on the path, facing the sky. `false` sends them back.
  gather(on) {
    const guests = [...this.dealers, this.keeper, this.host, ...(this.tables.poker?.people ?? [])];
    if (on) {
      this.party = guests.map((v) => ({ v, parent: v.group.parent, position: v.group.position.clone(), heading: v.heading.value, seated: v.seated }));
      guests.forEach((v, i) => {
        const [x, z] = CROWD[i % CROWD.length];
        this.stage.scene.add(v.group);
        v.group.visible = true; v.seated = false; v.waving = true; v.setLight(1);
        v.group.scale.setScalar(1);
        v.group.position.set(x, L.FLOOR, z);
        v.heading.snap(-x * 0.06);
      });
      this.pos = { x: 0, z: 25.4 };
      this.player.group.position.set(0, L.FLOOR, 25.4); this.player.heading.snap(0); this.player.waving = true;
    } else if (this.party) {
      for (const { v, parent, position, heading, seated } of this.party) {
        parent.add(v.group); v.group.position.copy(position); v.heading.snap(heading); v.seated = seated; v.waving = false;
        if (v.home !== undefined) v.group.scale.setScalar(0.82);
      }
      this.party = null; this.player.waving = false;
    }
  }

  // Walk to where the pointer is on the floor.
  walkTo(event) {
    const ray = this.ray ??= new THREE.Raycaster();
    ray.setFromCamera(this.stage.toPointer(event, new THREE.Vector2()), this.stage.camera);
    const { origin, direction } = ray.ray;
    if (direction.y > -0.05) return;
    const k = (L.FLOOR - origin.y) / direction.y;
    this.goal = { x: origin.x + direction.x * k, z: origin.z + direction.z * k, stuck: 0 };
  }

  // 0 = cozy room, 1 = nothing but the table. Drives the whole change of mood.
  setMix(mix, presence = 1 - mix) {
    this.stage.setMood(mix);
    this.room.setPresence(presence);
    bend.amount.value = BEND * (1 - mix);
    const fall = Math.max(0, 1 - presence - 0.3) / 0.7;
    this.luxury.setPresence(presence, 46 * fall ** 3);
    this.sky.presence = Math.max(0, 1 - (1 - presence) * 2);
    for (const v of [this.player, this.host, this.keeper, ...this.dealers]) {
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
    const k = 1 - 0.55 * this.closer.value; const y = L.FLOOR + 1.6 + (this.watch?.up ?? 0) * this.closer.value;
    return { position: [x, y + (CAMERA.up - 1.6) * k, z + CAMERA.back * k], look: [x, y, z] };
  }

  aimCamera(snap = false) {
    this.closer.target = this.watch ? 1 : 0;
    this.focus[0].target = this.watch?.x ?? Math.max(-8.5, Math.min(8.5, this.pos.x));
    this.focus[1].target = this.watch?.z ?? Math.max(-8.5, Math.min(23, this.pos.z - 1.5));
    if (snap) this.closer.snap(this.closer.target);
    if (snap) for (const f of this.focus) f.snap(f.target);
  }

  // Called every frame in real time. `walking` is false during a camera shot.
  step(dt, time, walking) {
    this.room.step(dt, time);
    this.sky.step(dt, time);
    this.luxury.step(dt, time);
    if (!this.room.group.visible) return;
    for (const [id, c] of Object.entries(this.cloths)) if (c.leaving) {
      const k = c.lift.step(dt);
      c.mesh.position.set(0, k * 13, -k * 3); c.mesh.rotation.set(-k * 0.5, k * 0.7, k * 0.35); c.mesh.scale.setScalar(Math.max(0.001, 1 - k * 0.98));
      if (k > 0.99) this.dropCloth(id);
    }
    let speed = 0;
    if (walking) {
      let dx = 0; let dz = 0;
      if (this.canWalk) for (const k of this.held) { dx += KEYS[k][0]; dz += KEYS[k][1]; }
      if (this.goal && this.canWalk && !dx && !dz) {
        dx = this.goal.x - this.pos.x; dz = this.goal.z - this.pos.z;
        if (Math.hypot(dx, dz) < 0.5) { this.goal = null; dx = 0; dz = 0; }
      } else if (!this.canWalk) this.goal = null;
      const len = Math.hypot(dx, dz);
      const ease = Math.min(1, dt * (len ? 11 : 15));
      this.vel.x += ((len ? dx / len : 0) * SPEED - this.vel.x) * ease;
      this.vel.z += ((len ? dz / len : 0) * SPEED - this.vel.z) * ease;
      const before = this.pos;
      this.pos = moveCircle(before, this.vel.x * dt, this.vel.z * dt, L.PLAYER_RADIUS, L.OBSTACLES, L.BOUNDS);
      if (len) this.player.face(Math.atan2(dx, dz));
      // Legs match real movement, so pushing against a wall does not moonwalk
      speed = dt > 0 ? Math.min(1, Math.hypot(this.pos.x - before.x, this.pos.z - before.z) / dt / SPEED) : 0;
      if (this.goal && len) { this.goal.stuck = speed < 0.12 ? this.goal.stuck + dt : 0; if (this.goal.stuck > 0.35) this.goal = null; } // something is in the way
      this.player.group.position.set(this.pos.x, L.FLOOR, this.pos.z);
      this.aimCamera();
      for (const f of this.focus) f.step(dt);
      this.closer.step(dt);
      bend.origin.value.set(this.focus[0].value, this.focus[1].value);
      this.stage.rig.override = this.cameraSpot();
    }
    this.player.step(dt, speed);
    if (this.party) { for (const { v } of this.party) if (v.home === undefined) v.step(dt, 0); /* the poker table moves its own four */ this.near = null; return; }

    const toPlayer = Math.hypot(this.pos.x - L.HOST.x, this.pos.z - L.HOST.z);
    this.host.face(toPlayer < 14 ? Math.atan2(this.pos.x - L.HOST.x, this.pos.z - L.HOST.z) : 0.7);
    this.host.step(dt, 0);
    if (!this.greeted && toPlayer < 16 && toPlayer > 4) { // a wave from across the room
      this.host.arms[1].rotation.x = -2.6;
      this.host.arms[1].rotation.z = Math.sin(time * 8) * 0.35;
    } else this.host.arms[1].rotation.z = 0;
    for (const d of this.dealers) d.step(dt, 0);
    this.keeper.step(dt, 0);
    this.keeper.group.position.y = L.FLOOR + 0.5 - this.keeper.fallen;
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
