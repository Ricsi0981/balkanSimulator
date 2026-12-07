import * as THREE from 'three';

/** Cheap pooled smoke: cigarette wisps and exhaled clouds. World space, soft sprites. */
interface Puff { s: THREE.Sprite; v: THREE.Vector3; life: number; age: number; grow: number; alpha: number; size: number }

function softTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Smoke {
  private pool: Puff[] = [];
  private live: Puff[] = [];
  private tex = softTexture();

  constructor(private scene: THREE.Scene) {}

  emit(pos: THREE.Vector3, vel: THREE.Vector3, size: number, life: number, alpha = 0.35, grow = 1.5) {
    let p = this.pool.pop();
    if (!p) {
      const mat = new THREE.SpriteMaterial({ map: this.tex, color: '#d8d8d8', transparent: true, depthWrite: false, opacity: 0 });
      p = { s: new THREE.Sprite(mat), v: new THREE.Vector3(), life: 1, age: 0, grow: 1, alpha, size };
      p.s.renderOrder = 3;
    }
    p.s.position.copy(pos);
    p.s.scale.setScalar(size);
    p.s.material.rotation = Math.random() * Math.PI * 2;
    p.v.copy(vel);
    p.life = life;
    p.age = 0;
    p.grow = grow;
    p.alpha = alpha;
    p.size = size;
    this.scene.add(p.s);
    this.live.push(p);
  }

  /** An exhaled cloud in front of the face. */
  exhale(mouth: THREE.Vector3, forward: THREE.Vector3) {
    for (let i = 0; i < 14; i++) {
      const v = forward.clone().multiplyScalar(0.5 + Math.random() * 0.5).add(new THREE.Vector3((Math.random() - 0.5) * 0.25, 0.1 + Math.random() * 0.15, (Math.random() - 0.5) * 0.25));
      setTimeout(() => this.emit(mouth.clone(), v, 0.05, 1.8 + Math.random(), 0.16, 5), i * 35);
    }
  }

  update(dt: number) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i];
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        this.scene.remove(p.s);
        this.live.splice(i, 1);
        this.pool.push(p);
        continue;
      }
      p.v.multiplyScalar(1 - dt * 1.2);
      p.v.y += dt * 0.12; // warm smoke rises
      p.v.x += Math.sin(p.age * 3 + i) * dt * 0.05;
      p.s.position.addScaledVector(p.v, dt);
      // grow: how many times bigger it gets over its life (linear)
      p.s.scale.setScalar(p.size * (1 + p.grow * t));
      p.s.material.opacity = p.alpha * Math.sin(Math.min(1, t * 4) * Math.PI / 2) * (1 - t);
    }
  }
}
