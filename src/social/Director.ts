import type { Npc } from '../npc/Npc';
import type { PlayerState } from '../player/PlayerState';
import type { NpcType } from '../dialogue/types';
import { rand } from '../core/rng';

export interface DirectorDeps {
  npcs: Npc[];
  player: PlayerState;
  playerPos: () => import('three').Vector3;
  /** Score of the best approach line this NPC has right now (specificity), or null if none. */
  approachScore: (npc: Npc) => number | null;
  busy: () => boolean;
  startApproach: (npc: Npc) => void;
}

/**
 * The hidden Director (design §6): who approaches you, when, and why.
 * Rhythm with deliberate quiet stretches, never two insane encounters in a row,
 * reacts to your state, and prefers whoever has something specific to bring back.
 */
export class Director {
  timer = rand(20, 35); // first approach comes a bit sooner in the prototype
  last: NpcType | null = null;
  lastNpc: string | null = null;
  enabled = true;
  note = '';

  constructor(private d: DirectorDeps) {}

  update(dt: number) {
    if (!this.enabled) return;
    if (this.d.busy()) return; // the clock pauses while you're already in something
    // Carrying a case, bleeding or being drunk makes people come sooner.
    let rate = 1;
    if (this.d.player.carrying) rate *= 2;
    if (this.d.player.health < 60) rate *= 1.4;
    if (this.d.player.drunk >= 2) rate *= 1.3;
    this.timer -= dt * rate;
    if (this.timer > 0) return;

    const pos = this.d.playerPos();
    const options = this.d.npcs
      .filter((n) => n.visible && n.brain === 'routine' && !n.card.shopkeeper)
      .filter((n) => n.position.distanceTo(pos) < 40)
      .filter((n) => !(n.card.type === 'insane' && this.last === 'insane'))
      .map((n) => ({ n, s: this.d.approachScore(n) }))
      .filter((o): o is { n: Npc; s: number } => o.s !== null)
      // Payoffs first: a more specific approach line means they have something to bring back.
      .map((o) => ({ ...o, s: o.s + (o.n.id === this.lastNpc ? -2 : 0) + Math.random() * 1.5 }))
      .sort((a, b) => b.s - a.s);

    if (options.length === 0) {
      this.timer = rand(10, 20);
      this.note = 'nobody had anything to say';
      return;
    }
    const pick = options[0].n;
    this.last = pick.card.type;
    this.lastNpc = pick.id;
    this.note = `${pick.card.name} approaches (score ${options[0].s.toFixed(1)})`;
    this.d.startApproach(pick);
    // Quiet stretches are intentional: they make the estate unsettling.
    this.timer = rand(60, 120);
  }
}
