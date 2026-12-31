// Draws every card face with plain canvas shapes. No image files.
// Readability comes first: big corner ranks, strong red and black, the
// standard pip layout, and lots of clean ivory space.

export const FACE_W = 512;
export const FACE_H = 716;

const BLACK = '#15171c';
const RED = '#c4122b';
const IVORY = '#fffdf6';
const INK = '#23202b';
const SERIF = '"Times New Roman", Times, "Liberation Serif", serif';

export const suitColor = (suit) => (suit === 'hearts' || suit === 'diamonds' ? RED : BLACK);

// A suit symbol centred on (x, y), about `size` tall.
export function drawSuit(g, suit, x, y, size, color = suitColor(suit), upsideDown = false) {
  g.save();
  g.translate(x, y);
  if (upsideDown) g.rotate(Math.PI);
  g.scale(size / 100, size / 100);
  g.fillStyle = color;
  g.beginPath();
  if (suit === 'hearts') {
    g.moveTo(0, 48);
    g.bezierCurveTo(-14, 26, -46, 6, -46, -20);
    g.bezierCurveTo(-46, -50, -10, -54, 0, -26);
    g.bezierCurveTo(10, -54, 46, -50, 46, -20);
    g.bezierCurveTo(46, 6, 14, 26, 0, 48);
  } else if (suit === 'diamonds') {
    g.moveTo(0, -52);
    g.quadraticCurveTo(14, -22, 38, 0);
    g.quadraticCurveTo(14, 22, 0, 52);
    g.quadraticCurveTo(-14, 22, -38, 0);
    g.quadraticCurveTo(-14, -22, 0, -52);
  } else if (suit === 'spades') {
    g.moveTo(0, -52);
    g.bezierCurveTo(12, -28, 46, -8, 46, 16);
    g.bezierCurveTo(46, 40, 16, 42, 5, 22);
    g.quadraticCurveTo(7, 42, 20, 50);
    g.lineTo(-20, 50);
    g.quadraticCurveTo(-7, 42, -5, 22);
    g.bezierCurveTo(-16, 42, -46, 40, -46, 16);
    g.bezierCurveTo(-46, -8, -12, -28, 0, -52);
  } else {
    for (const [cx, cy] of [[0, -27], [-24, 10], [24, 10]]) {
      g.moveTo(cx + 22, cy);
      g.arc(cx, cy, 22, 0, Math.PI * 2);
    }
    g.moveTo(-9, -10); g.lineTo(9, -10); g.lineTo(5, 14);
    g.quadraticCurveTo(7, 42, 20, 50);
    g.lineTo(-20, 50);
    g.quadraticCurveTo(-7, 42, -5, 14);
  }
  g.fill();
  g.restore();
}

const L = 0.33; const M = 0.5; const R = 0.67;
const T = 0.17; const B = 0.83;
const PIPS = {
  2: [[M, T], [M, B]],
  3: [[M, T], [M, 0.5], [M, B]],
  4: [[L, T], [R, T], [L, B], [R, B]],
  5: [[L, T], [R, T], [M, 0.5], [L, B], [R, B]],
  6: [[L, T], [R, T], [L, 0.5], [R, 0.5], [L, B], [R, B]],
  7: [[L, T], [R, T], [M, 0.335], [L, 0.5], [R, 0.5], [L, B], [R, B]],
  8: [[L, T], [R, T], [M, 0.335], [L, 0.5], [R, 0.5], [M, 0.665], [L, B], [R, B]],
  9: [[L, T], [R, T], [L, 0.39], [R, 0.39], [M, 0.5], [L, 0.61], [R, 0.61], [L, B], [R, B]],
  10: [[L, T], [R, T], [M, 0.28], [L, 0.39], [R, 0.39], [L, 0.61], [R, 0.61], [M, 0.72], [L, B], [R, B]],
};

function drawCorner(g, rank, suit) {
  g.fillStyle = suitColor(suit);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = `700 124px ${SERIF}`;
  g.save();
  g.translate(58, 106);
  const width = g.measureText(rank).width;
  g.scale(Math.min(1, 86 / width), 1);
  g.fillText(rank, 0, 0);
  g.restore();
  drawSuit(g, suit, 58, 160, 68);
}

