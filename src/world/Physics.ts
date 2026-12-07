import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export type RapierNS = typeof RAPIER;
export { RAPIER };

/** What a collider belongs to, so raycasts can tell an NPC from a wall from a bottle. */
export type ColliderOwner =
  | { kind: 'static' }
  | { kind: 'npc'; id: string }
  | { kind: 'prop'; id: number }
  | { kind: 'player' }
  | { kind: 'watcher' };

export class Physics {
  world!: RAPIER.World;
  private owners = new Map<number, ColliderOwner>();

  async init() {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = 1 / 60;
  }

  step() {
    this.world.step();
  }

  setOwner(c: RAPIER.Collider, owner: ColliderOwner) {
    this.owners.set(c.handle, owner);
  }

  ownerOf(c: RAPIER.Collider | null | undefined): ColliderOwner | undefined {
    return c ? this.owners.get(c.handle) : undefined;
  }

  addStaticBox(center: THREE.Vector3Like, half: THREE.Vector3Like, rotY = 0) {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(center.x, center.y, center.z)
        .setRotation(quatY(rotY)),
    );
    const col = this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z), body);
    this.setOwner(col, { kind: 'static' });
    return col;
  }

  addStaticCylinder(center: THREE.Vector3Like, halfHeight: number, radius: number) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(center.x, center.y, center.z));
    const col = this.world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight, radius), body);
    this.setOwner(col, { kind: 'static' });
    return col;
  }

  /** First thing hit along a ray, skipping a collider (usually the caster's own). */
  raycast(from: THREE.Vector3, dir: THREE.Vector3, maxDist: number, exclude?: RAPIER.Collider) {
    const ray = new RAPIER.Ray(from, dir);
    const hit = this.world.castRay(ray, maxDist, true, undefined, undefined, exclude);
    if (!hit) return null;
    return { collider: hit.collider, toi: hit.timeOfImpact, owner: this.ownerOf(hit.collider) };
  }

  /** True if nothing static blocks the line between a and b. */
  lineOfSight(a: THREE.Vector3, b: THREE.Vector3, exclude?: RAPIER.Collider): boolean {
    const dir = b.clone().sub(a);
    const dist = dir.length();
    if (dist < 0.01) return true;
    dir.divideScalar(dist);
    const ray = new RAPIER.Ray(a, dir);
    let blocked = false;
    this.world.intersectionsWithRay(ray, dist - 0.3, true, (hit) => {
      if (this.ownerOf(hit.collider)?.kind === 'static') {
        blocked = true;
        return false;
      }
      return true;
    }, undefined, undefined, exclude);
    return !blocked;
  }
}

export function quatY(angle: number) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
  return { x: q.x, y: q.y, z: q.z, w: q.w };
}
