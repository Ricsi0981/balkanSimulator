import * as THREE from 'three';
import type { Physics } from './Physics';
import { Geo, Frame } from './PanelBlock';
import { stockShop } from './Dressing';
import { itemModel } from '../art/itemModels';

/**
 * The ABC (roadmap A4): a real 2002 corner shop instead of boxes.
 * Outside: tiled plinth, aluminium shop windows you can see through, stickers and posters,
 * a roller-shutter box, a striped awning, a backlit sign with neon letters, roof clutter,
 * crates and a drinkers' bench. Inside: metal shelving, a glass-door fridge that glows,
 * an L-counter with a till, scales and a lottery stand, the cigarette cabinet, Marika's stool
 * and radio, fluorescent tubes that flicker. Same footprint and door gap as before, so all
 * the gameplay spots still work. (There is still no door. Marika will tell you to close it.)
 */

export interface AbcBuild {
  neon: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
  bounds: THREE.Box3;
  spots: Record<string, { pos: THREE.Vector3; face: number }>;
  update(t: number): void;
}

const X0 = 8, X1 = 20, Z0 = 18, Z1 = 28, H = 3.6, T = 0.25;
const DOOR_L = 12.6, DOOR_R = 14.6;

const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Plaster above, brown ceramic tiles below, grime. One texture for all outside walls. */
function outerWallTexture() {
  return canvasTex(1024, 512, (g) => {
    const tileTop = 512 * (1 - 0.75 / H);
    g.fillStyle = '#e2dccb'; g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,250,240' : '50,40,30'},${Math.random() * 0.06})`; g.beginPath(); g.arc(Math.random() * 1024, Math.random() * tileTop, 3 + Math.random() * 18, 0, 7); g.fill(); }
    // Rain streaks from the roof edge
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * 1024, len = 20 + Math.random() * 160;
      const gr = g.createLinearGradient(0, 0, 0, len);
      gr.addColorStop(0, 'rgba(40,34,28,0.25)'); gr.addColorStop(1, 'rgba(40,34,28,0)');
      g.fillStyle = gr; g.fillRect(x, 0, 2 + Math.random() * 8, len);
    }
    // Tiles
    g.fillStyle = '#6e4a32'; g.fillRect(0, tileTop, 1024, 512 - tileTop);
    for (let y = tileTop; y < 512; y += 18) for (let x = ((y / 18) % 2) * 12; x < 1024; x += 24) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,230,200' : '0,0,0'},${Math.random() * 0.12})`;
      g.fillRect(x + 1, y + 1, 22, 16);
    }
    g.strokeStyle = 'rgba(210,200,180,0.5)'; g.lineWidth = 1;
    for (let y = tileTop; y < 512; y += 18) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
    const gr = g.createLinearGradient(0, tileTop - 60, 0, tileTop);
    gr.addColorStop(0, 'rgba(40,30,20,0)'); gr.addColorStop(1, 'rgba(40,30,20,0.25)');
    g.fillStyle = gr; g.fillRect(0, tileTop - 60, 1024, 60);
  });
}

function posterTex(kind: number) {
  return canvasTex(256, 360, (g) => {
    const bg = ['#f2d23a', '#1d4fa8', '#e8e4da', '#c4302b', '#2a7a3a'][kind];
    g.fillStyle = bg; g.fillRect(0, 0, 256, 360);
    g.fillStyle = kind === 0 || kind === 2 ? '#c4302b' : '#ffffff';
    g.textAlign = 'center';
    g.font = 'bold 44px Oswald, Arial Narrow, Arial';
    const lines = [
      ['AKCIÓ!', 'PANEL', 'világos', '149 Ft'],
      ['VOLT!', 'energia', '', '199 Ft'],
      ['NYITVA', 'H–P 6–21', 'Szo 7–14', 'V: zárva'],
      ['LOTTÓ', 'ötös', 'itt', 'játszható'],
      ['FRISS', 'KENYÉR', 'reggel', '7-től'],
    ][kind];
    lines.forEach((l, i) => { g.font = i === 0 ? 'bold 58px Oswald, Arial Narrow, Arial' : 'bold 40px Oswald, Arial Narrow, Arial'; g.fillText(l, 128, 80 + i * 80); });
    // Sun-faded
    g.fillStyle = 'rgba(255,255,240,0.22)'; g.fillRect(0, 0, 256, 360);
  });
}

