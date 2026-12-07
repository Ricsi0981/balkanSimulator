import * as THREE from 'three';
import type { Npc } from '../npc/Npc';
import type { Physics } from '../world/Physics';
import type { GameClock } from '../core/GameClock';

export const MAX_HOPS = 4;
const TALK_RADIUS = 7;
const SIGHT_RADIUS = 28;
const PAIR_INTERVAL = 6;
const HUB_INTERVAL = 18;

export interface GossipLog {
  t: string;
  text: string;
}

/**
 * Memory and gossip (design §7):
 * something happens → witnesses (line of sight, incl. balconies) → it spreads when people
 * talk, fastest through the bench grandmas → it mutates each retelling → it comes back as lines.
 * There is no reputation meter; this is the whole system.
 */
export class Gossip {
  private pairT = 0;
  private hubT = 0;
  log: GossipLog[] = [];

  constructor(
    private npcs: Npc[],
    private mutations: Record<string, string>,
    private physics: Physics,
    private clock: GameClock,
    private watchers: THREE.Vector3[],
  ) {}

  /** One retelling later. Unknown tags stay as they are. */
  mutate(tag: string): string {
    return this.mutations[tag] ?? tag;
  }

  /** Someone did something. Whoever saw it remembers it, and can tell others. */
  witness(tag: string, playerEye: THREE.Vector3, involved: Npc | null): string[] {
    const seen: string[] = [];
    for (const n of this.npcs) {
      if (!n.visible) continue;
      if (n === involved) {
        n.remember(tag, 'self', this.clock.day, true);
        seen.push(n.card.name);
        continue;
      }
      const head = n.headPos;
      if (head.distanceTo(playerEye) > SIGHT_RADIUS) continue;
      if (!this.physics.lineOfSight(head, playerEye, n.collider)) continue;
      n.remember(tag, 'saw', this.clock.day, true);
      seen.push(n.card.name);
    }
    // Someone is always watching from a balcony. They phone it in to the hub.
    const balcony = this.watchers.some((w) => w.distanceTo(playerEye) < 45 && this.physics.lineOfSight(w, playerEye));
    if (balcony) {
      for (const hub of this.npcs.filter((n) => n.card.gossipHub)) {
        if (seen.includes(hub.card.name)) continue;
        hub.remember(tag, 'heard', this.clock.day, true, 1, 'the balconies');
      }
      seen.push('the balconies');
    }
    this.log.unshift({ t: this.clock.label(), text: `${tag} seen by ${seen.join(', ') || 'nobody'}` });
    this.log.length = Math.min(this.log.length, 30);
    return seen;
  }

  /** Teller passes one juicy thing to listener. Returns the told tag. */
  tell(teller: Npc, listener: Npc): string | null {
    const candidates = teller.memories.filter((m) => m.spread && m.hops < MAX_HOPS);
    for (let i = candidates.length - 1; i >= 0; i--) {
      const m = candidates[i];
      const retold = this.mutate(m.tag);
      if (listener.knows(m.tag) || listener.knows(retold)) continue;
      listener.remember(retold, 'heard', this.clock.day, true, m.hops + 1, teller.card.name);
      this.log.unshift({ t: this.clock.label(), text: retold === m.tag ? `${teller.card.name} → ${listener.card.name}: "${m.tag}"` : `${teller.card.name} → ${listener.card.name}: "${m.tag}" became "${retold}"` });
      this.log.length = Math.min(this.log.length, 30);
      return retold;
    }
    return null;
  }

  update(dt: number, busy: (n: Npc) => boolean) {
    this.pairT += dt;
    this.hubT += dt;
    if (this.pairT >= PAIR_INTERVAL) {
      this.pairT = 0;
      for (const a of this.npcs) for (const b of this.npcs) {
        if (a === b || !a.visible || !b.visible || busy(a) || busy(b)) continue;
        if (a.position.distanceTo(b.position) > TALK_RADIUS) continue;
        if (Math.random() < 0.5) this.tell(a, b);
      }
    }
    // The grandma network: hubs phone around and hear everything, eventually.
    if (this.hubT >= HUB_INTERVAL) {
      this.hubT = 0;
      for (const hub of this.npcs.filter((n) => n.card.gossipHub)) {
        const others = this.npcs.filter((n) => n !== hub);
        const src = others[Math.floor(Math.random() * others.length)];
        if (src) this.tell(src, hub);
        // ...and the hub tells someone back.
        const dst = others[Math.floor(Math.random() * others.length)];
        if (dst && Math.random() < 0.5) this.tell(hub, dst);
      }
    }
  }
}
