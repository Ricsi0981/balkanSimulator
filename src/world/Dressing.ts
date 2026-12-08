import * as THREE from 'three';
import type { Physics } from './Physics';
import { noiseTexture } from './textures';
import { itemModel } from '../art/itemModels';

/**
 * Set dressing: everything that makes the estate look lived in. Cars, bins, a rusty playground,
 * laundry, satellite dishes, curbs, grass, better trees, shop shelves stocked with real items.
 * All procedural, all original. Swappable for Blender meshes later; positions stay.
 */

const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

function shadowed<T extends THREE.Object3D>(o: T) {
  o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  return o;
}

function m(geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  return mesh;
}

// ---------------------------------------------------------------- Cars

let plateN = 100;
function plateTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, 128, 32);
  g.fillStyle = '#1d3f9a'; g.fillRect(0, 0, 14, 32);
  g.strokeStyle = '#222'; g.lineWidth = 2; g.strokeRect(1, 1, 126, 30);
  g.fillStyle = '#111'; g.font = 'bold 20px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const L = 'ABCDEGHJKLMNPRSTVZ';
  g.fillText(`${L[plateN % L.length]}${L[(plateN * 7) % L.length]}${L[(plateN * 3) % L.length]}-${plateN++}`, 70, 17);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface CarOpts { color: string; rust?: number; hoodUp?: boolean; onBricks?: boolean; flat?: boolean; wagon?: boolean }

