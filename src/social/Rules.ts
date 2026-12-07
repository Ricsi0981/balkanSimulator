import type { CondCtx } from '../dialogue/conditions';
import { parseEffect } from '../dialogue/effects';
import type { Npc } from '../npc/Npc';
import type { PlayerState } from '../player/PlayerState';
import type { GameClock } from '../core/GameClock';
import type { EventBus } from '../core/Events';
import { ITEMS, itemName } from '../data/items';
import type { Mood } from '../dialogue/types';

/** What applying effects asks the conversation to do next. */
export interface EffectResult {
  end?: boolean;
  leave?: boolean;
  fight?: boolean;
  hardcut?: string;
  follow?: boolean;
  /** Toasts to show ("+1 Beer", "-150"). */
  notes: string[];
}

export interface RulesDeps {
  player: PlayerState;
  clock: GameClock;
  bus: EventBus;
  /** Records a world event: this NPC + every witness remember it, spreadable. */
  worldEvent: (tag: string, npc: Npc | null) => void;
  fistsRaised: () => boolean;
}

/** The bridge between data (conditions/effects strings) and game state. */
export class Rules {
  constructor(private d: RulesDeps) {}

  ctx(npc: Npc | null): CondCtx {
    const { player, clock } = this.d;
    return {
      num: (name) => {
        switch (name) {
          case 'drunk': return player.drunk;
          case 'wired': return player.wired;
          case 'money': return player.money;
          case 'debt': return player.debt;
          case 'health': return player.health;
          case 'day': return clock.day;
          case 'hour': return clock.hour;
          case 'like': return npc?.like ?? 0;
          case 'respect': return npc?.respect ?? 0;
          case 'fear': return npc?.fear ?? 0;
          case 'esc': return npc?.esc ?? 0;
          case 'pride': return npc?.card.pride ?? 0;
          case 'courage': return npc?.card.courage ?? 0;
          case 'items': return (player.hands ? 1 : 0) + player.pockets.length;
          default: return undefined;
        }
      },
      holding: () => player.holding,
      has: (id) => player.has(id),
      carrying: () => player.carrying,
      fists: () => this.d.fistsRaised(),
      time: () => clock.timeOfDay,
      mood: () => npc?.mood ?? 'calm',
      mem: (tag, kind) => npc?.memCount(tag, kind) ?? 0,
      flag: (name) => player.flags.has(name),
    };
  }

  /** Apply a list of effect strings in order. */
  apply(effects: string[] | undefined, npc: Npc | null): EffectResult {
    const res: EffectResult = { notes: [] };
    if (!effects) return res;
    const { player, clock } = this.d;
    for (const src of effects) {
      const e = parseEffect(src);
      switch (e.op) {
        case 'like': case 'respect': case 'fear':
          npc?.nudge(e.op, e.delta ?? 0);
          break;
        case 'mood':
          if (npc && e.set) npc.mood = e.set as Mood;
          break;
        case 'esc':
          if (npc) npc.esc = e.set !== undefined ? Number(e.set) : Math.max(0, npc.esc + (e.delta ?? 1));
          break;
        case 'mem':
          npc?.remember(e.arg!, 'self', clock.day, false);
          break;
        case 'event':
          this.d.worldEvent(e.arg!, npc);
          break;
        case 'give':
          if (player.give(e.arg!)) res.notes.push(`+ ${itemName(e.arg!)}`);
          else res.notes.push(`No room for ${itemName(e.arg!)}. It's on the ground now.`);
          break;
        case 'take':
          if (e.arg === 'cigarette') { if (player.takeOneCigarette()) res.notes.push('- 1 cigarette'); }
          else if (e.arg === 'held') { if (player.hands) { res.notes.push(`- ${itemName(player.hands.id)}`); player.hands = null; } }
          else if (player.take(e.arg!)) res.notes.push(`- ${itemName(e.arg!)}`);
          break;
        case 'buy': {
          const def = ITEMS[e.arg!];
          const price = def?.price ?? 0;
          if (player.money >= price && player.give(e.arg!)) {
            player.money -= price;
            npc?.remember(`bought_${e.arg}`, 'self', clock.day, false);
            res.notes.push(`+ ${def.name}   −${price} Ft`);
            this.d.bus.emit('player:bought', { item: e.arg!, price, credit: false });
          } else res.notes.push(player.money < price ? 'Not enough money.' : 'Your hands are full.');
          break;
        }
        case 'credit': {
          const def = ITEMS[e.arg!];
          const price = def?.price ?? 0;
          if (player.give(e.arg!)) {
            player.debt += price;
            npc?.remember(`bought_${e.arg}`, 'self', clock.day, false);
            // The notebook everyone reads.
            this.d.worldEvent('owes_marika', npc);
            res.notes.push(`+ ${def.name}   (in the notebook: ${player.debt} Ft)`);
            this.d.bus.emit('player:bought', { item: e.arg!, price, credit: true });
          }
          break;
        }
        case 'pay_debt': {
          const pay = Math.min(player.money, player.debt);
          player.money -= pay;
          player.debt -= pay;
          res.notes.push(`Paid ${pay} Ft. Debt: ${player.debt} Ft`);
          if (player.debt === 0) npc?.remember('paid_debt', 'self', clock.day, false);
          break;
        }
        case 'return_empties': {
          let n = 0;
          for (const id of ['empty_bottle', 'empty_can']) while (player.take(id)) n++;
          player.money += n * 25;
          if (n > 0) { npc?.remember('returned_empties', 'self', clock.day, false); res.notes.push(`Returned ${n} empties: +${n * 25} Ft`); }
          break;
        }
        case 'money': case 'drunk': case 'wired': case 'health': case 'calm':
          player.applyStat(e.op, e.delta, e.set !== undefined ? Number(e.set) : undefined);
          if (e.op === 'money' && e.delta) res.notes.push(`${e.delta > 0 ? '+' : '−'}${Math.abs(e.delta)} Ft`);
          break;
        case 'flag':
          player.flags.add(e.arg!);
          break;
        case 'unflag':
          player.flags.delete(e.arg!);
          break;
        case 'hardcut':
          res.hardcut = e.arg;
          break;
        case 'fight':
          res.fight = true;
          break;
        case 'leave':
          res.leave = true;
          res.end = true;
          break;
        case 'end':
          res.end = true;
          break;
        case 'follow':
          res.follow = true;
          break;
        default:
          console.warn('Unknown effect', src);
      }
    }
    return res;
  }

  /** Fill {placeholders} in a line. */
  text(s: string, npc: Npc | null): string {
    const { player, clock } = this.d;
    return s
      .replace(/\{money\}/g, `${player.money}`)
      .replace(/\{debt\}/g, `${player.debt}`)
      .replace(/\{holding\}/g, player.holding ? itemName(player.holding).toLowerCase() : 'nothing')
      .replace(/\{day\}/g, `${clock.day}`)
      .replace(/\{name\}/g, npc?.card.name ?? '');
  }
}
