import * as THREE from 'three';

/**
 * Sky dome: zenith-to-horizon gradient, a soft sun glow, slow fbm clouds, stars at night, and a
 * ring of far-off panel blocks on the horizon (other parts of the estate) with lit windows at night.
 * Everything follows the camera so it's always "infinitely" far away.
 */
export class Sky {
  readonly group = new THREE.Group();
  private mat: THREE.ShaderMaterial;
  private skyline: THREE.MeshBasicMaterial;
  private skylineWin: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        zenith: { value: new THREE.Color('#5f9fc4') },
        horizon: { value: new THREE.Color('#cfdcd4') },
        sunDir: { value: new THREE.Vector3(0, 1, 0) },
        sunCol: { value: new THREE.Color('#fff2dc') },
        night: { value: 0 },
        time: { value: 0 },
        cloudCol: { value: new THREE.Color('#ffffff') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 zenith, horizon, sunDir, sunCol, cloudCol;
        uniform float night, time;
        varying vec3 vDir;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
        }
        float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
        void main() {
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.0);
          vec3 col = mix(horizon, zenith, pow(h, 0.55));
          // Below the horizon: haze colour, so the ground never shows a seam.
          col = d.y < 0.0 ? horizon * 0.92 : col;
          // Sun: tight disc + wide warm glow (the glow also tints the haze).
          float s = max(dot(d, normalize(sunDir)), 0.0);
          float day = 1.0 - night;
          col += sunCol * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.35 + pow(s, 3.0) * 0.12) * day;
          // Moon at night: a small cool disc.
          col += vec3(0.75, 0.8, 0.95) * pow(s, 2500.0) * 3.0 * night;
          // Clouds: projected onto a flat layer, drifting.
          if (d.y > 0.0) {
            vec2 uv = d.xz / (d.y + 0.12) * 1.6 + vec2(time * 0.006, time * 0.002);
            float c = fbm(uv);
            c = smoothstep(0.52, 0.78, c) * smoothstep(0.0, 0.18, d.y);
            float lit = 0.75 + 0.25 * pow(s, 4.0);
            vec3 cc = mix(cloudCol * lit, horizon * 0.6, 0.25);
            col = mix(col, cc, c * mix(0.85, 0.35, night));
            // Stars.
            vec2 sp = floor(d.xz / (d.y + 0.3) * 260.0);
            float st = step(0.9965, hash(sp)) * (0.6 + 0.4 * sin(time * 2.0 + hash(sp + 3.0) * 40.0));
            col += vec3(st) * night * smoothstep(0.05, 0.4, d.y) * (1.0 - c);
          }
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), this.mat);
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.group.add(dome);

    // Distant estate: a ring of slab and tower silhouettes just above the horizon.
    this.skyline = new THREE.MeshBasicMaterial({ color: '#9aa7a6', fog: false, depthWrite: false });
    this.skylineWin = new THREE.MeshBasicMaterial({ map: windowsTexture(), transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
    const rnd = mulberry(7);
    const R = 270;
    for (let a = 0; a < Math.PI * 2; a += 0.05 + rnd() * 0.12) {
      if (rnd() < 0.22) continue;
      const tower = rnd() < 0.3;
      const w = tower ? 14 + rnd() * 8 : 40 + rnd() * 50;
      const hgt = tower ? 40 + rnd() * 25 : 18 + rnd() * 16;
      const r = R - rnd() * 30;
      const geo = new THREE.PlaneGeometry(w, hgt);
      geo.translate(0, hgt / 2 - 6, 0);
      const m = new THREE.Mesh(geo, this.skyline);
      m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      m.lookAt(0, 0, 0);
      m.renderOrder = -9;
      this.group.add(m);
      const wg = geo.clone();
      const uv = wg.attributes.uv as THREE.BufferAttribute;
      const floors = Math.round(hgt / 2.8), cols = Math.round(w / 3.2), ox = Math.floor(rnd() * 32) / 32;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * cols / 32 + ox, uv.getY(i) * floors / 32);
      const win = new THREE.Mesh(wg, this.skylineWin);
      win.position.copy(m.position).multiplyScalar(0.995);
      win.quaternion.copy(m.quaternion);
      win.renderOrder = -8;
      this.group.add(win);
    }
    scene.add(this.group);
  }

  update(cam: THREE.Vector3, p: { zenith: THREE.Color; horizon: THREE.Color; sunDir: THREE.Vector3; sunCol: THREE.Color; night: number; t: number }) {
    this.group.position.set(cam.x, 0, cam.z);
    const u = this.mat.uniforms;
    u.zenith.value.copy(p.zenith);
    u.horizon.value.copy(p.horizon);
    u.sunDir.value.copy(p.sunDir);
    u.sunCol.value.copy(p.sunCol);
    u.night.value = p.night;
    u.time.value = p.t;
    // Clouds: white by day, warm at dusk, dark grey-blue at night.
    u.cloudCol.value.copy(p.horizon).lerp(new THREE.Color('#ffffff'), 0.55 * (1 - p.night)).multiplyScalar(1 - p.night * 0.6);
    // Skyline sits in the haze: a slightly darker, cooler version of the horizon colour.
    this.skyline.color.copy(p.horizon).multiplyScalar(0.78 - p.night * 0.25).lerp(new THREE.Color('#5c6670'), 0.12);
    this.skylineWin.opacity = p.night;
  }
}

function windowsTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const rnd = mulberry(3);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      if (rnd() > 0.3) continue;
      const warm = rnd() < 0.8;
      g.fillStyle = warm ? `rgba(255,${190 + rnd() * 40 | 0},${110 + rnd() * 60 | 0},${0.5 + rnd() * 0.4})` : 'rgba(150,190,255,0.6)';
      g.fillRect(x * 8 + 2, y * 8 + 2, 4, 4);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  return t;
}

function mulberry(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