function awningTex() {
  return canvasTex(512, 64, (g) => {
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#e9e2d2' : '#b8322a'; g.fillRect(i * 32, 0, 32, 64); }
    for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(40,30,20,${Math.random() * 0.08})`; g.fillRect(Math.random() * 512, Math.random() * 64, 2, 2); }
  });
}

function signTex() {
  const draw = (g: CanvasRenderingContext2D, lit: boolean) => {
    g.fillStyle = lit ? '#000' : '#1a1c20'; g.fillRect(0, 0, 1024, 192);
    if (!lit) { g.fillStyle = '#e8e4da'; g.fillRect(260, 8, 740, 176); }
    g.textBaseline = 'middle';
    g.font = 'bold 150px Oswald, Arial Narrow, Arial';
    g.fillStyle = lit ? '#ff3355' : '#c42a44';
    if (lit) { g.shadowColor = '#ff3355'; g.shadowBlur = 30; }
    g.fillText('ABC', 20, 100);
    g.shadowBlur = 0;
    g.font = 'bold 74px Oswald, Arial Narrow, Arial';
    g.fillStyle = lit ? '#fff4d8' : '#2a3a6a';
    g.fillText('ÉLELMISZER', 300, 70);
    g.font = 'bold 40px Oswald, Arial Narrow, Arial';
    g.fillStyle = lit ? '#ffe9b0' : '#4a4a4a';
    g.fillText('ital · dohány · lottó', 300, 145);
  };
  return {
    map: canvasTex(1024, 192, (g) => draw(g, false)),
    emissive: canvasTex(1024, 192, (g) => draw(g, true)),
  };
}

export function buildAbc(scene: THREE.Scene, physics: Physics): AbcBuild {
  const root = new THREE.Group();
  root.name = 'abc';
  scene.add(root);
  const G = { wall: new Geo(), inner: new Geo(), alu: new Geo(), glass: new Geo(), dark: new Geo(), metal: new Geo(), shelf: new Geo(), wood: new Geo(), counterTop: new Geo(), roof: new Geo(), concrete: new Geo() };
  const N = new THREE.Vector3(0, 0, -1);
  // Facade frames (outward normals): north = front (-Z), south, west (-X), east (+X)
  const front = new Frame(new THREE.Vector3(X1, 0, Z0), new THREE.Vector3(-1, 0, 0), N, X1 - X0, H);
  const back = new Frame(new THREE.Vector3(X0, 0, Z1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), X1 - X0, H);
  const west = new Frame(new THREE.Vector3(X0, 0, Z0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), Z1 - Z0, H);
  const east = new Frame(new THREE.Vector3(X1, 0, Z1), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), Z1 - Z0, H);
  // In the front frame, a = X1 - x.
  const fa = (x: number) => X1 - x;

  // ---------------- Walls (outer skin with openings, inner skin, wall thickness) ----------------
  type Hole = [number, number, number, number];
  const frontHoles: Hole[] = [
    [fa(12.2), fa(8.5), 0.75, 2.75], // left shop window
    [fa(DOOR_R), fa(DOOR_L), 0, 2.5], // door
    [fa(19.5), fa(15.0), 0.75, 2.75], // right shop window
  ];
  const backHoles: Hole[] = [[16.6 - X0, 17.6 - X0, 0, 2.1]]; // service door
  const wallWithHoles = (f: Frame, holes: Hole[], g: Geo, d: number, uvScale: boolean, flip = false) => {
    const aC = [...new Set([0, f.L, ...holes.flatMap((h) => [h[0], h[1]])])].sort((p, q) => p - q);
    const yC = [...new Set([0, H, ...holes.flatMap((h) => [h[2], h[3]])])].sort((p, q) => p - q);
    for (let j = 0; j < yC.length - 1; j++) for (let i = 0; i < aC.length - 1; i++) {
      const a0 = aC[i], a1 = aC[i + 1], y0 = yC[j], y1 = yC[j + 1];
      const am = (a0 + a1) / 2, ym = (y0 + y1) / 2;
      if (holes.some((h) => am > h[0] && am < h[1] && ym > h[2] && ym < h[3])) continue;
      const uv = uvScale ? [a0 / 12, y0 / H, a1 / 12, y0 / H, a1 / 12, y1 / H, a0 / 12, y1 / H] : undefined;
      f.face(g, a0, a1, y0, y1, d, uv, flip);
    }
    // Hole reveals through the wall thickness
    for (const [a0, a1, y0, y1] of holes) {
      const inn = -T;
      g.quad([f.w(a0, y0, 0), f.w(a0, y1, 0), f.w(a0, y1, inn), f.w(a0, y0, inn)], f.A);
      g.quad([f.w(a1, y0, 0), f.w(a1, y1, 0), f.w(a1, y1, inn), f.w(a1, y0, inn)], f.A.clone().negate());
      g.quad([f.w(a0, y1, 0), f.w(a1, y1, 0), f.w(a1, y1, inn), f.w(a0, y1, inn)], new THREE.Vector3(0, -1, 0));
      if (y0 > 0) g.quad([f.w(a0, y0, 0), f.w(a1, y0, 0), f.w(a1, y0, inn), f.w(a0, y0, inn)], new THREE.Vector3(0, 1, 0));
    }
  };
  wallWithHoles(front, frontHoles, G.wall, 0, true);
  wallWithHoles(back, backHoles, G.wall, 0, true);
  wallWithHoles(west, [], G.wall, 0, true);
  wallWithHoles(east, [[3.2, 6.2, 1.3, 2.4]], G.wall, 0, true); // small high window on the east side
  // Inner skins (face inward), the shop interior is painted cream above the tiles
  wallWithHoles(front, frontHoles, G.inner, -T, false, true);
  wallWithHoles(back, backHoles, G.inner, -T, false, true);
  wallWithHoles(west, [], G.inner, -T, false, true);
  wallWithHoles(east, [[3.2, 6.2, 1.3, 2.4]], G.inner, -T, false, true);
  // Collision for walls (door gap stays open)
  const sbox = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => physics.addStaticBox({ x, y, z }, { x: hx, y: hy, z: hz });
  sbox((X0 + DOOR_L) / 2, H / 2, Z0 + T / 2, (DOOR_L - X0) / 2, H / 2, T / 2);
  sbox((DOOR_R + X1) / 2, H / 2, Z0 + T / 2, (X1 - DOOR_R) / 2, H / 2, T / 2);
  sbox((DOOR_L + DOOR_R) / 2, 2.5 + (H - 2.5) / 2, Z0 + T / 2, (DOOR_R - DOOR_L) / 2, (H - 2.5) / 2, T / 2);
  sbox((X0 + X1) / 2, H / 2, Z1 - T / 2, (X1 - X0) / 2, H / 2, T / 2);
  sbox(X0 + T / 2, H / 2, (Z0 + Z1) / 2, T / 2, H / 2, (Z1 - Z0) / 2);
  sbox(X1 - T / 2, H / 2, (Z0 + Z1) / 2, T / 2, H / 2, (Z1 - Z0) / 2);

  // ---------------- Shop windows: aluminium grid + see-through glass ----------------
  const aluW = 0.06;
  const shopWindow = (a0: number, a1: number, y0: number, y1: number) => {
    const d0 = -0.12, d1 = -0.04;
    front.box(G.alu, a0, a0 + aluW, y0, y1, d0, d1);
    front.box(G.alu, a1 - aluW, a1, y0, y1, d0, d1);
    front.box(G.alu, a0, a1, y0, y0 + aluW, d0, d1);
    front.box(G.alu, a0, a1, y1 - aluW, y1, d0, d1);
    const n = Math.round((a1 - a0) / 1.15);
    for (let k = 1; k < n; k++) { const a = a0 + ((a1 - a0) * k) / n; front.box(G.alu, a - aluW / 2, a + aluW / 2, y0, y1, d0, d1); }
    front.box(G.alu, a0, a1, y1 - 0.55, y1 - 0.55 + aluW, d0, d1);
    front.face(G.glass, a0, a1, y0, y1, -0.08);
    // Outside sill
    front.box(G.alu, a0 - 0.04, a1 + 0.04, y0 - 0.04, y0, -0.05, 0.1);
  };
  for (const h of [frontHoles[0], frontHoles[2]]) shopWindow(h[0], h[1], h[2], h[3]);
  // Door frame (no leaves: the door was "taken to be fixed" in 1998)
  front.box(G.alu, fa(DOOR_R), fa(DOOR_R) + 0.08, 0, 2.5, -0.14, -0.02);
  front.box(G.alu, fa(DOOR_L) - 0.08, fa(DOOR_L), 0, 2.5, -0.14, -0.02);
  front.box(G.alu, fa(DOOR_R), fa(DOOR_L), 2.42, 2.5, -0.14, -0.02);
  // Two hinges with nothing on them
  for (const y of [0.5, 1.9]) front.box(G.metal, fa(DOOR_R) + 0.08, fa(DOOR_R) + 0.11, y, y + 0.12, -0.1, -0.05);
  // Step + ramp
  front.box(G.concrete, fa(DOOR_R) - 0.6, fa(DOOR_L) + 0.6, 0, 0.1, 0, 0.9);
  // East high window
  east.box(G.alu, 3.2, 6.2, 1.3, 1.36, -0.12, -0.04); east.box(G.alu, 3.2, 6.2, 2.34, 2.4, -0.12, -0.04);
  east.face(G.glass, 3.2, 6.2, 1.3, 2.4, -0.08);
  // Metal bars on the east window (it's an ABC)
  for (let k = 0; k <= 8; k++) east.box(G.metal, 3.25 + k * 0.36, 3.28 + k * 0.36, 1.3, 2.4, 0.02, 0.05);
  // Service door at the back: steel, dented
  back.box(G.metal, 16.6 - X0, 17.6 - X0, 0, 2.1, -0.18, -0.12);
  back.box(G.dark, 16.6 - X0 + 0.75, 16.6 - X0 + 0.85, 1.0, 1.05, -0.12, -0.08);

  // ---------------- Roller-shutter boxes, awning, sign ----------------
  for (const h of frontHoles) front.box(G.metal, h[0] - 0.05, h[1] + 0.05, 2.78, 3.0, 0, 0.22);
  // Right window: shutter half down (the owner is not sure why)
  const shutter = new Geo();
  const [ra0, ra1] = [frontHoles[2][0], frontHoles[2][1]];
  for (let k = 0; k < 9; k++) front.box(shutter, ra0, ra1, 2.75 - (k + 1) * 0.08, 2.75 - k * 0.08 - 0.008, 0.02, 0.06);
  // Awning: sloped striped fabric on a frame, with a short valance
  const aw = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 + 0.4, 1.9), new THREE.MeshStandardMaterial({ map: awningTex(), roughness: 0.95, side: THREE.DoubleSide }));
  (aw.material.map as THREE.Texture).wrapS = THREE.RepeatWrapping;
  aw.position.set((X0 + X1) / 2, 2.95, Z0 - 0.95);
  aw.rotation.x = Math.PI / 2 - 0.35;
  root.add(aw);
  const val = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 + 0.4, 0.22), aw.material);
  val.position.set((X0 + X1) / 2, 2.52, Z0 - 1.83);
  root.add(val);
  for (const x of [X0 + 0.1, (X0 + X1) / 2, X1 - 0.1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.95, 6), mat('#555', { metalness: 0.6 }));
    arm.position.set(x, 2.9, Z0 - 0.93); arm.rotation.x = Math.PI / 2 - 0.35;
    root.add(arm);
  }
  // Sign board above the awning: printed panel with neon ABC letters that glow at night
  const st = signTex();
  const neon = new THREE.MeshStandardMaterial({ map: st.map, emissiveMap: st.emissive, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1, roughness: 0.5 });
  front.box(G.metal, fa(18.6), fa(8.6), 3.2, 3.62, 0, 0.12);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 0.4), neon);
  sign.position.set(13.6, 3.41, Z0 - 0.125);
  sign.rotation.y = Math.PI;
  root.add(sign);
  // Posters and stickers inside the glass
  const posters: [number, number, number][] = [[9.3, 1.55, 0], [10.6, 1.45, 1], [17.9, 1.6, 4], [16.1, 1.5, 3], [11.6, 2.35, 2]];
  for (const [x, y, k] of posters) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(k === 2 ? 0.42 : 0.55, k === 2 ? 0.58 : 0.77), new THREE.MeshStandardMaterial({ map: posterTex(k), roughness: 0.8, side: THREE.DoubleSide }));
    p.position.set(x, y, Z0 + 0.1);
    p.rotation.y = Math.PI;
    root.add(p);
  }
  // Roof: membrane, flashing, an AC unit dripping, vent pipes
  G.roof.quad([new THREE.Vector3(X0 - 0.15, H + 0.25, Z0 - 0.15), new THREE.Vector3(X1 + 0.15, H + 0.25, Z0 - 0.15), new THREE.Vector3(X1 + 0.15, H + 0.25, Z1 + 0.15), new THREE.Vector3(X0 - 0.15, H + 0.25, Z1 + 0.15)], new THREE.Vector3(0, 1, 0));
  for (const f of [front, back, west, east]) f.box(G.metal, -0.15, f.L + 0.15, H, H + 0.32, -0.05, 0.15);
  const roofF = new Frame(new THREE.Vector3(0, H + 0.25, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), 1, 1);
  roofF.box(G.metal, 16, 17.2, 0, 0.7, 25, 25.9);
  roofF.box(G.dark, 16.1, 17.1, 0.1, 0.6, 24.98, 25.0);
  for (const [x, z] of [[10, 26], [11.4, 21.5]]) roofF.box(G.metal, x, x + 0.16, 0, 0.9, z, z + 0.16);
  physics.addStaticBox({ x: (X0 + X1) / 2, y: H + 0.15, z: (Z0 + Z1) / 2 }, { x: (X1 - X0) / 2 + 0.15, y: 0.15, z: (Z1 - Z0) / 2 + 0.15 });

  // ---------------- Interior ----------------
  // Shelving units (east wall): metal uprights, back panel, 4 shelves with price rails
  for (let i = 0; i < 3; i++) {
    const cz = 20 + i * 2.6 - 0.4;
    const f = new Frame(new THREE.Vector3(19.45, 0, cz - 1.45), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), 2.9, 2.3);
    f.box(G.shelf, 0, 2.9, 0, 2.25, 0, 0.03); // back panel
    for (const a of [0, 1.45, 2.9]) f.box(G.metal, a - 0.03, a + 0.03, 0, 2.3, 0.03, 0.6);
    f.box(G.metal, 0, 2.9, 0, 0.12, 0.03, 0.6); // kick plinth
    for (let r = 0; r < 4; r++) {
      const y = 0.32 + r * 0.5;
      f.box(G.shelf, 0, 2.9, y - 0.03, y, 0.03, 0.58);
      f.box(G.metal, 0, 2.9, y - 0.07, y, 0.58, 0.6); // price rail
    }
    physics.addStaticBox({ x: 19.25, y: 1.15, z: cz }, { x: 0.32, y: 1.15, z: 1.45 });
  }
  // Glass-door fridge on the back-left: cold light inside, bottles on 4 shelves
  const fridgeF = new Frame(new THREE.Vector3(8.5, 0, 27.6), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), 1.5, 2.1);
  fridgeF.box(G.metal, 0, 1.5, 0, 2.1, -0.02, 0.0); // back
  fridgeF.box(G.alu, 0, 0.06, 0, 2.1, 0, 0.72); fridgeF.box(G.alu, 1.44, 1.5, 0, 2.1, 0, 0.72);
  fridgeF.box(G.alu, 0, 1.5, 0, 0.18, 0, 0.72); fridgeF.box(G.alu, 0, 1.5, 1.92, 2.1, 0, 0.72);
  fridgeF.box(G.alu, 0.72, 0.78, 0.18, 1.92, 0.66, 0.72);
  fridgeF.face(G.glass, 0.06, 1.44, 0.18, 1.92, 0.71);
  const fridgeGlow = mat('#d8ecff', { emissive: new THREE.Color('#bfe2ff'), emissiveIntensity: 0.9 });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.72), fridgeGlow);
  glow.position.set(9.25, 1.05, 27.57); glow.rotation.y = Math.PI;
  root.add(glow);
  const fridgeLight = new THREE.PointLight('#bfe2ff', 1.5, 3.5, 2);
  fridgeLight.position.set(9.25, 1.2, 27.0);
  root.add(fridgeLight);
  physics.addStaticBox({ x: 9.25, y: 1.05, z: 27.24 }, { x: 0.75, y: 1.05, z: 0.36 });
  const items: [string, number][] = [['beer', 0.3], ['beer', 0.72], ['energy', 1.14], ['energy', 1.56]];
  for (const [id, y] of items) {
    fridgeF.box(G.shelf, 0.06, 1.44, y - 0.02, y, 0.05, 0.62);
    const proto = itemModel(id);
    const minY = new THREE.Box3().setFromObject(proto).min.y;
    for (let k = 0; k < 13; k++) {
      const o = proto.clone();
      o.position.set(8.62 + k * 0.1, y - minY, 27.35);
      root.add(o);
    }
  }
  // L-counter: paneled front, laminate top
  const counter = new Frame(new THREE.Vector3(10.0, 0, 24.2), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), 5, 1.05);
  counter.box(G.wood, 0, 5, 0, 1.0, -0.8, 0);
  for (let k = 0; k < 8; k++) counter.box(G.dark, 0.2 + k * 0.6, 0.22 + k * 0.6, 0.1, 0.9, 0, 0.005);
  counter.box(G.counterTop, -0.05, 5.05, 1.0, 1.05, -0.85, 0.05);
  const side = new Frame(new THREE.Vector3(15.0, 0, 24.2), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), 2, 1.05);
  side.box(G.wood, 0, 2, 0, 1.0, 0, 0.8);
  side.box(G.counterTop, -0.05, 2.05, 1.0, 1.05, -0.05, 0.85);
  physics.addStaticBox({ x: 12.5, y: 0.525, z: 24.6 }, { x: 2.5, y: 0.525, z: 0.4 });
  physics.addStaticBox({ x: 15.4, y: 0.525, z: 25.2 }, { x: 0.4, y: 0.525, z: 1.0 });
  // Till with a green display, scales, a lottery stand, gum rack
  const cf = new Frame(new THREE.Vector3(0, 1.05, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), 1, 1);
  cf.box(G.dark, 12.7, 13.25, 0, 0.18, -24.95, -24.45);
  cf.box(G.dark, 12.8, 13.15, 0.18, 0.34, -24.95, -24.85);
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.07), mat('#1a3a1a', { emissive: new THREE.Color('#5aff7a'), emissiveIntensity: 0.8 }));
  disp.position.set(12.975, 1.32, 24.84); disp.rotation.y = Math.PI;
  root.add(disp);
  cf.box(G.metal, 10.5, 10.9, 0, 0.08, -24.9, -24.5);
  cf.box(G.metal, 10.52, 10.88, 0.08, 0.1, -24.88, -24.52);
  cf.box(G.dark, 10.62, 10.78, 0.1, 0.36, -24.88, -24.82);
  cf.box(G.alu, 14.3, 14.8, 0, 0.5, -24.5, -24.38);
  for (let k = 0; k < 4; k++) cf.box(G.shelf, 14.33, 14.77, 0.06 + k * 0.11, 0.08 + k * 0.11, -24.38, -24.3);
  // Marika's stool and radio
  const stool = new Frame(new THREE.Vector3(14.1, 0, 26.0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), 1, 1);
  stool.box(G.metal, -0.02, 0.02, 0, 0.62, -0.02, 0.02);
  stool.box(G.wood, -0.18, 0.18, 0.62, 0.68, -0.18, 0.18);
  const radio = new Frame(new THREE.Vector3(14.6, 1.95, 27.5), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), 1, 1);
  radio.box(G.wood, 0, 0.6, 0, 0.04, -0.25, 0); // shelf
  radio.box(G.dark, 0.08, 0.48, 0.04, 0.26, -0.2, -0.05);
  radio.box(G.metal, 0.12, 0.26, 0.08, 0.22, -0.05, -0.045);
  radio.box(G.metal, 0.42, 0.43, 0.26, 0.6, -0.12, -0.11); // antenna
  // Cigarette cabinet behind the counter: frame + dividers (packs come from stockShop)
  const cab = new Frame(new THREE.Vector3(10.85, 1.295, 27.74), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), 3.3, 1.2);
  cab.box(G.wood, 0, 3.3, 0, 1.15, -0.02, 0); // back
  for (let r = 0; r <= 4; r++) cab.box(G.wood, 0, 3.3, r * 0.24 - 0.015, r * 0.24 + 0.005, 0, 0.32);
  cab.box(G.wood, -0.04, 0, 0, 1.15, 0, 0.32); cab.box(G.wood, 3.3, 3.34, 0, 1.15, 0, 0.32);
  // A calendar from 2001 and a clock
  const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.55), new THREE.MeshStandardMaterial({ map: posterTex(4), roughness: 0.9 }));
  cal.position.set(16.2, 1.9, 27.74); cal.rotation.y = Math.PI;
  root.add(cal);
  const clock = new THREE.Mesh(new THREE.CircleGeometry(0.16, 24), mat('#f2efe4'));
  clock.position.set(13.6, 2.85, 27.74); clock.rotation.y = Math.PI;
  root.add(clock);

  // Fluorescent tubes in housings (the light is shared with the old ABC light)
  const tube = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: new THREE.Color('#e8f4ff'), emissiveIntensity: 1.4 });
  const dyingTube = tube.clone();
  [[11, 21], [17, 21], [11, 25], [17, 25]].forEach(([x, z], i) => {
    const hf = new Frame(new THREE.Vector3(x, 3.45, z), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), 1, 1);
    hf.box(G.metal, -0.7, 0.7, 0.03, 0.1, -0.1, 0.1);
    const tm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 8), i === 3 ? dyingTube : tube);
    tm.rotation.z = Math.PI / 2; tm.position.set(x, 3.45, z);
    root.add(tm);
  });

  // ---------------- Outside clutter ----------------
  const crate = itemModel('case_beer');
  const cmin = new THREE.Box3().setFromObject(crate).min.y;
  for (const [x, z, y, r] of [[19.0, 17.3, 0, 0.1], [19.0, 17.3, 0.31, -0.05], [19.6, 17.1, 0, 0.4], [7.6, 29.0, 0, 0.2], [8.2, 29.1, 0, -0.3], [7.9, 29.0, 0.31, 0.05]]) {
    const o = crate.clone();
    o.position.set(x, y - cmin, z); o.rotation.y = r;
    root.add(o);
  }
  // Drinkers' bench by the wall (people stand here when it rains)
  const bench = new Frame(new THREE.Vector3(9.0, 0, Z0 - 0.45), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), 2.2, 1);
  bench.box(G.wood, 0, 2.2, 0.42, 0.47, -0.3, 0.05);
  for (const a of [0.15, 2.0]) bench.box(G.metal, a, a + 0.05, 0, 0.42, -0.25, 0);
  physics.addStaticBox({ x: 10.1, y: 0.23, z: Z0 - 0.32 }, { x: 1.1, y: 0.23, z: 0.2 });
  // Bike rack
  for (let k = 0; k < 4; k++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 6, 16, Math.PI), mat('#8a9096', { metalness: 0.7, roughness: 0.4 }));
    r.position.set(16.0 + k * 0.6, 0, Z0 - 2.6); r.rotation.y = Math.PI / 2;
    root.add(r);
  }

  // ---------------- Meshes ----------------
  const wallTex = outerWallTexture();
  wallTex.wrapS = THREE.RepeatWrapping;
  const innerTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#e9e2cc'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(60,50,30,${Math.random() * 0.05})`; g.fillRect(Math.random() * 256, Math.random() * 256, 4, 4); }
  });
  const add = (geo: Geo, m: THREE.Material, cast = true) => {
    if (!geo.pos.length) return;
    const mesh = new THREE.Mesh(geo.build(), m);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    root.add(mesh);
  };
  add(G.wall, mat('#ffffff', { map: wallTex, roughness: 0.9 }));
  add(G.inner, mat('#ffffff', { map: innerTex, roughness: 0.9 }));
  add(G.alu, mat('#b8bcc0', { metalness: 0.7, roughness: 0.35 }));
  add(G.glass, new THREE.MeshStandardMaterial({ color: '#a8c4cc', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }), false);
  add(G.dark, mat('#18191b', { roughness: 0.5 }));
  add(G.metal, mat('#7a7e82', { metalness: 0.5, roughness: 0.5 }));
  add(G.shelf, mat('#d9d6ce', { roughness: 0.6 }));
  add(G.wood, mat('#6b4a32', { roughness: 0.7 }));
  add(G.counterTop, mat('#c9b48a', { roughness: 0.35 }));
  add(G.roof, mat('#3e3d3a', { roughness: 0.95 }));
  add(G.concrete, mat('#9a958a'));
  add(shutter, mat('#a7a9a6', { metalness: 0.5, roughness: 0.5 }));
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.castShadow === undefined) o.castShadow = true; });

  stockShop(scene);

  const light = new THREE.PointLight('#fff2d6', 8, 14, 1.6);
  light.position.set(14, 3.2, 23);
  scene.add(light);

  return {
    neon,
    light,
    bounds: new THREE.Box3(new THREE.Vector3(X0, -1, Z0), new THREE.Vector3(X1, 5, Z1)),
    spots: {
      abc_counter: { pos: new THREE.Vector3(12.5, 0, 26.0), face: Math.PI },
      abc_door: { pos: new THREE.Vector3(13.6, 0, 16.6), face: 0 },
      home_marika: { pos: new THREE.Vector3(13.6, 0, 19.5), face: Math.PI },
    },
    update(t: number) {
      // One tube is dying. It has been dying since 1999.
      const dying = Math.sin(t * 23) > 0.6 && Math.sin(t * 1.7) > 0.2;
      dyingTube.emissiveIntensity = dying ? 0.15 : 1.4;
    },
  };
}