// Run a drawing twice: upright, then turned around the middle of the card.
function bothWays(g, draw) {
  draw();
  g.save();
  g.translate(FACE_W, FACE_H);
  g.rotate(Math.PI);
  draw();
  g.restore();
}

// ---------------------------------------------------------------- court cards
// Original villagers: a lantern-carrying youth, a gardener queen, an old king.

const LOOKS = {
  spades: { robe: '#27406f', trim: '#e2ab3d', dark: '#172747', skin: '#f0c39c', hair: '#33261f' },
  hearts: { robe: '#b3243a', trim: '#f0bc4f', dark: '#711425', skin: '#c98d62', hair: '#2a1a16' },
  diamonds: { robe: '#d2702a', trim: '#35608a', dark: '#8b4315', skin: '#f3cba8', hair: '#a4572a' },
  clubs: { robe: '#2f6b4c', trim: '#e2ab3d', dark: '#1a4230', skin: '#8f5d3f', hair: '#1f1a1d' },
};
const FRAME = { x: 116, y: 40, w: 280, h: 636 };

function shape(g, fill, path, line = 5) {
  g.beginPath();
  path();
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (line) { g.lineWidth = line; g.strokeStyle = INK; g.stroke(); }
}
const disc = (g, fill, x, y, r, line = 5) => shape(g, fill, () => g.arc(x, y, r, 0, 7), line);

function drawFace(g, skin) {
  g.fillStyle = INK;
  for (const side of [-1, 1]) {
    g.beginPath(); g.ellipse(side * 20, -2, 5, 7, 0, 0, 7); g.fill();
    g.lineWidth = 4; g.strokeStyle = INK; g.lineCap = 'round';
    g.beginPath(); g.moveTo(side * 28, -18); g.quadraticCurveTo(side * 20, -23, side * 12, -18); g.stroke();
    g.fillStyle = 'rgba(214,80,70,.35)';
    g.beginPath(); g.arc(side * 31, 15, 9, 0, 7); g.fill();
    g.fillStyle = INK;
  }
  g.strokeStyle = 'rgba(60,30,25,.65)';
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(7, 10, -1, 12); g.stroke();
}

function drawLantern(g, x, y, trim) {
  g.strokeStyle = INK; g.lineWidth = 4;
  g.beginPath(); g.arc(x, y - 38, 12, Math.PI, 0); g.stroke();
  const glow = g.createRadialGradient(x, y, 4, x, y, 58);
  glow.addColorStop(0, 'rgba(255,196,70,.75)'); glow.addColorStop(1, 'rgba(255,196,70,0)');
  g.fillStyle = glow; g.fillRect(x - 60, y - 60, 120, 120);
  shape(g, '#ffd767', () => g.ellipse(x, y, 25, 30, 0, 0, 7), 4);
  g.lineWidth = 3;
  g.beginPath(); g.ellipse(x, y, 10, 30, 0, 0, 7); g.stroke();
  shape(g, trim, () => g.rect(x - 15, y - 37, 30, 10), 4);
  shape(g, trim, () => g.rect(x - 15, y + 27, 30, 10), 4);
}

function drawFlower(g, x, y, petal, size = 1) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    disc(g, petal, x + Math.cos(a) * 12 * size, y + Math.sin(a) * 12 * size, 9 * size, 3);
  }
  disc(g, '#ffd767', x, y, 7 * size, 3);
}

