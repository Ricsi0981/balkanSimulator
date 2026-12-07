/** Shapes of the data files in src/data. Writers only ever touch JSON that matches these. */

export interface Reply {
  /** What the player says (button text). */
  say: string;
  /** Only offered when all of these hold. */
  when?: string[];
  /** Effects applied the moment you pick it. */
  do?: string[];
  /** Topic the NPC answers from. Defaults to the reply's own effects only (NPC says nothing). */
  goto?: string;
}

export interface Line {
  id: string;
  topic: string;
  when?: string[];
  /** What the NPC says. Use | to split into several subtitle beats. */
  say: string;
  replies?: Reply[];
  /** Effects applied when the line is spoken. */
  do?: string[];
  /** Never play again after the first time. */
  once?: boolean;
  /** Close the conversation after this line. */
  end?: boolean;
  /** Hide the always-on Be nice / Antagonize replies. */
  noDefaults?: boolean;
  /** Extra score for hand-tuning (rarely needed). */
  weight?: number;
}

export type NpcType = 'normal' | 'off' | 'insane';
export type Mood = 'calm' | 'cheerful' | 'sad' | 'angry' | 'scared' | 'drunk';

export interface RoutineSlot {
  from: number;
  to: number;
  /** Named spot in the courtyard (see world/Courtyard.ts spots). 'home' = not on the street. */
  at: string;
}

export interface NpcCard {
  id: string;
  name: string;
  type: NpcType;
  look: string;
  want: string;
  obsession: string;
  trigger: string;
  limit: string;
  knows: Record<string, string>;
  temper: number;
  pride: number;
  courage: number;
  humor: number;
  health: number;
  fightStyle: string;
  /** Can't be hurt, always wins. */
  invincible?: boolean;
  /** Collects every rumor from the balcony watchers and phones the other grandmas. */
  gossipHub?: boolean;
  /** Shop keeper: the ABC counter. */
  shopkeeper?: boolean;
  routine: RoutineSlot[];
  startMood: Mood;
  /** Body colors for the gray-box stand-in. */
  colors: { body: string; head: string; accent: string };
  height: number;
  lines: Line[];
}

export interface ItemDef {
  name: string;
  price?: number;
  /** Uses before it's gone (cigarettes 20, beer 1). */
  uses?: number;
  /** Effects on yourself when used (LMB). */
  use?: string[];
  /** Using it takes one out and lights it: the held item becomes this (cigarettes → lit cigarette). */
  lights?: string;
  /** What is left in your hand after the last use. */
  leaves?: string;
  /** Takes both hands. */
  twoHanded?: boolean;
  /** Refund at the ABC. */
  deposit?: number;
  /** Physical prop stats for throwing/hitting (step 2 uses these fully). */
  durability?: number;
  damage?: number;
  throwDamage?: number;
  color?: string;
  size?: [number, number, number];
}

export interface GossipDef {
  /** tag -> what it turns into after one retelling. */
  mutations: Record<string, string>;
}

export interface HardCutDef {
  card: string[];
  /** Spot to wake up at. */
  wake: string;
  /** Clock hour you wake up at (next occurrence). */
  hour: number;
  /** Effects on wake: take:item, give:item, money-.., health=.., flag:.. */
  do?: string[];
  /** World events everyone eventually hears about. */
  events?: string[];
  /** Scenery left at the wake spot as proof. Known: 'candles'. */
  decor?: string;
  /** Line said to you on waking, as a subtitle. */
  wakeLine?: { speaker: string; text: string };
}
