import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AnimInput } from './Body';

/**
 * Skinned glTF people (built in Blender from the Quaternius CC0 base bodies, see
 * public/assets/people/MANIFEST.md) driven by the Universal Animation Library clips.
 * Same surface as the procedural Body: root, handL/handR, headWorld(), animate().
 * On top of the clips we layer the procedural bits clips can't know: look-at, hunch,
 * talking nods and gestures.
 */

const BASE = import.meta.env.BASE_URL + 'assets/';
/** Which dressed model each NPC uses; anyone else gets the tracksuit man. */
const MODEL: Record<string, string> = { bozsi: 'npc_bozsi', marika: 'npc_marika', zoli: 'npc_zoli' };
const FALLBACK = 'npc_tracksuit';
const BASE_H: Record<string, number> = { npc_bozsi: 1.77, npc_marika: 1.77, npc_zoli: 1.81, npc_tracksuit: 1.81 };

const cache = new Map<string, THREE.Group>();
let clips: THREE.AnimationClip[] = [];

/** Load everything up front so NPCs can be built synchronously. Resolves false if assets are missing. */
export async function loadPeople(): Promise<boolean> {
  if (new URLSearchParams(location.search).has('puppets')) return false;
  const loader = new GLTFLoader();
  try {
    const names = [...new Set([...Object.values(MODEL), FALLBACK])];
    const [anims, ...models] = await Promise.all([
      loader.loadAsync(BASE + 'anims/UAL1_Standard.glb'),
      ...names.map((n) => loader.loadAsync(`${BASE}people/${n}.glb`)),
    ]);
    // The non-RM library is in place: the game moves the body, the clip only animates it.
    clips = anims.animations;
    names.forEach((n, i) => cache.set(n, models[i].scene));
    return true;
  } catch (e) {
    console.warn('[people] rigged models unavailable, using procedural bodies', e);
    return false;
  }
}

export function hasRigged() { return cache.size > 0; }

type ClipKey = 'idle' | 'talk' | 'walk' | 'jog' | 'sit' | 'sitTalk' | 'punch' | 'jab' | 'hit' | 'down' | 'fists';
const CLIP_NAMES: Record<ClipKey, string> = {
  idle: 'Idle_Loop', talk: 'Idle_Talking_Loop', walk: 'Walk_Loop', jog: 'Jog_Fwd_Loop',
  sit: 'Sitting_Idle_Loop', sitTalk: 'Sitting_Talking_Loop', punch: 'Punch_Cross', jab: 'Punch_Jab',
  hit: 'Hit_Head', down: 'Death01', fists: 'Sword_Idle',
};

export class RiggedBody {
  readonly root = new THREE.Group();
  readonly handL: THREE.Object3D;
  readonly handR: THREE.Object3D;
  private model: THREE.Object3D;
  private mixer: THREE.AnimationMixer;
  private actions = new Map<ClipKey, THREE.AnimationAction>();
  private current: ClipKey | null = null;
  private bones: Record<string, THREE.Bone> = {};
  private t = Math.random() * 10;
  private headLook = new THREE.Euler();
  private hunch: number;
  private gestureT = 0;
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private tmp = new THREE.Vector3();
  /** Meshes with face morph targets (blink, mouthOpen, mouthWide, frown), if the model has them. */
  private faces: THREE.Mesh[] = [];
  private blinkT = 1 + Math.random() * 3;
  private morph = { blink: 0, mouthOpen: 0, mouthWide: 0, frown: 0 };

