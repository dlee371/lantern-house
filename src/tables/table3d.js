import * as THREE from 'three';

function slab(w, h, r) {
  const s = new THREE.Shape(); const x = w / 2; const y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

export const TABLE = { width: 11.6, depth: 6.6, corner: 2.1 };

function feltTexture(color) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)';
    g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.45, 0.45); t.anisotropy = 4;
  return t;
}

const flat = (geometry, y) => geometry.rotateX(-Math.PI / 2).translate(0, y, 0);

export function buildTable({ felt = '#17604f' } = {}) {
  const { width: w, depth: d, corner: r } = TABLE;
  const group = new THREE.Group();
  const add = (geometry, material, cast = false) => {
    const m = new THREE.Mesh(geometry, material);
    m.receiveShadow = true; m.castShadow = cast;
    group.add(m);
    return m;
  };
  add(flat(new THREE.ShapeGeometry(slab(w, d, r), 20), 0), new THREE.MeshLambertMaterial({ map: feltTexture(felt) }));

  // Rounded wooden rim with a hole for the felt
  const rim = slab(w + 0.95, d + 0.95, r + 0.45);
  rim.holes.push(slab(w, d, r));
  add(flat(new THREE.ExtrudeGeometry(rim, { depth: 0.3, bevelSize: 0.1, bevelThickness: 0.12, bevelSegments: 4, curveSegments: 20 }), -0.16),
    new THREE.MeshStandardMaterial({ color: '#7a4326', roughness: 0.45 }), true);

  const line = slab(w - 0.5, d - 0.5, r - 0.25);
  line.holes.push(slab(w - 0.58, d - 0.58, r - 0.29));
  add(flat(new THREE.ShapeGeometry(line, 20), 0.004), new THREE.MeshStandardMaterial({ color: '#d9a84e', roughness: 0.6 }));
  return group;
}

// A thin ring on the felt that marks where bets go.
export function buildBetSpot(x, z, radius = 0.95) {
  const m = new THREE.Mesh(new THREE.RingGeometry(radius - 0.045, radius, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#d9a84e', roughness: 0.6 }));
  m.position.set(x, 0.005, z);
  m.receiveShadow = true;
  return m;
}
