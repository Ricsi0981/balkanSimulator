import * as THREE from 'three';

/**
 * Procedural people: a jointed body with clothes, a face that blinks, looks and talks, and
 * procedural animation (walk, idle, sit, talk gestures, standoff, windup, hit, lying down).
 * Stand-in until the Blender look test (design §16) replaces the meshes; the joint names and
 * the animate() inputs stay, so a skinned glTF can drive the same states.
 */

export interface Outfit {
  skin: string;
  hair: string;
  top: string;
  topAccent?: string;
  legs: string;
  shoes: string;
  /** Long skirt instead of trousers. */
  skirt?: boolean;
  hairStyle: 'short' | 'bun' | 'scarf' | 'bald' | 'curly';
  scarf?: string;
  /** Extra build: >1 heavier. */
  build: number;
  /** 0 straight .. 1 hunched */
  hunch: number;
  beard?: boolean;
  glasses?: boolean;
  hat?: 'party' | null;
  apron?: string;
  cape?: string;
}

export interface AnimInput {
  speed: number;
  sitting: boolean;
  talking: boolean;
  /** 0..1 how loud the current syllable is */
  mouth: number;
  state: 'idle' | 'standoff' | 'windup' | 'swing' | 'hit' | 'down' | 'crossed';
  lookAt: THREE.Vector3 | null;
  /** Insane people never stand fully still. */
  restless: boolean;
}

const mat = (c: string, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });

function cap(r: number, len: number, m: THREE.Material, segs = 10) {
  const g = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, segs), m);
  g.castShadow = true;
  g.receiveShadow = true;
  return g;
}

/** A joint whose child segment hangs down -Y. */
function joint(parent: THREE.Object3D, x: number, y: number, z: number) {
  const j = new THREE.Group();
  j.position.set(x, y, z);
  parent.add(j);
  return j;
}

export class Body {
  readonly root = new THREE.Group();
  hips!: THREE.Group;
  spine!: THREE.Group;
  chest!: THREE.Group;
  neck!: THREE.Group;
  head!: THREE.Group;
  armL!: THREE.Group; foreL!: THREE.Group; handL!: THREE.Group;
  armR!: THREE.Group; foreR!: THREE.Group; handR!: THREE.Group;
  thighL!: THREE.Group; shinL!: THREE.Group; footL!: THREE.Group;
  thighR!: THREE.Group; shinR!: THREE.Group; footR!: THREE.Group;
  private mouth!: THREE.Mesh;
  private lids: THREE.Mesh[] = [];
  private pupils: THREE.Mesh[] = [];
  private brows: THREE.Mesh[] = [];
  private cape?: THREE.Mesh;
  private phase = 0;
  private t = Math.random() * 10;
  private blinkT = 2 + Math.random() * 3;
  private gestureT = 0;
  private gesture = new THREE.Vector3();
  private headLook = new THREE.Euler();
  private H: number;
  private legLen: number;
  private o: Outfit;

