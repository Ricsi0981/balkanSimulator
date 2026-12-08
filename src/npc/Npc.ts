import * as THREE from 'three';
import type { Mood, NpcCard } from '../dialogue/types';
import { Physics, RAPIER } from '../world/Physics';
import type { Spot } from '../world/Courtyard';
import { clamp } from '../core/rng';
import { Body, type AnimInput } from './Body';
import { RiggedBody, hasRigged } from './Rigged';
import { OUTFITS, DEFAULT_OUTFIT } from './outfits';
import { itemModel } from '../art/itemModels';

/** One thing an NPC remembers. kind: did it to me (self), I saw it (saw), someone told me (heard). */
export interface Memory {
  tag: string;
  kind: 'self' | 'saw' | 'heard';
  day: number;
  /** Can be retold as gossip. */
  spread: boolean;
  /** How many retellings deep (0 = firsthand). */
  hops: number;
  /** Who told them. */
  from?: string;
}

export type BrainState = 'routine' | 'walking' | 'approach' | 'talk' | 'standoff' | 'fight' | 'leaving' | 'away' | 'down';

/** What changes during play (design §5): mood, opinion of you, memory. */
export interface NpcSave {
  mood: Mood;
  like: number;
  respect: number;
  fear: number;
  memories: Memory[];
  /** Antagonize steps this conversation/day. */
  esc: number;
  health: number;
  /** In-game hour until which they're off the street after storming off. */
  awayUntil: number;
}

const WALK_SPEED = 1.4;
const HURRY_SPEED = 2.6;

export class Npc {
  readonly card: NpcCard;
  readonly group = new THREE.Group();
  /** The visible person (jointed, animated). */
  readonly look3d: Body | RiggedBody;
  collider: RAPIER.Collider;
  private body: RAPIER.RigidBody;

  mood: Mood;
  like = 0;
  respect = 0;
  fear = 0;
  memories: Memory[] = [];
  esc = 0;
  health: number;
  awayUntil = -1;

  brain: BrainState = 'routine';
  /** Where the routine wants them right now. */
  routineSpot: Spot | null = null;
  target: THREE.Vector3 | null = null;
  private speed = WALK_SPEED;
  /** Spot name the routine currently points at ('home' = hidden). */
  at = '';
  visible = true;
  /** Seconds left before they can bark again. */
  barkCooldown = 0;
  /** Used for combat-stub windups. */
  windup = 0;
  /** Seconds left in a swing / flinch pose. */
  swingT = 0;
  hitT = 0;
  private talkT = 0;
  private mouthT = 0;
  private lookAt: THREE.Vector3 | null = null;

  constructor(card: NpcCard, physics: Physics, scene: THREE.Scene) {
    this.card = card;
    this.mood = card.startMood;
    this.health = card.health;

    const h = card.height;
    const outfit = OUTFITS[card.id] ?? DEFAULT_OUTFIT;
    this.look3d = hasRigged() ? new RiggedBody(card.id, h, outfit.hunch) : new Body(h, outfit);
    this.group.add(this.look3d.root);
    this.addProps(card);
    scene.add(this.group);

    this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = physics.world.createCollider(RAPIER.ColliderDesc.capsule(h / 2 - 0.3, 0.3).setTranslation(0, h / 2, 0), this.body);
    physics.setOwner(this.collider, { kind: 'npc', id: card.id });
  }

