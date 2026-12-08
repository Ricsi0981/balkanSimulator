import * as THREE from 'three';
import { ITEMS } from '../data/items';
import { itemModel, cigarette, lighter, cigarettePack } from '../art/itemModels';
import type { PlayerState } from './PlayerState';

/**
 * First-person hands (design §3): always visible, they show your state. Real hands with
 * jointed fingers and grips, procedural animation for drinking, smoking, lighting, swinging,
 * throwing, offering, guarding and blocking.
 */

type Curl = [number, number, number, number, number]; // thumb, index, middle, ring, pinky

interface Pose {
  pos: THREE.Vector3;
  rot: THREE.Euler;
  curl: Curl;
}

const P = (x: number, y: number, z: number, rx: number, ry: number, rz: number, curl: Curl): Pose => ({
  pos: new THREE.Vector3(x, y, z),
  rot: new THREE.Euler(rx, ry, rz),
  curl,
});

const POSES = {
  rest: P(0.21, -0.3, -0.36, 0.5, 0.15, 0.55, [0.35, 0.3, 0.35, 0.4, 0.45]),
  grip: P(0.19, -0.2, -0.4, 0.05, 0.1, Math.PI / 2, [0.55, 0.85, 0.9, 0.95, 1]),
  gripSmall: P(0.18, -0.19, -0.37, 0.05, 0.1, Math.PI / 2, [0.7, 0.7, 0.8, 0.95, 1]),
  fist: P(0.14, -0.13, -0.33, 0.25, 0.1, Math.PI / 2 - 0.25, [1, 1, 1, 1, 1]),
  block: P(0.09, -0.05, -0.27, 0.1, -0.5, Math.PI / 2 + 0.2, [1, 1, 1, 1, 1]),
  pinch: P(0.18, -0.22, -0.36, 0.55, 0.25, 0.25, [0.45, 0.12, 0.15, 0.85, 0.95]),
  two: P(0.23, -0.3, -0.5, 0.1, -0.15, Math.PI / 2, [0.5, 0.7, 0.7, 0.75, 0.8]),
  low: P(0.24, -0.42, -0.32, 0.6, 0.15, 0.55, [0.35, 0.3, 0.35, 0.4, 0.45]),
};

const skinMat = new THREE.MeshStandardMaterial({ color: '#d9a988', roughness: 0.65 });
const nailMat = new THREE.MeshStandardMaterial({ color: '#e8c3b0', roughness: 0.3 });
const sleeveMat = new THREE.MeshStandardMaterial({ color: '#1f4a3a', roughness: 0.55 });
const cuffMat = new THREE.MeshStandardMaterial({ color: '#16352a', roughness: 0.7 });
const stripeMat = new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.5 });

class Hand {
  readonly root = new THREE.Group();
  /** Where held items attach (center of the grip). */
  readonly anchor = new THREE.Group();
  /** Between index and middle finger: where a cigarette sits. */
  readonly pinch = new THREE.Group();
  private fingers: THREE.Object3D[][] = [];
  curl: Curl = [0.3, 0.3, 0.3, 0.3, 0.3];
  readonly pose: Pose = { pos: new THREE.Vector3(), rot: new THREE.Euler(), curl: [0, 0, 0, 0, 0] };