function drawVillager(g, rank, suit) {
  const c = LOOKS[suit];
  const mid = FACE_H / 2;
  g.save();
  g.beginPath(); g.rect(FRAME.x, FRAME.y, FRAME.w, mid - FRAME.y); g.clip();
  g.translate(FACE_W / 2 + 2, 180);
  g.lineJoin = 'round';

  // Hair that falls behind the shoulders
  if (rank === 'Q') shape(g, c.hair, () => { g.moveTo(-52, -24); g.bezierCurveTo(-86, 40, -74, 84, -62, 104); g.lineTo(62, 104); g.bezierCurveTo(74, 84, 86, 40, 52, -24); g.quadraticCurveTo(0, -84, -52, -24); });

  // Robe
  shape(g, c.robe, () => {
    g.moveTo(-34, 62); g.quadraticCurveTo(-104, 72, -128, 130); g.lineTo(-150, 190);
    g.lineTo(150, 190); g.lineTo(128, 130); g.quadraticCurveTo(104, 72, 34, 62);
  });
  // Front panel with a simple repeated pattern
  shape(g, c.trim, () => { g.moveTo(-34, 62); g.lineTo(-24, 190); g.lineTo(24, 190); g.lineTo(34, 62); });
  for (let y = 92; y < 190; y += 26) {
    shape(g, c.dark, () => { g.moveTo(0, y - 10); g.lineTo(10, y); g.lineTo(0, y + 10); g.lineTo(-10, y); }, 0);
  }
  // Sleeve folds
  g.strokeStyle = c.dark; g.lineWidth = 6; g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(s * 62, 92); g.quadraticCurveTo(s * 66, 140, s * 54, 188); g.stroke();
    g.beginPath(); g.moveTo(s * 92, 104); g.quadraticCurveTo(s * 100, 142, s * 92, 188); g.stroke();
  }
  // Neck and collar
  shape(g, c.skin, () => g.rect(-17, 38, 34, 32));
  shape(g, IVORY, () => { g.moveTo(-42, 60); g.lineTo(0, 92); g.lineTo(42, 60); g.lineTo(30, 52); g.lineTo(0, 74); g.lineTo(-30, 52); });

  // Head
  shape(g, c.skin, () => g.ellipse(0, 4, 46, 52, 0, 0, 7));

  if (rank === 'J') {
    // Fringe and a soft cap with a feather
    shape(g, c.hair, () => { g.moveTo(-48, 8); g.quadraticCurveTo(-54, -44, 0, -48); g.quadraticCurveTo(54, -44, 48, 8); g.quadraticCurveTo(38, -20, 22, -28); g.quadraticCurveTo(-14, -20, -34, -24); g.quadraticCurveTo(-42, -10, -48, 8); });
    shape(g, IVORY, () => { g.moveTo(40, -66); g.quadraticCurveTo(66, -122, 98, -118); g.quadraticCurveTo(92, -78, 50, -54); }, 4);
    shape(g, c.robe, () => { g.moveTo(-58, -38); g.bezierCurveTo(-64, -98, 30, -112, 58, -50); g.quadraticCurveTo(0, -30, -58, -38); });
    shape(g, c.trim, () => { g.moveTo(-60, -40); g.quadraticCurveTo(0, -30, 58, -52); g.lineTo(60, -38); g.quadraticCurveTo(0, -14, -60, -26); });
    drawFace(g);
    g.beginPath(); g.moveTo(-12, 24); g.quadraticCurveTo(0, 34, 14, 22); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
  } else if (rank === 'Q') {
    shape(g, c.hair, () => { g.moveTo(-50, 14); g.bezierCurveTo(-62, -56, -20, -62, 0, -56); g.bezierCurveTo(20, -62, 62, -56, 50, 14); g.quadraticCurveTo(44, -22, 0, -34); g.quadraticCurveTo(-44, -22, -50, 14); });
    drawFace(g);
    shape(g, '#b52d3f', () => { g.moveTo(-13, 26); g.quadraticCurveTo(-6, 20, 0, 24); g.quadraticCurveTo(6, 20, 13, 26); g.quadraticCurveTo(0, 38, -13, 26); }, 0);
    // Flower crown
    shape(g, c.trim, () => { g.moveTo(-50, -36); g.quadraticCurveTo(0, -66, 50, -36); g.lineTo(48, -50); g.quadraticCurveTo(0, -82, -48, -50); }, 4);
    drawFlower(g, -38, -54, IVORY, 0.9);
    drawFlower(g, 38, -54, IVORY, 0.9);
    drawFlower(g, 0, -74, c.robe, 1.35);
  } else {
    // Beard, brows and a tall crown
    shape(g, '#ece6da', () => { g.moveTo(-47, 2); g.bezierCurveTo(-54, 60, -30, 96, 0, 112); g.bezierCurveTo(30, 96, 54, 60, 47, 2); g.quadraticCurveTo(36, 22, 0, 18); g.quadraticCurveTo(-36, 22, -47, 2); });
    drawFace(g);
    shape(g, '#ece6da', () => { g.moveTo(0, 18); g.quadraticCurveTo(-22, 12, -34, 30); g.quadraticCurveTo(-14, 34, 0, 26); g.quadraticCurveTo(14, 34, 34, 30); g.quadraticCurveTo(22, 12, 0, 18); }, 3);
    g.beginPath(); g.moveTo(-9, 40); g.quadraticCurveTo(0, 46, 9, 40); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
    shape(g, c.trim, () => {
      g.moveTo(-50, -30); g.lineTo(-60, -96); g.lineTo(-28, -68); g.lineTo(0, -112);
      g.lineTo(28, -68); g.lineTo(60, -96); g.lineTo(50, -30); g.quadraticCurveTo(0, -44, -50, -30);
    });
    shape(g, c.robe, () => { g.moveTo(-50, -30); g.quadraticCurveTo(0, -44, 50, -30); g.lineTo(52, -46); g.quadraticCurveTo(0, -60, -52, -46); }, 4);
    for (const [x, y] of [[-60, -98], [0, -114], [60, -98]]) disc(g, IVORY, x, y, 8, 4);
  }

  // What they carry, held on the right
  const hx = 102; const hy = 96;
  if (rank === 'J') drawLantern(g, hx, hy - 38, c.trim);
  if (rank === 'Q') {
    g.strokeStyle = '#3c7a45'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(hx, hy + 14); g.quadraticCurveTo(hx + 6, hy - 20, hx - 2, hy - 44); g.stroke();
    drawFlower(g, hx - 2, hy - 54, c.robe, 1.5);
  }
  if (rank === 'K') {
    g.strokeStyle = INK; g.lineWidth = 14; g.beginPath(); g.moveTo(hx, hy + 60); g.lineTo(hx, hy - 60); g.stroke();
    g.strokeStyle = c.trim; g.lineWidth = 7; g.stroke();
    disc(g, '#ffd767', hx, hy - 72, 17, 5);
  }
  disc(g, c.skin, hx, hy + 14, 17);
  g.restore();
}

