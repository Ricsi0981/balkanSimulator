import type { HardCutDef } from '../dialogue/types';
import type { Hud } from '../ui/Hud';
import type { Rules } from './Rules';
import type { Npc } from '../npc/Npc';
import type { GameClock } from '../core/GameClock';
import hardcuts from '../data/hardcuts.json';

export const HARDCUTS = hardcuts as Record<string, HardCutDef>;

export interface HardCutDeps {
  hud: Hud;
  rules: Rules;
  clock: GameClock;
  npcs: Npc[];
  teleport: (spot: string) => void;
  freeze: (on: boolean) => void;
  afterWake: (def: HardCutDef) => void;
}

/**
 * Say yes to something stupid → instant black, no fade → you are in the consequences (design §12).
 * Nothing explicit is shown. The joke is the gap. Each leaves proof, and people's versions disagree.
 */
export class HardCuts {
  running = false;

  constructor(private d: HardCutDeps) {}

  async run(id: string) {
    const def = HARDCUTS[id] ?? HARDCUTS.generic;
    if (this.running) return;
    this.running = true;
    this.d.freeze(true);
    await this.d.hud.hardCut(def.card);
    this.d.clock.advanceTo(def.hour);
    this.d.teleport(def.wake);
    const res = this.d.rules.apply(def.do, null);
    // Proof and rumors: "npc:kind:tag" seeds memories, so people tell you what happened.
    for (const ev of def.events ?? []) {
      const [npcId, kind, tag] = ev.split(':');
      const targets = npcId === '*' ? this.d.npcs : this.d.npcs.filter((n) => n.id === npcId);
      for (const n of targets) n.remember(tag, kind as 'self' | 'saw' | 'heard', this.d.clock.day, true, kind === 'heard' ? 1 : 0);
    }
    this.d.hud.endHardCut();
    this.d.freeze(false);
    res.notes.forEach((n, i) => setTimeout(() => this.d.hud.toast(n), 600 + i * 400));
    if (def.wakeLine) setTimeout(() => this.d.hud.bark(def.wakeLine!.speaker, def.wakeLine!.text, 5), 500);
    this.d.afterWake(def);
    this.running = false;
  }
}
