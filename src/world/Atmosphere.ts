import * as THREE from 'three';
import type { GameClock } from '../core/GameClock';
import type { CourtyardBuild } from './Courtyard';
import { lerp } from '../core/rng';
import { Sky } from './Sky';

interface Key { h: number; sky: string; fog: string; sun: string; sunI: number; hemiI: number; fogFar: number; night: number }

/** Day: too bright, too empty. Golden hour: warm. Night: lamps, TV glow, fog. 3 AM: almost silent. */
const KEYS: Key[] = [
  { h: 0, sky: '#0b1220', fog: '#0d1422', sun: '#6a7aa8', sunI: 0.12, hemiI: 0.18, fogFar: 70, night: 1 },
  { h: 4.5, sky: '#0a0f1a', fog: '#0c111c', sun: '#5a6a98', sunI: 0.08, hemiI: 0.14, fogFar: 55, night: 1 },
  { h: 6, sky: '#7d8fb0', fog: '#c2a59a', sun: '#ffc9a0', sunI: 1.2, hemiI: 0.5, fogFar: 130, night: 0.3 },
  { h: 9, sky: '#4f8fc0', fog: '#cfdde0', sun: '#fff6e8', sunI: 2.6, hemiI: 0.9, fogFar: 220, night: 0 },
  { h: 15, sky: '#4a8cc2', fog: '#d4dfdf', sun: '#fff2dc', sunI: 2.6, hemiI: 0.9, fogFar: 220, night: 0 },
  { h: 18, sky: '#6f8fb4', fog: '#e8b88c', sun: '#ffb46a', sunI: 2.2, hemiI: 0.65, fogFar: 170, night: 0.1 },
  { h: 20, sky: '#3c4a78', fog: '#c87a5c', sun: '#ff7a4a', sunI: 0.9, hemiI: 0.4, fogFar: 120, night: 0.5 },
  { h: 21.5, sky: '#1a2236', fog: '#1a2030', sun: '#6a7aa8', sunI: 0.15, hemiI: 0.22, fogFar: 85, night: 1 },
  { h: 24, sky: '#0b1220', fog: '#0d1422', sun: '#6a7aa8', sunI: 0.12, hemiI: 0.18, fogFar: 70, night: 1 },
];

export class Atmosphere {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  private fog: THREE.Fog;
  night = 0;
  private c1 = new THREE.Color();
  private c2 = new THREE.Color();
  private sky: Sky;
  private zen = new THREE.Color();
  private hor = new THREE.Color();
  private sunDir = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private world: CourtyardBuild) {
    this.hemi = new THREE.HemisphereLight('#cfe3ff', '#6b5a3e', 0.8);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff2dc', 2.5);
    this.sun.castShadow = true;
    this.setShadowQuality(4096, 34);
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target);
    this.fog = new THREE.Fog('#cfdcd4', 10, 200);
    scene.fog = this.fog;
    scene.background = new THREE.Color('#8ccad2');
    this.sky = new Sky(scene);
  }

  private shadowRange = 34;

  /** Shadow map resolution and the half-size of the box around the player it covers. */
  setShadowQuality(mapSize: number, range: number) {
    this.shadowRange = range;
    this.sun.shadow.mapSize.set(mapSize, mapSize);
    const s = this.sun.shadow.camera;
    s.left = -range; s.right = range; s.top = range; s.bottom = -range; s.near = 1; s.far = 220;
    s.updateProjectionMatrix();
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null as unknown as THREE.WebGLRenderTarget;
  }

  private snapped = new THREE.Vector3();
  private lightQ = new THREE.Quaternion();

  update(clock: GameClock, focus: THREE.Vector3, t: number, cam?: THREE.Vector3) {
    const h = clock.hour;
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const f = Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h)));
    const mix = (x: string, y: string) => this.c1.set(x).lerp(this.c2.set(y), f).clone();
    (this.scene.background as THREE.Color).copy(mix(a.sky, b.sky));
    this.fog.color.copy(mix(a.fog, b.fog));
    this.fog.far = lerp(a.fogFar, b.fogFar, f);
    this.fog.near = this.fog.far * 0.12;
    this.sun.color.copy(mix(a.sun, b.sun));
    this.sun.intensity = lerp(a.sunI, b.sunI, f) * 1.5;
    this.hemi.intensity = lerp(a.hemiI, b.hemiI, f) * 1.4;
    this.night = lerp(a.night, b.night, f);

    // Sun arc: low and long-shadowed at golden hour; at night it's the moon.
    const dayT = ((h - 6) / 15) * Math.PI;
    const isDay = h >= 6 && h < 21;
    const elev = isDay ? Math.max(0.12, Math.sin(dayT)) : 0.6;
    const az = isDay ? lerp(-1.2, 1.9, (h - 6) / 15) : 0.8;
    const dir = new THREE.Vector3(Math.cos(az) * Math.cos(Math.asin(elev)), elev, Math.sin(az) * Math.cos(Math.asin(elev))).multiplyScalar(80);
    // Follow the player, but snap to whole shadow-map texels in light space so shadow
    // edges don't swim and crawl as you walk.
    const texel = (this.shadowRange * 2) / this.sun.shadow.mapSize.x;
    const look = new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
    this.lightQ.setFromRotationMatrix(look);
    const inv = this.lightQ.clone().invert();
    this.snapped.copy(focus).applyQuaternion(inv);
    this.snapped.x = Math.round(this.snapped.x / texel) * texel;
    this.snapped.y = Math.round(this.snapped.y / texel) * texel;
    this.snapped.applyQuaternion(this.lightQ);
    this.sun.position.copy(this.snapped).add(dir);
    this.sun.target.position.copy(this.snapped);

    this.zen.copy(mix(a.sky, b.sky));
    this.hor.copy(this.fog.color);
    this.sunDir.copy(dir).normalize();
    this.sky.update(cam ?? focus, { zenith: this.zen, horizon: this.hor, sunDir: this.sunDir, sunCol: this.sun.color, night: this.night, t });

    // Lamps, windows and the ABC neon come alive at night.
    const n = this.night;
    // Lamps switch on at dusk, not by fraction of daylight.
    const lampsOn = Math.max(0, Math.min(1, (n - 0.35) / 0.3));
    this.world.lampLights.forEach((l) => (l.intensity = lampsOn * 35));
    this.world.lampGlass.forEach((m) => (m.emissiveIntensity = lampsOn * 1.6));
    // TV flicker in some windows
    const flicker = 0.85 + Math.sin(t * 13) * 0.05 + Math.sin(t * 7.3) * 0.08;
    this.world.windowMats.forEach((m) => (m.emissiveIntensity = n * 1.1 * flicker));
    // The neon is never fully right.
    const neonBroken = Math.sin(t * 3.1) > 0.97 || Math.sin(t * 17.7) > 0.995;
    this.world.neon.emissiveIntensity = neonBroken ? 0.2 : 0.6 + n * 1.6;
    this.world.abcLight.intensity = 6 + n * 6;
  }
}
