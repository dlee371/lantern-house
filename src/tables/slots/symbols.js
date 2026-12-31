// The six pictures on the reels, drawn in code. Each is about 200 units wide,
// centred on 0,0, with thick outlines so it reads at a glance.
const INK = '#2a2028';

const DRAW = {
  lantern(g, part) {
    part('#a8353a', () => g.roundRect(-34, -92, 68, 24, 8));
    part('#ffb02e', () => g.ellipse(0, 0, 72, 70, 0, 0, 7));
    g.lineWidth = 6; g.beginPath(); g.ellipse(0, 0, 32, 70, 0, 0, 7); g.stroke();
    part('#a8353a', () => g.roundRect(-34, 66, 68, 24, 8));
  },
  fox(g, part) {
    for (const s of [-1, 1]) part('#d9643f', () => { g.moveTo(s * 80, -88); g.lineTo(s * 18, -46); g.lineTo(s * 76, -6); g.closePath(); });
    part('#e8743f', () => { g.moveTo(-82, -22); g.quadraticCurveTo(0, -84, 82, -22); g.quadraticCurveTo(58, 44, 0, 86); g.quadraticCurveTo(-58, 44, -82, -22); });
    g.fillStyle = '#fff3dd';
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 74, -8); g.quadraticCurveTo(s * 34, 0, 0, 80); g.quadraticCurveTo(s * 56, 44, s * 74, -8); g.fill(); }
    g.fillStyle = INK;
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 32, -10, 9, 13, 0, 0, 7); g.fill(); }
    g.beginPath(); g.ellipse(0, 76, 15, 12, 0, 0, 7); g.fill();
  },
  moon(g, part) { part('#f6d469', () => { g.arc(-6, 0, 84, 0.75, Math.PI * 2 - 0.75); g.quadraticCurveTo(-26, 0, 55, 57); }); },
  koi(g, part) {
    part('#e8543f', () => { g.moveTo(40, 0); g.quadraticCurveTo(76, -62, 94, -52); g.quadraticCurveTo(76, 0, 94, 52); g.quadraticCurveTo(76, 62, 40, 0); });
    part('#fff3dd', () => { g.moveTo(-92, 4); g.quadraticCurveTo(-40, -66, 56, -4); g.quadraticCurveTo(-36, 72, -92, 4); });
    g.fillStyle = '#e8543f'; g.beginPath(); g.ellipse(-22, -10, 26, 17, 0.2, 0, 7); g.fill(); g.beginPath(); g.ellipse(24, 6, 14, 10, 0, 0, 7); g.fill();
    g.fillStyle = INK; g.beginPath(); g.arc(-66, -2, 8, 0, 7); g.fill();
  },
  teapot(g, part) {
    g.lineWidth = 26; g.strokeStyle = INK; g.beginPath(); g.arc(62, 8, 30, -1.4, 1.4); g.stroke();
    g.lineWidth = 11; g.strokeStyle = '#3c8c9c'; g.beginPath(); g.arc(62, 8, 30, -1.4, 1.4); g.stroke(); g.strokeStyle = INK;
    part('#3c8c9c', () => { g.moveTo(-46, 30); g.lineTo(-96, -34); g.lineTo(-74, -44); g.lineTo(-34, -8); g.closePath(); });
    part('#3c8c9c', () => g.ellipse(4, 16, 64, 54, 0, 0, 7));
    part('#f4dfb8', () => g.ellipse(4, -38, 36, 14, 0, 0, 7)); part('#e2ab3d', () => g.arc(4, -60, 12, 0, 7));
  },
  leaf(g, part) {
    g.rotate(0.6);
    part('#5aa054', () => { g.moveTo(0, -92); g.quadraticCurveTo(76, -12, 0, 78); g.quadraticCurveTo(-76, -12, 0, -92); });
    g.lineWidth = 7; g.beginPath(); g.moveTo(0, -52); g.lineTo(0, 98);
    for (const y of [-14, 22]) { g.moveTo(-26, y - 18); g.lineTo(0, y + 8); g.lineTo(26, y - 18); }
    g.stroke();
  },
};

export function drawSymbol(g, name, x, y, size) {
  g.save();
  g.translate(x, y); g.scale(size / 200, size / 200);
  g.lineJoin = g.lineCap = 'round'; g.strokeStyle = INK;
  DRAW[name](g, (fill, path) => { g.beginPath(); path(); g.fillStyle = fill; g.lineWidth = 9; g.fill(); g.stroke(); });
  g.restore();
}
