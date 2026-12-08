import * as THREE from 'three';

/**
 * Real panel blocks (roadmap A2). Instead of a box with painted windows, every facade is built
 * from geometry: a wall with real openings, window reveals with depth, frames, mullions, sills,
 * glass panes with curtains behind them, balconies as slabs with parapets, a glazed stairwell,
 * a plinth with basement windows, and a roof with a parapet and lift tower.
 *
 * Everything is merged per material, so a whole block is a handful of draw calls.
 */

export const FLOOR_H = 2.9;

export interface BlockStyle {
  wall: string;
  /** Second wall color for vertical panel stripes (oxblood sections, brick side). */
  stripe?: string;
  stripeEvery?: number;
  balcony?: string;
  /** Frosted glass balcony fronts (photo 3) instead of solid ones. */
  frosted?: boolean;
  frame?: string;
}

export interface BlockDef {
  name: string;
  x: [number, number];
  z: [number, number];
  floors: number;
  /** Side that faces the courtyard: balconies and stairwell doors are here. */
  front: 'n' | 's' | 'e' | 'w';
  style: BlockStyle;
}

export interface BlockBuild {
  group: THREE.Group;
  /** Pane materials: their emissive is driven at night (lit windows, TV flicker). */
  paneMats: THREE.MeshStandardMaterial[];
  /** Balcony spots: where watchers stand and where balcony life goes. */
  balconies: { pos: THREE.Vector3; out: THREE.Vector3; along: THREE.Vector3 }[];
  /** Stairwell doors: outside spot and facing angle. */
  doors: { pos: THREE.Vector3; face: number }[];
}

// ------------------------------------------------------------------ geometry builder

export class Geo {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  private t1 = new THREE.Vector3();
  private t2 = new THREE.Vector3();
  private n = new THREE.Vector3();

