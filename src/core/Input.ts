/** Keyboard + mouse state with per-frame "pressed" edges. Pointer lock for mouse look. */
export class Input {
  private down = new Set<string>();
  private pressedSet = new Set<string>();
  private releasedSet = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  locked = false;
  /** When typing into a text box, gameplay keys are ignored. */
  typing = false;

  constructor(private el: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (this.typing) return;
      if (['Space', 'Tab', 'F3', 'F4'].includes(e.code)) e.preventDefault();
      if (!e.repeat) { this.down.add(e.code); this.pressedSet.add(e.code); }
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
      this.releasedSet.add(e.code);
    });
    el.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      const code = `Mouse${e.button}`;
      this.down.add(code); this.pressedSet.add(code);
    });
    window.addEventListener('mouseup', (e) => {
      const code = `Mouse${e.button}`;
      this.down.delete(code); this.releasedSet.add(code);
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
    window.addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.el;
      if (!this.locked) this.down.clear();
    });
    window.addEventListener('blur', () => this.down.clear());
  }

  lock() {
    this.el.requestPointerLock?.();
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  held(code: string) { return !this.typing && this.down.has(code); }
  pressed(code: string) { return !this.typing && this.pressedSet.has(code); }
  released(code: string) { return this.releasedSet.has(code); }

  /** Call at the end of every frame. */
  endFrame() {
    this.pressedSet.clear();
    this.releasedSet.clear();
    this.mouseDX = this.mouseDY = 0;
    this.wheel = 0;
  }
}
