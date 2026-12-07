import * as THREE from 'three';
import { ITEMS } from '../data/items';
import type { PlayerState } from './PlayerState';

/**
 * Hands are always visible and show your state (design §3): fists, the held object,
 * a cigarette, drunken sway. Gray-box: two skin boxes and whatever you're holding.
 */
export class Hands {
  readonly group = new THREE.Group();
  private left: THREE.Mesh;
  private right: THREE.Mesh;
  private held: THREE.Mesh | null = null;
  private heldId: string | null = null;
  private action: { kind: 'swing' | 'drink' | 'throw' | 'kick' | 'offer'; t: number; dur: number } | null = null;
  private t = 0;

  constructor(camera: THREE.Camera) {
    const skin = new THREE.MeshStandardMaterial({ color: '#d7a98a', roughness: 0.8 });
    const sleeve = new THREE.MeshStandardMaterial({ color: '#2c3a5a', roughness: 0.9 });
    const mk = () => {
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.11), skin);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.45), sleeve);
      arm.position.z = 0.27;
      g.add(arm);
      return g;
    };
    this.left = mk();
    this.right = mk();
    this.group.add(this.left, this.right);
    this.group.traverse((o) => { o.renderOrder = 10; });
    camera.add(this.group);
  }

  play(kind: 'swing' | 'drink' | 'throw' | 'kick' | 'offer') {
    const dur = { swing: 0.28, drink: 0.9, throw: 0.35, kick: 0.4, offer: 0.6 }[kind];
    this.action = { kind, t: 0, dur };
  }

  update(dt: number, s: PlayerState, moving: number) {
    this.t += dt;
    // Swap the held mesh when the held item changes.
    const id = s.hands?.id ?? null;
    if (id !== this.heldId) {
      if (this.held) this.right.remove(this.held);
      this.held = null;
      this.heldId = id;
      if (id) {
        const def = ITEMS[id];
        const [x, y, z] = def?.size ?? [0.1, 0.1, 0.1];
        const k = def?.twoHanded ? 1 : Math.min(1, 0.5 / Math.max(x, y, z));
        this.held = new THREE.Mesh(
          new THREE.BoxGeometry(x * k, y * k, z * k),
          new THREE.MeshStandardMaterial({ color: def?.color ?? '#888', roughness: 0.5 }),
        );
        this.held.position.set(def?.twoHanded ? -0.17 : 0, y * k * 0.3, -0.05);
        this.right.add(this.held);
      }
    }

    const bob = Math.sin(this.t * 7) * 0.008 * Math.min(1, moving);
    const sway = s.drunk > 0 ? Math.sin(this.t * 1.1) * 0.02 * Math.min(3, s.drunk) : 0;
    const two = s.carrying;
    // Base poses
    const L = new THREE.Vector3(-0.22, -0.22, -0.42);
    const R = new THREE.Vector3(0.22, -0.22, -0.42);
    if (two) { L.set(-0.2, -0.3, -0.45); R.set(0.2, -0.3, -0.45); }
    else if (s.fists || s.blocking) {
      L.set(-0.14, -0.12 + (s.blocking ? 0.06 : 0), -0.35);
      R.set(0.14, -0.13 + (s.blocking ? 0.06 : 0), -0.33);
    } else if (!s.hands) { L.set(-0.24, -0.34, -0.38); R.set(0.24, -0.34, -0.38); }
    else { L.set(-0.26, -0.36, -0.38); }

    if (this.action) {
      this.action.t += dt;
      const p = this.action.t / this.action.dur;
      const k = Math.sin(Math.min(1, p) * Math.PI);
      switch (this.action.kind) {
        case 'swing': R.add(new THREE.Vector3(-0.12 * k, 0.05 * k, -0.3 * k)); break;
        case 'throw': R.add(new THREE.Vector3(0, 0.15 * k, -0.35 * k)); break;
        case 'drink': R.add(new THREE.Vector3(-0.18 * k, 0.2 * k, 0.05 * k)); break;
        case 'offer': R.add(new THREE.Vector3(-0.1 * k, 0.08 * k, -0.2 * k)); break;
        case 'kick': L.y -= 0.1 * k; R.y -= 0.1 * k; break;
      }
      if (this.action.kind === 'drink') this.right.rotation.x = -k * 1.2;
      if (p >= 1) { this.action = null; this.right.rotation.x = 0; }
    }

    this.left.position.copy(L).add(new THREE.Vector3(sway, bob, 0));
    this.right.position.copy(R).add(new THREE.Vector3(sway, bob, 0));
  }
}