/** A boxy 80s/90s Eastern-bloc-ish hatchback (original design): side profile extruded and bevelled. */
export function carModel(o: CarOpts) {
  const g = new THREE.Group();
  const L = 3.9, W = 1.62;
  // Side profile in (z, y): z = -L/2 front .. +L/2 back.
  const s = new THREE.Shape();
  const back = o.wagon ? 1.88 : 1.7;
  s.moveTo(-L / 2, 0.28);
  s.lineTo(-L / 2, 0.78);
  s.lineTo(-L / 2 + 0.95, 0.86); // hood
  s.lineTo(-L / 2 + 1.55, 1.36); // windscreen
  s.lineTo(L / 2 - (o.wagon ? 0.12 : 0.6), 1.38); // roof
  s.lineTo(L / 2, o.wagon ? 1.3 : 0.95); // hatch
  s.lineTo(L / 2, 0.28);
  s.lineTo(-L / 2, 0.28);
  void back;
  const geo = new THREE.ExtrudeGeometry(s, { depth: W, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
  geo.translate(0, 0, -W / 2);
  geo.rotateY(-Math.PI / 2); // shape x → world z
  const paint = mat(o.color, { roughness: 0.45, metalness: 0.35 });
  const body = new THREE.Mesh(geo, paint);
  g.add(body);
  // Glass band (slightly inset box with dark glass) on the greenhouse
  const glass = mat('#1c262c', { roughness: 0.1, metalness: 0.6 });
  const gl = new THREE.Mesh(new THREE.BoxGeometry(W + 0.11, 0.38, o.wagon ? 2.75 : 2.0), glass);
  gl.position.set(0, 1.14, o.wagon ? 0.4 : 0.05);
  g.add(gl);
  // Pillars to break up the glass
  for (const z of [-0.35, 0.55]) g.add(m(new THREE.BoxGeometry(W + 0.13, 0.4, 0.07), paint, 0, 1.14, z));
  // Bumpers, grille, lights
  const black = mat('#1b1b1b', { roughness: 0.7 });
  const chrome = mat('#c8ccd0', { roughness: 0.25, metalness: 0.9 });
  g.add(m(new THREE.BoxGeometry(W + 0.12, 0.14, 0.14), black, 0, 0.36, -L / 2 - 0.04));
  g.add(m(new THREE.BoxGeometry(W + 0.12, 0.14, 0.14), black, 0, 0.36, L / 2 + 0.04));
  g.add(m(new THREE.BoxGeometry(W * 0.45, 0.2, 0.03), black, 0, 0.63, -L / 2 - 0.03));
  const head = mat('#f2f0e0', { emissive: new THREE.Color('#fff4c0'), emissiveIntensity: 0.05, roughness: 0.2 });
  const tail = mat('#9a1a14', { roughness: 0.3 });
  for (const x of [-1, 1]) {
    g.add(m(new THREE.BoxGeometry(0.32, 0.17, 0.04), head, x * 0.56, 0.63, -L / 2 - 0.035));
    g.add(m(new THREE.BoxGeometry(0.22, 0.18, 0.04), tail, x * 0.62, 0.68, L / 2 + 0.035));
    // Mirrors
    g.add(m(new THREE.BoxGeometry(0.1, 0.08, 0.14), black, x * (W / 2 + 0.1), 1.02, -0.45));
    // Door handles + door seam
    g.add(m(new THREE.BoxGeometry(0.02, 0.03, 0.14), chrome, x * (W / 2 + 0.06), 0.9, 0.35));
    g.add(m(new THREE.BoxGeometry(0.01, 0.6, 0.012), black, x * (W / 2 + 0.055), 0.6, 0.55));
  }
  // Plates
  const plate = new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.5 });
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.12), plate);
  pf.position.set(0, 0.36, -L / 2 - 0.115); pf.rotation.y = Math.PI; g.add(pf);
  const pb = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.12), plate);
  pb.position.set(0, 0.36, L / 2 + 0.115); g.add(pb);
  // Wheels: tyre + steel rim + hubcap
  const tyre = mat('#161616', { roughness: 0.95 });
  const rim = mat('#8a8d90', { roughness: 0.4, metalness: 0.7 });
  const wheelPos: [number, number][] = [[-1, -1.25], [1, -1.25], [-1, 1.2], [1, 1.2]];
  wheelPos.forEach(([x, z], i) => {
    if (o.onBricks && i === 3) {
      const brickMat = mat('#9c4a32');
      g.add(m(new THREE.BoxGeometry(0.22, 0.12, 0.4), brickMat, x * 0.68, 0.06, z));
      g.add(m(new THREE.BoxGeometry(0.22, 0.12, 0.4), brickMat, x * 0.68, 0.18, z));
      return;
    }
    const w = new THREE.Group();
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.09, 10, 20), tyre);
    t.rotation.y = Math.PI / 2;
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 16), rim);
    r.rotation.z = Math.PI / 2;
    w.add(t, r);
    const flat = o.flat && i === 1;
    w.position.set(x * (W / 2 - 0.08), flat ? 0.24 : 0.31, z);
    if (flat) w.scale.set(1, 0.85, 1);
    g.add(w);
  });
  // Wheel arches (dark) so the wheels sit in the body
  for (const [x, z] of wheelPos) g.add(m(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 16, 1, false, 0, Math.PI), black, x * (W / 2 + 0.02), 0.31, z).rotateZ(Math.PI / 2).rotateX(Math.PI / 2));
  // Rust patches
  const rust = mat('#7a4022', { roughness: 1 });
  for (let i = 0; i < (o.rust ?? 0); i++) {
    const x = (i % 2 ? 1 : -1) * (W / 2 + 0.055);
    const p = new THREE.Mesh(new THREE.CircleGeometry(0.06 + Math.random() * 0.08, 7), rust);
    p.position.set(x, 0.38 + Math.random() * 0.25, -1.6 + Math.random() * 3.2);
    p.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(p);
  }
  if (o.hoodUp) {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(W - 0.05, 0.04, 0.95), paint);
    hood.geometry.translate(0, 0, 0.47);
    hood.position.set(0, 0.88, -L / 2 + 0.95);
    hood.rotation.x = 1.1;
    g.add(hood);
    // Engine bay: something greasy
    g.add(m(new THREE.BoxGeometry(0.7, 0.25, 0.5), mat('#2c2c2a', { metalness: 0.5, roughness: 0.6 }), 0, 0.85, -L / 2 + 0.5));
  }
  return shadowed(g);
}

// ---------------------------------------------------------------- Dressing

export interface Dressing {
  update(t: number, wind: number): void;
}

