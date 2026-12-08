import * as THREE from 'three';
import { Physics, RAPIER } from './Physics';
import { ITEMS } from '../data/items';
import type { Stack } from '../player/PlayerState';
import { itemModel, itemHalfExtents, itemCenterOffset } from '../art/itemModels';

export interface Prop {
  id: number;
  stack: Stack;
  mesh: THREE.Object3D;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  /** Seconds since thrown; >0 means it's a live projectile. */
  flying: number;
}

/**
 * Anything movable you can pick up, swing or throw (design §9). Rapier dynamic bodies.
 * Durability lives on the Stack so it survives being picked up and thrown again.
 */
export class Props {
  list: Prop[] = [];
  private nextId = 1;

  constructor(private scene: THREE.Scene, private physics: Physics) {}

  spawn(stack: Stack, pos: THREE.Vector3, vel?: THREE.Vector3): Prop {
    const def = ITEMS[stack.id];
    const mesh = itemModel(stack.id);
    this.scene.add(mesh);
    const half = itemHalfExtents(stack.id);
    const center = itemCenterOffset(stack.id);
    const body = this.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setLinearDamping(0.2).setAngularDamping(0.4).setCcdEnabled(true),
    );
    const collider = this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(center.x, center.y, center.z)
        .setDensity(def?.twoHanded ? 60 : 300).setRestitution(0.2).setFriction(0.8),
      body,
    );
    const id = this.nextId++;
    this.physics.setOwner(collider, { kind: 'prop', id });
    if (vel) {
      body.setLinvel(vel, true);
      body.setAngvel({ x: Math.random() * 8, y: Math.random() * 8, z: Math.random() * 4 }, true);
    }
    const p: Prop = { id, stack, mesh, body, collider, flying: vel ? 0.001 : 0 };
    this.list.push(p);
    return p;
  }

  get(id: number) {
    return this.list.find((p) => p.id === id);
  }

  remove(p: Prop) {
    this.scene.remove(p.mesh);
    this.physics.world.removeRigidBody(p.body);
    this.list = this.list.filter((q) => q !== p);
  }

  update(dt: number) {
    for (const p of this.list) {
      const t = p.body.translation();
      const r = p.body.rotation();
      p.mesh.position.set(t.x, t.y, t.z);
      p.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      if (p.flying > 0) {
        p.flying += dt;
        const v = p.body.linvel();
        if (p.flying > 3 || Math.hypot(v.x, v.y, v.z) < 1.5) p.flying = 0;
      }
      // Fell through the world? Put it back on the ground.
      if (t.y < -5) p.body.setTranslation({ x: t.x, y: 1, z: t.z }, true);
    }
  }
}
