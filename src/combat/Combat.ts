import * as THREE from 'three';
import type { Npc } from '../npc/Npc';
import type { PlayerState } from '../player/PlayerState';
import { ITEMS, itemName } from '../data/items';

/**
 * FIGHT STUB for step 1. Step 2 replaces the internals with the real thing (combos, parry windows,
 * hit locations, stagger, ragdolls, brawls) but keeps this interface:
 *   startFight(npc), playerAttack(target, heavy), playerKick(target), update(dt), active
 * Fights are short, clumsy and have consequences (design §1 rule 4).
 */

export interface CombatHooks {
  bark: (npc: Npc, topic: string) => boolean;
  worldEvent: (tag: string, npc: Npc | null) => void;
  /** You lost: hard cut. */
  lose: (npc: Npc) => void;
  /** They gave up: talk to them (forgive / humiliate / rob / share a beer). */
  surrender: (npc: Npc) => void;
  flee: (npc: Npc) => void;
  cameraKick: (strength: number) => void;
  hitStop: (seconds: number) => void;
  toast: (text: string) => void;
  sound: (kind: 'hit' | 'block' | 'whoosh' | 'break' | 'bag') => void;
  playerPos: () => THREE.Vector3;
}

const STANDOFF = 3.0;
const SWING_EVERY = 1.7;
const WINDUP = 0.55;

export class Combat {
  npc: Npc | null = null;
  private t = 0;
  private swingT = 0;
  private blockPressedAt = -1;
  private now = 0;

  constructor(private player: PlayerState, private hooks: CombatHooks) {}

  get active() { return this.npc !== null; }

  /** Antagonized past the limit, or you swung first. Standoff unless they're already swinging. */
  startFight(npc: Npc, skipStandoff = false) {
    this.npc = npc;
    this.t = 0;
    this.swingT = SWING_EVERY * 0.6;
    npc.brain = skipStandoff ? 'fight' : 'standoff';
    npc.mood = 'angry';
    this.hooks.worldEvent(`fought_${npc.id}`, npc);
    if (!skipStandoff) this.hooks.bark(npc, 'standoff');
  }

  notifyBlockPressed() {
    this.blockPressedAt = this.now;
  }

  /** You hit someone (with fists or whatever you're holding). Returns damage done. */
  playerAttack(target: Npc, heavy = false): number {
    const p = this.player;
    const held = p.hands ? ITEMS[p.hands.id] : null;
    let dmg = held?.damage ?? 8;
    if (heavy) dmg *= 1.8;
    if (p.drunk >= 3) dmg *= 1.2;
    if (p.stamina < 15) dmg *= 0.5;
    p.stamina = Math.max(0, p.stamina - (heavy ? 20 : 8));
    this.hooks.hitStop(heavy ? 0.08 : 0.05);
    this.hooks.cameraKick(heavy ? 1 : 0.4);
    // Weapons wear out: 4–5 hits, cracking on the way.
    if (p.hands && held?.durability) {
      p.hands.wear += 1;
      if (p.hands.wear >= held.durability) {
        this.hooks.toast(`${itemName(p.hands.id)} breaks!`);
        this.hooks.sound('break');
        p.hands = null;
        target.windup = 0; // it always staggers them
      } else if (p.hands.wear === held.durability - 1) this.hooks.toast('It cracks.');
    }

    if (target.card.invincible) {
      this.hooks.sound('bag');
      if (this.npc !== target) this.startFight(target, true);
      this.swingT = SWING_EVERY - 0.2; // the handbag answers immediately
      return 0;
    }
    this.hooks.sound('hit');
    target.hitT = 0.3;
    target.health -= dmg;
    target.windup = 0;
    if (this.npc !== target) this.startFight(target, true);
    else if (target.brain === 'standoff') target.brain = 'fight';
    this.swingT = Math.max(0, this.swingT - 0.3);
    this.checkNpcBreak(target);
    return dmg;
  }