export function dressWorld(scene: THREE.Scene, physics: Physics): Dressing {
  const swaying: { obj: THREE.Object3D; phase: number; amp: number }[] = [];
  const add = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rotY = 0) => {
    o.position.set(x, y, z);
    o.rotation.y = rotY;
    scene.add(o);
    return o;
  };

  // ---- Parked cars along the tower path (the "river", according to Zoli) ----
  const parked: [CarOpts, number, number, number][] = [
    [{ color: '#b8b2a0', rust: 4 }, -31.4, -11, 0],
    [{ color: '#7a2a24', rust: 2, wagon: true }, -31.4, -5.2, Math.PI],
    [{ color: '#d6cfa4', rust: 6, flat: true }, -31.4, 6.5, 0],
    [{ color: '#2f4a6a', rust: 1 }, 26, -19.6, Math.PI / 2],
  ];
  for (const [o, x, z, r] of parked) {
    add(carModel(o), x, 0, z, r);
    physics.addStaticBox({ x, y: 0.75, z }, { x: 0.85, y: 0.75, z: 2.0 }, r);
  }

  // ---- Big green waste containers by block A ----
  const binMat = mat('#2f5a3a', { roughness: 0.6, metalness: 0.2 });
  const lidMat = mat('#24452c', { roughness: 0.6 });
  const bin = (x: number, z: number, rot: number, open = false) => {
    const g = new THREE.Group();
    const bodyG = new THREE.CylinderGeometry(0.75, 0.62, 1.15, 4, 1);
    bodyG.rotateY(Math.PI / 4);
    bodyG.scale(1.25, 1, 0.85);
    g.add(m(bodyG, binMat, 0, 0.72, 0));
    const lid = m(new THREE.BoxGeometry(1.36, 0.06, 0.94), lidMat, 0, 1.32, 0);
    if (open) { lid.geometry.translate(0, 0, -0.47); lid.position.z = 0.47; lid.rotation.x = -1.2; }
    g.add(lid);
    for (const sx of [-0.45, 0.45]) for (const sz of [-0.3, 0.3]) g.add(m(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 10).rotateZ(Math.PI / 2), mat('#111'), sx, 0.1, sz));
    if (open) {
      // Overflowing: bags
      const bagMat = mat('#1a1a1c', { roughness: 0.35 });
      for (let i = 0; i < 3; i++) g.add(m(new THREE.SphereGeometry(0.25, 8, 6), bagMat, -0.3 + i * 0.3, 1.35, -0.05).rotateX(i));
    }
    add(shadowed(g), x, 0, z, rot);
    physics.addStaticBox({ x, y: 0.7, z }, { x: 0.72, y: 0.7, z: 0.5 }, rot);
  };
  bin(17.5, -16.6, 0, true);
  bin(19.2, -16.6, 0.05);
  bin(20.9, -16.5, -0.04);
  // Bags that didn't make it
  for (let i = 0; i < 3; i++) add(shadowed(m(new THREE.SphereGeometry(0.22, 8, 6), mat('#1a1a1c', { roughness: 0.35 }))), 16.4 + i * 0.35, 0.18, -15.6 + (i % 2) * 0.2).scale.set(1, 0.75, 1);

  // ---- The playground: rusty climbing dome, swings, sandbox, slide ----
  const rustyRed = mat('#8a3a2a', { roughness: 0.75, metalness: 0.35 });
  const rustyBlue = mat('#3a5a7a', { roughness: 0.75, metalness: 0.35 });
  const yellow = mat('#c9a23a', { roughness: 0.7, metalness: 0.3 });
  const pg = new THREE.Vector3(21.5, 0, -6.5);
  // Dome (a climbing globe made of tubes)
  {
    const dome = new THREE.Group();
    const R = 1.5;
    for (let i = 0; i < 8; i++) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(R, 0.03, 6, 24, Math.PI), i % 2 ? rustyRed : yellow);
      arc.rotation.y = (i / 8) * Math.PI;
      dome.add(arc);
    }
    for (const h of [0.5, 1.0]) {
      const r = Math.sqrt(R * R - h * h);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 6, 32), rustyBlue);
      ring.rotation.x = Math.PI / 2; ring.position.y = h;
      dome.add(ring);
    }
    add(shadowed(dome), pg.x - 2.5, 0, pg.z + 1);
    physics.addStaticCylinder({ x: pg.x - 2.5, y: 0.75, z: pg.z + 1 }, 0.75, 1.45);
  }
  // Swings (A-frame, two seats on chains, one seat missing)
  {
    const sw = new THREE.Group();
    for (const x of [-1.4, 1.4]) {
      for (const z of [-0.6, 0.6]) {
        const leg = m(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8), rustyBlue, x, 1.15, z * 0.55);
        leg.rotation.x = z > 0 ? -0.25 : 0.25;
        sw.add(leg);
      }
    }
    sw.add(m(new THREE.CylinderGeometry(0.05, 0.05, 3, 8).rotateZ(Math.PI / 2), rustyBlue, 0, 2.35, 0));
    const chain = mat('#77797b', { metalness: 0.8, roughness: 0.4 });
    for (const x of [-0.6, 0.6]) {
      const seat = new THREE.Group();
      for (const dx of [-0.2, 0.2]) seat.add(m(new THREE.CylinderGeometry(0.008, 0.008, 1.8, 4), chain, dx, -0.9, 0));
      if (x < 0) seat.add(m(new THREE.BoxGeometry(0.46, 0.04, 0.2), mat('#2a2a2a'), 0, -1.8, 0));
      seat.position.set(x, 2.35, 0);
      sw.add(seat);
      seat.userData.dynamic = true;
      swaying.push({ obj: seat, phase: x * 3, amp: x < 0 ? 0.06 : 0.1 });
    }
    add(shadowed(sw), pg.x + 1.5, 0, pg.z - 1.5);
    physics.addStaticBox({ x: pg.x + 1.5, y: 1.2, z: pg.z - 1.5 }, { x: 1.5, y: 1.2, z: 0.4 });
  }
  // Slide
  {
    const sl = new THREE.Group();
    const steel = mat('#9aa0a4', { metalness: 0.85, roughness: 0.3 });
    const ramp = m(new THREE.BoxGeometry(0.5, 0.04, 2.6), steel, 0, 0.85, 1.0);
    ramp.rotation.x = -0.6;
    sl.add(ramp);
    for (const x of [-0.27, 0.27]) {
      const edge = m(new THREE.BoxGeometry(0.03, 0.12, 2.6), steel, x, 0.9, 1.0);
      edge.rotation.x = -0.6;
      sl.add(edge);
      sl.add(m(new THREE.CylinderGeometry(0.035, 0.035, 1.6, 6), rustyRed, x, 0.8, -0.2));
      const ladder = m(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6), rustyRed, x, 0.85, -0.75);
      ladder.rotation.x = 0.35;
      sl.add(ladder);
    }
    for (let i = 0; i < 5; i++) sl.add(m(new THREE.CylinderGeometry(0.02, 0.02, 0.54, 5).rotateZ(Math.PI / 2), rustyRed, 0, 0.2 + i * 0.32, -0.9 + i * 0.11));
    sl.add(m(new THREE.BoxGeometry(0.6, 0.05, 0.5), rustyRed, 0, 1.6, -0.25));
    add(shadowed(sl), pg.x + 2.5, 0, pg.z + 2.2, -0.4);
    physics.addStaticBox({ x: pg.x + 2.5, y: 0.8, z: pg.z + 2.2 }, { x: 0.35, y: 0.8, z: 1.4 }, -0.4);
  }
  // Sandbox (more cat than sand)
  {
    const sb = new THREE.Group();
    const wood = mat('#6d5236');
    for (const [x, z, w, d] of [[0, -1, 2.2, 0.12], [0, 1, 2.2, 0.12], [-1.05, 0, 0.12, 2], [1.05, 0, 0.12, 2]] as const) sb.add(m(new THREE.BoxGeometry(w, 0.25, d), wood, x, 0.125, z));
    const sandTex = noiseTexture('#b8a47a', '#7d6a48', 3000, 128);
    sandTex.repeat.set(2, 2);
    const sand = m(new THREE.PlaneGeometry(2, 1.9), mat('#ffffff', { map: sandTex }), 0, 0.12, 0);
    sand.rotation.x = -Math.PI / 2;
    sb.add(sand);
    const bucket = m(new THREE.CylinderGeometry(0.08, 0.06, 0.14, 10), mat('#d23a2a', { roughness: 0.5 }), 0.4, 0.19, 0.3);
    bucket.rotation.z = 1.3;
    sb.add(bucket);
    add(shadowed(sb), pg.x - 0.5, 0, pg.z + 4);
  }

  // ---- Laundry line on poles between two T-posts ----
  {
    const lg = new THREE.Group();
    const post = mat('#4a5a4e', { metalness: 0.4 });
    for (const x of [-3, 3]) {
      lg.add(m(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 8), post, x, 0.95, 0));
      lg.add(m(new THREE.BoxGeometry(0.05, 0.05, 1.2), post, x, 1.88, 0));
    }
    const cord = mat('#dddddd');
    for (const z of [-0.45, 0, 0.45]) lg.add(m(new THREE.CylinderGeometry(0.006, 0.006, 6, 4).rotateZ(Math.PI / 2), cord, 0, 1.86, z));
    const cloth = ['#e8e4da', '#3a6ea8', '#c94a3a', '#f0c040', '#e8e4da', '#7a5a8a', '#2a2a2a', '#9ac0d8', '#e88aa0'];
    let k = 0;
    for (const z of [-0.45, 0, 0.45]) {
      for (let x = -2.5; x < 2.6; x += 0.75 + ((k * 37) % 5) * 0.08) {
        const kind = k % 4;
        const w = kind === 0 ? 0.55 : kind === 1 ? 0.3 : kind === 2 ? 0.42 : 0.18;
        const h = kind === 0 ? 0.7 : kind === 1 ? 0.6 : kind === 2 ? 0.45 : 0.3;
        const geo = new THREE.PlaneGeometry(w, h, 2, 3);
        geo.translate(0, -h / 2, 0);
        const piece = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: cloth[k % cloth.length], roughness: 0.95, side: THREE.DoubleSide }));
        piece.position.set(x, 1.86, z);
        lg.add(piece);
        piece.userData.dynamic = true;
        swaying.push({ obj: piece, phase: k * 0.7, amp: 0.12 });
        k++;
      }
    }
    add(shadowed(lg), -15, 0, 10.5, 0.2);
    physics.addStaticCylinder({ x: -15 - 3 * Math.cos(0.2), y: 0.95, z: 10.5 + 3 * Math.sin(0.2) }, 0.95, 0.06);
    physics.addStaticCylinder({ x: -15 + 3 * Math.cos(0.2), y: 0.95, z: 10.5 - 3 * Math.sin(0.2) }, 0.95, 0.06);
  }

  // ---- Grass tufts (instanced) and dandelions ----
  {
    // A clump: 7 thin leaning blades, double-sided.
    const pos: number[] = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + i;
      const lean = 0.03 + (i % 3) * 0.025, h = 0.07 + ((i * 5) % 7) * 0.014, w = 0.009;
      const cx = Math.cos(a), cz = Math.sin(a);
      const px = -cz * w, pz = cx * w;
      pos.push(cx * 0.02 - px, 0, cz * 0.02 - pz, cx * 0.02 + px, 0, cz * 0.02 + pz, cx * lean, h, cz * lean);
    }
    const blade = new THREE.BufferGeometry();
    blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    blade.computeVertexNormals();
    const tufts = new THREE.InstancedMesh(blade, mat('#ffffff', { roughness: 1, side: THREE.DoubleSide }), 9000);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let n = 0;
    const avoid = (x: number, z: number) =>
      (Math.abs(z + 19) < 2.5) || (Math.abs(x + 8) < 2 && z > -19 && z < 15) || (Math.abs(z - 15) < 2 && x > -9 && x < 17) ||
      (Math.abs(x + 28) < 2.5) || (Math.abs(x - 14) < 2 && z > -17 && z < 5) || (x > -13 && x < 5 && z > 15 && z < 29) ||
      (x > 7 && x < 21 && z > 17 && z < 29);
    while (n < 9000) {
      const x = -32 + Math.random() * 62, z = -22 + Math.random() * 50;
      if (avoid(x, z)) continue;
      dummy.position.set(x, 0, z);
      dummy.rotation.set((Math.random() - 0.5) * 0.4, Math.random() * Math.PI, (Math.random() - 0.5) * 0.4);
      dummy.scale.set(0.8 + Math.random() * 1.4, 0.6 + Math.random() * 1.2, 0.8 + Math.random() * 1.4);
      dummy.updateMatrix();
      tufts.setMatrixAt(n, dummy.matrix);
      tufts.setColorAt(n, col.setHSL(0.17 + Math.random() * 0.08, 0.3 + Math.random() * 0.15, 0.2 + Math.random() * 0.12));
      n++;
    }
    tufts.receiveShadow = true;
    scene.add(tufts);
  }

  // ---- Curbs along the paths ----
  {
    const curbMat = mat('#a9a398');
    const curb = (x: number, z: number, w: number, d: number) => {
      const horiz = w > d;
      const len = horiz ? w : d;
      for (const s of [-1, 1]) {
        const c = m(horiz ? new THREE.BoxGeometry(len, 0.12, 0.14) : new THREE.BoxGeometry(0.14, 0.12, len), curbMat,
          horiz ? x : x + s * (w / 2 + 0.07), 0.06, horiz ? z + s * (d / 2 + 0.07) : z);
        c.receiveShadow = true;
        scene.add(c);
      }
    };
    curb(0, -19, 60, 4); curb(-8, -2, 3, 34); curb(4, 15, 26, 3); curb(-28, 4, 4, 40); curb(14, -6, 3, 22);
  }

  // ---- Electrical cabinet with stickers, a bollard row, a broken shopping trolley ----
  {
    const cab = new THREE.Group();
    cab.add(m(new THREE.BoxGeometry(0.9, 1.3, 0.4), mat('#8f9a8c', { metalness: 0.3, roughness: 0.6 }), 0, 0.65, 0));
    cab.add(m(new THREE.BoxGeometry(0.03, 1.1, 0.02), mat('#555'), 0, 0.65, -0.21));
    const warn = mat('#f0c040');
    const tri = new THREE.Mesh(new THREE.CircleGeometry(0.08, 3), warn);
    tri.position.set(0.22, 0.95, -0.205); tri.rotation.set(0, Math.PI, Math.PI / 2);
    cab.add(tri);
    for (let i = 0; i < 4; i++) {
      const st = new THREE.Mesh(new THREE.PlaneGeometry(0.1 + Math.random() * 0.08, 0.06 + Math.random() * 0.05), mat(['#e8e4da', '#c94a3a', '#3a6ea8', '#2a2a2a'][i]));
      st.position.set(-0.3 + Math.random() * 0.3, 0.4 + Math.random() * 0.7, -0.205); st.rotation.y = Math.PI; st.rotation.z = (Math.random() - 0.5) * 0.6;
      cab.add(st);
    }
    add(shadowed(cab), 6.2, 0, 12.6, 0.1);
    physics.addStaticBox({ x: 6.2, y: 0.65, z: 12.6 }, { x: 0.45, y: 0.65, z: 0.2 }, 0.1);
    const bol = mat('#3a3d40', { metalness: 0.4 });
    for (let i = 0; i < 5; i++) {
      if (i === 3) { add(shadowed(m(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 8), bol)), 9.4 + i * 1.5, 0.08, 16.4, 0).rotation.z = Math.PI / 2; continue; }
      add(shadowed(m(new THREE.CylinderGeometry(0.07, 0.08, 0.9, 8), bol)), 9.4 + i * 1.5, 0.45, 16.4);
      physics.addStaticCylinder({ x: 9.4 + i * 1.5, y: 0.45, z: 16.4 }, 0.45, 0.08);
    }
    // Trolley on its side
    const tr = new THREE.Group();
    const wire = mat('#a8acb0', { metalness: 0.8, roughness: 0.35 });
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.85, 4, 4, 6), new THREE.MeshStandardMaterial({ color: '#a8acb0', metalness: 0.8, roughness: 0.35, wireframe: true }));
    basket.position.y = 0.55;
    tr.add(basket);
    tr.add(m(new THREE.CylinderGeometry(0.015, 0.015, 0.55, 5).rotateZ(Math.PI / 2), mat('#c43030'), 0, 0.85, 0.5));
    for (const [x, z] of [[-0.22, -0.35], [0.22, -0.35], [-0.22, 0.35], [0.22, 0.35]]) tr.add(m(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10).rotateZ(Math.PI / 2), mat('#222'), x, 0.08, z));
    tr.add(m(new THREE.BoxGeometry(0.5, 0.03, 0.8), wire, 0, 0.18, 0));
    add(shadowed(tr), -6.5, 0.28, 21, 0.8).rotation.z = Math.PI / 2 - 0.1;
  }

  // ---- Better trees: clustered, lumpy crowns in several greens ----
  {
    const trunkMat = mat('#4e4034', { roughness: 1 });
    const greens = ['#4d6a36', '#5a7840', '#3f5a2e', '#66813f'].map((c) => mat(c, { roughness: 0.95, flatShading: true }));
    const lump = (r: number) => {
      const g = new THREE.IcosahedronGeometry(r, 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = 1 + (Math.sin(p.getX(i) * 5.1 + p.getZ(i) * 3.7) * 0.5 + Math.cos(p.getY(i) * 6.3)) * 0.08;
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
      }
      g.computeVertexNormals();
      return g;
    };
    const tree = (x: number, z: number, s: number) => {
      const t = new THREE.Group();
      const trunk = m(new THREE.CylinderGeometry(0.13 * s, 0.24 * s, 3.2 * s, 8), trunkMat, 0, 1.6 * s, 0);
      trunk.rotation.z = (Math.random() - 0.5) * 0.08;
      t.add(trunk);
      for (const [bx, by, bz, br] of [[0.6, 2.6, 0.2, 0.06], [-0.5, 2.8, -0.3, -0.5], [0.1, 2.9, 0.5, 0.8]] as const) {
        const b = m(new THREE.CylinderGeometry(0.04 * s, 0.07 * s, 1.2 * s, 5), trunkMat, bx * 0.5 * s, by * s, bz * 0.5 * s);
        b.rotation.set(bz * 0.8, br, -bx * 0.9);
        t.add(b);
      }
      const n = 5 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = i === 0 ? 0 : 0.9 * s;
        const c = m(lump((1.0 + Math.random() * 0.5) * s), greens[(((i + Math.floor(x)) % greens.length) + greens.length) % greens.length],
          Math.cos(a) * r, (i === 0 ? 4.6 : 3.7 + Math.random() * 0.9) * s, Math.sin(a) * r);
        t.add(c);
      }
      add(shadowed(t), x, 0, z);
      physics.addStaticCylinder({ x, y: 1.5, z }, 1.5, 0.24 * s);
    };
    for (const [x, z, s] of [[-22, -6, 1], [18, -14, 1.1], [-30, 24, 1.2], [24, 6, 0.95], [-4, 8, 1], [27, -12, 0.8], [-18, 26, 1.05], [2, -13, 0.7]] as const) tree(x, z, s);
  }

  return {
    update(t: number, wind: number) {
      for (const s of swaying) {
        s.obj.rotation.x = Math.sin(t * 1.3 + s.phase) * s.amp * (0.6 + wind) + Math.sin(t * 3.1 + s.phase * 2) * s.amp * 0.25;
      }
    },
  };
}

