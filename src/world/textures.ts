import * as THREE from 'three';

/** Procedural facade textures so gray boxes already read as panel blocks from the reference photos. */

export interface FacadeStyle {
  wall: string;
  /** Second wall color for vertical stripes (oxblood panels, brick side). */
  stripe?: string;
  stripeEvery?: number;
  balcony?: string;
  floors: number;
  cols: number;
}

const rand = (seed: { s: number }) => {
  seed.s = (seed.s * 16807) % 2147483647;
  return seed.s / 2147483647;
};

/** Returns a color map and an emissive map (lit windows at night). */
export function facadeTextures(style: FacadeStyle, seedNum = 1) {
  const W = 512;
  const H = Math.max(256, Math.round((512 * style.floors) / style.cols) * 2);
  const seed = { s: seedNum * 9973 + 7 };
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const e = document.createElement('canvas');
  e.width = W; e.height = H;
  const ge = e.getContext('2d')!;
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);

  g.fillStyle = style.wall; g.fillRect(0, 0, W, H);
  const cw = W / style.cols;
  const fh = H / style.floors;
  if (style.stripe) {
    g.fillStyle = style.stripe;
    for (let x = 0; x < style.cols; x++) if (x % (style.stripeEvery ?? 3) === 0) g.fillRect(x * cw, 0, cw * 0.5, H);
  }
  // Panel seams
  g.strokeStyle = 'rgba(0,0,0,0.12)';
  g.lineWidth = 2;
  for (let y = 0; y <= style.floors; y++) { g.beginPath(); g.moveTo(0, y * fh); g.lineTo(W, y * fh); g.stroke(); }
  for (let x = 0; x <= style.cols; x++) { g.beginPath(); g.moveTo(x * cw, 0); g.lineTo(x * cw, H); g.stroke(); }
  // Stains and rust streaks
  for (let i = 0; i < 60; i++) {
    const x = rand(seed) * W, y = rand(seed) * H;
    g.fillStyle = `rgba(40,30,20,${0.04 + rand(seed) * 0.08})`;
    g.fillRect(x, y, 2 + rand(seed) * 4, 20 + rand(seed) * 120);
  }
  // Windows
  for (let fy = 0; fy < style.floors; fy++) {
    for (let fx = 0; fx < style.cols; fx++) {
      const x = fx * cw + cw * 0.22, y = fy * fh + fh * 0.25;
      const w = cw * 0.56, h = fh * 0.5;
      const curtain = rand(seed);
      g.fillStyle = curtain < 0.25 ? '#d9b84a' : curtain < 0.35 ? '#8a3b2a' : '#1c2a33';
      g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(255,255,255,0.15)';
      g.fillRect(x, y, w, 3);
      g.strokeStyle = '#ddd'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
      g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.stroke();
      if (rand(seed) < 0.35) {
        const tv = rand(seed) < 0.3;
        ge.fillStyle = tv ? '#5a7cff' : curtain < 0.25 ? '#ffcf5a' : '#ffb347';
        ge.fillRect(x, y, w, h);
      }
      if (style.balcony && fy < style.floors - 0 && (fx + fy) % 2 === 0) {
        g.fillStyle = style.balcony;
        g.fillRect(fx * cw + cw * 0.08, fy * fh + fh * 0.68, cw * 0.84, fh * 0.3);
      }
    }
  }
  // Ground floor grime
  const grad = g.createLinearGradient(0, H - fh, 0, H);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(30,25,20,0.35)');
  g.fillStyle = grad; g.fillRect(0, H - fh, W, fh);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emissive = new THREE.CanvasTexture(e);
  emissive.colorSpace = THREE.SRGBColorSpace;
  return { map, emissive };
}

export function signTexture(text: string, color = '#ff3355', bg = '#111') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.font = 'bold 96px Arial Black, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = color; g.shadowBlur = 24;
  g.fillStyle = color; g.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function noiseTexture(base: string, speck: string, n = 4000, size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  g.fillStyle = speck;
  for (let i = 0; i < n; i++) {
    g.globalAlpha = Math.random() * 0.4;
    g.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
