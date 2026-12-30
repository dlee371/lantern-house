// Where everything stands. x runs left to right, z runs from the back wall
// toward the front door. No graphics here, so the layout can be tested.
// The blackjack table sits at 0,0 and its felt is at height 0.
export const FLOOR = -2.4;
export const ROOM = { left: -22, right: 22, back: -13, front: 17, wallHeight: 10.5 };
export const DOOR = { half: 3.4 };
export const BOUNDS = { left: -21, right: 21, back: -12, front: 27 };
export const PLAYER_RADIUS = 1;

export const START = { x: 0, z: 24.5 };
export const STOOL = { x: 0, z: 5.7 };
export const HOST = { x: -6.6, z: 10.2 };
export const DEALER = { x: 0, z: -5.6 };
export const COVERED = [ // tables that open in later phases
  { x: -15, z: 5.5, name: 'roulette' },
  { x: 15, z: 5.5, name: 'baccarat' },
  { x: 14.5, z: -6, name: 'poker' },
];
export const FIREPLACE = { x: 5.5, z: -12 };
export const COUNTER = { x: -14.5, z: -8 };
export const PLANTS = [{ x: -20, z: 14.4 }, { x: 20, z: 14.4 }, { x: -3.2, z: -11.6 }, { x: 20, z: -1 }, { x: -20.2, z: -1.2 }];
export const LANTERNS = [ // hanging lights: x, height, z
  [-15, 6.4, 5.5], [15, 6.4, 5.5], [14.5, 6.6, -6], [-14.5, 6.6, -7], [-7.5, 7.4, -1], [7.5, 7.4, -1],
  [-17.5, 6.2, 12.5], [17.5, 6.2, 12.5], [-1.6, 7.8, -9], [-20, 5.4, -11], [20, 5.4, -11],
];
export const PORCH_LANTERNS = [[-3.8, 2.3, 17], [3.8, 2.3, 17], [-6.4, 1.6, 23.6], [6.4, 1.6, 23.6]];

const box = (x, z, w, d) => ({ box: true, x, z, hw: w / 2, hd: d / 2 });
const circle = (x, z, r) => ({ x, z, r });
const frontWall = ROOM.right - DOOR.half;

export const OBSTACLES = [
  box(0, 0, 12.6, 7.6), // blackjack table
  circle(STOOL.x, STOOL.z, 0.7),
  circle(HOST.x, HOST.z, 1),
  circle(DEALER.x, DEALER.z, 1),
  ...COVERED.map((t) => circle(t.x, t.z, 3.5)),
  box(FIREPLACE.x, FIREPLACE.z, 7, 2.6),
  box(COUNTER.x, COUNTER.z, 9, 2.2),
  ...PLANTS.map((p) => circle(p.x, p.z, 1)),
  box(-DOOR.half - frontWall / 2, ROOM.front, frontWall, 0.9),
  box(DOOR.half + frontWall / 2, ROOM.front, frontWall, 0.9),
  box(-14.6, 22.8, 14.4, 10.6), // hedges beside the path
  box(14.6, 22.8, 14.4, 10.6),
];