  /** Things they always carry. */
  private addProps(card: NpcCard) {
    const b = this.look3d;
    if (card.id === 'zoli') {
      // The TV antenna staff, held upright in the right hand.
      const staff = itemModel('antenna');
      staff.scale.setScalar(1.6);
      staff.position.set(0, 0.2, -0.02);
      b.handR.add(staff);
    } else if (card.id === 'bozsi') {
      // Handbag hanging from the left hand.
      const bagMat = new THREE.MeshStandardMaterial({ color: '#3b2418', roughness: 0.55 });
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.09), bagMat);
      bag.position.set(0, -0.17, 0);
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 6, 16, Math.PI), bagMat);
      strap.position.set(0, -0.07, 0);
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.012), new THREE.MeshStandardMaterial({ color: '#c9a84a', metalness: 0.8, roughness: 0.3 }));
      clasp.position.set(0, -0.09, -0.05);
      const g = new THREE.Group();
      g.add(bag, strap, clasp);
      b.handL.add(g);
    }
    this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  }

  /** Mouth moves for this many seconds (set while their words type out). */
  talk(seconds: number) {
    this.talkT = Math.max(this.talkT, seconds);
  }

  get id() { return this.card.id; }
  get position() { return this.group.position; }
  get headPos() { return this.visible ? this.look3d.headWorld() : this.group.position.clone().add(new THREE.Vector3(0, this.card.height * 0.9, 0)); }

  setPosition(p: THREE.Vector3, face?: number) {
    this.group.position.copy(p);
    if (face !== undefined) this.group.rotation.y = face;
    this.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
  }

  show(v: boolean) {
    this.visible = v;
    this.group.visible = v;
    this.collider.setEnabled(v);
  }

  walkTo(p: THREE.Vector3, hurry = false) {
    this.target = p.clone();
    this.speed = hurry ? HURRY_SPEED : WALK_SPEED;
  }

  look(p: THREE.Vector3 | null) {
    this.lookAt = p;
  }

  // ---------- Opinion & memory ----------

  nudge(stat: 'like' | 'respect' | 'fear', delta: number) {
    this[stat] = clamp(this[stat] + delta, -10, 10);
  }

  remember(tag: string, kind: Memory['kind'], day: number, spread: boolean, hops = 0, from?: string) {
    this.memories.push({ tag, kind, day, spread, hops, from });
    if (this.memories.length > 80) this.memories.shift();
  }

  memCount(tag: string, kind: 'any' | 'saw' | 'heard') {
    return this.memories.filter((m) => m.tag === tag && (kind === 'any' || m.kind === kind || (kind === 'saw' && m.kind === 'self'))).length;
  }

  knows(tag: string) {
    return this.memories.some((m) => m.tag === tag);
  }

  // ---------- Per-frame ----------

  update(dt: number, playerPos: THREE.Vector3) {
    this.barkCooldown = Math.max(0, this.barkCooldown - dt);
    let moving = 0;
    if (this.target) {
      const d = this.target.clone().sub(this.group.position);
      d.y = 0;
      const dist = d.length();
      const stopAt = this.brain === 'approach' ? 1.0 : 0.1;
      if (dist <= stopAt) {
        this.target = null;
      } else {
        const step = Math.min(dist - stopAt, this.speed * dt);
        d.normalize();
        this.group.position.addScaledVector(d, step);
        this.group.rotation.y = Math.atan2(-d.x, -d.z);
        moving = this.speed;
      }
    }
    // Turn the whole body toward who they're talking to; seated people only turn their head.
    const look = this.lookAt ?? (this.group.position.distanceTo(playerPos) < 6 ? playerPos.clone().add(new THREE.Vector3(0, 1.6, 0)) : null);
    const sitting = !moving && !!this.routineSpot?.sit && this.brain === 'routine';
    if (look && !moving && !sitting && this.brain !== 'down') {
      const d = look.clone().sub(this.group.position);
      const want = Math.atan2(-d.x, -d.z);
      let diff = want - this.group.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (this.brain === 'talk' || this.brain === 'standoff' || this.brain === 'fight' || Math.abs(diff) > 1.0) {
        this.group.rotation.y += diff * Math.min(1, dt * 4);
      }
    }
    this.group.position.y = 0;
    this.talkT = Math.max(0, this.talkT - dt);
    this.mouthT += dt;
    const talking = this.talkT > 0;
    const mouth = talking ? Math.abs(Math.sin(this.mouthT * 17) * Math.sin(this.mouthT * 5.3)) : 0;
    let state: AnimInput['state'] = 'idle';
    if (this.brain === 'down') state = 'down';
    else if (this.windup > 0) state = 'windup';
    else if (this.swingT > 0) state = 'swing';
    else if (this.hitT > 0) state = 'hit';
    else if (this.brain === 'standoff' || this.brain === 'fight') state = 'standoff';
    else if (this.card.id === 'marika' && !talking) state = 'crossed';
    this.swingT = Math.max(0, this.swingT - dt);
    this.hitT = Math.max(0, this.hitT - dt);
    this.look3d.animate(dt, {
      speed: moving, sitting, talking, mouth, state,
      lookAt: look, restless: this.card.type === 'insane',
    });
    this.body.setNextKinematicTranslation({ x: this.group.position.x, y: this.group.position.y, z: this.group.position.z });
  }

  toSave(): NpcSave {
    return { mood: this.mood, like: this.like, respect: this.respect, fear: this.fear, memories: this.memories, esc: this.esc, health: this.health, awayUntil: this.awayUntil };
  }

  load(s: NpcSave) {
    Object.assign(this, s);
  }
}
