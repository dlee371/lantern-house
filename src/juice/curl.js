// The maths of peeling a card. No graphics, so it can be tested.
//
// Picture the card lying flat with a pencil under it. The part you pull wraps
// round the pencil and folds back over the top, showing its underside.
//
// `x, y` is a spot on the flat card. `grab` is where the finger holds the edge,
// `pull` is how far it has dragged, as [x, y]. Returns the spot's new place,
// its height, and how far it has turned over (0 = flat, PI = upside down).
export const PENCIL = 0.08; // radius of the bend. Thin, so a small peel already shows the corner

export function curl(x, y, grab, pull) {
  const far = Math.hypot(pull[0], pull[1]);
  if (far < 1e-4) return { x, y, z: 0, turn: 0 };
  const nx = pull[0] / far; const ny = pull[1] / far;
  // The bend gets tighter near the start, so a small pull lifts just a little
  const r = PENCIL * Math.min(1, 0.35 + far);
  const crease = (far + Math.PI * r) / 2 * Math.min(1, far / 0.25);
  const along = (x - grab[0]) * nx + (y - grab[1]) * ny;
  const past = crease - along; // how much card there is beyond the crease
  if (past <= 0) return { x, y, z: 0, turn: 0 };
  const turn = Math.min(Math.PI, past / r);
  const place = crease - r * Math.sin(turn) + Math.max(0, past - Math.PI * r);
  const shift = place - along;
  return { x: x + nx * shift, y: y + ny * shift, z: r * (1 - Math.cos(turn)), turn };
}

// Holding near a corner means the corner. Otherwise it is the nearest edge.
export function edgePoint(x, y, w, h) {
  const cx = Math.max(-w / 2, Math.min(w / 2, x)); const cy = Math.max(-h / 2, Math.min(h / 2, y));
  const dx = w / 2 - Math.abs(cx); const dy = h / 2 - Math.abs(cy);
  const sx = Math.sign(cx) || 1; const sy = Math.sign(cy) || 1;
  if (dx < w * 0.36 && dy < h * 0.3) return [(sx * w) / 2, (sy * h) / 2];
  return dx < dy ? [(sx * w) / 2, cy] : [cx, (sy * h) / 2];
}

// A card can only be peeled inwards, across itself.
export function inward(grab, pull, w, h) {
  const nx = Math.abs(grab[0]) > w / 2 - 1e-6 ? -Math.sign(grab[0]) : 0;
  const ny = Math.abs(grab[1]) > h / 2 - 1e-6 ? -Math.sign(grab[1]) : 0;
  return [nx && pull[0] * nx < 0 ? 0 : pull[0], ny && pull[1] * ny < 0 ? 0 : pull[1]];
}
