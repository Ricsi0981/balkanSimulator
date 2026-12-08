import * as THREE from 'three';
import { Physics, RAPIER } from '../world/Physics';
import { Input } from '../core/Input';
import { PlayerState } from './PlayerState';
import { clamp, lerp } from '../core/rng';

/**
 * First-person controller (design §3). Direct and snappy: starts and stops almost instantly.
 * Eye height 1.7 m, walk 2.5 m/s, jog 5 m/s, backwards slower, 85° FOV, no mouse smoothing.
 */
export const SETTINGS = {
  fov: 85,
  sensitivity: 0.0022,
  headBob: true,
};

const EYE = 1.7;
const RADIUS = 0.3;
const HALF = (EYE + 0.1) / 2 - RADIUS; // capsule half-height so the top sits just above the eyes
const WALK = 2.5;
const JOG = 5;
const BACK_MULT = 0.65;
const ACCEL = 30;
const JUMP_V = 4.6;
const GRAVITY = 14;

export class PlayerController {
  readonly camera: THREE.PerspectiveCamera;
  yaw = 0;
  pitch = 0;
  body!: RAPIER.RigidBody;
  collider!: RAPIER.Collider;
  private cc!: RAPIER.KinematicCharacterController;
  private vel = new THREE.Vector3();
  private vy = 0;
  grounded = true;
  /** Fired on each footfall (run = sprinting). */
  onStep: ((run: boolean) => void) | null = null;
  private bobT = 0;
  /** A gentle pull toward whoever you're talking to (never locks the view). */
  lookTarget: THREE.Vector3 | null = null;
  private glanceT = 0;

  glanceAt(p: THREE.Vector3, seconds = 1.2) {
    this.lookTarget = p.clone();
    this.glanceT = seconds;
  }
  /** Small camera kick for hits (combat stub, step 2 builds on it). */
  private punch = new THREE.Vector2();
  // Game feel: landing dip (spring), strafe lean, jog FOV kick.
  private dip = 0;
  private dipV = 0;
  private lean = 0;
  private fovKick = 0;
  /** This frame's mouse movement, for the hands to lag behind. */
  readonly lookDelta = new THREE.Vector2();
  frozen = false;

  constructor(private physics: Physics, private input: Input, private state: PlayerState) {
    this.camera = new THREE.PerspectiveCamera(SETTINGS.fov, innerWidth / innerHeight, 0.05, 400);
    this.camera.rotation.order = 'YXZ';
  }

