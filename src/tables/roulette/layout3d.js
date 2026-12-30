import * as THREE from 'three';
import { BETS, colorOf } from '../../engine/roulette.js';
import { BOARD, BOTTOM, GRID, OUTSIDE, cellOf } from './board.js';

const PAINT = { red: '#b3262e', black: '#1d1b22', green: '#1d7a4c' };
const CREAM = '#fff3dd';
const AREA = { x0: BOARD.left - 0.04, x1: GRID.x1 + BOARD.cell + 0.04, z0: BOARD.top - 0.04, z1: BOTTOM + 0.04 };

function boardTexture() {
  const S = 300; // pixels per unit
  const c = document.createElement('canvas');
  c.width = (AREA.x1 - AREA.x0) * S; c.height = (AREA.z1 - AREA.z0) * S;
  const g = c.getContext('2d');
  g.scale(S, S); g.translate(-AREA.x0, -AREA.z0);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 0.022; g.strokeStyle = CREAM;
  const box = (b, fill, text, size, turn = 0) => {
    if (fill) { g.fillStyle = fill; g.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d); }
    g.strokeRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    // Canvas text misbehaves below one pixel, so it is drawn big and scaled down
    g.save(); g.translate(b.x, b.z); g.rotate(turn); g.scale(0.01, 0.01);
    g.fillStyle = CREAM; g.font = `700 ${size * 100}px "Times New Roman", Times, serif`;
    g.fillText(text, 0, size * 4);
    g.restore();
  };
  for (let n = 0; n <= 36; n++) box(cellOf(n), PAINT[colorOf(n)], String(n), n ? 0.33 : 0.36);
  for (const [id, b] of OUTSIDE) {
    if (id === 'red' || id === 'black') box(b, PAINT[id], id === 'red' ? 'Red' : 'Black', 0.27);
    else if (id.startsWith('column')) box(b, null, '2 to 1', 0.22, -Math.PI / 2);
    else box(b, null, BETS.get(id).label, id.startsWith('dozen') ? 0.27 : 0.235);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

const boxes = [...Array.from({ length: 37 }, (_, n) => [String(n), cellOf(n)]), ...OUTSIDE];

// The printed betting area, and the light that shows what a bet covers.
export class Layout3D {
  constructor() {
    this.group = new THREE.Group();
    const w = AREA.x1 - AREA.x0; const d = AREA.z1 - AREA.z0;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: boardTexture(), transparent: true }));
    board.position.set((AREA.x0 + AREA.x1) / 2, 0.006, (AREA.z0 + AREA.z1) / 2);
    board.receiveShadow = true;

    this.glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0.32, depthWrite: false }), boxes.length);
    this.glow.frustumCulled = false; this.glow.renderOrder = 2;

    // The dealer's marker for the winning number
    this.marker = new THREE.Mesh(new THREE.LatheGeometry([[0.13, 0], [0.13, 0.05], [0.06, 0.1], [0.045, 0.3], [0.09, 0.38], [0.06, 0.47], [0.001, 0.5]].map(([r, y]) => new THREE.Vector2(r, y)), 24),
      new THREE.MeshStandardMaterial({ color: '#f3bd5c', roughness: 0.25 }));
    this.marker.castShadow = true; this.marker.visible = false;
    this.group.add(board, this.glow, this.marker);
    this.light(null, []);
  }

  // Light up the numbers in a bet, and its own box if it has one.
  light(id, numbers) {
    const key = `${id}|${numbers}`;
    if (key === this.lit) return;
    this.lit = key;
    const m = new THREE.Matrix4();
    boxes.forEach(([name, b], i) => {
      const on = name === id || (i < 37 && numbers.includes(i));
      if (on) m.makeScale(b.w, 1, b.d).setPosition(b.x, 0.012, b.z); else m.makeScale(0, 0, 0);
      this.glow.setMatrixAt(i, m);
    });
    this.glow.instanceMatrix.needsUpdate = true;
  }
}
