// Small pictures for the fancy shelf, drawn about 200 units wide around 0,0.
const INK = '#2a2028'; const GOLD = '#f2bd45';

const watch = (g, part, face, metal) => {
  part(metal === GOLD ? '#7a4326' : '#3a4350', () => g.roundRect(-24, -96, 48, 192, 14));
  part(metal, () => g.arc(0, 0, 58, 0, 7)); part(metal, () => g.roundRect(56, -9, 16, 18, 4));
  part(face, () => g.arc(0, 0, 42, 0, 7));
  g.lineWidth = 8; g.beginPath(); g.moveTo(0, -26); g.lineTo(0, 0); g.lineTo(18, 10); g.stroke();
};
const chain = (g) => { g.beginPath(); g.arc(0, -36, 74, 0.1, Math.PI - 0.1); };

const DRAW = {
  'watch-steel': (g, part) => watch(g, part, '#fff6e2', '#c9d2da'),
  'watch-gold': (g, part) => { watch(g, part, '#26305e', GOLD); g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(-14, 14, 11, 0, 7); g.fill(); g.strokeStyle = '#ffe9a8'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, -26); g.lineTo(0, 0); g.lineTo(18, 10); g.stroke(); },
  'neck-pearls': (g, part) => { for (let i = 0; i <= 10; i++) { const a = 0.05 + (i / 10) * (Math.PI - 0.1); part('#fffaf0', () => g.arc(Math.cos(a) * 78, -46 + Math.sin(a) * 100, 13 + 5 * Math.sin(a), 0, 7)); } },
  'neck-ruby': (g, part) => {
    g.strokeStyle = INK; g.lineWidth = 20; chain(g); g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 9; chain(g); g.stroke(); g.strokeStyle = INK;
    part(GOLD, () => g.arc(0, 48, 42, 0, 7));
    part('#d1263f', () => { g.moveTo(0, 18); g.lineTo(28, 44); g.lineTo(0, 80); g.lineTo(-28, 44); g.closePath(); });
  },
  'watch-ice': (g, part) => {
    watch(g, part, '#0f9b62', GOLD); g.strokeStyle = '#ffe9a8'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, -26); g.lineTo(0, 0); g.lineTo(18, 10); g.stroke();
    for (let i = 0; i < 12; i++) gem(g, Math.cos(i * 0.524) * 58, Math.sin(i * 0.524) * 58, 11);
    for (const y of [-82, 82]) for (const x of [-11, 11]) gem(g, x, y, 9);
  },
  'neck-ice': (g, part) => {
    for (let i = 0; i <= 12; i++) { const a = 0.05 + (i / 12) * (Math.PI - 0.1); gem(g, Math.cos(a) * 80, -50 + Math.sin(a) * 76, 13); }
    for (const s of [-1, 1]) part(GOLD, () => { g.moveTo(s * 40, 14); g.lineTo(s * 8, 36); g.lineTo(s * 38, 56); g.closePath(); });
    part(GOLD, () => { g.moveTo(-40, 42); g.quadraticCurveTo(0, 16, 40, 42); g.quadraticCurveTo(26, 76, 0, 94); g.quadraticCurveTo(-26, 76, -40, 42); });
    gem(g, 0, 74, 14); g.fillStyle = INK; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 16, 48, 5, 0, 7); g.fill(); }
  },
  'car-super': (g, part) => {
    g.fillStyle = '#5fe8ff'; g.fillRect(-84, 44, 168, 7);
    part('#1b1526', () => g.roundRect(-104, -46, 44, 10, 3)); part('#15303c', () => { g.moveTo(-60, -10); g.lineTo(-26, -40); g.lineTo(8, -40); g.lineTo(46, -8); g.closePath(); });
    part('#7a2cff', () => { g.moveTo(-96, 30); g.lineTo(-94, -14); g.lineTo(-10, -14); g.lineTo(44, -8); g.lineTo(100, 20); g.lineTo(100, 32); g.closePath(); });
    for (const x of [-58, 58]) { part(INK, () => g.arc(x, 30, 23, 0, 7)); part(GOLD, () => g.arc(x, 30, 12, 0, 7)); }
  },
  'gold-teapot': (g, part) => {
    part(GOLD, () => { g.moveTo(-46, 30); g.lineTo(-96, -34); g.lineTo(-74, -44); g.lineTo(-34, -8); g.closePath(); });
    g.lineWidth = 24; g.beginPath(); g.arc(62, 8, 30, -1.4, 1.4); g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 9; g.beginPath(); g.arc(62, 8, 30, -1.4, 1.4); g.stroke(); g.strokeStyle = INK;
    part(GOLD, () => g.ellipse(4, 16, 64, 54, 0, 0, 7)); part('#ffe08a', () => g.ellipse(4, -38, 36, 14, 0, 0, 7)); part('#ffe08a', () => g.arc(4, -60, 12, 0, 7));
  },
  'car-runabout': (g, part) => car(g, part, '#f0b43c', '#8a4a2a', () => { g.moveTo(-84, 24); g.lineTo(-80, -22); g.quadraticCurveTo(-30, -30, 14, -14); g.lineTo(82, -8); g.lineTo(86, 24); g.closePath(); }, false),
  'car-tourer': (g, part) => car(g, part, '#a3263a', '#6d1628', () => { g.moveTo(-94, 24); g.quadraticCurveTo(-98, -10, -66, -14); g.lineTo(88, -14); g.lineTo(94, 24); g.closePath(); }, true),
};
function gem(g, x, y, r) { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fillStyle = '#e4f6ff'; g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); }
function car(g, part, paint, trim, body, roof) {
  if (roof) { part('#9fd0df', () => g.roundRect(-64, -52, 62, 44, 14)); part(trim, () => g.roundRect(-66, -60, 66, 14, 7)); } else { part(trim, () => g.roundRect(-62, -48, 26, 40, 8)); g.lineWidth = 9; g.beginPath(); g.moveTo(10, -14); g.lineTo(0, -52); g.stroke(); }
  part(paint, body); part('#fff0b8', () => g.arc(86, -6, 11, 0, 7));
  for (const x of [-54, 54]) { part(INK, () => g.arc(x, 32, 28, 0, 7)); part('#fff3dd', () => g.arc(x, 32, 14, 0, 7)); }
}

export function drawLuxury(canvas, id) {
  const size = 132; canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  g.translate(size / 2, size / 2); g.scale(size / 215, size / 215); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = INK;
  DRAW[id](g, (fill, path) => { g.beginPath(); path(); g.fillStyle = fill; g.strokeStyle = INK; g.lineWidth = 9; g.fill(); g.stroke(); });
}