  constructor(left: boolean) {
    const palmW = 0.08, palmL = 0.092, palmT = 0.03;
    // Soft ellipsoid palm with a flatter back, plus knuckle bumps: reads as a hand, not a box.
    const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skinMat);
    palm.scale.set(palmW / 2, palmT / 2, palmL / 2 + 0.006);
    palm.position.set(0, 0, -palmL / 2);
    this.root.add(palm);
    for (const x of [0.03, 0.01, -0.01, -0.029]) {
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 10, 8), skinMat);
      k.position.set(x, 0.004, -palmL + 0.004);
      this.root.add(k);
    }
    // Forearm + sleeve back toward the camera
    const wrist = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.05, 4, 10), skinMat);
    wrist.rotation.x = Math.PI / 2;
    wrist.position.set(0, 0, 0.03);
    wrist.scale.set(1.25, 0.85, 1);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.42, 16), sleeveMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, 0, 0.27);
    // Tracksuit stripes. It's 2002.
    for (const dx of [-0.006, 0.006]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.002, 0.4), stripeMat);
      stripe.position.set(dx, 0.046, 0.27);
      stripe.rotation.x = -0.024;
      this.root.add(stripe);
    }
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 8, 18), cuffMat);
    cuff.position.set(0, 0, 0.065);
    this.root.add(wrist, sleeve, cuff);

    // Fingers: index, middle, ring, pinky. Three segments each.
    const lens = [[0.042, 0.026, 0.021], [0.046, 0.029, 0.022], [0.043, 0.027, 0.021], [0.034, 0.021, 0.018]];
    const radii = [0.0092, 0.0095, 0.009, 0.008];
    const xs = [0.03, 0.01, -0.01, -0.029];
    for (let f = 0; f < 4; f++) {
      const chain: THREE.Object3D[] = [];
      let parent: THREE.Object3D = this.root;
      let z = -palmL + 0.004;
      for (let s = 0; s < 3; s++) {
        const joint = new THREE.Group();
        joint.position.set(s === 0 ? xs[f] : 0, 0, s === 0 ? z : -lens[f][s - 1]);
        const seg = new THREE.Mesh(new THREE.CapsuleGeometry(radii[f] * (1 - s * 0.08), lens[f][s] - radii[f], 4, 8), skinMat);
        seg.rotation.x = Math.PI / 2;
        seg.position.z = -lens[f][s] / 2;
        joint.add(seg);
        if (s === 2) {
          const nail = new THREE.Mesh(new THREE.BoxGeometry(radii[f] * 1.3, 0.002, lens[f][s] * 0.55), nailMat);
          nail.position.set(0, radii[f] * 0.85, -lens[f][s] * 0.6);
          joint.add(nail);
        }
        parent.add(joint);
        chain.push(joint);
        parent = joint;
        z = 0;
      }
      this.fingers.push(chain);
    }
    // Thumb: two segments from the side of the palm, angled.
    const tBase = new THREE.Group();
    tBase.position.set(0.04, -0.006, -0.025);
    tBase.rotation.set(0, -0.7, -0.4);
    const tChain: THREE.Object3D[] = [tBase];
    const t1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.032, 4, 8), skinMat);
    t1.rotation.x = Math.PI / 2;
    t1.position.z = -0.022;
    tBase.add(t1);
    const tTip = new THREE.Group();
    tTip.position.z = -0.044;
    const t2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0105, 0.022, 4, 8), skinMat);
    t2.rotation.x = Math.PI / 2;
    t2.position.z = -0.016;
    tTip.add(t2);
    const tNail = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.002, 0.014), nailMat);
    tNail.position.set(0, 0.009, -0.02);
    tTip.add(tNail);
    tBase.add(tTip);
    tChain.push(tTip);
    this.root.add(tBase);
    this.fingers.unshift(tChain);

    // Grip anchor sits just under the palm, in the curl of the fingers. Items stand upright in it.
    this.anchor.position.set(0, -0.035, -0.06);
    this.anchor.rotation.z = -Math.PI / 2;
    this.root.add(this.anchor);
    // Cigarette between index and middle finger, past the first knuckle, pointing forward.
    this.pinch.position.set(0.02, 0.004, -palmL - 0.028);
    this.pinch.rotation.set(0, 0.35, 0);
    this.root.add(this.pinch);

    // The geometry above is built as a LEFT hand (thumb on +x with the palm down). The right
    // hand is its mirror image; held items and the cigarette are un-mirrored so labels read right.
    if (!left) {
      this.root.scale.x = -1;
      this.anchor.scale.x = -1;
      this.pinch.scale.x = -1;
    }
    this.root.traverse((o) => { o.renderOrder = 2; });
  }

  applyCurl() {
    for (let f = 0; f < 5; f++) {
      const c = this.curl[f];
      const chain = this.fingers[f];
      if (f === 0) {
        chain[0].rotation.x = -c * 0.5;
        chain[0].rotation.y = -0.7 + c * 0.55;
        chain[1].rotation.x = -c * 1.0;
      } else {
        chain[0].rotation.x = -c * 1.45;
        chain[1].rotation.x = -c * 1.6;
        chain[2].rotation.x = -c * 1.0;
      }
    }
  }
}

type Action = 'swing' | 'drink' | 'throw' | 'kick' | 'offer' | 'puff' | 'light' | 'flick';

