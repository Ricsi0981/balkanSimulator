import * as THREE from 'three';
import { Physics } from './Physics';
import { facadeTextures, noiseTexture, signTexture, type FacadeStyle } from './textures';

/**
 * Gray-box courtyard slice (design §13, photos C1).
 * Huge blocks, tiny people, someone always watching from above.
 * Everything here is placeholder geometry that step 3/4 swaps for Blender glTF.
 */

export interface Spot {
  pos: THREE.Vector3;
  /** Direction the NPC faces when idle there (radians, Y axis). */
  face: number;
  /** Sitting (bench). */
  sit?: boolean;
}

export interface CourtyardBuild {
  spots: Record<string, Spot>;
  lampLights: THREE.PointLight[];
  lampGlass: THREE.MeshStandardMaterial[];
  windowMats: THREE.MeshStandardMaterial[];
  neon: THREE.MeshStandardMaterial;
  abcLight: THREE.PointLight;
  watcherSpots: THREE.Vector3[];
  propSpawns: { item: string; pos: THREE.Vector3 }[];
  /** Box test for "inside the ABC" (Marika's rules). */
  abcBounds: THREE.Box3;
}

interface BlockDef {
  name: string;
  x: [number, number];
  z: [number, number];
  floors: number;
  style: Omit<FacadeStyle, 'floors' | 'cols'>;
  /** Which face gets balconies + watchers: 'n' | 's' | 'e' | 'w' */
  front: 'n' | 's' | 'e' | 'w';
}

const FLOOR_H = 2.9;

const BLOCKS: BlockDef[] = [
  // Your block. Cream with oxblood stripes, long frosted balconies (photo 3).
  { name: 'A', x: [-30, 22], z: [-34, -23], floors: 5, front: 's', style: { wall: '#d8cfb4', stripe: '#7a2a22', stripeEvery: 4, balcony: '#c9d4cf' } },
  // Corner tower: gray plaster, green balconies (photo 1).
  { name: 'B', x: [-46, -33], z: [-24, 4], floors: 9, front: 'e', style: { wall: '#9a9b97', balcony: '#4f7a4a' } },
  // Dusty pink with yellow curtains (photo 3, behind).
  { name: 'C', x: [30, 42], z: [-22, 14], floors: 5, front: 'w', style: { wall: '#c99a92', balcony: '#b8b0a0' } },
  // Deep red with white balconies (photo 4).
  { name: 'D', x: [-38, -12], z: [30, 41], floors: 7, front: 'n', style: { wall: '#7d3328', stripe: '#9a948a', stripeEvery: 5, balcony: '#e8e4da' } },
  // Gray-green far tower.
  { name: 'E', x: [24, 46], z: [32, 42], floors: 10, front: 'n', style: { wall: '#8b9a88', balcony: '#d8d4c8' } },
];