  constructor(id: string, height: number, hunch: number) {
    const name = MODEL[id] ?? FALLBACK;
    const src = cache.get(name)!;
    this.model = SkeletonUtils.clone(src);
    this.hunch = hunch;
    // glTF faces +Z; our people face -Z.
    this.model.rotation.y = Math.PI;
    this.model.scale.setScalar(height / (BASE_H[name] ?? 1.8));
    this.root.add(this.model);
    this.model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        // Skinned bounds don't follow the animation; never cull a person standing in view.
        m.frustumCulled = false;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mt of mats as THREE.MeshStandardMaterial[]) {
          if (mt.map) mt.map.anisotropy = 4;
          // Blender exports often come out glossy; skin and cloth aren't.
          if (mt.roughness < 0.55 && !/eye/i.test(mt.name)) mt.roughness = 0.7;
        }
      }
      if ((m as THREE.Mesh).isMesh && m.morphTargetDictionary && 'blink' in m.morphTargetDictionary) this.faces.push(m);
      if ((o as THREE.Bone).isBone) this.bones[o.name] = o as THREE.Bone;
    });
    this.handL = this.socket('hand_l');
    this.handR = this.socket('hand_r');

    this.mixer = new THREE.AnimationMixer(this.model);
    for (const [k, n] of Object.entries(CLIP_NAMES) as [ClipKey, string][]) {
      const c = clips.find((x) => x.name === n);
      if (!c) continue;
      const a = this.mixer.clipAction(c);
      if (k === 'punch' || k === 'jab' || k === 'hit' || k === 'down') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions.set(k, a);
    }
    this.play('idle', 0);
    this.mixer.setTime(Math.random() * 3);
  }

  /**
   * A carry point on a hand bone. The skinned skeleton is in centimetre-ish bone space with a
   * scaled parent, so items go on a child that cancels the model scale and faces like our
   * procedural hand (item "up" along the forearm direction is good enough for staff and bag).
   */
  private socket(bone: string) {
    const s = new THREE.Group();
    const b = this.bones[bone];
    if (!b) { this.root.add(s); return s; }
    b.add(s);
    b.updateWorldMatrix(true, false);
    const ws = new THREE.Vector3();
    b.getWorldScale(ws);
    s.scale.setScalar(1 / ws.x);
    s.userData.rigged = true;
    return s;
  }

  private play(k: ClipKey, fade = 0.25, speed = 1) {
    const a = this.actions.get(k);
    if (!a) return;
    a.timeScale = speed;
    if (this.current === k) return;
    const prev = this.current ? this.actions.get(this.current) : null;
    a.reset().setEffectiveWeight(1).play();
    if (prev && fade > 0) a.crossFadeFrom(prev, fade, true);
    else if (prev) prev.stop();
    this.current = k;
  }

  headWorld() {
    const h = this.bones['Head'];
    return h ? h.getWorldPosition(new THREE.Vector3()).add(this.tmp.set(0, 0.1, 0)) : this.root.getWorldPosition(new THREE.Vector3()).setY(1.6);
  }

  animate(dt: number, a: AnimInput) {
    this.t += dt;
    const walking = a.speed > 0.05 && !a.sitting && a.state !== 'down';
    let k: ClipKey;
    let speed = 1;
    if (a.state === 'down') k = 'down';
    else if (a.state === 'hit') k = 'hit';
    else if (a.state === 'swing') k = 'punch';
    else if (walking) {
      if (a.speed > 2) { k = 'jog'; speed = a.speed / 3.2; }
      else { k = 'walk'; speed = (a.speed / 1.35) * (this.hunch > 0.5 ? 0.9 : 1); }
    } else if (a.sitting) k = a.talking ? 'sitTalk' : 'sit';
    else if (a.state === 'standoff' || a.state === 'windup') k = 'fists';
    else if (a.talking) k = 'talk';
    else k = 'idle';
    this.play(k, k === 'punch' || k === 'hit' ? 0.08 : 0.3, speed);
    // Windup: hold the cross at its loaded-back frame.
    if (a.state === 'windup') { this.play('punch', 0.1); const p = this.actions.get('punch'); if (p) { p.paused = true; p.time = 0.25; } }
    else { const p = this.actions.get('punch'); if (p) p.paused = false; }
    this.mixer.update(dt);

    // --- Procedural layer, applied after the clip pose ---
    const add = (bone: string, x: number, y: number, z: number) => {
      const b = this.bones[bone];
      if (!b) return;
      this.q.setFromEuler(this.e.set(x, y, z));
      b.quaternion.multiply(this.q);
    };
    // Old people stoop. (Bone-local X is the forward bend on this rig.)
    if (this.hunch > 0 && k !== 'down') {
      add('spine_02', 0.1 * this.hunch, 0, 0);
      add('spine_03', 0.16 * this.hunch, 0, 0);
      add('neck_01', -0.14 * this.hunch, 0, 0);
    }
    // Restless: never quite still.
    if (a.restless && k === 'idle') add('spine_02', 0, 0, Math.sin(this.t * 1.3) * 0.06);
    // Talking: little nods with the syllables, and an occasional shift.
    let nod = 0;
    if (a.talking && k !== 'down') {
      nod = Math.sin(this.t * 7.3) * 0.06 * a.mouth;
      this.gestureT -= dt;
    }
    // Head: look at the target within neck limits, measured in body space.
    let yaw = 0, pitch = 0;
    const head = this.bones['Head'];
    if (a.lookAt && head && k !== 'down') {
      const hp = head.getWorldPosition(this.tmp);
      const d = a.lookAt.clone().sub(hp);
      const inv = this.root.getWorldQuaternion(new THREE.Quaternion()).invert();
      d.applyQuaternion(inv);
      yaw = THREE.MathUtils.clamp(Math.atan2(-d.x, -d.z), -1.1, 1.1);
      pitch = THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.5, 0.5);
    }
    const f = Math.min(1, dt * 6);
    this.headLook.x += (pitch - this.headLook.x) * f;
    this.headLook.y += (yaw - this.headLook.y) * f;
    this.lookBone('neck_01', this.headLook.y * 0.4, this.headLook.x * 0.4);
    this.lookBone('Head', this.headLook.y * 0.6, this.headLook.x * 0.6 + nod);

    this.face(dt, a, k);

    // Carried things (staff, handbag) hang with gravity instead of spinning with the hand bone.
    this.root.updateWorldMatrix(true, true);
    const rq = this.root.getWorldQuaternion(this.q);
    for (const s of [this.handL, this.handR]) {
      const pq = s.parent!.getWorldQuaternion(new THREE.Quaternion());
      s.quaternion.copy(pq.invert().multiply(rq));
    }
  }

  /** Blink every few seconds, mouth follows the syllables, brows drop when they're angry. */
  private face(dt: number, a: AnimInput, k: ClipKey) {
    if (!this.faces.length) return;
    this.blinkT -= dt;
    if (this.blinkT <= 0) this.blinkT = 2 + Math.random() * 4 + (Math.random() < 0.15 ? -1.8 : 0); // sometimes a double blink
    const dead = k === 'down';
    const target = {
      blink: dead ? 1 : this.blinkT < 0.13 ? 1 : 0,
      mouthOpen: a.talking && !dead ? a.mouth * 0.9 : 0,
      mouthWide: a.talking && !dead ? Math.max(0, Math.sin(this.t * 4.1)) * a.mouth * 0.4 : 0,
      frown: a.state === 'standoff' || a.state === 'windup' || a.state === 'swing' ? 1 : 0,
    };
    const m = this.morph;
    m.blink = target.blink > m.blink ? target.blink : m.blink + (target.blink - m.blink) * Math.min(1, dt * 18);
    m.mouthOpen += (target.mouthOpen - m.mouthOpen) * Math.min(1, dt * 22);
    m.mouthWide += (target.mouthWide - m.mouthWide) * Math.min(1, dt * 10);
    m.frown += (target.frown - m.frown) * Math.min(1, dt * 5);
    for (const f of this.faces) {
      const d = f.morphTargetDictionary!, inf = f.morphTargetInfluences!;
      for (const key of Object.keys(m) as (keyof typeof m)[]) if (key in d) inf[d[key]] = m[key];
    }
  }

  /**
   * Turn a bone by yaw (around world up) and pitch (around the body's sideways axis), in world
   * terms, so it works whatever the bone's local axes are.
   */
  private lookBone(name: string, yaw: number, pitch: number) {
    const b = this.bones[name];
    if (!b || !b.parent) return;
    const rootQ = this.root.getWorldQuaternion(new THREE.Quaternion());
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(rootQ);
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(rootQ);
    const turn = new THREE.Quaternion().setFromAxisAngle(up, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(side, pitch));
    b.updateWorldMatrix(true, false);
    const parentQ = b.parent.getWorldQuaternion(new THREE.Quaternion());
    const worldQ = parentQ.clone().multiply(b.quaternion);
    worldQ.premultiply(turn);
    b.quaternion.copy(parentQ.invert().multiply(worldQ));
  }
}
