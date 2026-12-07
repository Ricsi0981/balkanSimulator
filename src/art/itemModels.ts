import * as THREE from 'three';

/**
 * Procedural item models at real-world scale (meters). Every item you can hold, buy, throw or see
 * on a shelf comes from here, so the same bottle looks the same in your hand, on the ground and at
 * the ABC. Brands are invented for the game.
 */

const cache = new Map<string, THREE.Texture>();

function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.6, ...p });
const phys = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(p);

function lathe(points: [number, number][], segs = 20) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segs);
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ---------- Textures ----------

const packFront = () => canvasTex('pack', 256, 400, (g) => {
  g.fillStyle = '#f3efe4'; g.fillRect(0, 0, 256, 400);
  g.fillStyle = '#b3202a'; g.fillRect(0, 0, 256, 120);
  g.fillStyle = '#d9b84a'; g.fillRect(0, 118, 256, 8);
  g.fillStyle = '#fff'; g.font = 'bold 44px Georgia, serif'; g.textAlign = 'center';
  g.fillText('ÉPÍTŐ', 128, 80);
  g.fillStyle = '#b3202a'; g.font = 'italic 26px Georgia, serif'; g.fillText('filter', 128, 175);
  g.beginPath(); g.arc(128, 240, 38, 0, Math.PI * 2); g.strokeStyle = '#b3202a'; g.lineWidth = 5; g.stroke();
  g.font = 'bold 34px Georgia'; g.fillText('20', 128, 252);
  g.fillStyle = '#111'; g.fillRect(14, 300, 228, 88);
  g.fillStyle = '#fff'; g.font = 'bold 21px Arial'; g.fillText('A DOHÁNYZÁS', 128, 334); g.fillText('ÖL', 128, 362);
});

const beerLabel = () => canvasTex('beer', 512, 128, (g) => {
  g.fillStyle = '#e8d9a8'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#1f4a2a'; g.fillRect(0, 0, 512, 18); g.fillRect(0, 110, 512, 18);
  g.fillStyle = '#7a1f1f'; g.font = 'bold 54px Georgia, serif'; g.textAlign = 'center';
  g.fillText('PANEL', 160, 82);
  g.fillStyle = '#1f4a2a'; g.font = 'italic 30px Georgia'; g.fillText('világos sör', 380, 76);
});

const canLabel = () => canvasTex('can', 256, 256, (g) => {
  const gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, '#0c2a6b'); gr.addColorStop(0.5, '#1d5fd1'); gr.addColorStop(1, '#0c2a6b');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#ffd500'; g.font = 'bold italic 70px Arial Black, Arial'; g.textAlign = 'center';
  g.save(); g.translate(128, 150); g.rotate(-0.15); g.fillText('VOLT!', 0, 0); g.restore();
  g.strokeStyle = '#ffd500'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(40, 200); g.lineTo(90, 175); g.lineTo(120, 205); g.lineTo(170, 180); g.lineTo(215, 205); g.stroke();
});

const crateSide = (color: string, text: string, key: string) => canvasTex(key, 256, 128, (g) => {
  g.fillStyle = color; g.fillRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(0,0,0,0.25)';
  for (let x = 20; x < 256; x += 60) g.fillRect(x, 10, 30, 40); // handle holes
  g.fillStyle = '#fff'; g.font = 'bold 40px Arial Black, Arial'; g.textAlign = 'center'; g.fillText(text, 128, 105);
});