export function buildCourtyard(scene: THREE.Scene, physics: Physics): CourtyardBuild {
  const spots: Record<string, Spot> = {};
  const windowMats: THREE.MeshStandardMaterial[] = [];
  const watcherSpots: THREE.Vector3[] = [];
  const lampLights: THREE.PointLight[] = [];
  const lampGlass: THREE.MeshStandardMaterial[] = [];
  const propSpawns: { item: string; pos: THREE.Vector3 }[] = [];

  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, collide = true, rotY = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    if (collide) physics.addStaticBox({ x, y, z }, { x: w / 2, y: h / 2, z: d / 2 }, rotY);
    return m;
  };
  const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra });

  // ---------- Ground ----------
  const groundTex = noiseTexture('#7d8466', '#3d4430', 9000);
  groundTex.repeat.set(30, 30);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), mat('#ffffff', { map: groundTex }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  physics.addStaticBox({ x: 0, y: -0.5, z: 0 }, { x: 100, y: 0.5, z: 100 });

  const pathTex = noiseTexture('#b9b3a3', '#6d675c', 5000);
  pathTex.repeat.set(2, 20);
  const pathMat = mat('#ffffff', { map: pathTex });
  const path = (x: number, z: number, w: number, d: number) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), pathMat);
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, 0.02, z);
    p.receiveShadow = true;
    scene.add(p);
  };
  path(0, -19, 60, 4); // along your block
  path(-8, -2, 3, 34); // from your door south
  path(4, 15, 26, 3); // toward the ABC
  path(-28, 4, 4, 40); // past the tower
  path(14, -6, 3, 22); // to the lamp

  const dirtTex = noiseTexture('#8a7458', '#4a3a28', 7000);
  dirtTex.repeat.set(4, 4);
  const dirt = new THREE.Mesh(new THREE.PlaneGeometry(18, 13), mat('#ffffff', { map: dirtTex }));
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.set(-4, 0.03, 22);
  dirt.receiveShadow = true;
  scene.add(dirt);
  // Rubble on the dirt lot
  const rubbleMat = mat('#8f877a');
  for (let i = 0; i < 14; i++) {
    const s = 0.2 + Math.random() * 0.5;
    box(s, s * 0.6, s, rubbleMat, -10 + Math.random() * 14, s * 0.3, 17 + Math.random() * 9, false, Math.random() * 3);
  }

  // ---------- Panel blocks ----------
  const roofMat = mat('#5d5d5a');
  BLOCKS.forEach((b, i) => {
    const w = b.x[1] - b.x[0];
    const d = b.z[1] - b.z[0];
    const h = b.floors * FLOOR_H;
    const cx = (b.x[0] + b.x[1]) / 2;
    const cz = (b.z[0] + b.z[1]) / 2;
    const longCols = Math.max(3, Math.round(w / 3.2));
    const shortCols = Math.max(3, Math.round(d / 3.2));
    const longF = facadeTextures({ ...b.style, floors: b.floors, cols: longCols }, i * 2 + 1);
    const shortF = facadeTextures({ ...b.style, floors: b.floors, cols: shortCols }, i * 2 + 2);
    const longMat = mat('#ffffff', { map: longF.map, emissiveMap: longF.emissive, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0 });
    const shortMat = mat('#ffffff', { map: shortF.map, emissiveMap: shortF.emissive, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0 });
    windowMats.push(longMat, shortMat);
    // BoxGeometry face order: +x, -x, +y, -y, +z, -z
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [shortMat, shortMat, roofMat, roofMat, longMat, longMat]);
    m.position.set(cx, h / 2, cz);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    physics.addStaticBox({ x: cx, y: h / 2, z: cz }, { x: w / 2, y: h / 2, z: d / 2 });

    // Real balconies on the courtyard-facing side, plus the people who watch from them.
    const balMat = mat(b.style.balcony ?? '#999');
    const alongX = b.front === 'n' || b.front === 's';
    const len = alongX ? w : d;
    const cols = alongX ? longCols : shortCols;
    const sign = b.front === 's' || b.front === 'e' ? 1 : -1;
    for (let f = 1; f < b.floors; f++) {
      for (let c = 0; c < cols; c++) {
        if ((c + f) % 2 !== 0) continue;
        const t = (c + 0.5) / cols;
        const along = (alongX ? b.x[0] : b.z[0]) + t * len;
        const y = f * FLOOR_H + 0.5;
        const out = alongX ? (sign > 0 ? b.z[1] : b.z[0]) + sign * 0.6 : (sign > 0 ? b.x[1] : b.x[0]) + sign * 0.6;
        const bw = (len / cols) * 0.84;
        if (alongX) box(bw, 1.0, 1.2, balMat, along, y, out, false);
        else box(1.2, 1.0, bw, balMat, out, y, along, false);
        if (Math.random() < 0.06 && watcherSpots.length < 8) {
          watcherSpots.push(alongX ? new THREE.Vector3(along, y + 0.9, out) : new THREE.Vector3(out, y + 0.9, along));
        }
      }
    }
    // Stairwell doors on the front face
    const doorMat = mat('#3b2f25');
    const doors = Math.max(1, Math.round(len / 18));
    for (let k = 0; k < doors; k++) {
      const t = (k + 0.5) / doors;
      const along = (alongX ? b.x[0] : b.z[0]) + t * len;
      const face = alongX ? (sign > 0 ? b.z[1] : b.z[0]) : sign > 0 ? b.x[1] : b.x[0];
      if (alongX) box(1.6, 2.4, 0.2, doorMat, along, 1.2, face + sign * 0.05, false);
      else box(0.2, 2.4, 1.6, doorMat, face + sign * 0.05, 1.2, along, false);
      // Concrete canopy
      if (alongX) box(2.6, 0.15, 1.4, roofMat, along, 2.7, face + sign * 0.7, false);
      else box(1.4, 0.15, 2.6, roofMat, face + sign * 0.7, 2.7, along, false);
      const spotPos = alongX ? new THREE.Vector3(along, 0, face + sign * 1.6) : new THREE.Vector3(face + sign * 1.6, 0, along);
      const faceAngle = Math.atan2(alongX ? 0 : sign, alongX ? sign : 0);
      spots[`door_${b.name}${k}`] = { pos: spotPos, face: faceAngle };
    }
  });

  // Your stairwell door: block A's door nearest the bench.
  spots.flat_door = spots.door_A1 ?? spots.door_A0;
  spots.home_bozsi = spots.door_D0;
  spots.home_zoli = spots.door_C0;
  // Marika lives somewhere. Nobody has seen where. She arrives through the shop door.

  // ---------- The ABC ----------
  const abcWall = mat('#e3ddcc');
  const abcX: [number, number] = [8, 20];
  const abcZ: [number, number] = [18, 28];
  const abcH = 3.6;
  const t = 0.25;
  const doorL = 12.6, doorR = 14.6;
  // North wall with door gap (faces the courtyard)
  box(doorL - abcX[0], abcH, t, abcWall, (abcX[0] + doorL) / 2, abcH / 2, abcZ[0]);
  box(abcX[1] - doorR, abcH, t, abcWall, (doorR + abcX[1]) / 2, abcH / 2, abcZ[0]);
  box(doorR - doorL, abcH - 2.5, t, abcWall, (doorL + doorR) / 2, 2.5 + (abcH - 2.5) / 2, abcZ[0]);
  box(abcX[1] - abcX[0], abcH, t, abcWall, (abcX[0] + abcX[1]) / 2, abcH / 2, abcZ[1]);
  box(t, abcH, abcZ[1] - abcZ[0], abcWall, abcX[0], abcH / 2, (abcZ[0] + abcZ[1]) / 2);
  box(t, abcH, abcZ[1] - abcZ[0], abcWall, abcX[1], abcH / 2, (abcZ[0] + abcZ[1]) / 2);
  box(abcX[1] - abcX[0] + 0.6, 0.3, abcZ[1] - abcZ[0] + 0.6, roofMat, (abcX[0] + abcX[1]) / 2, abcH + 0.15, (abcZ[0] + abcZ[1]) / 2);
  // Shop windows (dark glass strips on the north wall)
  const glass = mat('#20303a', { roughness: 0.2, metalness: 0.3 });
  box(3.4, 1.4, 0.05, glass, 10.3, 1.7, abcZ[0] - 0.14, false);
  box(4.2, 1.4, 0.05, glass, 17.2, 1.7, abcZ[0] - 0.14, false);
  // Awning (people shelter here when it rains, later)
  box(12.6, 0.12, 2.4, mat('#b83a30'), 14, 3.0, abcZ[0] - 1.2, false);
  // Neon sign
  const neon = new THREE.MeshStandardMaterial({ map: signTexture('ABC'), emissive: new THREE.Color('#ffffff'), emissiveMap: signTexture('ABC'), emissiveIntensity: 1 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), neon);
  sign.position.set(13.6, 3.5, abcZ[0] - 0.2);
  sign.rotation.y = Math.PI;
  scene.add(sign);
  // Interior: counter, shelves, fridge
  const counterMat = mat('#6b5a48');
  box(5, 1.05, 0.8, counterMat, 12.5, 0.525, 24.6);
  box(0.8, 1.05, 2, counterMat, 15.4, 0.525, 25.2);
  const shelfMat = mat('#a8a49a');
  for (let i = 0; i < 3; i++) {
    box(0.6, 2.2, 3, shelfMat, 19.3, 1.1, 20 + i * 2.6 - 0.4);
    for (let r = 0; r < 4; r++) {
      for (let k = 0; k < 5; k++) {
        const colors = ['#c4302b', '#f2c14e', '#2b6cb0', '#3a7d44', '#e8e8e8'];
        box(0.25, 0.3, 0.18, mat(colors[(i + r + k) % 5]), 19.0, 0.4 + r * 0.5, 19 + i * 2.6 - 0.4 + k * 0.5, false);
      }
    }
  }
  box(1.4, 2.1, 0.8, mat('#d8dcdf', { emissive: new THREE.Color('#9ad0ff'), emissiveIntensity: 0.25 }), 9.2, 1.05, 27.2);
  // Cigarette wall behind the counter
  box(3.4, 1.2, 0.3, mat('#2d2a27'), 12.5, 1.8, 27.7, false);
  for (let k = 0; k < 12; k++) box(0.2, 0.3, 0.1, mat(k % 3 ? '#d9d2c3' : '#c4302b'), 11.1 + k * 0.25, 1.8, 27.5, false);
  const abcLight = new THREE.PointLight('#fff2d6', 8, 14, 1.6);
  abcLight.position.set(14, 3.2, 23);
  scene.add(abcLight);
  spots.abc_counter = { pos: new THREE.Vector3(12.5, 0, 26.0), face: Math.PI };
  spots.abc_door = { pos: new THREE.Vector3(13.6, 0, 16.6), face: 0 };
  spots.home_marika = { pos: new THREE.Vector3(13.6, 0, 19.5), face: Math.PI };
  const abcBounds = new THREE.Box3(new THREE.Vector3(abcX[0], -1, abcZ[0]), new THREE.Vector3(abcX[1], 5, abcZ[1]));

  // ---------- Bench row (Bözsi néni's throne) ----------
  const woodMat = mat('#7a5232');
  const benchMetal = mat('#2d3a2e');
  const bench = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2, 0.08, 0.45), woodMat); seat.position.y = 0.45;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2, 0.4, 0.06), woodMat); back.position.set(0, 0.75, 0.22); back.rotation.x = 0.15;
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.45), benchMetal); l1.position.set(-0.9, 0.22, 0);
    const l2 = l1.clone(); l2.position.x = 0.9;
    [seat, back, l1, l2].forEach((p) => { p.castShadow = true; g.add(p); });
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
    physics.addStaticBox({ x, y: 0.4, z }, { x: 1, y: 0.4, z: 0.3 }, rotY);
  };
  bench(-1.2, -9, 0);
  bench(1.6, -9, 0);
  spots.bench = { pos: new THREE.Vector3(-1.2, 0, -9.05), face: 0, sit: true };
  spots.bench2 = { pos: new THREE.Vector3(1.6, 0, -9.05), face: 0, sit: true };
  // A trash bin
  box(0.5, 0.8, 0.5, mat('#3a4a3a'), 3.2, 0.4, -9);

  // ---------- UFO lamps ----------
  const poleMat = mat('#4a4d4f', { metalness: 0.5, roughness: 0.6 });
  const discMat = mat('#2e3133', { metalness: 0.4 });
  const ufoLamp = (x: number, z: number, withLight: boolean) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 5.2, 8), poleMat);
    pole.position.set(x, 2.6, z); pole.castShadow = true; scene.add(pole);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.12, 24), discMat);
    disc.position.set(x, 5.4, z); disc.castShadow = true; scene.add(disc);
    const gm = new THREE.MeshStandardMaterial({ color: '#f6f0dc', emissive: new THREE.Color('#ffd590'), emissiveIntensity: 0, roughness: 0.3, transparent: true, opacity: 0.85 });
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.25, 0.5, 20), gm);
    shade.position.set(x, 5.08, z); scene.add(shade);
    lampGlass.push(gm);
    physics.addStaticCylinder({ x, y: 2.6, z }, 2.6, 0.14);
    if (withLight) {
      const l = new THREE.PointLight('#ffc070', 0, 22, 1.4);
      l.position.set(x, 4.7, z);
      scene.add(l);
      lampLights.push(l);
    }
  };
  ufoLamp(8, -2, true);
  ufoLamp(-16, -14, true);
  ufoLamp(6, 14, true);
  ufoLamp(-24, 18, false);
  spots.lamp = { pos: new THREE.Vector3(8, 0, -0.6), face: Math.PI };
  spots.lamp_far = { pos: new THREE.Vector3(-16, 0, -12.5), face: 0 };
  spots.dirt_lot = { pos: new THREE.Vector3(-4, 0, 22), face: Math.PI };

  // ---------- Carpet-beating rack ----------
  const rackMat = mat('#3d5246', { metalness: 0.3 });
  box(0.1, 1.8, 0.1, rackMat, -14, 0.9, 4);
  box(0.1, 1.8, 0.1, rackMat, -10, 0.9, 4);
  box(4.1, 0.08, 0.08, rackMat, -12, 1.8, 4, false);
  const carpet = box(2.6, 1.2, 0.04, mat('#8c2f2f'), -12, 1.2, 4.05, false);
  carpet.rotation.x = 0.05;
  spots.carpet_rack = { pos: new THREE.Vector3(-12, 0, 5.4), face: Math.PI };

  // ---------- Feri's car (a boxy 80s hatchback, hood up for six years) ----------
  const carMat = mat('#5a7a96', { metalness: 0.3, roughness: 0.6 });
  const car = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.75, 3.9), carMat); body.position.y = 0.65;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.6, 2.0), mat('#2a3a44', { roughness: 0.3 })); cabin.position.set(0, 1.3, 0.35);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 1.1), carMat); hood.position.set(0, 1.45, -1.55); hood.rotation.x = -1.0;
  car.add(body, cabin, hood);
  const wheelMat = mat('#1a1a1a');
  for (const [wx, wz] of [[-0.85, -1.3], [0.85, -1.3], [-0.85, 1.3]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 14), wheelMat);
    w.rotation.z = Math.PI / 2; w.position.set(wx, 0.32, wz); car.add(w);
  }
  // Fourth corner on bricks
  const brick = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.4), mat('#9c4a32')); brick.position.set(0.85, 0.15, 1.3); car.add(brick);
  car.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  car.position.set(-20, 0, 12);
  car.rotation.y = 0.3;
  car.rotation.z = 0.03;
  scene.add(car);
  physics.addStaticBox({ x: -20, y: 0.8, z: 12 }, { x: 0.9, y: 0.8, z: 2 }, 0.3);
  spots.car = { pos: new THREE.Vector3(-20.6, 0, 9.4), face: 0.3 };

  // ---------- Garages ----------
  const garageMat = mat('#8a8478');
  const garageDoor = mat('#5b6b5a', { metalness: 0.4 });
  for (let i = 0; i < 6; i++) {
    box(3.2, 2.6, 6, garageMat, 24 + i * 3.3, 1.3, 24);
    box(2.6, 2.1, 0.05, garageDoor, 24 + i * 3.3, 1.05, 20.97, false);
  }

  // ---------- Low railings around grass ----------
  const railMat = mat('#1e1e1e', { metalness: 0.5 });
  const rail = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const r = box(len, 0.05, 0.05, railMat, (x1 + x2) / 2, 0.6, (z1 + z2) / 2, false, -Math.atan2(z2 - z1, x2 - x1));
    r.castShadow = false;
    for (let k = 0; k <= len; k += 2) {
      const f = k / len;
      box(0.05, 0.6, 0.05, railMat, x1 + (x2 - x1) * f, 0.3, z1 + (z2 - z1) * f, false);
    }
  };
  rail(-24, -16, -10, -16);
  rail(-24, -16, -24, 0);

  // ---------- A few trees (lollipop placeholders) ----------
  const trunk = mat('#5b4a3a');
  const leaves = mat('#56703f');
  for (const [x, z] of [[-22, -6], [18, -14], [-30, 24], [24, 6], [-4, 8]]) {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 3, 8), trunk);
    tr.position.set(x, 1.5, z); tr.castShadow = true; scene.add(tr);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.0, 1), leaves);
    crown.position.set(x, 4.2, z); crown.castShadow = true; scene.add(crown);
    physics.addStaticCylinder({ x, y: 1.5, z }, 1.5, 0.22);
  }

  // Watchers need at least a few even with bad luck.
  if (watcherSpots.length < 4) {
    watcherSpots.push(new THREE.Vector3(-4, 3 * FLOOR_H + 1.4, -22.4), new THREE.Vector3(10, 2 * FLOOR_H + 1.4, -22.4));
  }

  // Props you can pick up (Rapier dynamic bodies, spawned by world/Props.ts)
  propSpawns.push(
    { item: 'empty_bottle', pos: new THREE.Vector3(-0.4, 0.1, -8.2) },
    { item: 'empty_bottle', pos: new THREE.Vector3(3.6, 0.1, -8.6) },
    { item: 'brick', pos: new THREE.Vector3(-19, 0.2, 14.6) },
    { item: 'plastic_chair', pos: new THREE.Vector3(-6, 0.5, 18) },
    { item: 'plank', pos: new THREE.Vector3(-1, 0.2, 24) },
    { item: 'carpet_beater', pos: new THREE.Vector3(-11, 0.2, 5) },
    { item: 'car_part', pos: new THREE.Vector3(-18.6, 0.2, 9.8) },
    { item: 'trash_lid', pos: new THREE.Vector3(3.2, 0.9, -9) },
    { item: 'watermelon', pos: new THREE.Vector3(16.5, 1.2, 24.6) },
  );

  return { spots, lampLights, lampGlass, windowMats, neon, abcLight, watcherSpots, propSpawns, abcBounds };
}