  playerKick(target: Npc) {
    this.player.stamina = Math.max(0, this.player.stamina - 15);
    const away = target.position.clone().sub(this.hooks.playerPos()).setY(0).normalize();
    target.position.addScaledVector(away, 1.2);
    target.windup = 0;
    this.swingT = 0;
    if (!target.card.invincible) target.health -= 5;
    this.hooks.sound('hit');
    this.hooks.cameraKick(0.3);
    if (this.npc !== target) this.startFight(target, true);
    this.checkNpcBreak(target);
  }

  /** Thrown object hit someone. */
  thrownHit(target: Npc, dmg: number) {
    if (!target.card.invincible) target.health -= dmg;
    target.windup = 0;
    this.hooks.sound('hit');
    if (this.npc !== target) this.startFight(target, true);
    this.checkNpcBreak(target);
  }

  private checkNpcBreak(n: Npc) {
    if (n.health > n.card.health * 0.3) return;
    // At low health each one chooses by personality: run, surrender, cry, bargain, go berserk.
    this.end();
    if (n.card.courage >= 8 && Math.random() < 0.3) {
      n.health = n.card.health * 0.4;
      this.hooks.bark(n, 'berserk');
      this.startFight(n, true);
      return;
    }
    n.remember('lost_to_you', 'self', 0, true);
    this.hooks.worldEvent(`beat_${n.id}`, n);
    if (n.card.pride >= 8) this.hooks.flee(n);
    else this.hooks.surrender(n);
  }

  end() {
    if (this.npc && this.npc.brain !== 'down') this.npc.brain = 'routine';
    if (this.npc) this.npc.windup = 0;
    this.npc = null;
  }

  update(dt: number) {
    this.now += dt;
    const n = this.npc;
    if (!n) return;
    this.t += dt;
    const pp = this.hooks.playerPos();
    const dist = n.position.distanceTo(pp);

    // You ran. Everyone hears about it.
    if (dist > 16) {
      this.hooks.worldEvent(`ran_from_${n.id}`, n);
      this.hooks.toast('You got away.');
      this.end();
      return;
    }

    if (n.brain === 'standoff') {
      // 3 seconds of chest-puffing. Courage against fear decides who backs off.
      n.look(pp);
      if (this.t >= STANDOFF) {
        if (n.fear > n.card.courage && !n.card.invincible) {
          this.hooks.bark(n, 'backs_off');
          n.remember('backed_down', 'self', 0, true);
          this.hooks.worldEvent(`${n.id}_backed_down`, n);
          this.end();
          this.hooks.flee(n);
          return;
        }
        n.brain = 'fight';
      }
      return;
    }

    if (dist > 1.3) n.walkTo(pp, true);
    this.swingT += dt;
    if (n.windup > 0) {
      n.windup -= dt;
      if (n.windup <= 0) this.npcSwing(n, dist);
    } else if (this.swingT >= SWING_EVERY && dist < 2.2) {
      // Every attack has a visible windup, so losing feels fair.
      n.windup = WINDUP;
      this.swingT = 0;
      if (n.id === 'zoli' || Math.random() < 0.25) this.hooks.bark(n, 'swing');
    }
  }

  private npcSwing(n: Npc, dist: number) {
    n.swingT = 0.35;
    if (dist > 2.3) { this.hooks.sound('whoosh'); return; }
    const p = this.player;
    let dmg = n.card.invincible ? 34 : 10 + n.card.temper;
    const parried = p.blocking && this.now - this.blockPressedAt < 0.25;
    if (parried) {
      this.hooks.toast('Parry!');
      this.hooks.sound('block');
      this.swingT = -1; // opens them up
      return;
    }
    if (p.blocking && p.stamina > 0 && !n.card.invincible) {
      dmg *= 0.2;
      p.stamina = Math.max(0, p.stamina - 15);
      this.hooks.sound('block');
    } else {
      this.hooks.sound(n.card.invincible ? 'bag' : 'hit');
    }
    p.health -= dmg;
    p.hurtToday = true;
    this.hooks.cameraKick(n.card.invincible ? 1.6 : 0.9);
    this.hooks.hitStop(0.06);
    if (p.health <= 12) {
      p.health = 30;
      const who = n;
      this.end();
      this.hooks.lose(who);
    }
  }
}
