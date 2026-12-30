// Moves a circle around boxes and circles. When it would overlap something it
// is pushed out by the shortest way, which makes it slide along walls instead
// of sticking to them.
function pushOut(p, radius, o) {
  if (o.box) {
    const nx = Math.max(o.x - o.hw, Math.min(p.x, o.x + o.hw)); // nearest point of the box
    const nz = Math.max(o.z - o.hd, Math.min(p.z, o.z + o.hd));
    const dx = p.x - nx; const dz = p.z - nz;
    const d = Math.hypot(dx, dz);
    if (d >= radius) return;
    if (d > 1e-6) { p.x = nx + (dx / d) * radius; p.z = nz + (dz / d) * radius; return; }
    // Centre is inside the box: leave through the closest side
    const px = o.hw + radius - Math.abs(p.x - o.x); const pz = o.hd + radius - Math.abs(p.z - o.z);
    if (px < pz) p.x += px * (p.x < o.x ? -1 : 1);
    else p.z += pz * (p.z < o.z ? -1 : 1);
    return;
  }
  const dx = p.x - o.x; const dz = p.z - o.z;
  const d = Math.hypot(dx, dz); const need = radius + o.r;
  if (d >= need) return;
  if (d < 1e-6) { p.z += need; return; }
  p.x = o.x + (dx / d) * need; p.z = o.z + (dz / d) * need;
}

export function moveCircle(from, dx, dz, radius, obstacles, bounds) {
  const p = { x: from.x, z: from.z };
  // Short steps, so a slow frame cannot jump through a wall
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.4)));
  for (let i = 0; i < steps; i++) {
    p.x += dx / steps; p.z += dz / steps;
    // Several passes: leaving one thing can push into its neighbour in a tight corner
    for (let pass = 0; pass < 10; pass++) {
      for (const o of obstacles) pushOut(p, radius, o);
      p.x = Math.max(bounds.left, Math.min(bounds.right, p.x));
      p.z = Math.max(bounds.back, Math.min(bounds.front, p.z));
    }
  }
  return p;
}
