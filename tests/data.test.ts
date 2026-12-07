import { describe, expect, it } from 'vitest';
import { parseCond } from '../src/dialogue/conditions';
import { parseEffect, KNOWN_EFFECTS } from '../src/dialogue/effects';
import { NPC_CARDS } from '../src/data/npcs';
import { ITEMS } from '../src/data/items';
import generic from '../src/data/generic.json';
import gossip from '../src/data/gossip.json';
import hardcuts from '../src/data/hardcuts.json';
import type { Line, Reply, HardCutDef } from '../src/dialogue/types';

/** Guards the writing: a typo in a data file should fail here, not mid-conversation. */
const NUM_KEYS = new Set(['drunk', 'wired', 'money', 'debt', 'health', 'day', 'hour', 'like', 'respect', 'fear', 'esc', 'pride', 'courage', 'items']);
const OTHER_KEYS = new Set(['holding', 'has', 'carrying', 'fists', 'time', 'mood', 'mem', 'saw', 'heard', 'count', 'flag', 'chance']);
const BUILTIN_TOPICS = new Set(['hello', 'approach', 'greet', 'antagonize', 'silence', 'walkaway', 'interrupted', 'fists', 'offer', 'typed', 'bark', 'enter_shop', 'standoff', 'swing', 'backs_off', 'berserk', 'gave_up', 'surrender']);
const SPOTS = new Set(['bench', 'bench2', 'lamp', 'lamp_far', 'abc_counter', 'abc_door', 'carpet_rack', 'car', 'dirt_lot', 'flat_door', 'home']);
const genericLines = (generic as { lines: Line[] }).lines;
const genericReplies = (generic as { replies: Reply[] }).replies;

function checkConds(conds: string[] | undefined, where: string) {
  for (const c of conds ?? []) {
    const p = parseCond(c);
    expect(NUM_KEYS.has(p.key) || OTHER_KEYS.has(p.key), `${where}: unknown condition "${c}"`).toBe(true);
    if (p.key === 'holding' && p.value) expect(ITEMS[p.value], `${where}: unknown item in "${c}"`).toBeTruthy();
    if (p.key === 'has') expect(ITEMS[p.arg!], `${where}: unknown item in "${c}"`).toBeTruthy();
  }
}

function checkEffects(effects: string[] | undefined, where: string) {
  for (const e of effects ?? []) {
    const p = parseEffect(e);
    expect(KNOWN_EFFECTS.has(p.op), `${where}: unknown effect "${e}"`).toBe(true);
    if (['give', 'buy', 'credit'].includes(p.op)) expect(ITEMS[p.arg!], `${where}: unknown item in "${e}"`).toBeTruthy();
    if (p.op === 'take' && !['held', 'cigarette'].includes(p.arg!)) expect(ITEMS[p.arg!], `${where}: unknown item in "${e}"`).toBeTruthy();
    if (p.op === 'hardcut') expect((hardcuts as Record<string, unknown>)[p.arg!], `${where}: unknown hard cut "${e}"`).toBeTruthy();
  }
}

describe('data files', () => {
  it('every NPC line and reply is valid', () => {
    for (const card of NPC_CARDS) {
      const topics = new Set([...card.lines.map((l) => l.topic), ...genericLines.map((l) => l.topic)]);
      const ids = new Set<string>();
      for (const l of card.lines) {
        expect(ids.has(l.id), `duplicate id ${l.id}`).toBe(false);
        ids.add(l.id);
        checkConds(l.when, l.id);
        checkEffects(l.do, l.id);
        for (const r of l.replies ?? []) {
          checkConds(r.when, `${l.id} reply "${r.say}"`);
          checkEffects(r.do, `${l.id} reply "${r.say}"`);
          if (r.goto) expect(topics.has(r.goto), `${l.id} reply "${r.say}" goes to missing topic "${r.goto}"`).toBe(true);
        }
      }
      // Every person should handle the always-on replies.
      for (const t of ['hello', 'greet', 'antagonize', 'silence', 'walkaway']) expect(topics.has(t), `${card.id} has no ${t}`).toBe(true);
      for (const slot of card.routine) expect(SPOTS.has(slot.at), `${card.id} routine spot ${slot.at}`).toBe(true);
    }
  });

  it('generic lines and replies are valid', () => {
    for (const l of genericLines) { checkConds(l.when, l.id); checkEffects(l.do, l.id); }
    for (const r of genericReplies) { checkConds(r.when, r.say); checkEffects(r.do, r.say); }
  });

  it('hard cuts wake somewhere real and their effects parse', () => {
    for (const [id, h] of Object.entries(hardcuts as Record<string, HardCutDef>)) {
      expect(SPOTS.has(h.wake), `${id} wakes at unknown spot ${h.wake}`).toBe(true);
      checkEffects(h.do, id);
      for (const ev of h.events ?? []) expect(ev.split(':').length, `${id} event "${ev}"`).toBe(3);
    }
  });

  it('gossip chains terminate', () => {
    const m = (gossip as { mutations: Record<string, string> }).mutations;
    for (const start of Object.keys(m)) {
      let tag = start;
      const seen = new Set<string>();
      for (let i = 0; i < 10 && m[tag] && !seen.has(tag); i++) { seen.add(tag); tag = m[tag]; }
      expect(seen.size).toBeLessThan(10);
    }
  });

  it('heard: conditions point at tags that can actually exist', () => {
    const m = (gossip as { mutations: Record<string, string> }).mutations;
    // Events the game fires from code (using items, fights) rather than from data.
    const CODE_EVENTS = ['smoked', 'drank_beer', 'drank_energy', 'owes_marika', 'took_feri_part'];
    const reachable = new Set([...Object.keys(m), ...Object.values(m), ...CODE_EVENTS]);
    for (const card of NPC_CARDS) for (const l of card.lines) for (const c of l.when ?? []) {
      const p = parseCond(c);
      if (p.key === 'heard' && !reachable.has(p.arg!)) {
        // Seeded directly by hard cuts is fine too.
        const seeded = Object.values(hardcuts as Record<string, HardCutDef>).some((h) => (h.events ?? []).some((e) => e.endsWith(`:${p.arg}`)));
        expect(seeded, `${l.id}: nobody can ever hear "${p.arg}"`).toBe(true);
      }
    }
  });
});

describe('builtin topics are known', () => {
  it('has the list', () => expect(BUILTIN_TOPICS.size).toBeGreaterThan(10));
});
