import { BETS, insideId } from '../../engine/roulette.js';

// Where every bet lies on the felt. No graphics, so it can be tested.
// Numbers run left to right in twelve columns: 1 2 3 upward, then 4 5 6...
export const BOARD = { left: -0.62, top: -2.0, cell: 0.43, row: 0.78, outer: 0.6 };
const { left, top, cell, row, outer } = BOARD;
export const GRID = { x0: left + cell, x1: left + cell * 13, z0: top, z1: top + row * 3 };
const DOZENS = GRID.z1 + outer;
export const BOTTOM = DOZENS + outer;
const EVENS = ['low', 'even', 'red', 'black', 'odd', 'high'];

const numberAtCell = (col, r) => col * 3 + (3 - r); // r = 0 is the far row
export const cellOf = (n) => (n === 0
  ? { x: left + cell / 2, z: top + row * 1.5, w: cell, d: row * 3 }
  : { x: GRID.x0 + (Math.floor((n - 1) / 3) + 0.5) * cell, z: top + (2 - ((n - 1) % 3) + 0.5) * row, w: cell, d: row });

// Boxes for the bets outside the number grid.
export const OUTSIDE = new Map();
for (const i of [1, 2, 3]) {
  OUTSIDE.set(`column${i}`, { x: GRID.x1 + cell / 2, z: top + (3 - i + 0.5) * row, w: cell, d: row });
  OUTSIDE.set(`dozen${i}`, { x: GRID.x0 + (i - 0.5) * cell * 4, z: GRID.z1 + outer / 2, w: cell * 4, d: outer });
}
EVENS.forEach((id, i) => OUTSIDE.set(id, { x: GRID.x0 + (i + 0.5) * cell * 2, z: DOZENS + outer / 2, w: cell * 2, d: outer }));

// Where chips for a bet are put.
export function spotOf(id) {
  if (OUTSIDE.has(id)) return OUTSIDE.get(id);
  const { type, numbers } = BETS.get(id);
  if (type === 'straight') return cellOf(numbers[0]);
  const inGrid = numbers.filter((n) => n > 0).map(cellOf);
  const mid = (key) => (Math.min(...inGrid.map((c) => c[key])) + Math.max(...inGrid.map((c) => c[key]))) / 2;
  const edge = type === 'six' || (type === 'street' && numbers[0] > 0) || id === '0-1-2-3';
  return { x: numbers[0] === 0 ? GRID.x0 : mid('x'), z: edge ? GRID.z1 : mid('z') };
}

// Which bet is under a point? Near a line between numbers means both of them.
export function betAt(x, z) {
  const nearX = cell * 0.26; const nearZ = row * 0.2;
  for (const [id, b] of OUTSIDE) {
    if (Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2 && !(z < GRID.z1 + nearZ * 0.7 && id.startsWith('dozen'))) return id;
  }
  if (x < left || x > GRID.x1 || z < top || z > GRID.z1 + nearZ) return null;
  const onEdge = z > GRID.z1 - nearZ * 0.8;
  if (x < GRID.x0 - nearX) return z <= GRID.z1 ? '0' : null;

  const line = Math.round((x - GRID.x0) / cell); // nearest upright line
  const onUpright = Math.abs(x - GRID.x0 - line * cell) < nearX && line < 12;
  const col = Math.max(0, Math.min(11, Math.floor((x - GRID.x0) / cell)));
  if (onEdge) {
    if (onUpright && line === 0) return '0-1-2-3';
    if (onUpright) return insideId([1, 2, 3, 4, 5, 6].map((n) => n + (line - 1) * 3));
    return insideId([1, 2, 3].map((n) => n + col * 3));
  }
  const r = Math.max(0, Math.min(2, Math.floor((z - top) / row)));
  const level = Math.round((z - top) / row); // nearest line running across
  const onAcross = level > 0 && level < 3 && Math.abs(z - top - level * row) < nearZ;
  const rows = onAcross ? [level - 1, level] : [r];
  if (onUpright && line === 0) return insideId([0, ...rows.map((q) => numberAtCell(0, q))]);
  const cols = onUpright ? [line - 1, line] : [col];
  return insideId(cols.flatMap((c) => rows.map((q) => numberAtCell(c, q))));
}