  /** Quad from 4 world points; winding is fixed so it faces `want`. */
  quad(p: THREE.Vector3[], want: THREE.Vector3, uv: number[] = [0, 0, 1, 0, 1, 1, 0, 1]) {
    this.t1.subVectors(p[1], p[0]);
    this.t2.subVectors(p[2], p[0]);
    this.n.crossVectors(this.t1, this.t2);
    let idx = [0, 1, 2, 0, 2, 3];
    if (this.n.dot(want) < 0) idx = [0, 2, 1, 0, 3, 2];
    for (const i of idx) {
      this.pos.push(p[i].x, p[i].y, p[i].z);
      this.nor.push(want.x, want.y, want.z);
      this.uv.push(uv[i * 2], uv[i * 2 + 1]);
    }
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

/** A facade's local frame: a = along, y = up, d = outward from the wall plane. */
export class Frame {
  constructor(readonly O: THREE.Vector3, readonly A: THREE.Vector3, readonly N: THREE.Vector3, readonly L: number, readonly H: number) {}
  w(a: number, y: number, d: number) {
    return this.O.clone().addScaledVector(this.A, a).add(new THREE.Vector3(0, y, 0)).addScaledVector(this.N, d);
  }
  /** Flat quad parallel to the wall at depth d. */
  face(g: Geo, a0: number, a1: number, y0: number, y1: number, d: number, uv?: number[], flip = false) {
    const n = flip ? this.N.clone().negate() : this.N;
    g.quad([this.w(a0, y0, d), this.w(a1, y0, d), this.w(a1, y1, d), this.w(a0, y1, d)], n, uv);
  }
  /** Axis-aligned box in facade space. */
  box(g: Geo, a0: number, a1: number, y0: number, y1: number, d0: number, d1: number) {
    const U = new THREE.Vector3(0, 1, 0);
    const A = this.A, N = this.N;
    const c = (a: number, y: number, d: number) => this.w(a, y, d);
    g.quad([c(a0, y0, d1), c(a1, y0, d1), c(a1, y1, d1), c(a0, y1, d1)], N);
    g.quad([c(a0, y0, d0), c(a1, y0, d0), c(a1, y1, d0), c(a0, y1, d0)], N.clone().negate());
    g.quad([c(a0, y1, d0), c(a1, y1, d0), c(a1, y1, d1), c(a0, y1, d1)], U);
    g.quad([c(a0, y0, d0), c(a1, y0, d0), c(a1, y0, d1), c(a0, y0, d1)], U.clone().negate());
    g.quad([c(a1, y0, d0), c(a1, y1, d0), c(a1, y1, d1), c(a1, y0, d1)], A);
    g.quad([c(a0, y0, d0), c(a0, y1, d0), c(a0, y1, d1), c(a0, y0, d1)], A.clone().negate());
  }
}

// ------------------------------------------------------------------ textures

let seedS = 1;
const rnd = () => { seedS = (seedS * 16807) % 2147483647; return seedS / 2147483647; };

interface Opening { a0: number; a1: number; y0: number; y1: number; kind: 'window' | 'door' | 'balcony' | 'stair' | 'small' }

function wallTexture(style: BlockStyle, f: Frame, cols: number, openings: Opening[], stripes: boolean, balconyBays: { a0: number; a1: number; y: number }[]) {
  const PX = 22;
  const W = Math.min(2048, Math.max(256, Math.round(f.L * PX)));
  const Hh = Math.min(2048, Math.max(256, Math.round(f.H * PX)));
  const sx = W / f.L, sy = Hh / f.H;
  const c = document.createElement('canvas');
  c.width = W; c.height = Hh;
  const g = c.getContext('2d')!;
  const X = (a: number) => a * sx, Y = (y: number) => Hh - y * sy;
  g.fillStyle = style.wall; g.fillRect(0, 0, W, Hh);
  const bw = f.L / cols;
  if (stripes && style.stripe) {
    g.fillStyle = style.stripe;
    for (let i = 0; i < cols; i++) if (i % (style.stripeEvery ?? 3) === 0) g.fillRect(X(i * bw + bw * 0.05), 0, bw * 0.9 * sx, Hh);
  }
  // Plaster: blotchy tone variation, then fine specks.
  for (let i = 0; i < (W * Hh) / 900; i++) {
    const r = 6 + rnd() * 40;
    g.fillStyle = rnd() < 0.5 ? `rgba(255,250,240,${rnd() * 0.05})` : `rgba(40,35,30,${rnd() * 0.06})`;
    g.beginPath(); g.arc(rnd() * W, rnd() * Hh, r, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < (W * Hh) / 30; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
    g.fillRect(rnd() * W, rnd() * Hh, 1, 1);
  }
  // Panel seams: one panel per bay per floor, with a light lip under each dark joint.
  const floors = Math.round(f.H / FLOOR_H);
  for (let i = 0; i <= cols; i++) {
    g.fillStyle = 'rgba(20,18,15,0.35)'; g.fillRect(X(i * bw) - 1, 0, 2, Hh);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(X(i * bw) + 1, 0, 1, Hh);
  }
  for (let fl = 1; fl < floors; fl++) {
    const y = Y(fl * FLOOR_H - 0.05);
    g.fillStyle = 'rgba(20,18,15,0.35)'; g.fillRect(0, y - 1, W, 2);
    g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(0, y + 1, W, 1);
  }
  // Rain streaks under every window and balcony corner. This is what makes it look old.
  const streak = (a: number, y: number, len: number, w: number, rust = false) => {
    const grad = g.createLinearGradient(0, Y(y), 0, Y(y - len));
    const col = rust ? '90,50,25' : '35,30,25';
    grad.addColorStop(0, `rgba(${col},${0.18 + rnd() * 0.2})`);
    grad.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = grad;
    g.fillRect(X(a) - (w * sx) / 2, Y(y), w * sx, len * sy);
  };
  for (const o of openings) {
    if (o.kind === 'door') continue;
    streak(o.a0 + 0.1, o.y0, 0.6 + rnd() * 1.6, 0.12 + rnd() * 0.2);
    streak(o.a1 - 0.1, o.y0, 0.5 + rnd() * 1.4, 0.1 + rnd() * 0.15);
    if (rnd() < 0.3) streak((o.a0 + o.a1) / 2, o.y0, 0.4 + rnd(), 0.5 + rnd() * 0.5);
  }
  for (const b of balconyBays) {
    streak(b.a0 + 0.05, b.y - 0.15, 1 + rnd() * 2, 0.15, rnd() < 0.4);
    streak(b.a1 - 0.05, b.y - 0.15, 1 + rnd() * 2, 0.15, rnd() < 0.4);
  }
  // Roof-edge drip and ground grime
  for (let i = 0; i < W / 8; i++) streak(rnd() * f.L, f.H, 0.3 + rnd() * 1.5, 0.05 + rnd() * 0.3);
  const grad = g.createLinearGradient(0, Y(1.8), 0, Hh);
  grad.addColorStop(0, 'rgba(40,32,24,0)');
  grad.addColorStop(1, 'rgba(40,32,24,0.4)');
  g.fillStyle = grad; g.fillRect(0, Y(1.8), W, 1.8 * sy);
  // A bit of graffiti on the ground floor of long walls
  if (f.L > 20 && rnd() < 0.7) {
    g.save();
    g.translate(X(2 + rnd() * (f.L - 6)), Y(0.9 + rnd() * 0.3));
    g.rotate(-0.08 + rnd() * 0.16);
    g.font = `bold ${Math.round(0.5 * sy)}px Oswald, Arial Narrow, sans-serif`;
    g.fillStyle = ['rgba(30,30,40,0.75)', 'rgba(150,30,30,0.7)', 'rgba(30,70,140,0.7)'][Math.floor(rnd() * 3)];
    g.fillText(['ZOLI KIRÁLY', 'FTC', 'NO PARKING (RIVER)', 'B. + T. 4EVER', 'ÖCSI'][Math.floor(rnd() * 5)], 0, 0);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** One atlas for every window pane on the estate: curtains, blinds, plants, dark rooms. */
let paneAtlas: { map: THREE.Texture; emissive: THREE.Texture; cells: number; litCells: number } | null = null;
function panes() {
  if (paneAtlas) return paneAtlas;
  const CW = 8, CH = 4, S = 128;
  const c = document.createElement('canvas'); c.width = CW * S; c.height = CH * S;
  const e = document.createElement('canvas'); e.width = CW * S; e.height = CH * S;
  const g = c.getContext('2d')!, ge = e.getContext('2d')!;
  ge.fillStyle = '#000'; ge.fillRect(0, 0, e.width, e.height);
  const curtains = ['#e0b83a', '#e8e2d0', '#c96a2a', '#8a3a2a', '#d9c060', '#6a7a9a', '#e8d088', '#b04a3a'];
  for (let i = 0; i < CW * CH; i++) {
    const x = (i % CW) * S, y = Math.floor(i / CW) * S;
    // Room behind: dark, slightly warm
    g.fillStyle = ['#1d2226', '#262220', '#1a1c22'][i % 3];
    g.fillRect(x, y, S, S);
    const kind = i % 8;
    const col = curtains[(i * 3) % curtains.length];
    g.fillStyle = col;
    if (kind <= 2) {
      // Two curtains, partly open
      const open = 0.15 + ((i * 7) % 5) * 0.08;
      g.fillRect(x, y, S * (0.5 - open / 2), S);
      g.fillRect(x + S * (0.5 + open / 2), y, S * (0.5 - open / 2), S);
      g.fillStyle = 'rgba(0,0,0,0.18)';
      for (let k = 0; k < 6; k++) g.fillRect(x + k * 10 + 3, y, 2, S);
      for (let k = 0; k < 6; k++) g.fillRect(x + S - k * 10 - 5, y, 2, S);
    } else if (kind === 3) {
      // Lace net curtain
      g.fillStyle = 'rgba(235,230,215,0.8)';
      g.fillRect(x, y, S, S);
      g.fillStyle = 'rgba(0,0,0,0.12)';
      for (let k = 0; k < S; k += 6) for (let j = 0; j < S; j += 6) if ((k + j) % 12 === 0) g.fillRect(x + k, y + j, 3, 3);
    } else if (kind === 4) {
      // Blinds, half down
      g.fillStyle = '#d8d2c0';
      for (let k = 0; k < S * 0.6; k += 6) g.fillRect(x, y + k, S, 4);
    } else if (kind === 5) {
      // Plants on the sill
      g.fillStyle = '#3a5a2a';
      for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x + 20 + k * 28, y + S - 20, 14, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#8a4a2a';
      for (let k = 0; k < 4; k++) g.fillRect(x + 12 + k * 28, y + S - 12, 16, 12);
    } else if (kind === 6) {
      // Full curtain, closed
      g.fillRect(x, y, S, S);
      g.fillStyle = 'rgba(0,0,0,0.15)';
      for (let k = 0; k < S; k += 9) g.fillRect(x + k, y, 3, S);
    }
    // kind 7: empty dark room / open black window (photo 3)
    // Glass: sky reflection + diagonal sheen
    const sky = g.createLinearGradient(x, y, x, y + S);
    sky.addColorStop(0, 'rgba(190,220,230,0.35)');
    sky.addColorStop(0.5, 'rgba(190,220,230,0.08)');
    sky.addColorStop(1, 'rgba(190,220,230,0.02)');
    g.fillStyle = sky; g.fillRect(x, y, S, S);
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.beginPath(); g.moveTo(x + S * 0.2, y); g.lineTo(x + S * 0.45, y); g.lineTo(x + S * 0.1, y + S); g.lineTo(x - S * 0.15, y + S); g.fill();
    // Night: the first half of cells can be lit (warm through curtains, or TV blue).
    if (i < 16 && kind !== 7) {
      const tv = i % 5 === 0;
      ge.fillStyle = tv ? '#4a6aff' : kind <= 2 || kind === 6 ? col : '#ffc870';
      ge.globalAlpha = tv ? 0.8 : 0.95;
      ge.fillRect(x, y, S, S);
      ge.globalAlpha = 1;
      if (kind <= 2) {
        ge.fillStyle = '#ffd890';
        const open = 0.15 + ((i * 7) % 5) * 0.08;
        ge.fillRect(x + S * (0.5 - open / 2), y, S * open, S);
      }
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissive = new THREE.CanvasTexture(e);
  emissive.colorSpace = THREE.SRGBColorSpace;
  paneAtlas = { map, emissive, cells: CW * CH, litCells: 16 };
  return paneAtlas;
}

function cellUV(i: number) {
  const CW = 8, CH = 4;
  const u0 = (i % CW) / CW, v1 = 1 - Math.floor(i / CW) / CH;
  const u1 = u0 + 1 / CW, v0 = v1 - 1 / CH;
  const m = 0.004;
  return [u0 + m, v0 + m, u1 - m, v0 + m, u1 - m, v1 - m, u0 + m, v1 - m];
}

// ------------------------------------------------------------------ the block

const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra });

export function buildPanelBlock(b: BlockDef, index: number): BlockBuild {
  seedS = 1234 + index * 7919;
  const H = b.floors * FLOOR_H;
  const [x0, x1] = b.x, [z0, z1] = b.z;
  const Y = new THREE.Vector3(0, 1, 0);
  const frames: Record<'n' | 's' | 'e' | 'w', Frame> = {
    s: new Frame(new THREE.Vector3(x0, 0, z1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), x1 - x0, H),
    n: new Frame(new THREE.Vector3(x1, 0, z0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), x1 - x0, H),
    e: new Frame(new THREE.Vector3(x1, 0, z1), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), z1 - z0, H),
    w: new Frame(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), z1 - z0, H),
  };
  const opposite = { n: 's', s: 'n', e: 'w', w: 'e' } as const;
  const frontF = frames[b.front];
  const longFront = frontF.L >= 20;
  const sides = (['n', 's', 'e', 'w'] as const).map((k) => ({
    k,
    f: frames[k],
    role: k === b.front ? 'front' : k === opposite[b.front] ? 'back' : 'gable',
  }));
  void Y;

  const group = new THREE.Group();
  group.name = `block_${b.name}`;
  const atlas = panes();
  const paneMat = mat('#ffffff', { map: atlas.map, emissiveMap: atlas.emissive, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, roughness: 0.32, metalness: 0.05 });
  const frameMat = mat(b.style.frame ?? '#d6d0c2', { roughness: 0.55 });
  const sillMat = mat('#a39d92', { roughness: 0.85 });
  const plinthMat = mat('#6e685e', { roughness: 0.95 });
  const slabMat = mat('#a09b90', { roughness: 0.9 });
  const parapetMat = b.style.frosted
    ? mat('#dfe7e4', { roughness: 0.25, metalness: 0.05 })
    : mat(b.style.balcony ?? '#999', { roughness: 0.8 });
  const railMat = mat('#3a3d3f', { roughness: 0.5, metalness: 0.6 });
  const roofMat = mat('#55524e', { roughness: 0.95 });
  const doorMat = mat('#4a3626', { roughness: 0.7 });
  const darkMat = mat('#141618', { roughness: 0.6 });
  const G = { pane: new Geo(), frame: new Geo(), sill: new Geo(), plinth: new Geo(), slab: new Geo(), parapet: new Geo(), rail: new Geo(), roof: new Geo(), door: new Geo(), dark: new Geo() };

  const balconies: BlockBuild['balconies'] = [];
  const doors: BlockBuild['doors'] = [];

  for (const { f, role, k } of sides) {
    const wallG = new Geo();
    const cols = Math.max(2, Math.round(f.L / 3.2));
    const bw = f.L / cols;
    const openings: Opening[] = [];
    const balconyBays: { a0: number; a1: number; y: number }[] = [];
    // Stairwell columns on the front
    const doorCols = new Set<number>();
    if (role === 'front') {
      const nDoors = Math.max(1, Math.round(f.L / 18));
      for (let d = 0; d < nDoors; d++) doorCols.add(Math.min(cols - 1, Math.floor(((d + 0.5) / nDoors) * cols)));
    }
    if (role === 'gable') {
      // Gables: two narrow columns of small windows, typical of panel ends.
      const cs = f.L < 14 ? [0.32, 0.68] : [0.2, 0.4, 0.6, 0.8];
      for (let fl = 0; fl < b.floors; fl++) {
        for (const t of cs) {
          const ac = t * f.L;
          openings.push({ a0: ac - 0.45, a1: ac + 0.45, y0: fl * FLOOR_H + (fl === 0 ? 1.2 : 0.95), y1: fl * FLOOR_H + 2.25, kind: 'small' });
        }
      }
    } else {
      for (let fl = 0; fl < b.floors; fl++) {
        for (let c = 0; c < cols; c++) {
          const ac = (c + 0.5) * bw;
          const base = fl * FLOOR_H;
          if (doorCols.has(c)) {
            if (fl === 0) openings.push({ a0: ac - 0.8, a1: ac + 0.8, y0: 0, y1: 2.35, kind: 'door' });
            else openings.push({ a0: ac - 0.7, a1: ac + 0.7, y0: base - 1.0, y1: base + 0.45, kind: 'stair' });
            continue;
          }
          const balcony = role === 'front' && longFront && fl >= 1 && (c + fl) % 2 === 0;
          if (balcony) {
            const hw = Math.min(1.0, bw * 0.36);
            openings.push({ a0: ac - hw, a1: ac + hw, y0: base + 0.05, y1: base + 2.3, kind: 'balcony' });
            balconyBays.push({ a0: ac - bw * 0.46, a1: ac + bw * 0.46, y: base });
          } else {
            const hw = Math.min(0.78, bw * 0.27);
            openings.push({ a0: ac - hw, a1: ac + hw, y0: base + (fl === 0 ? 1.15 : 0.9), y1: base + 2.3, kind: 'window' });
          }
        }
      }
    }

    // ---- Wall with real holes: grid cut on all opening edges, solid cells merged per row.
    const aCuts = [...new Set([0, f.L, ...openings.flatMap((o) => [o.a0, o.a1])])].sort((p, q) => p - q);
    const yCuts = [...new Set([0, f.H, ...openings.flatMap((o) => [o.y0, o.y1])])].filter((v) => v >= 0 && v <= f.H).sort((p, q) => p - q);
    const inHole = (a: number, y: number) => openings.some((o) => a > o.a0 && a < o.a1 && y > o.y0 && y < o.y1);
    const uvw = (a0: number, a1: number, y0: number, y1: number) => [a0 / f.L, y0 / f.H, a1 / f.L, y0 / f.H, a1 / f.L, y1 / f.H, a0 / f.L, y1 / f.H];
    for (let j = 0; j < yCuts.length - 1; j++) {
      const y0 = yCuts[j], y1 = yCuts[j + 1];
      if (y1 - y0 < 1e-4) continue;
      let run: number | null = null;
      for (let i = 0; i < aCuts.length - 1; i++) {
        const a0 = aCuts[i], a1 = aCuts[i + 1];
        const solid = !inHole((a0 + a1) / 2, (y0 + y1) / 2);
        if (solid && run === null) run = a0;
        if ((!solid || i === aCuts.length - 2) && run !== null) {
          const end = solid ? a1 : a0;
          if (end > run) f.face(wallG, run, end, y0, y1, 0, uvw(run, end, y0, y1));
          run = null;
        }
      }
    }

    // ---- Each opening: reveals, pane, frame, mullions, sill
    const REV = 0.24;
    for (const o of openings) {
      const { a0, a1, y0, y1 } = o;
      const ua = (a: number) => a / f.L, uy = (y: number) => y / f.H;
      // Reveals (the depth of the wall), textured from the wall so they match.
      wallG.quad([f.w(a0, y0, 0), f.w(a0, y1, 0), f.w(a0, y1, -REV), f.w(a0, y0, -REV)], f.A, [ua(a0), uy(y0), ua(a0), uy(y1), ua(a0) + 0.004, uy(y1), ua(a0) + 0.004, uy(y0)]);
      wallG.quad([f.w(a1, y0, 0), f.w(a1, y1, 0), f.w(a1, y1, -REV), f.w(a1, y0, -REV)], f.A.clone().negate(), [ua(a1), uy(y0), ua(a1), uy(y1), ua(a1) - 0.004, uy(y1), ua(a1) - 0.004, uy(y0)]);
      wallG.quad([f.w(a0, y1, 0), f.w(a1, y1, 0), f.w(a1, y1, -REV), f.w(a0, y1, -REV)], new THREE.Vector3(0, -1, 0), uvw(a0, a1, y1 - 0.01, y1));
      if (o.kind !== 'door') wallG.quad([f.w(a0, y0, 0), f.w(a1, y0, 0), f.w(a1, y0, -REV), f.w(a0, y0, -REV)], new THREE.Vector3(0, 1, 0), uvw(a0, a1, y0, y0 + 0.01));
      const fw = 0.055, fd0 = -REV + 0.02, fd1 = -REV + 0.08;
      if (o.kind === 'door') {
        // Stairwell door: wooden leaves with wired glass, a kick plate, a buzzer panel beside it.
        f.box(G.door, a0 + 0.02, (a0 + a1) / 2 - 0.01, 0, y1 - 0.02, -REV + 0.02, -REV + 0.07);
        f.box(G.door, (a0 + a1) / 2 + 0.01, a1 - 0.02, 0, y1 - 0.02, -REV + 0.02, -REV + 0.07);
        f.face(G.pane, a0 + 0.15, (a0 + a1) / 2 - 0.12, 1.1, 2.05, -REV + 0.075, cellUV(7));
        f.face(G.pane, (a0 + a1) / 2 + 0.12, a1 - 0.15, 1.1, 2.05, -REV + 0.075, cellUV(7));
        f.box(G.rail, (a0 + a1) / 2 - 0.12, (a0 + a1) / 2 - 0.04, 1.0, 1.04, -REV + 0.07, -REV + 0.12);
        f.box(G.frame, a1 + 0.25, a1 + 0.45, 1.25, 1.6, 0, 0.04);
        for (let k = 0; k < 4; k++) f.box(G.dark, a1 + 0.29, a1 + 0.41, 1.3 + k * 0.07, 1.34 + k * 0.07, 0.04, 0.05);
        // Step
        f.box(G.sill, a0 - 0.3, a1 + 0.3, 0, 0.12, 0, 0.5);
        continue;
      }
      const cell = Math.floor(rnd() * atlas.cells);
      if (o.kind === 'stair') {
        // Glazed stairwell strip: frosted-ish glass, many mullions.
        f.face(G.pane, a0, a1, y0, y1, -REV + 0.05, cellUV(3));
        for (let k = 1; k < 4; k++) f.box(G.frame, a0, a1, y0 + ((y1 - y0) * k) / 4 - fw / 2, y0 + ((y1 - y0) * k) / 4 + fw / 2, fd0, fd1);
      } else {
        f.face(G.pane, a0, a1, y0, y1, -REV + 0.05, cellUV(cell));
      }
      // Frame
      f.box(G.frame, a0, a0 + fw, y0, y1, fd0, fd1);
      f.box(G.frame, a1 - fw, a1, y0, y1, fd0, fd1);
      f.box(G.frame, a0, a1, y1 - fw, y1, fd0, fd1);
      f.box(G.frame, a0, a1, y0, y0 + fw, fd0, fd1);
      const w = a1 - a0;
      if (o.kind === 'balcony') {
        // Balcony door + window: one post, a transom over the window part.
        const post = a0 + w * 0.45;
        f.box(G.frame, post - fw / 2, post + fw / 2, y0, y1, fd0, fd1);
        f.box(G.frame, post, a1, y0 + 0.85, y0 + 0.85 + fw, fd0, fd1);
        f.box(G.frame, a0, post, y1 - 0.5, y1 - 0.5 + fw, fd0, fd1);
      } else if (w > 1.0) {
        const mid = (a0 + a1) / 2;
        f.box(G.frame, mid - fw / 2, mid + fw / 2, y0, y1, fd0, fd1);
        f.box(G.frame, a0, a1, y1 - (y1 - y0) * 0.28, y1 - (y1 - y0) * 0.28 + fw, fd0, fd1);
      } else if (o.kind === 'small') {
        f.box(G.frame, a0, a1, (y0 + y1) / 2, (y0 + y1) / 2 + fw, fd0, fd1);
      }
      // Sill (sheet-metal look, sticks out and casts a shadow line)
      if (o.kind !== 'balcony' && o.kind !== 'stair') f.box(G.sill, a0 - 0.06, a1 + 0.06, y0 - 0.05, y0, -0.06, 0.1);
    }

    // ---- Balconies: slab, parapet front and sides, handrail
    for (const bb of balconyBays) {
      const { a0, a1, y } = bb;
      const D = 1.25;
      f.box(G.slab, a0, a1, y - 0.16, y + 0.02, 0.0, D);
      f.box(G.parapet, a0 + 0.03, a1 - 0.03, y + 0.02, y + 1.0, D - 0.06, D);
      f.box(G.parapet, a0, a0 + 0.07, y + 0.02, y + 1.0, 0.0, D);
      f.box(G.parapet, a1 - 0.07, a1, y + 0.02, y + 1.0, 0.0, D);
      f.box(G.rail, a0, a1, y + 1.0, y + 1.05, D - 0.09, D + 0.01);
      if (b.style.frosted) {
        // Frosted glass panels in a metal frame (photo 3): posts between the panels
        for (let k = 0; k <= 3; k++) {
          const a = a0 + ((a1 - a0) * k) / 3;
          f.box(G.rail, a - 0.025, a + 0.025, y + 0.02, y + 1.0, D - 0.075, D + 0.005);
        }
      }
      const ac = (a0 + a1) / 2;
      balconies.push({ pos: f.w(ac, y, 0.62), out: f.N.clone(), along: f.A.clone() });
    }

    // ---- Stairwell canopies + door spots
    if (role === 'front') {
      for (const c of doorCols) {
        const ac = (c + 0.5) * bw;
        f.box(G.slab, ac - 1.35, ac + 1.35, 2.55, 2.72, 0, 1.45);
        const p = f.w(ac, 0, 1.6);
        doors.push({ pos: new THREE.Vector3(p.x, 0, p.z), face: Math.atan2(f.N.x, f.N.z) });
      }
    }

    // ---- Plinth (darker, slightly proud) with basement windows, skipping doors
    const doorsHere = openings.filter((o) => o.kind === 'door');
    const plinthRuns: [number, number][] = [];
    let start = -0.08;
    for (const d of doorsHere.sort((p, q) => p.a0 - q.a0)) { plinthRuns.push([start, d.a0 - 0.3]); start = d.a1 + 0.3; }
    plinthRuns.push([start, f.L + 0.08]);
    for (const [p0, p1] of plinthRuns) if (p1 > p0) f.box(G.plinth, p0, p1, 0, 0.85, -0.02, 0.08);
    if (role !== 'gable') {
      for (let c = 0; c < cols; c++) {
        if (doorCols.has(c)) continue;
        const ac = (c + 0.5) * bw;
        f.box(G.dark, ac - 0.35, ac + 0.35, 0.3, 0.62, 0.075, 0.085);
        f.box(G.rail, ac - 0.35, ac + 0.35, 0.3, 0.33, 0.085, 0.1);
      }
    }

    // Wall mesh for this facade, with its own stained texture
    const wallMat = mat('#ffffff', { map: wallTexture(b.style, f, cols, openings, role !== 'gable', balconyBays), roughness: 0.93 });
    const wm = new THREE.Mesh(wallG.build(), wallMat);
    wm.name = `wall_${b.name}_${k}`;
    group.add(wm);
  }

  // ---- Roof: cap, parapet, lift tower, antennas, a few vents
  const roofF = new Frame(new THREE.Vector3(x0, 0, z1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), x1 - x0, H);
  G.roof.quad([new THREE.Vector3(x0, H, z0), new THREE.Vector3(x1, H, z0), new THREE.Vector3(x1, H, z1), new THREE.Vector3(x0, H, z1)], new THREE.Vector3(0, 1, 0));
  for (const k of ['n', 's', 'e', 'w'] as const) {
    const f = frames[k];
    f.box(G.slab, -0.1, f.L + 0.1, H - 0.05, H + 0.55, -0.3, 0.06);
    f.box(G.rail, -0.1, f.L + 0.1, H + 0.55, H + 0.6, -0.32, 0.08);
  }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const tower = new Frame(new THREE.Vector3(cx - 1.6, H, cz + 1.6), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), 3.2, 2.6);
  tower.box(G.slab, 0, 3.2, 0, 2.6, -3.2, 0);
  tower.box(G.dark, 1.1, 2.1, 0, 2.0, 0, 0.02);
  void roofF;
  for (let i = 0; i < 6; i++) {
    const ax = x0 + 1.5 + rnd() * (x1 - x0 - 3), az = z0 + 1.5 + rnd() * (z1 - z0 - 3);
    const af = new Frame(new THREE.Vector3(ax, H, az), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), 1, 1);
    af.box(G.rail, -0.02, 0.02, 0, 2.2 + rnd() * 1.5, -0.02, 0.02);
    for (let k = 0; k < 4; k++) af.box(G.rail, -0.35 + k * 0.05, 0.35 - k * 0.05, 1.6 + k * 0.18, 1.62 + k * 0.18, -0.01, 0.01);
    if (rnd() < 0.5) af.box(G.sill, 0.6, 1.2, 0, 0.5, -0.3, 0.3);
  }

  const add = (geo: Geo, m: THREE.Material, name: string) => {
    if (!geo.pos.length) return;
    const mesh = new THREE.Mesh(geo.build(), m);
    mesh.name = `${name}_${b.name}`;
    group.add(mesh);
  };
  add(G.pane, paneMat, 'panes');
  add(G.frame, frameMat, 'frames');
  add(G.sill, sillMat, 'sills');
  add(G.plinth, plinthMat, 'plinth');
  add(G.slab, slabMat, 'slabs');
  add(G.parapet, parapetMat, 'parapets');
  add(G.rail, railMat, 'rails');
  add(G.roof, roofMat, 'roof');
  add(G.door, doorMat, 'doors');
  add(G.dark, darkMat, 'dark');
  group.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // Panes do cast: the blocks are hollow, so they're what stops sunlight going straight through.

  return { group, paneMats: [paneMat], balconies, doors };
}