// ---------------------------------------------------------------- Balcony life

/** Satellite dish, laundry or flower boxes on a balcony at (x,y,z); `out` points away from the wall. */
const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** Shared materials for things repeated hundreds of times (keeps the baked draw calls low). */
function cmat(color: string, extra: THREE.MeshStandardMaterialParameters = {}) {
  const key = color + JSON.stringify(extra);
  let m = matCache.get(key);
  if (!m) { m = mat(color, extra); matCache.set(key, m); }
  return m;
}

export function balconyLife(scene: THREE.Scene, x: number, y: number, z: number, out: THREE.Vector3, along: THREE.Vector3, r: number) {
  const g = new THREE.Group();
  if (r < 0.35) {
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 8, 0, Math.PI * 2, 0, 0.7), cmat('#e8e6e0', { side: THREE.DoubleSide, roughness: 0.6 }));
    dish.rotation.x = Math.PI / 2;
    dish.position.y = 0.9;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 5), cmat('#777'));
    arm.position.set(0, 0.9, -0.25); arm.rotation.x = Math.PI / 2;
    const lnb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.1), cmat('#333'));
    lnb.position.set(0, 0.9, -0.5);
    g.add(dish, arm, lnb);
    g.rotation.x = -0.25;
  } else if (r < 0.65) {
    // Laundry on a balcony line
    const cols = ['#e8e4da', '#c94a3a', '#3a6ea8', '#f0c040', '#e88aa0'];
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.3 + (i % 2) * 0.15, 0.45), cmat(cols[(i + Math.floor(r * 10)) % 5], { side: THREE.DoubleSide, roughness: 0.95 }));
      p.position.set(-0.7 + i * 0.45, 0.85, 0.15);
      g.add(p);
    }
  } else {
    // Flower boxes, red geraniums
    const boxM = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, 0.22), cmat('#7a4a2a'));
    boxM.position.set(0, 0.58, 0.55);
    g.add(boxM);
    const flower = cmat('#c42a2a', { roughness: 0.7 });
    const leaf = cmat('#3f6a2e');
    for (let i = 0; i < 6; i++) {
      g.add(m(new THREE.SphereGeometry(0.09, 6, 5), leaf, -0.5 + i * 0.2, 0.72, 0.55));
      g.add(m(new THREE.SphereGeometry(0.05, 6, 4), flower, -0.5 + i * 0.2 + 0.03, 0.8, 0.5));
    }
  }
  g.position.set(x, y, z);
  // Face outward: local +z = out
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, new THREE.Vector3(0, 1, 0), out));
  scene.add(g);
}