const brickTex = () => canvasTex('brick', 128, 64, (g) => {
  g.fillStyle = '#9c4a32'; g.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${60 + Math.random() * 80},${20 + Math.random() * 30},20,0.3)`; g.fillRect(Math.random() * 128, Math.random() * 64, 2, 2); }
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (const x of [32, 64, 96]) { g.beginPath(); g.ellipse(x, 32, 8, 10, 0, 0, Math.PI * 2); g.fill(); }
});

const melonTex = () => canvasTex('melon', 256, 128, (g) => {
  g.fillStyle = '#3f8a35'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#1d4a1a';
  for (let x = 0; x < 256; x += 22) { g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= 128; y += 8) g.lineTo(x + Math.sin(y * 0.2 + x) * 4, y); g.lineTo(x + 9, 128); g.lineTo(x + 9, 0); g.fill(); }
});

const woodTex = () => canvasTex('wood', 64, 256, (g) => {
  g.fillStyle = '#9a7448'; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 30; i++) { g.strokeStyle = `rgba(60,35,15,${0.1 + Math.random() * 0.2})`; g.beginPath(); const x = Math.random() * 64; g.moveTo(x, 0); g.bezierCurveTo(x + 6, 80, x - 6, 160, x + 3, 256); g.stroke(); }
});

const curtainTex = () => canvasTex('curtain', 128, 128, (g) => {
  g.fillStyle = '#e0bf4f'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#c99a2e';
  for (let y = 0; y < 128; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < 128; x += 16) { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }
});

// ---------- Materials ----------

const M = {
  paper: () => std({ color: '#f4f1ea', roughness: 0.8 }),
  filter: () => std({ color: '#d88a3a', roughness: 0.9 }),
  ember: () => new THREE.MeshStandardMaterial({ color: '#331100', emissive: new THREE.Color('#ff4a10'), emissiveIntensity: 1.5 }),
  ash: () => std({ color: '#8a8580', roughness: 1 }),
  brownGlass: () => phys({ color: '#5a2a08', roughness: 0.08, metalness: 0, transmission: 0.35, thickness: 0.01, transparent: true, opacity: 0.92 }),
  greenGlass: () => phys({ color: '#2c5a22', roughness: 0.08, transmission: 0.35, thickness: 0.01, transparent: true, opacity: 0.9 }),
  clearGlass: () => phys({ color: '#dfeeee', roughness: 0.05, transmission: 0.7, thickness: 0.01, transparent: true, opacity: 0.6 }),
  cap: () => std({ color: '#c9a227', metalness: 0.8, roughness: 0.35 }),
  alu: () => std({ color: '#c8ccd0', metalness: 0.9, roughness: 0.3 }),
  plastic: (c: string) => std({ color: c, roughness: 0.45 }),
  metal: (c: string) => std({ color: c, metalness: 0.7, roughness: 0.45 }),
};

// ---------- Models ----------

/** A single cigarette, pointing along -Z (lit end at -Z), 84 mm. */
export function cigarette(lit = false) {
  const g = new THREE.Group();
  g.name = 'cigarette';
  const paperLen = 0.06, filterLen = 0.024, r = 0.0039;
  const paper = mesh(new THREE.CylinderGeometry(r, r, paperLen, 12), M.paper(), 0, 0, -paperLen / 2);
  paper.rotation.x = Math.PI / 2;
  paper.name = 'paper';
  const filter = mesh(new THREE.CylinderGeometry(r, r, filterLen, 12), M.filter(), 0, 0, filterLen / 2);
  filter.rotation.x = Math.PI / 2;
  g.add(paper, filter);
  const tip = mesh(new THREE.SphereGeometry(r * 1.02, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), lit ? M.ember() : M.paper(), 0, 0, -paperLen);
  tip.rotation.x = -Math.PI / 2;
  tip.name = 'tip';
  g.add(tip);
  return g;
}

export function cigarettePack(open = false) {
  const g = new THREE.Group();
  const w = 0.055, h = 0.087, d = 0.022;
  const front = std({ map: packFront(), roughness: 0.5 });
  const white = std({ color: '#f3efe4', roughness: 0.5 });
  const red = std({ color: '#b3202a', roughness: 0.5 });
  const body = mesh(new THREE.BoxGeometry(w, h * 0.78, d), [white, white, red, white, front, front], 0, -h * 0.11, 0);
  const lid = mesh(new THREE.BoxGeometry(w, h * 0.22, d), [red, red, red, red, red, red], 0, h * 0.39, 0);
  if (open) { lid.position.set(0, h * 0.28 + 0.012, d / 2 + 0.008); lid.rotation.x = -1.9; }
  g.add(body, lid);
  if (open) for (let i = 0; i < 3; i++) {
    const c = cigarette(false);
    c.rotation.x = -Math.PI / 2;
    c.position.set(-0.014 + i * 0.014, h * 0.3 - (i === 1 ? 0 : 0.006), 0);
    c.scale.setScalar(0.95);
    g.add(c);
  }
  return g;
}

export function lighter() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.025, 0.065, 0.012), M.plastic('#d43a2a'), 0, 0, 0));
  g.add(mesh(new THREE.BoxGeometry(0.022, 0.012, 0.011), M.alu(), 0, 0.037, 0));
  const wheel = mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.008, 10), M.metal('#555'), 0.004, 0.046, 0);
  wheel.rotation.z = Math.PI / 2;
  g.add(wheel);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.028, 10), new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.85 }));
  flame.position.set(-0.003, 0.062, 0);
  flame.name = 'flame';
  flame.visible = false;
  g.add(flame);
  return g;
}

export function beerBottle(empty = false) {
  const g = new THREE.Group();
  const profile: [number, number][] = [[0, 0], [0.031, 0], [0.032, 0.004], [0.032, 0.16], [0.03, 0.175], [0.016, 0.205], [0.013, 0.235], [0.0135, 0.246], [0.012, 0.25], [0, 0.25]];
  const glass = mesh(lathe(profile, 24), empty ? M.greenGlass() : M.brownGlass(), 0, 0, 0);
  g.add(glass);
  if (!empty) {
    const label = mesh(new THREE.CylinderGeometry(0.0325, 0.0325, 0.07, 24, 1, true), std({ map: beerLabel(), roughness: 0.7 }), 0, 0.085, 0);
    g.add(label);
    const neckLabel = mesh(new THREE.CylinderGeometry(0.0165, 0.02, 0.025, 20, 1, true), std({ color: '#c9a227', metalness: 0.5 }), 0, 0.2, 0);
    g.add(neckLabel);
    const cap = mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.008, 16), M.cap(), 0, 0.252, 0);
    cap.name = 'cap';
    g.add(cap);
    const liquid = mesh(lathe([[0, 0.004], [0.029, 0.004], [0.029, 0.15], [0, 0.15]], 16), std({ color: '#c77a18', transparent: true, opacity: 0.55, roughness: 0.2 }), 0, 0, 0);
    liquid.name = 'liquid';
    g.add(liquid);
  }
  g.position.y = -0.125;
  const wrap = new THREE.Group();
  wrap.add(g);
  return wrap;
}

export function can(empty = false) {
  const g = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.13, 24), [std({ map: canLabel(), metalness: 0.6, roughness: 0.35 }), M.alu(), M.alu()], 0, 0, 0);
  g.add(body);
  g.add(mesh(new THREE.CylinderGeometry(0.028, 0.033, 0.012, 24), M.alu(), 0, 0.071, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.033, 0.028, 0.008, 24), M.alu(), 0, -0.069, 0));
  const tab = mesh(new THREE.BoxGeometry(0.012, 0.002, 0.02), M.alu(), 0, 0.078, 0.006);
  if (empty) { tab.rotation.x = -0.9; body.scale.set(1, 0.92, 0.75); }
  g.add(tab);
  return g;
}

function crate(color: string, text: string, key: string, bottleFn: () => THREE.Group, rows: number, cols: number) {
  const g = new THREE.Group();
  const w = 0.4, h = 0.28, d = 0.3;
  const side = std({ map: crateSide(color, text, key), roughness: 0.55 });
  const plain = M.plastic(color);
  const t = 0.012;
  g.add(mesh(new THREE.BoxGeometry(w, t, d), plain, 0, -h / 2 + t / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(w, h, t), side, 0, 0, d / 2 - t / 2));
  g.add(mesh(new THREE.BoxGeometry(w, h, t), side, 0, 0, -d / 2 + t / 2));
  g.add(mesh(new THREE.BoxGeometry(t, h, d), plain, w / 2 - t / 2, 0, 0));
  g.add(mesh(new THREE.BoxGeometry(t, h, d), plain, -w / 2 + t / 2, 0, 0));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const b = bottleFn();
    b.position.set(-w / 2 + (c + 0.5) * (w / cols), -h / 2 + 0.135, -d / 2 + (r + 0.5) * (d / rows));
    g.add(b);
  }
  return g;
}

export function brick() {
  const tex = brickTex();
  const red = std({ color: '#9c4a32', roughness: 0.95 });
  return single(mesh(new THREE.BoxGeometry(0.22, 0.065, 0.105), [red, red, std({ map: tex, roughness: 0.95 }), red, red, red]));
}

function single(m: THREE.Object3D) {
  const g = new THREE.Group();
  g.add(m);
  return g;
}

export function plasticChair() {
  const g = new THREE.Group();
  const mat = M.plastic('#ece8dc');
  g.add(mesh(new THREE.BoxGeometry(0.46, 0.04, 0.44), mat, 0, 0.0, 0));
  const back = mesh(new THREE.BoxGeometry(0.46, 0.42, 0.03), mat, 0, 0.23, -0.21);
  back.rotation.x = -0.12;
  g.add(back);
  for (const [x, z] of [[-0.2, 0.19], [0.2, 0.19], [-0.2, -0.19], [0.2, -0.19]]) {
    const leg = mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.44, 8), mat, x * 1.05, -0.22, z * 1.05);
    leg.rotation.z = x > 0 ? -0.06 : 0.06;
    g.add(leg);
  }
  for (const x of [-0.22, 0.22]) g.add(mesh(new THREE.BoxGeometry(0.03, 0.03, 0.36), mat, x, 0.18, 0));
  return g;
}

export function plank() {
  return single(mesh(new THREE.BoxGeometry(0.1, 1.3, 0.025), std({ map: woodTex(), roughness: 0.9 })));
}

export function carpetBeater() {
  const g = new THREE.Group();
  const rattan = std({ color: '#c9a86a', roughness: 0.9 });
  g.add(mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.42, 8), rattan, 0, -0.18, 0));
  const loop = new THREE.TorusKnotGeometry(0.08, 0.006, 80, 6, 2, 3);
  g.add(mesh(loop, rattan, 0, 0.12, 0));
  return g;
}

export function carPart() {
  const g = new THREE.Group();
  const m = M.metal('#6a6e72');
  g.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 20), m, 0, 0, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 10), M.metal('#3a3a3a'), 0, 0.1, 0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.02, 6), M.metal('#999'), Math.cos(a) * 0.06, 0.03, Math.sin(a) * 0.06));
  }
  return g;
}

export function trashLid() {
  const g = new THREE.Group();
  const m = M.metal('#5c6a5c');
  g.add(mesh(lathe([[0, 0.05], [0.12, 0.045], [0.25, 0.015], [0.28, 0], [0.28, -0.01], [0, -0.01]], 28), m));
  const h = mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 16, Math.PI), m, 0, 0.05, 0);
  g.add(h);
  return g;
}

export function watermelon() {
  const m = mesh(new THREE.SphereGeometry(0.15, 24, 16), std({ map: melonTex(), roughness: 0.45 }));
  m.scale.set(1, 0.85, 1.25);
  return single(m);
}

export function shoe() {
  const g = new THREE.Group();
  const leather = std({ color: '#3a2a1a', roughness: 0.5 });
  g.add(mesh(new THREE.BoxGeometry(0.1, 0.025, 0.28), std({ color: '#1a1510', roughness: 0.9 }), 0, -0.04, 0));
  const upper = mesh(new THREE.SphereGeometry(0.06, 14, 10), leather, 0, 0, 0.02);
  upper.scale.set(0.85, 0.75, 2.2);
  g.add(upper);
  g.add(mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.06, 14), leather, 0, 0.01, 0.09));
  return g;
}

export function curtain() {
  const geo = new THREE.PlaneGeometry(0.4, 0.55, 12, 4);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 40) * 0.015);
  geo.computeVertexNormals();
  const m = mesh(geo, std({ map: curtainTex(), side: THREE.DoubleSide, roughness: 0.95 }));
  return single(m);
}

export function soupJar(empty = false) {
  const g = new THREE.Group();
  g.add(mesh(lathe([[0, 0], [0.055, 0], [0.058, 0.01], [0.058, 0.11], [0.048, 0.125], [0.048, 0.14], [0, 0.14]], 22), M.clearGlass(), 0, -0.07, 0));
  if (!empty) {
    g.add(mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.1, 20), std({ color: '#d99a2b', transparent: true, opacity: 0.8 }), 0, -0.015, 0));
    for (let i = 0; i < 6; i++) g.add(mesh(new THREE.BoxGeometry(0.012, 0.004, 0.012), std({ color: '#e8762a' }), (Math.random() - 0.5) * 0.06, 0.03, (Math.random() - 0.5) * 0.06));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.015, 20), std({ color: '#d8d8d8', metalness: 0.6 }), 0, 0.075, 0));
  const cloth = mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.02, 20), std({ map: curtainTex(), color: '#ffffff' }), 0, 0.085, 0);
  g.add(cloth);
  return g;
}

export function antenna() {
  const g = new THREE.Group();
  const m = M.metal('#b0b4b8');
  g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.2, 6), m, 0, 0, 0));
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.5 - i * 0.07, 5), m, 0, 0.35 + i * 0.07, 0).rotateZ(Math.PI / 2));
  return g;
}

export function buttLeft() {
  const g = new THREE.Group();
  const f = mesh(new THREE.CylinderGeometry(0.0039, 0.0039, 0.024, 10), M.filter(), 0, 0, 0);
  const p = mesh(new THREE.CylinderGeometry(0.0039, 0.0039, 0.008, 10), M.ash(), 0, 0.016, 0);
  g.add(f, p);
  return g;
}

/** Item id → 3D model. Unknown ids get a labeled box so nothing is ever invisible. */
export function itemModel(id: string): THREE.Group {
  switch (id) {
    case 'cigarettes': return cigarettePack(false);
    case 'cigarette': return cigarette(false);
    case 'cigarette_lit': return cigarette(true);
    case 'butt': return buttLeft();
    case 'beer': return beerBottle(false);
    case 'empty_bottle': return beerBottle(true);
    case 'energy': return can(false);
    case 'empty_can': return can(true);
    case 'case_beer': return crate('#c7891f', 'PANEL', 'crate-beer', () => beerBottle(false), 4, 5);
    case 'case_energy': return crate('#1d4fa8', 'VOLT!', 'crate-volt', () => can(false), 4, 6);
    case 'brick': return brick();
    case 'plastic_chair': return plasticChair();
    case 'plank': return plank();
    case 'carpet_beater': return carpetBeater();
    case 'car_part': return carPart();
    case 'trash_lid': return trashLid();
    case 'watermelon': return watermelon();
    case 'shoe': return shoe();
    case 'curtain': return curtain();
    case 'soup': return soupJar(false);
    case 'empty_jar': return soupJar(true);
    case 'antenna': return antenna();
    case 'lighter': return lighter();
    default: return single(mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), std({ color: '#888' })));
  }
}

/** Bounding box half-extents of an item model, for physics colliders. */
const boxCache = new Map<string, THREE.Box3>();
function itemBox(id: string) {
  let b = boxCache.get(id);
  if (!b) { b = new THREE.Box3().setFromObject(itemModel(id)); boxCache.set(id, b); }
  return b;
}

export function itemHalfExtents(id: string): THREE.Vector3 {
  return itemBox(id).getSize(new THREE.Vector3()).multiplyScalar(0.5).max(new THREE.Vector3(0.012, 0.012, 0.012));
}

/** Where the model's bounding-box center sits relative to its origin. */
export function itemCenterOffset(id: string): THREE.Vector3 {
  return itemBox(id).getCenter(new THREE.Vector3());
}
