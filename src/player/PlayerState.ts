import { ITEMS } from '../data/items';
import { clamp } from '../core/rng';

export interface Stack {
  id: string;
  /** Remaining uses (cigarettes in a pack, sips in a beer). */
  uses: number;
  /** Times it has been hit with (durability). */
  wear: number;
}

export const POCKET_SLOTS = 6;

/** Everything about you that conditions and effects can read or change. */
export class PlayerState {
  money = 3000;
  debt = 0;
  health = 100;
  stamina = 100;
  /** 0 sober … 6+ wasted. Fractional so a beer is three sips. */
  drunk = 0;
  /** 0 … 3+ overwired. */
  wired = 0;
  calm = 0;
  fists = false;
  blocking = false;
  hands: Stack | null = null;
  pockets: Stack[] = [];
  flags = new Set<string>();
  /** Bruises etc. Reset each morning. */
  hurtToday = false;

  static stack(id: string): Stack {
    return { id, uses: ITEMS[id]?.uses ?? 1, wear: 0 };
  }

  get holding(): string | null {
    return this.hands?.id ?? null;
  }

  get carrying(): boolean {
    return !!this.hands && !!ITEMS[this.hands.id]?.twoHanded;
  }

  get drunkLevel(): 'sober' | 'tipsy' | 'drunk' | 'wasted' {
    if (this.drunk >= 6) return 'wasted';
    if (this.drunk >= 3) return 'drunk';
    if (this.drunk >= 1) return 'tipsy';
    return 'sober';
  }

  has(id: string) {
    return this.hands?.id === id || this.pockets.some((s) => s.id === id);
  }

  count(id: string) {
    return (this.hands?.id === id ? 1 : 0) + this.pockets.filter((s) => s.id === id).length;
  }

  /** Put a new item into your hands, or a pocket if hands are full. Returns false if nowhere to put it. */
  give(id: string): boolean {
    const s = PlayerState.stack(id);
    if (ITEMS[id]?.twoHanded) {
      if (this.hands) {
        if (ITEMS[this.hands.id]?.twoHanded) return false;
        if (this.pockets.length >= POCKET_SLOTS) return false;
        this.pockets.push(this.hands);
      }
      this.hands = s;
      return true;
    }
    if (!this.hands) { this.hands = s; return true; }
    if (this.pockets.length < POCKET_SLOTS) { this.pockets.push(s); return true; }
    return false;
  }

  /** Remove one of an item, preferring pockets so you keep what you're holding. */
  take(id: string): boolean {
    const i = this.pockets.findIndex((s) => s.id === id);
    if (i >= 0) { this.pockets.splice(i, 1); return true; }
    if (this.hands?.id === id) { this.hands = null; return true; }
    return false;
  }

  /** Mouse wheel: rotate hands through pockets. Cases can't go in pockets. */
  cycle(dir: 1 | -1) {
    if (this.carrying) return;
    const all = this.hands ? [this.hands, ...this.pockets] : [...this.pockets];
    if (all.length === 0) return;
    if (!this.hands) { this.hands = this.pockets.shift() ?? null; return; }
    if (dir === 1) all.push(all.shift()!); else all.unshift(all.pop()!);
    this.hands = all[0];
    this.pockets = all.slice(1);
  }

  /** Take one cigarette from a pack (used for offering). */
  takeOneCigarette(): boolean {
    const pack = this.hands?.id === 'cigarettes' ? this.hands : this.pockets.find((s) => s.id === 'cigarettes');
    if (!pack) return false;
    pack.uses -= 1;
    if (pack.uses <= 0) this.take('cigarettes');
    return true;
  }

  applyStat(name: string, delta?: number, set?: number) {
    const v = (cur: number) => (set !== undefined ? set : cur + (delta ?? 0));
    switch (name) {
      case 'drunk': this.drunk = clamp(v(this.drunk), 0, 9); break;
      case 'wired': this.wired = clamp(v(this.wired), 0, 5); break;
      case 'calm': this.calm = clamp(v(this.calm), 0, 3); break;
      case 'health': this.health = clamp(v(this.health), 1, 100); break;
      case 'money': this.money = Math.max(0, Math.round(v(this.money))); break;
    }
  }

  /** Called every frame: things wear off. */
  tick(dt: number, gameHoursPerSecond: number) {
    const hours = dt * gameHoursPerSecond;
    this.drunk = Math.max(0, this.drunk - hours * 0.5);
    this.wired = Math.max(0, this.wired - hours * 0.8);
    this.calm = Math.max(0, this.calm - hours * 2);
    if (!this.blocking) this.stamina = Math.min(100, this.stamina + dt * 25);
    this.health = Math.min(100, this.health + dt * 0.4);
  }

  toJSON() {
    return {
      money: this.money, debt: this.debt, health: this.health, drunk: this.drunk, wired: this.wired,
      hands: this.hands, pockets: this.pockets, flags: [...this.flags],
    };
  }

  load(d: ReturnType<PlayerState['toJSON']>) {
    Object.assign(this, { money: d.money, debt: d.debt, health: d.health, drunk: d.drunk, wired: d.wired, hands: d.hands, pockets: d.pockets });
    this.flags = new Set(d.flags);
  }
}
