import { loadQuality, type QualityLevel } from './core/Quality';
import { Game } from './core/Game';
import { Save } from './core/Save';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const startEl = document.getElementById('start')!;
const pauseEl = document.getElementById('pause')!;
const playBtn = document.getElementById('play') as HTMLButtonElement;

const game = new Game(canvas);
playBtn.textContent = 'Loading…';
playBtn.disabled = true;

// Signs and labels are drawn to canvases at init, so the fonts must be ready first.
const fontsReady = Promise.all(['700 40px Oswald', '500 40px Oswald', '500 20px "Barlow Semi Condensed"'].map((f) => document.fonts.load(f))).catch(() => []);

fontsReady.then(() => game.init()).then(() => {
  playBtn.textContent = Save.load() ? 'Continue' : 'Click to play';
  playBtn.disabled = false;
  game.applyQuality(loadQuality());
  game.run();
});

playBtn.onclick = () => {
  startEl.classList.add('hidden');
  game.start();
};
document.getElementById('newgame')!.onclick = () => { Save.wipe(); location.reload(); };
document.getElementById('resume')!.onclick = () => { pauseEl.classList.add('hidden'); game.setPaused(false); };
document.getElementById('reset')!.onclick = () => { Save.wipe(); location.reload(); };

const fov = document.getElementById('fov') as HTMLInputElement;
const bob = document.getElementById('bob') as HTMLInputElement;
const apply = () => {
  document.getElementById('fov-val')!.textContent = fov.value;
  game.applySettings(Number(fov.value), bob.checked);
  localStorage.setItem('panel-settings', JSON.stringify({ fov: Number(fov.value), bob: bob.checked }));
};
try {
  const s = JSON.parse(localStorage.getItem('panel-settings') ?? 'null');
  if (s) { fov.value = String(s.fov); bob.checked = s.bob; }
} catch { /* ignore */ }
fov.oninput = apply;
const quality = document.getElementById('quality') as HTMLSelectElement;
quality.value = loadQuality();
quality.onchange = () => game.applyQuality(quality.value as QualityLevel);
bob.onchange = apply;
apply();

// Losing pointer lock = pause (unless you're typing a reply).
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (!locked && !game.input.typing && startEl.classList.contains('hidden')) {
    game.setPaused(true);
    game.autosave();
    pauseEl.classList.remove('hidden');
  }
});

// Expose for poking around in the console.
(window as unknown as { game: Game }).game = game;