export class Hands {
  readonly group = new THREE.Group();
  readonly right = new Hand(false);
  readonly left = new Hand(true);
  private held: THREE.Object3D | null = null;
  private heldId: string | null = null;
  private two: THREE.Object3D | null = null;
  private action: { kind: Action; t: number; dur: number } | null = null;
  private t = 0;
  /** Cigarette that sits in your mouth while you light it. */
  private mouthCig: THREE.Group;
  private lighterObj: THREE.Group;
  private packObj: THREE.Group;
  /** World-space ember position (for smoke), null if not smoking. */
  emberWorld: THREE.Vector3 | null = null;
  /** 0..1 how much of the lit cigarette is left. */
  burn = 1;
  private onActionPeak: ((kind: Action) => void) | null = null;
  private peaked = false;

  constructor(camera: THREE.Camera) {
    this.group.add(this.right.root, this.left.root);
    camera.add(this.group);
    this.mouthCig = cigarette(false);
    this.mouthCig.position.set(0.012, -0.07, -0.08);
    this.mouthCig.rotation.set(-0.35, 0.08, 0);
    this.mouthCig.visible = false;
    this.group.add(this.mouthCig);
    this.lighterObj = lighter();
    this.lighterObj.visible = false;
    this.left.anchor.add(this.lighterObj);
    this.packObj = cigarettePack(true);
    this.packObj.visible = false;
    this.left.anchor.add(this.packObj);
    this.right.pose.pos.copy(POSES.rest.pos);
    this.left.pose.pos.copy(POSES.rest.pos);
  }

  /** Called at the moment an action "lands" (the sip, the drag, the release). */
  onPeak(fn: (kind: Action) => void) {
    this.onActionPeak = fn;
  }

  get busy() {
    return this.action !== null;
  }

  play(kind: Action) {
    const dur = { swing: 0.32, drink: 1.1, throw: 0.4, kick: 0.45, offer: 0.7, puff: 1.6, light: 2.0, flick: 0.45 }[kind];
    this.action = { kind, t: 0, dur };
    this.peaked = false;
  }

  private setHeld(id: string | null) {
    if (this.held) this.held.parent?.remove(this.held);
    if (this.two) this.group.remove(this.two);
    this.held = null;
    this.two = null;
    this.heldId = id;
    if (!id) return;
    const model = itemModel(id);
    model.traverse((o) => { o.renderOrder = 2; });
    if (ITEMS[id]?.twoHanded) {
      model.position.set(0, -0.28, -0.52);
      model.rotation.y = 0.1;
      this.group.add(model);
      this.two = model;
      return;
    }
    if (id === 'cigarette_lit') {
      this.right.pinch.add(model);
    } else {
      // Long things (plank, beater, antenna) are held lower, like a bat.
      if (['plank', 'antenna', 'carpet_beater'].includes(id)) model.position.y = 0.25;
      if (id === 'trash_lid') { model.rotation.z = Math.PI / 2; model.position.x = 0.05; }
      if (id === 'shoe') model.rotation.x = Math.PI / 2;
      this.right.anchor.add(model);
    }
    this.held = model;
  }

  /** Inertia: hands trail behind fast mouse movement and settle back. */
  private lag = new THREE.Vector2();
  private lagV = new THREE.Vector2();