function drawCourt(g, rank, suit) {
  const c = LOOKS[suit];
  g.fillStyle = '#fbf0d6';
  g.fillRect(FRAME.x, FRAME.y, FRAME.w, FRAME.h);
  bothWays(g, () => {
    drawVillager(g, rank, suit);
    drawSuit(g, suit, FRAME.x + 38, FRAME.y + 44, 58);
  });
  // Sash hides the join between the two halves
  g.fillStyle = c.dark;
  g.fillRect(FRAME.x, FACE_H / 2 - 12, FRAME.w, 24);
  g.fillStyle = c.trim;
  g.fillRect(FRAME.x, FACE_H / 2 - 6, FRAME.w, 12);
  g.strokeStyle = c.dark; g.lineWidth = 5;
  g.strokeRect(FRAME.x, FRAME.y, FRAME.w, FRAME.h);
}

export function drawCardFace(g, { rank, suit }, { allCorners = false } = {}) {
  g.fillStyle = IVORY;
  g.fillRect(0, 0, FACE_W, FACE_H);
  if (rank === 'A') {
    drawSuit(g, suit, FACE_W / 2, FACE_H / 2, suit === 'spades' ? 300 : 230);
    if (suit === 'spades') {
      // The one decorated ace: a small lit lantern inside the spade
      drawLantern(g, FACE_W / 2, FACE_H / 2 + 24, '#e2ab3d');
    }
  } else if (PIPS[rank]) {
    for (const [x, y] of PIPS[rank]) drawSuit(g, suit, x * FACE_W, y * FACE_H, 98, undefined, y > 0.5);
  } else {
    drawCourt(g, rank, suit);
  }
  if (!allCorners) { bothWays(g, () => drawCorner(g, rank, suit)); return; }
  // Tucked a little closer to the corner, so a small peel shows all of it
  const k = 0.88;
  bothWays(g, () => {
    for (const x of [0, FACE_W - 116 * k]) { g.save(); g.translate(x, -6); g.scale(k, k); drawCorner(g, rank, suit); g.restore(); }
  });
}