  spawn(pos: THREE.Vector3, yaw: number) {
    const w = this.physics.world;
    if (!this.body) {
      this.body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x, pos.y + HALF + RADIUS, pos.z));
      this.collider = w.createCollider(RAPIER.ColliderDesc.capsule(HALF, RADIUS), this.body);
      this.physics.setOwner(this.collider, { kind: 'player' });
      this.cc = w.createCharacterController(0.02);
      this.cc.enableAutostep(0.35, 0.2, false);
      this.cc.enableSnapToGround(0.3);
      this.cc.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
      this.cc.setApplyImpulsesToDynamicBodies(true);
    } else {
      this.body.setTranslation({ x: pos.x, y: pos.y + HALF + RADIUS, z: pos.z }, true);
      this.body.setNextKinematicTranslation({ x: pos.x, y: pos.y + HALF + RADIUS, z: pos.z });
    }
    this.yaw = yaw;
    this.pitch = 0;
    this.vel.set(0, 0, 0);
    this.vy = 0;
  }

  /** Feet position. */
  get position(): THREE.Vector3 {
    const t = this.body.translation();
    return new THREE.Vector3(t.x, t.y - HALF - RADIUS, t.z);
  }

  get eye(): THREE.Vector3 {
    return this.camera.position.clone();
  }

  forward(): THREE.Vector3 {
    return new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
  }

  kick(strength: number) {
    this.punch.set((Math.random() - 0.5) * strength, strength);
  }

  update(dt: number) {
    const s = this.state;
    // ----- Look -----
    if (!this.frozen) {
      this.yaw -= this.input.mouseDX * SETTINGS.sensitivity;
      this.pitch -= this.input.mouseDY * SETTINGS.sensitivity;
    }
    this.pitch = clamp(this.pitch, -1.45, 1.45);
    this.glanceT -= dt;
    if (Math.abs(this.input.mouseDX) + Math.abs(this.input.mouseDY) > 2) this.glanceT = 0; // you're in control
    if (this.lookTarget && this.glanceT > 0) {
      // When someone walks up and talks, glance at them once; any mouse movement cancels it.
      const d = this.lookTarget.clone().sub(this.camera.position);
      const targetYaw = Math.atan2(-d.x, -d.z);
      let diff = targetYaw - this.yaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (Math.abs(diff) < 2.2) this.yaw += diff * Math.min(1, dt * 3);
    }

    // ----- Move -----
    const f = (this.input.held('KeyW') ? 1 : 0) - (this.input.held('KeyS') ? 1 : 0);
    const r = (this.input.held('KeyD') ? 1 : 0) - (this.input.held('KeyA') ? 1 : 0);
    let speed = this.input.held('ShiftLeft') || this.input.held('ShiftRight') ? JOG : WALK;
    if (s.carrying) speed = WALK * 0.85; // a case: walking speed only
    if (s.drunkLevel === 'drunk') speed *= 0.92;
    if (s.health < 40) speed *= 0.85;
    const wish = new THREE.Vector3(r, 0, -f);
    if (wish.lengthSq() > 0) wish.normalize();
    if (f < 0) wish.multiplyScalar(BACK_MULT);
    wish.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).multiplyScalar(this.frozen ? 0 : speed);
    // Drunk drift
    if (s.drunk >= 3) {
      const t = performance.now() / 1000;
      wish.x += Math.sin(t * 0.7) * 0.25 * (s.drunk - 2);
      wish.z += Math.cos(t * 0.53) * 0.25 * (s.drunk - 2);
    }
    const a = Math.min(1, ACCEL * dt);
    this.vel.x = lerp(this.vel.x, wish.x, a);
    this.vel.z = lerp(this.vel.z, wish.z, a);

    if (this.grounded && this.input.pressed('Space') && !this.frozen && !s.carrying) this.vy = JUMP_V;
    this.vy -= GRAVITY * dt;

    const desired = { x: this.vel.x * dt, y: this.vy * dt, z: this.vel.z * dt };
    this.cc.computeColliderMovement(this.collider, desired);
    const mv = this.cc.computedMovement();
    const wasGrounded = this.grounded;
    const fallV = this.vy;
    this.grounded = this.cc.computedGrounded();
    // Landing: knees take the hit, harder falls dip deeper.
    if (this.grounded && !wasGrounded && fallV < -2) { this.dipV -= Math.min(2.2, -fallV * 0.28); this.onStep?.(true); }
    if (this.grounded && this.vy < 0) this.vy = 0;
    const t = this.body.translation();
    this.body.setNextKinematicTranslation({ x: t.x + mv.x, y: t.y + mv.y, z: t.z + mv.z });

    // ----- Camera -----
    const moving = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded) {
      const before = Math.floor(this.bobT / Math.PI);
      this.bobT += dt * moving * 2.6;
      if (Math.floor(this.bobT / Math.PI) !== before && moving > 0.5) this.onStep?.(moving > WALK * 1.2);
    }
    const amp = Math.min(1.4, moving / WALK);
    // Bob: a dip on each footfall (|sin|) plus a slow side-to-side as weight moves foot to foot.
    const bob = SETTINGS.headBob ? -Math.abs(Math.sin(this.bobT)) * 0.045 * amp + 0.022 * amp : 0;
    const side = SETTINGS.headBob ? Math.cos(this.bobT) * 0.018 * amp : 0;
    // Dip spring
    this.dipV += (-this.dip * 90 - this.dipV * 12) * dt;
    this.dip += this.dipV * dt;
    const feetY = t.y + mv.y - HALF - RADIUS;
    const rightX = Math.cos(this.yaw), rightZ = -Math.sin(this.yaw);
    this.camera.position.set(t.x + mv.x + rightX * side, feetY + EYE + bob + this.dip * 0.12, t.z + mv.z + rightZ * side);
    this.lookDelta.set(this.frozen ? 0 : this.input.mouseDX, this.frozen ? 0 : this.input.mouseDY);

    this.punch.multiplyScalar(Math.max(0, 1 - dt * 10));
    let sway = 0, swayP = 0;
    if (s.drunk >= 1) {
      const tt = performance.now() / 1000;
      const k = Math.min(1, s.drunk / 6) * 0.06;
      sway = Math.sin(tt * 0.9) * k;
      swayP = Math.sin(tt * 1.3) * k * 0.5;
    }
    // Lean slightly into strafes; a touch of roll with the step rhythm.
    this.lean += ((this.frozen ? 0 : -r) * 0.018 - this.lean) * Math.min(1, dt * 6);
    const stepRoll = SETTINGS.headBob ? Math.cos(this.bobT) * 0.004 * amp : 0;
    this.camera.rotation.set(this.pitch + this.punch.y * 0.05 + swayP + this.dip * 0.03, this.yaw + this.punch.x * 0.05, sway * 0.6 + this.lean + stepRoll);
    this.fovKick += ((moving > WALK * 1.3 ? 5 : 0) - this.fovKick) * Math.min(1, dt * 4);
    this.camera.fov = SETTINGS.fov + this.fovKick + (s.wired >= 1 ? Math.min(8, s.wired * 3) : 0);
    this.camera.updateProjectionMatrix();
  }
}
