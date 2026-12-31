// Where everything stands. x runs left to right, z runs from the back wall
// toward the front door. No graphics here, so the layout can be tested.
// The blackjack table sits at 0,0 and its felt is at height 0.
export const FLOOR = -2.4;
export const ROOM = { left: -22, right: 22, back: -17, front: 17, wallHeight: 10.5 };
export const DOOR = { half: 3.4 };
export const BOUNDS = { left: -21, right: 21, back: -16, front: 27 };
export const PLAYER_RADIUS = 1;

export const START = { x: 0, z: 24.5 };
export const TABLES = { // open tables, by the middle of the felt
  blackjack: { x: 0, z: 0, name: 'blackjack' },
  roulette: { x: -15.4, z: 5, name: 'roulette', bump: { x: -3.25, z: -0.1 } },
  slots: { x: -6.4, z: -14.4, name: 'the slot machine', machine: true }, // stands against the back wall
  baccarat: { x: 15.2, z: 5, name: 'baccarat' },
  poker: { x: 12.4, z: -11, name: 'poker', seats: true }, // four villagers sit here, so it needs no dealer
};
// Where they sit, measured from the middle of the table, clockwise from the player
export const SEATS = [
  { x: -6.95, z: 0.1, turn: Math.PI / 2 }, { x: -2.85, z: -4.75, turn: 0.2 }, { x: 2.85, z: -4.75, turn: -0.2 }, { x: 6.95, z: 0.1, turn: -Math.PI / 2 },
];
export const stoolOf = (t) => ({ x: t.x, z: t.z + (t.machine ? 4.3 : 5.7) });
export const dealerOf = (t) => ({ x: t.x, z: t.z - 5.6 });
export const STOOL = stoolOf(TABLES.blackjack);
export const HOST = { x: -5.2, z: 11.2 };
export const SHOP = { x: -14.5, z: -9.9 }; // where you stand to look at the counter
export const KEEPER = { x: -14.5, z: -14 };
export const SIGNS = [{ x: 5.2, z: 5.9, turn: -0.15, table: 'blackjack' }, { x: -9.8, z: 10.4, turn: 0.12, table: 'roulette' }, { x: 10, z: 10.4, turn: 0.12, table: 'baccarat' }, { x: 8, z: -6.4, turn: 0.15, table: 'poker' }];
export const FIREPLACE = { x: 0.6, z: -16 };
export const COUNTER = { x: -14.5, z: -12 };
export const PLANTS = [{ x: -20, z: 14.4 }, { x: 20, z: 14.4 }, { x: 6, z: -15.6 }, { x: 20, z: -1 }, { x: -20.2, z: -1.2 }];
export const LANTERNS = [ // hanging lights: x, height, z
  [-19.6, 6.6, -1.5], [19.8, 6.6, -1.8], [12.4, 7.6, -11], [-14.5, 6.6, -11], [-8.2, 7.4, -3], [7.5, 7.4, -1],
  [-17.5, 6.2, 12.5], [17.5, 6.2, 12.5], [-2.4, 7.8, -9], [-20, 5.4, -15], [20, 5.4, -15],
];
export const PORCH_LANTERNS = [[-3.8, 2.3, 17], [3.8, 2.3, 17], [-6.4, 1.6, 23.6], [6.4, 1.6, 23.6]];

const box = (x, z, w, d) => ({ box: true, x, z, hw: w / 2, hd: d / 2 });
const circle = (x, z, r) => ({ x, z, r });
const frontWall = ROOM.right - DOOR.half;

export const OBSTACLES = [
  ...Object.values(TABLES).flatMap((t) => {
    const stool = stoolOf(t); const dealer = dealerOf(t);
    if (t.machine) return [box(t.x, t.z + 0.3, 6, 4.4), circle(stool.x, stool.z, 0.7)];
    const others = t.seats ? SEATS.map((s) => circle(t.x + s.x, t.z + s.z, 1)) : [circle(dealer.x, dealer.z, 1)];
    return [box(t.x, t.z, 12.6, 7.6), circle(stool.x, stool.z, 0.7), ...others];
  }),
  ...SIGNS.map((s) => circle(s.x, s.z, 0.6)),
  circle(HOST.x, HOST.z, 1),
  box(FIREPLACE.x, FIREPLACE.z, 7, 2.6),
  box(COUNTER.x, COUNTER.z, 9, 2.2),
  circle(KEEPER.x, KEEPER.z, 1),
  ...PLANTS.map((p) => circle(p.x, p.z, 1)),
  box(-DOOR.half - frontWall / 2, ROOM.front, frontWall, 0.9),
  box(DOOR.half + frontWall / 2, ROOM.front, frontWall, 0.9),
  box(-14.6, 22.8, 14.4, 10.6), // hedges beside the path
  box(14.6, 22.8, 14.4, 10.6),
];