// Patterns for the middle of a card back. The frame and the lantern stay the same.
const BACKS = {
  'back-ripple': { base: '#7d1f33', dark: '#5b1425', line: '#e2ab3d', draw: (g, base) => {
    g.strokeStyle = 'rgba(244,190,96,.55)'; g.lineWidth = 3.5;
    for (let row = 0; row * 32 < FACE_H + 80; row++) for (let col = -1; col * 64 < FACE_W + 64; col++) {
      const x = col * 64 + (row % 2) * 32; const y = row * 32;
      g.fillStyle = base;
      g.beginPath(); g.arc(x, y, 32, Math.PI, 0); g.fill(); g.stroke();
      g.beginPath(); g.arc(x, y, 17, Math.PI, 0); g.stroke();
    }
  } },
  'back-leaf': { base: '#2c5a3c', dark: '#1c3d28', line: '#d9c27a', draw: (g) => {
    g.strokeStyle = 'rgba(217,194,122,.7)'; g.lineWidth = 3;
    for (let row = 0; row * 58 < FACE_H + 60; row++) for (let col = 0; col * 58 < FACE_W + 60; col++) {
      g.save(); g.translate(col * 58, row * 58); g.rotate((row + col) % 2 ? 0.8 : -0.8);
      g.fillStyle = (row + col) % 2 ? '#3f7a50' : '#36694a';
      g.beginPath(); g.moveTo(0, -27); g.quadraticCurveTo(19, 0, 0, 27); g.quadraticCurveTo(-19, 0, 0, -27); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0, -20); g.lineTo(0, 20); g.stroke(); g.restore();
    }
  } },
  'back-star': { base: '#232c5e', dark: '#161c42', line: '#e8d9a8', draw: (g) => {
    for (let i = 0; i < 150; i++) {
      const x = (i * 97.3) % FACE_W; const y = (i * 173.9) % FACE_H; const r = 2 + (i % 5) * (i % 7 ? 1 : 3);
      g.fillStyle = i % 3 ? 'rgba(232,217,168,.85)' : 'rgba(150,180,255,.8)';
      g.beginPath(); // a four-pointed star
      for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; const d = k % 2 ? r * 0.35 : r * 1.5; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
      g.fill();
    }
  } },
  'back-sun': { base: '#b0502a', dark: '#7a2f1c', line: '#ffd98a', draw: (g) => {
    for (let i = 0; i < 48; i += 2) {
      g.fillStyle = i % 4 ? '#d9803a' : '#e9a04c';
      g.beginPath(); g.moveTo(FACE_W / 2, FACE_H / 2);
      g.arc(FACE_W / 2, FACE_H / 2, FACE_H, (i * Math.PI) / 24, ((i + 1) * Math.PI) / 24); g.fill();
    }
  } },
};

export function drawCardBack(g, design = 'back-ripple') {
  const { base, dark, line, draw } = BACKS[design] ?? BACKS['back-ripple'];
  g.fillStyle = '#fff6e2';
  g.fillRect(0, 0, FACE_W, FACE_H);
  const inset = 26;
  g.save();
  g.beginPath(); g.roundRect(inset, inset, FACE_W - inset * 2, FACE_H - inset * 2, 24); g.clip();
  g.fillStyle = base;
  g.fillRect(0, 0, FACE_W, FACE_H);
  draw(g, base);
  g.restore();
  g.strokeStyle = line; g.lineWidth = 6;
  g.beginPath(); g.roundRect(inset + 12, inset + 12, FACE_W - inset * 2 - 24, FACE_H - inset * 2 - 24, 16); g.stroke();
  disc(g, line, FACE_W / 2, FACE_H / 2, 108, 0);
  disc(g, dark, FACE_W / 2, FACE_H / 2, 98, 0);
  g.save();
  g.translate(FACE_W / 2, FACE_H / 2); g.scale(1.75, 1.75);
  drawLantern(g, 0, 4, line);
  g.restore();
}