// ---------------------------------------------------------------- ABC stock

/** Fill the shop shelves and the cigarette wall with real item models (shared geometry). */
export function stockShop(scene: THREE.Scene) {
  const proto: Record<string, THREE.Group> = {};
  const bottom: Record<string, number> = {};
  const get = (id: string) => {
    if (!proto[id]) { proto[id] = itemModel(id); bottom[id] = new THREE.Box3().setFromObject(proto[id]).min.y; }
    return proto[id];
  };
  const place = (id: string, x: number, y: number, z: number, rotY = 0, s = 1) => {
    const o = get(id).clone();
    o.position.set(x, y - bottom[id] * s, z);
    o.rotation.y = rotY;
    o.scale.setScalar(s);
    o.traverse((c) => { c.castShadow = false; });
    scene.add(o);
  };
  // Shelf boards on the three shelving units (x = 19.3, facing -x)
  const board = mat('#cfcac0');
  for (let i = 0; i < 3; i++) {
    const cz = 20 + i * 2.6 - 0.4;
    for (let r = 0; r < 4; r++) {
      const y = 0.32 + r * 0.5;
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 2.9), board);
      b.position.set(19.0, y, cz);
      scene.add(b);
      const id = (['beer', 'energy', 'soup', 'beer'] as const)[(r + i) % 4];
      const step = id === 'soup' ? 0.16 : 0.1;
      for (let z = cz - 1.35; z < cz + 1.35; z += step) {
        // Front-facing row with gaps (it's late in the month)
        if (Math.sin(z * 13.1 + r * 7 + i) > 0.75) continue;
        place(id, 18.9, y + 0.015, z, -Math.PI / 2);
        if (id !== 'soup') place(id, 19.05, y + 0.015, z, -Math.PI / 2);
      }
    }
  }
  // Floor: worn checker tiles. Ceiling with fluorescent tubes. Green tiles on the lower walls.
  const tc = document.createElement('canvas');
  tc.width = tc.height = 128;
  const tg = tc.getContext('2d')!;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    tg.fillStyle = (i + j) % 2 ? '#b9b2a2' : '#6e6a5e';
    tg.fillRect(i * 32, j * 32, 32, 32);
  }
  for (let k = 0; k < 900; k++) { tg.fillStyle = `rgba(30,25,20,${Math.random() * 0.12})`; tg.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
  const tt = new THREE.CanvasTexture(tc);
  tt.colorSpace = THREE.SRGBColorSpace;
  tt.wrapS = tt.wrapT = THREE.RepeatWrapping;
  tt.repeat.set(6, 5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(11.7, 9.7), new THREE.MeshStandardMaterial({ map: tt, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(14, 0.04, 23);
  floor.receiveShadow = true;
  scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(11.7, 9.7), mat('#d8d4c8', { emissive: new THREE.Color('#3a3a36'), emissiveIntensity: 1 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(14, 3.55, 23);
  scene.add(ceil);
  const tube = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: new THREE.Color('#e8f4ff'), emissiveIntensity: 1.4 });
  for (const [x, z] of [[11, 21], [17, 21], [11, 25], [17, 25]]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.12), tube);
    t.position.set(x, 3.5, z);
    scene.add(t);
  }
  const tile = mat('#8fb39a', { roughness: 0.35 });
  for (const [x, z, w, d] of [[14, 27.84, 11.6, 0.04], [8.16, 23, 0.04, 9.6], [19.84, 23, 0.04, 9.6]] as const) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(w, 1.3, d), tile);
    band.position.set(x, 0.65, z);
    scene.add(band);
  }
  // Hand-written price cards on the shelf edges
  const card = mat('#f4f0dc');
  for (let i = 0; i < 3; i++) for (let r = 0; r < 4; r++) {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.06), card);
    c.position.set(18.74, 0.3 + r * 0.5, 20 + i * 2.6 - 0.9 + r * 0.3);
    c.rotation.y = -Math.PI / 2;
    scene.add(c);
  }

  // Beer cases stacked by the fridge
  place('case_beer', 10.4, 0, 26.9, 0.1);
  place('case_beer', 10.42, 0.31, 26.88, -0.05);
  place('case_energy', 11.1, 0, 27.0, 0.3);
  // Cigarette wall: packs in rows behind the counter
  for (let r = 0; r < 4; r++) {
    for (let k = 0; k < 16; k++) place('cigarettes', 11.05 + k * 0.19, 1.3 + r * 0.24, 27.5, Math.PI, 1);
  }
  // On the counter: a jar of lighters, the notebook
  for (let k = 0; k < 5; k++) place('lighter', 13.9 + (k % 3) * 0.04, 1.06, 24.5 + Math.floor(k / 3) * 0.04, k);
  const nb = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.02, 0.3), mat('#2a3a6a'));
  nb.position.set(11.4, 1.06, 24.55); nb.rotation.y = 0.2;
  scene.add(nb);
}