  update(dt: number, s: PlayerState, moving: number, look?: THREE.Vector2) {
    this.t += dt;
    if (look) {
      // Spring toward the (clamped) mouse delta: quick flicks swing the hands, then they settle.
      const tx = THREE.MathUtils.clamp(-look.x * 0.0011, -0.035, 0.035), ty = THREE.MathUtils.clamp(look.y * 0.0011, -0.03, 0.03);
      this.lagV.x += ((tx - this.lag.x) * 160 - this.lagV.x * 18) * dt;
      this.lagV.y += ((ty - this.lag.y) * 160 - this.lagV.y * 18) * dt;
      this.lag.addScaledVector(this.lagV, dt);
    }
    const id = s.hands?.id ?? null;
    if (id !== this.heldId) this.setHeld(id);
    const def = id ? ITEMS[id] : null;
    const small = id === 'cigarettes' || id === 'butt' || id === 'soup' || id === 'empty_jar';

    // ---- Base poses ----
    let R: Pose = POSES.rest;
    let L: Pose = POSES.low;
    if (def?.twoHanded) { R = POSES.two; L = POSES.two; }
    else if (s.blocking) { R = POSES.block; L = POSES.block; }
    else if (s.fists) { R = POSES.fist; L = POSES.fist; }
    else if (id === 'cigarette_lit') R = POSES.pinch;
    else if (id) R = small ? POSES.gripSmall : POSES.grip;
    if (!def?.twoHanded && (s.fists || s.blocking)) {
      // guard: left fist a bit forward
    }

    const rPos = R.pos.clone();
    const rRot = new THREE.Vector3(R.rot.x, R.rot.y, R.rot.z);
    const lPos = L.pos.clone();
    const lRot = new THREE.Vector3(L.rot.x, L.rot.y, L.rot.z);
    let rCurl = [...R.curl] as Curl;
    let lCurl = [...L.curl] as Curl;

    // ---- Actions ----
    this.mouthCig.visible = false;
    this.lighterObj.visible = false;
    this.packObj.visible = false;
    const flame = this.lighterObj.getObjectByName('flame')!;
    flame.visible = false;
    if (this.action) {
      const a = this.action;
      a.t += dt;
      const p = Math.min(1, a.t / a.dur);
      const k = Math.sin(p * Math.PI);
      const ease = (x: number) => x * x * (3 - 2 * x);
      const peakAt = { swing: 0.45, drink: 0.55, throw: 0.55, kick: 0.5, offer: 0.5, puff: 0.5, light: 0.62, flick: 0.5 }[a.kind];
      if (!this.peaked && p >= peakAt) { this.peaked = true; this.onActionPeak?.(a.kind); }
      switch (a.kind) {
        case 'swing': {
          const w = p < 0.3 ? -ease(p / 0.3) : ease(Math.min(1, (p - 0.3) / 0.25)) * 2 - 1 - (p > 0.55 ? ease((p - 0.55) / 0.45) * 0 : 0);
          rPos.add(new THREE.Vector3(-0.16 * Math.max(0, w), 0.08 * Math.max(0, -w) + 0.03 * k, -0.22 * Math.max(0, w) + 0.06 * Math.max(0, -w)));
          rRot.x += -0.6 * Math.max(0, w);
          rRot.y += 0.5 * Math.max(0, -w);
          rCurl = [1, 1, 1, 1, 1];
          break;
        }
        case 'throw':
          rPos.add(new THREE.Vector3(0.02 * k, (p < 0.4 ? 0.12 * ease(p / 0.4) : 0.12 - 0.2 * ease((p - 0.4) / 0.6)), p < 0.4 ? 0.08 * ease(p / 0.4) : 0.08 - 0.4 * ease((p - 0.4) / 0.6)));
          if (p > 0.55) rCurl = [0.2, 0.1, 0.1, 0.15, 0.2];
          break;
        case 'drink': {
          // Bring the bottle to your mouth, tip it, bring it back.
          const lift = p < 0.35 ? ease(p / 0.35) : p > 0.75 ? 1 - ease((p - 0.75) / 0.25) : 1;
          // Neck to the mouth, bottom up: the bottle points back at your face.
          rPos.lerp(new THREE.Vector3(-0.035, -0.085, -0.225), lift);
          rRot.x += 1.95 * lift;
          rRot.y -= 0.1 * lift; // (anchor lands just under the face, neck at the mouth)
          break;
        }
        case 'puff': {
          const lift = p < 0.3 ? ease(p / 0.3) : p > 0.7 ? 1 - ease((p - 0.7) / 0.3) : 1;
          rPos.lerp(new THREE.Vector3(0.07, -0.13, -0.17), lift);
          rRot.x -= 0.35 * lift;
          rRot.y += 0.55 * lift;
          break;
        }
        case 'light': {
          // Cigarette in your mouth, left hand brings the lighter up, flick, flame, drag.
          this.mouthCig.visible = p < 0.8;
          const up = p < 0.25 ? ease(p / 0.25) : p > 0.8 ? 1 - ease((p - 0.8) / 0.2) : 1;
          lPos.lerp(new THREE.Vector3(-0.01, -0.13, -0.17), up);
          lRot.set(0.1, 0.4, Math.PI / 2 - 0.2);
          lCurl = [0.3, 0.75, 0.85, 0.9, 0.95];
          this.lighterObj.visible = true;
          flame.visible = p > 0.35 && p < 0.72;
          if (flame.visible) flame.scale.y = 0.8 + Math.random() * 0.5;
          // Right hand holds the open pack down low until the cigarette is lit
          this.packObj.visible = false;
          rPos.add(new THREE.Vector3(0, -0.08 * up, 0.03 * up));
          break;
        }
        case 'flick':
          rPos.add(new THREE.Vector3(-0.02 * k, 0.03 * k, -0.08 * k));
          rCurl = p < 0.5 ? [0.9, 0.2, 0.9, 0.9, 0.9] : [0.4, 0.05, 0.1, 0.3, 0.3];
          break;
        case 'offer':
          rPos.add(new THREE.Vector3(-0.12 * k, 0.07 * k, -0.18 * k));
          rRot.z -= 0.4 * k;
          break;
        case 'kick':
          rPos.y -= 0.09 * k; lPos.y -= 0.09 * k;
          rPos.x += 0.04 * k; lPos.x += 0.04 * k;
          break;
      }
      if (p >= 1) this.action = null;
    }

    // ---- Sway, bob, drunk ----
    const bob = Math.sin(this.t * 7.5) * 0.007 * Math.min(1, moving);
    const bobX = Math.cos(this.t * 3.75) * 0.006 * Math.min(1, moving);
    const breath = Math.sin(this.t * 1.6) * 0.003;
    const drunk = s.drunk > 0 ? Math.min(3, s.drunk) : 0;
    const swayX = Math.sin(this.t * 1.1) * 0.012 * drunk;
    const swayY = Math.sin(this.t * 0.8) * 0.008 * drunk;
    const shake = s.health < 40 ? (Math.random() - 0.5) * 0.004 : 0;
    const jitter = s.wired >= 1 ? (Math.random() - 0.5) * 0.003 * s.wired : 0;
    const extra = new THREE.Vector3(swayX + bobX + shake + jitter + this.lag.x, bob + breath + swayY + this.lag.y, 0);

    const lerpK = Math.min(1, dt * 14);
    for (const [hand, pos, rot, curl] of [[this.right, rPos, rRot, rCurl], [this.left, lPos, lRot, lCurl]] as const) {
      const target = pos.clone().add(extra);
      if (hand === this.left) target.x = -target.x;
      hand.root.position.lerp(target, lerpK);
      // Poses are written for the right hand. Right: mirrored geometry, so roll (z) flips so the
      // palm faces in and the back of the hand faces out. Left: mirror of the right pose.
      const rx = rot.x, ry = hand === this.left ? -rot.y : rot.y, rz = hand === this.left ? rot.z : -rot.z;
      hand.root.rotation.x += (rx - hand.root.rotation.x) * lerpK;
      hand.root.rotation.y += (ry - hand.root.rotation.y) * lerpK;
      hand.root.rotation.z += (rz - hand.root.rotation.z) * lerpK;
      for (let i = 0; i < 5; i++) hand.curl[i] += (curl[i] - hand.curl[i]) * lerpK;
      hand.applyCurl();
    }
    // Hide the left hand when it has nothing to do and you're just walking with something.
    this.left.root.visible = true;

    // ---- Lit cigarette: burn down, glow ----
    this.emberWorld = null;
    if (id === 'cigarette_lit' && this.held) {
      const paper = this.held.getObjectByName('paper') as THREE.Mesh | undefined;
      const tip = this.held.getObjectByName('tip') as THREE.Mesh | undefined;
      if (paper && tip) {
        const len = 0.06 * Math.max(0.12, this.burn);
        paper.scale.y = Math.max(0.12, this.burn);
        paper.position.z = -len / 2;
        tip.position.z = -len;
        const glow = this.action?.kind === 'puff' && this.action.t / this.action.dur > 0.3 && this.action.t / this.action.dur < 0.6 ? 4 : 1.2 + Math.sin(this.t * 5) * 0.2;
        (tip.material as THREE.MeshStandardMaterial).emissiveIntensity = glow;
        this.emberWorld = tip.getWorldPosition(new THREE.Vector3());
      }
    }
  }

  /** Mouth position in world space (for exhaled smoke). */
  mouthWorld(camera: THREE.Camera) {
    return new THREE.Vector3(0, -0.06, -0.15).applyMatrix4(camera.matrixWorld);
  }
}