  constructor(height: number, o: Outfit) {
    this.H = height;
    this.o = o;
    const H = height;
    const b = o.build;
    const skin = mat(o.skin, 0.6);
    const top = mat(o.top, 0.85);
    const legs = mat(o.legs, 0.85);
    const shoes = mat(o.shoes, 0.5);

    this.legLen = H * 0.47;
    const thighLen = H * 0.245, shinLen = H * 0.225;
    const torsoLen = H * 0.3;

    this.hips = joint(this.root, 0, this.legLen, 0);
    const pelvis = cap(0.13 * b, 0.26 * b, o.skirt ? top : legs);
    pelvis.rotation.z = Math.PI / 2;
    pelvis.scale.set(1, 1, 0.75);
    this.hips.add(pelvis);

    // ---- Legs ----
    const leg = (side: number) => {
      const thigh = joint(this.hips, side * 0.09 * b, -0.02, 0);
      const tm = cap(0.085 * b, thighLen, legs);
      tm.position.y = -thighLen / 2;
      thigh.add(tm);
      const shin = joint(thigh, 0, -thighLen, 0);
      const sm = cap(0.064 * b, shinLen, legs);
      sm.position.y = -shinLen / 2;
      shin.add(sm);
      const foot = joint(shin, 0, -shinLen, 0);
      const fm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.25), shoes);
      fm.position.set(0, -0.035, -0.06);
      fm.castShadow = true;
      foot.add(fm);
      return [thigh, shin, foot] as const;
    };
    [this.thighL, this.shinL, this.footL] = leg(-1);
    [this.thighR, this.shinR, this.footR] = leg(1);
    if (o.skirt) {
      // A long skirt that hides the knees: hangs from the hips.
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * b, 0.25 * b, thighLen + shinLen * 0.55, 16, 1, true), mat(o.legs, 0.9));
      skirt.position.y = -(thighLen + shinLen * 0.55) / 2 + 0.03;
      (skirt.material as THREE.Material).side = THREE.DoubleSide;
      skirt.castShadow = true;
      this.hips.add(skirt);
      // Visible stockinged shins under it
      for (const s of [this.shinL, this.shinR]) (s.children[0] as THREE.Mesh).material = mat('#c9a58f', 0.7);
      for (const t of [this.thighL, this.thighR]) t.children[0].visible = false;
    }

    // ---- Torso ----
    this.spine = joint(this.hips, 0, 0.04, 0);
    const belly = cap(0.15 * b * (o.build > 1.1 ? 1.12 : 1), torsoLen * 0.5, top);
    belly.position.y = torsoLen * 0.2;
    belly.scale.set(1.15, 1, 0.8);
    this.spine.add(belly);
    this.chest = joint(this.spine, 0, torsoLen * 0.42, 0);
    const chestM = cap(0.16 * b, torsoLen * 0.62, top);
    chestM.position.y = torsoLen * 0.2;
    chestM.scale.set(1.25, 1, 0.78);
    this.chest.add(chestM);
    if (o.topAccent) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, torsoLen * 0.6, 0.01), mat(o.topAccent));
      stripe.position.set(0, torsoLen * 0.15, -0.125 * b);
      this.chest.add(stripe);
    }
    if (o.apron) {
      // Shop smock apron: bib on the chest, skirt part from the waist, ties round the back.
      const am = mat(o.apron, 0.9);
      const bib = new THREE.Mesh(new THREE.BoxGeometry(0.2 * b, torsoLen * 0.45, 0.012), am);
      bib.position.set(0, torsoLen * 0.18, -0.128 * b);
      this.chest.add(bib);
      const skirtA = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * b, 0.2 * b, torsoLen * 0.95, 16, 1, true, Math.PI * 0.62, Math.PI * 0.76), am);
      am.side = THREE.DoubleSide;
      skirtA.position.set(0, -torsoLen * 0.22, -0.01);
      this.hips.add(skirtA);
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.01), mat('#cfc8b6', 0.9));
      pocket.position.set(0, -torsoLen * 0.25, -0.2 * b);
      this.hips.add(pocket);
    }
    if (o.cape) {
      const geo = new THREE.PlaneGeometry(0.62, H * 0.62, 6, 10);
      const c = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: o.cape, roughness: 0.95, side: THREE.DoubleSide }));
      c.position.set(0, torsoLen * 0.42 - H * 0.31, 0.15);
      c.castShadow = true;
      this.chest.add(c);
      this.cape = c;
    }

    // ---- Arms ----
    const arm = (side: number) => {
      const shoulder = joint(this.chest, side * 0.2 * b, torsoLen * 0.46, 0);
      const ua = H * 0.17, fa = H * 0.15;
      const um = cap(0.062 * b, ua, top);
      um.position.y = -ua / 2;
      shoulder.add(um);
      const fore = joint(shoulder, 0, -ua, 0);
      const fm = cap(0.052 * b, fa, top);
      fm.position.y = -fa / 2;
      fore.add(fm);
      const wrist = cap(0.033, 0.05, skin);
      wrist.position.y = -fa + 0.01;
      fore.add(wrist);
      const hand = joint(fore, 0, -fa, 0);
      const hm = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), skin);
      hm.scale.set(0.75, 1.25, 0.55);
      hm.position.y = -0.05;
      hm.castShadow = true;
      hand.add(hm);
      const thumb = cap(0.014, 0.05, skin, 6);
      thumb.position.set(side * -0.025, -0.035, -0.02);
      thumb.rotation.z = side * 0.5;
      hand.add(thumb);
      return [shoulder, fore, hand] as const;
    };
    [this.armL, this.foreL, this.handL] = arm(-1);
    [this.armR, this.foreR, this.handR] = arm(1);

    // ---- Neck & head ----
    this.neck = joint(this.chest, 0, torsoLen * 0.55, 0);
    const neckM = cap(0.05, 0.1, skin);
    neckM.position.y = 0.04;
    this.neck.add(neckM);
    this.head = joint(this.neck, 0, 0.09, 0);
    this.buildHead(skin);

    this.root.traverse((x) => { if ((x as THREE.Mesh).isMesh) x.castShadow = true; });
  }

  private buildHead(skin: THREE.Material) {
    const o = this.o;
    const h = this.head;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 22, 16), skin);
    skull.scale.set(0.92, 1.12, 1.0);
    skull.position.y = 0.11;
    h.add(skull);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 10), skin);
    jaw.scale.set(0.95, 0.75, 0.95);
    jaw.position.set(0, 0.05, -0.01);
    h.add(jaw);
    // Nose: slightly too big. Faces are slightly exaggerated (design §15).
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.06, 8), skin);
    nose.rotation.x = -Math.PI / 2 - 0.3;
    nose.position.set(0, 0.105, -0.108);
    h.add(nose);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), skin);
      ear.scale.set(0.45, 1, 0.7);
      ear.position.set(s * 0.097, 0.11, 0.0);
      h.add(ear);
      // Eyes: white, iris+pupil, eyelid for blinking, brow
      const white = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 8), mat('#f2efe8', 0.3));
      white.position.set(s * 0.038, 0.128, -0.088);
      h.add(white);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 6), mat(o.hairStyle === 'bald' ? '#3a6a8a' : '#4a3520', 0.2));
      iris.position.set(0, 0, -0.012);
      white.add(iris);
      this.pupils.push(iris);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0185, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), skin);
      lid.position.copy(white.position);
      lid.rotation.x = -0.6;
      lid.scale.y = 0.4;
      h.add(lid);
      this.lids.push(lid);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.009, 0.012), mat(o.hair, 0.9));
      brow.position.set(s * 0.04, 0.156, -0.096);
      brow.rotation.z = s * -0.12;
      h.add(brow);
      this.brows.push(brow);
      if (o.glasses) {
        const lens = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.003, 6, 16), mat('#2a2a2a', 0.4));
        lens.position.set(s * 0.04, 0.128, -0.11);
        h.add(lens);
      }
    }
    this.mouth = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, 0.012), mat('#5a2a28', 0.6));
    this.mouth.position.set(0, 0.058, -0.088);
    h.add(this.mouth);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 0.01), mat('#b0736a', 0.6));
    lip.position.set(0, 0.067, -0.09);
    h.add(lip);

    const hair = mat(o.hair, 0.95);
    switch (o.hairStyle) {
      case 'short': {
        const top = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.1), hair);
        top.scale.set(0.96, 1.05, 1.04);
        top.position.y = 0.13;
        h.add(top);
        break;
      }
      case 'curly': {
        for (let i = 0; i < 22; i++) {
          const c = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), hair);
          const a = (i / 22) * Math.PI * 2, r = 0.085;
          c.position.set(Math.cos(a) * r, 0.19 + Math.sin(i * 1.7) * 0.02, Math.sin(a) * r + 0.01);
          h.add(c);
        }
        const top = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), hair);
        top.position.y = 0.16;
        h.add(top);
        break;
      }
      case 'bun': {
        const top = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), hair);
        top.position.y = 0.135;
        h.add(top);
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), hair);
        bun.position.set(0, 0.22, 0.06);
        h.add(bun);
        break;
      }
      case 'scarf': {
        const scarf = mat(o.scarf ?? '#a33a3a', 0.95);
        (scarf as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
        // Crown fully covered, sides wrap down under the chin, face left open.
        const crown = new THREE.Mesh(new THREE.SphereGeometry(0.118, 18, 8, 0, Math.PI * 2, 0, 1.05), scarf);
        const gap = 0.95;
        const sides = new THREE.Mesh(new THREE.SphereGeometry(0.118, 18, 10, Math.PI * 1.5 + gap, Math.PI * 2 - gap * 2, 1.0, 1.25), scarf);
        for (const m of [crown, sides]) {
          m.scale.set(1, 1.12, 1.08);
          m.position.set(0, 0.115, 0.008);
          h.add(m);
        }
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), scarf);
        knot.position.set(0, 0.0, 0.02);
        h.add(knot);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 4), scarf);
        tail.position.set(0, -0.03, 0.09);
        tail.rotation.x = 0.4;
        h.add(tail);
        // Grey fringe peeking out
        const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.02, 0.02), mat('#b8b4ac'));
        fringe.position.set(0, 0.17, -0.1);
        h.add(fringe);
        break;
      }
      case 'bald': {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 8, 20, Math.PI * 1.3), hair);
        ring.rotation.set(Math.PI / 2, 0, Math.PI * -0.15 + Math.PI);
        ring.position.y = 0.11;
        h.add(ring);
        break;
      }
    }
    if (o.beard) {
      const beard = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10, 0, Math.PI * 2, Math.PI / 2.4, Math.PI / 1.8), hair);
      beard.scale.set(1.05, 1.3, 1);
      beard.position.set(0, 0.075, -0.02);
      h.add(beard);
      this.mouth.position.z -= 0.012;
    }
    if (o.hat === 'party') {
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 14), mat('#2b2a6a', 0.7));
      hat.position.set(0.02, 0.3, 0);
      hat.rotation.z = -0.15;
      h.add(hat);
      for (let i = 0; i < 5; i++) {
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.012), new THREE.MeshStandardMaterial({ color: '#e8d27a', emissive: new THREE.Color('#e8d27a'), emissiveIntensity: 0.4 }));
        star.position.set(0.02 + Math.cos(i * 2) * 0.04, 0.26 + i * 0.025, Math.sin(i * 2) * 0.04);
        h.add(star);
      }
    }
  }

  /** World position of the head (for look-at, subtitles, line of sight). */
  headWorld() {
    return this.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.12, 0));
  }

  animate(dt: number, a: AnimInput) {
    this.t += dt;
    const H = this.H;
    const o = this.o;
    const sp = a.speed;
    const walking = sp > 0.05 && !a.sitting && a.state !== 'down';
    const stride = Math.min(1, sp / 1.4);
    this.phase += dt * (walking ? (3.2 + sp * 1.6) * (o.hunch > 0.5 ? 0.85 : 1) : 0);
    const ph = this.phase;
    const s = Math.sin(ph);
    const c = Math.cos(ph);

    // Defaults
    let hipsY = this.legLen;
    let hipsX = 0;
    let spineX = 0.08 * o.hunch, spineZ = 0, spineY = 0;
    let chestX = 0.18 * o.hunch, neckX = -0.12 * o.hunch;
    let tL = 0, tR = 0, kL = 0, kR = 0, fL = 0, fR = 0;
    let aL = 0.05, aR = 0.05, aLz = -0.08, aRz = 0.08, eL = 0.15, eR = 0.15, zL = 0, zR = 0;
    let rootY = 0;
    let rootTilt = 0;
    const breath = Math.sin(this.t * 1.7) * 0.012;

    if (walking) {
      tL = s * 0.55 * stride; tR = -s * 0.55 * stride;
      kL = Math.max(0, -c) * 0.9 * stride + 0.05; kR = Math.max(0, c) * 0.9 * stride + 0.05;
      fL = -(tL - kL) * 0.7; fR = -(tR - kR) * 0.7;
      aL = -s * 0.45 * stride; aR = s * 0.45 * stride;
      eL = 0.3 + Math.max(0, s) * 0.35; eR = 0.3 + Math.max(0, -s) * 0.35;
      hipsY -= Math.abs(c) * 0.03 * stride;
      spineY = s * 0.08 * stride;
      spineZ = c * 0.03 * stride;
      if (sp > 2) { spineX += 0.12; eL = eR = 1.3; }
    } else if (a.sitting) {
      hipsY = 0.6;
      tL = tR = 1.45; kL = kR = 1.45; fL = fR = -0.1;
      aL = aR = 0.25; eL = eR = 0.9; aLz = -0.12; aRz = 0.12;
      spineX = 0.1 + 0.1 * o.hunch;
    } else {
      // Idle: breathing and weight shifts
      const shift = Math.sin(this.t * 0.4) * 0.02;
      hipsX = shift;
      spineZ = -shift * 0.8;
      tL = 0.02; tR = -0.02;
    }

    switch (a.state) {
      case 'crossed':
        if (!walking && !a.sitting) { aL = aR = 0.2; eL = eR = 1.75; aLz = -0.3; aRz = 0.3; zL = 1.0; zR = -1.0; }
        break;
      case 'standoff':
        // Chest out, arms out, chin up
        chestX -= 0.15; neckX -= 0.1; aLz = -0.4; aRz = 0.4; eL = eR = 1.2; aL = aR = 0.35; zL = 0.5; zR = -0.5;
        break;
      case 'windup':
        aR = -0.7; eR = 2.0; aRz = 0.7; aL = 0.6; eL = 1.4; spineY = 0.45; chestX -= 0.1;
        break;
      case 'swing':
        aR = 1.45; eR = 0.15; aRz = -0.15; spineY = -0.45; chestX += 0.15;
        break;
      case 'hit':
        spineX -= 0.3; neckX -= 0.4; aL = aR = 0.9; eL = eR = 1.6;
        break;
      case 'down':
        rootTilt = -Math.PI / 2;
        rootY = 0.16;
        tL = tR = 0; kL = 0.3; kR = 0.1; aL = -2.8; aR = 0.2;
        break;
    }

    // Talking: hands move with what they say, head nods
    let nod = 0;
    if (a.talking && a.state !== 'down') {
      this.gestureT -= dt;
      if (this.gestureT <= 0) {
        this.gestureT = 0.5 + Math.random() * 0.9;
        this.gesture.set(Math.random(), Math.random(), Math.random());
      }
      const g = this.gesture;
      const k = Math.sin(this.t * 6) * 0.08;
      if (!walking && a.state === 'idle') {
        if (g.x > 0.35) { aR = 0.4 + g.y * 0.5 + k; eR = 1.1 + g.z * 0.6; aRz = 0.2; zR = -0.3 * g.z; }
        if (g.y > 0.6) { aL = 0.35 + g.x * 0.4 - k; eL = 1.0; aLz = -0.25; zL = 0.3 * g.x; }
      }
      nod = Math.sin(this.t * 7.3) * 0.05 * a.mouth;
    }
    if (a.restless && !walking && a.state === 'idle') {
      spineZ += Math.sin(this.t * 1.3) * 0.05;
      neckX += Math.sin(this.t * 2.1) * 0.05;
      aR += Math.sin(this.t * 0.9) * 0.15;
    }

    const L = Math.min(1, dt * 12);
    const lr = (obj: THREE.Object3D, x: number, y: number, z: number) => {
      obj.rotation.x += (x - obj.rotation.x) * L;
      obj.rotation.y += (y - obj.rotation.y) * L;
      obj.rotation.z += (z - obj.rotation.z) * L;
    };
    this.hips.position.y += (hipsY - this.hips.position.y) * L;
    this.hips.position.x += (hipsX - this.hips.position.x) * L;
    lr(this.root, rootTilt, this.root.rotation.y, this.root.rotation.z);
    this.root.position.y += (rootY - this.root.position.y) * L;
    lr(this.spine, spineX, spineY, spineZ);
    lr(this.chest, chestX - breath, 0, 0);
    this.chest.scale.setScalar(1 + breath * 0.5 + (a.state === 'standoff' ? 0.06 : 0));
    lr(this.thighL, tL, 0, 0); lr(this.thighR, tR, 0, 0);
    lr(this.shinL, -kL, 0, 0); lr(this.shinR, -kR, 0, 0);
    lr(this.footL, fL, 0, 0); lr(this.footR, fR, 0, 0);
    lr(this.armL, aL, 0, aLz); lr(this.armR, aR, 0, aRz);
    lr(this.foreL, eL, 0, zL); lr(this.foreR, eR, 0, zR);

    // Head: look at target within neck limits
    let yaw = 0, pitch = 0;
    if (a.lookAt) {
      const hp = this.head.getWorldPosition(new THREE.Vector3());
      const d = a.lookAt.clone().sub(hp);
      const inv = new THREE.Quaternion();
      this.root.getWorldQuaternion(inv).invert();
      d.applyQuaternion(inv);
      yaw = THREE.MathUtils.clamp(Math.atan2(-d.x, -d.z), -1.1, 1.1);
      pitch = THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.5, 0.5);
    }
    this.headLook.x += (-pitch - this.headLook.x) * Math.min(1, dt * 6);
    this.headLook.y += (yaw - this.headLook.y) * Math.min(1, dt * 6);
    lr(this.neck, neckX, this.headLook.y * 0.4, 0);
    this.head.rotation.set(this.headLook.x + nod, this.headLook.y * 0.6, 0);

    // Face: blink, talk
    this.blinkT -= dt;
    const blinking = this.blinkT < 0.12;
    if (this.blinkT <= 0) this.blinkT = 2 + Math.random() * 4;
    for (const lid of this.lids) lid.rotation.x = blinking ? 0.9 : -0.6;
    const open = a.talking ? 0.4 + a.mouth * 2.6 : 1;
    this.mouth.scale.y += (open - this.mouth.scale.y) * Math.min(1, dt * 20);
    const angry = a.state === 'standoff' || a.state === 'windup';
    this.brows[0].rotation.z = angry ? 0.35 : 0.12;
    this.brows[1].rotation.z = angry ? -0.35 : -0.12;

    if (this.cape) {
      const geo = this.cape.geometry as THREE.PlaneGeometry;
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const k = (H * 0.31 - y) / (H * 0.62);
        p.setZ(i, Math.sin(this.t * 2 + y * 6 + p.getX(i) * 4) * 0.02 * k + k * (walking ? 0.12 : 0.03));
      }
      p.needsUpdate = true;
    }
  }
}
