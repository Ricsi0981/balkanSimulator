import * as THREE from 'three';
import type { Mood, NpcCard } from '../dialogue/types';
import { Physics, RAPIER } from '../world/Physics';
import type { Spot } from '../world/Courtyard';
import { clamp } from '../core/rng';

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
  private head: THREE.Mesh;
  private torso: THREE.Mesh;
  private legs: THREE.Mesh;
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
  private walkT = 0;
  private lookAt: THREE.Vector3 | null = null;

  constructor(card: NpcCard, physics: Physics, scene: THREE.Scene) {
    this.card = card;
    this.mood = card.startMood;
    this.health = card.health;

    const h = card.height;
    const mat = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
    this.legs = new THREE.Mesh(new THREE.BoxGeometry(0.34, h * 0.45, 0.22), mat('#2b2b30'));
    this.legs.position.y = h * 0.225;
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, h * 0.36, 0.28), mat(card.colors.body));
    this.torso.position.y = h * 0.45 + h * 0.18;
    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), mat(card.colors.head));
    this.head.scale.set(1, 1.15, 1.05);
    this.head.position.y = h * 0.81 + 0.1;
    // Slightly exaggerated face: eyes and a nose so they can stare at you.
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#111' });
    for (const x of [-0.045, 0.045]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), eyeMat);
      eye.position.set(x, 0.03, -0.12);
      this.head.add(eye);
    }
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.05, 0.05), mat(card.colors.head));
    nose.position.set(0, -0.01, -0.14);
    this.head.add(nose);
    // Arms
    for (const x of [-0.29, 0.29]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, h * 0.36, 0.12), mat(card.colors.body));
      arm.position.set(x, this.torso.position.y - 0.02, 0);
      this.group.add(arm);
    }
    this.group.add(this.legs, this.torso, this.head);
    this.addAccent(card, h, mat);
    this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    scene.add(this.group);

    this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = physics.world.createCollider(RAPIER.ColliderDesc.capsule(h / 2 - 0.3, 0.3).setTranslation(0, h / 2, 0), this.body);
    physics.setOwner(this.collider, { kind: 'npc', id: card.id });
  }

  /** Placeholder props that make the gray boxes readable at a glance. */
  private addAccent(card: NpcCard, h: number, mat: (c: string) => THREE.Material) {
    const a = card.colors.accent;
    if (card.id === 'zoli') {
      // TV antenna staff + a curtain cape
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.9, 6), mat('#b0b4b8'));
      staff.position.set(0.38, 0.95, -0.05);
      const fork = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.02), mat('#b0b4b8'));
      fork.position.set(0.38, 1.85, -0.05);
      const cape = new THREE.Mesh(new THREE.BoxGeometry(0.6, h * 0.6, 0.03), mat(a));
      cape.position.set(0, h * 0.5, 0.17);
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.4, 10), mat('#2b2a5a'));
      hat.position.y = h * 0.81 + 0.35;
      this.group.add(staff, fork, cape, hat);
    } else if (card.id === 'bozsi') {
      const scarf = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI / 1.7), mat(a));
      scarf.position.copy(this.head.position).add(new THREE.Vector3(0, 0.02, 0.01));
      scarf.scale.set(1, 1.2, 1.1);
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.2, 0.1), mat('#3b2418'));
      bag.position.set(-0.36, h * 0.42, -0.05);
      this.group.add(scarf, bag);
    } else if (card.id === 'marika') {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(0.44, h * 0.42, 0.02), mat(a));
      apron.position.set(0, h * 0.5, -0.15);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#7a2a5a'));
      hair.position.copy(this.head.position).add(new THREE.Vector3(0, 0.04, 0.02));
      this.group.add(apron, hair);
    }
  }

  get id() { return this.card.id; }
  get position() { return this.group.position; }
  get headPos() { return this.group.position.clone().add(new THREE.Vector3(0, this.card.height * 0.9, 0)); }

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
    // Face/turn head toward who they're looking at.
    const look = this.lookAt ?? (this.group.position.distanceTo(playerPos) < 6 ? playerPos : null);
    if (look && !moving) {
      const d = look.clone().sub(this.group.position);
      const want = Math.atan2(-d.x, -d.z);
      let diff = want - this.group.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (this.brain === 'talk' || this.brain === 'standoff' || this.brain === 'fight' || this.routineSpot?.sit !== true) {
        this.group.rotation.y += diff * Math.min(1, dt * 4);
        this.head.rotation.y = 0;
      } else {
        this.head.rotation.y = clamp(diff, -1.2, 1.2);
      }
    } else {
      this.head.rotation.y *= 0.9;
    }
    // Walk wobble, sitting, standoff chest-puff, fight windup lean
    this.walkT += dt * moving * 4;
    const sitting = !moving && this.routineSpot?.sit && this.brain === 'routine';
    this.legs.visible = !sitting;
    this.group.position.y = sitting ? -0.35 : 0;
    this.legs.rotation.x = Math.sin(this.walkT) * 0.15 * Math.min(1, moving);
    const puff = this.brain === 'standoff' ? 1.12 : 1;
    this.torso.scale.set(puff, 1, puff);
    this.group.rotation.x = this.windup > 0 ? -0.18 : this.brain === 'down' ? -1.4 : 0;
    // Zoli sways. Always.
    if (this.card.type === 'insane') this.group.rotation.z = Math.sin(performance.now() / 700) * 0.04;
    this.body.setNextKinematicTranslation({ x: this.group.position.x, y: this.group.position.y, z: this.group.position.z });
  }

  toSave(): NpcSave {
    return { mood: this.mood, like: this.like, respect: this.respect, fear: this.fear, memories: this.memories, esc: this.esc, health: this.health, awayUntil: this.awayUntil };
  }

  load(s: NpcSave) {
    Object.assign(this, s);
  }
}
