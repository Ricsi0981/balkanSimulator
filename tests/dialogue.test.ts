import { describe, expect, it } from 'vitest';
import { check, specificity, type CondCtx } from '../src/dialogue/conditions';
import { selectLine, type UsageMap } from '../src/dialogue/select';
import { parseEffect } from '../src/dialogue/effects';
import type { Line } from '../src/dialogue/types';
import { garble } from '../src/dialogue/Conversation';

function ctx(over: Partial<Record<string, unknown>> = {}): CondCtx {
  const nums: Record<string, number> = { drunk: 0, wired: 0, money: 1000, health: 100, day: 1, like: 0, respect: 0, fear: 0, esc: 0, ...(over.nums as object) };
  const mem = (over.mem as Record<string, number>) ?? {};
  return {
    num: (n) => nums[n],
    holding: () => (over.holding as string) ?? null,
    has: (i) => ((over.has as string[]) ?? []).includes(i),
    carrying: () => !!over.carrying,
    fists: () => !!over.fists,
    time: () => (over.time as 'night') ?? 'golden',
    mood: () => (over.mood as string) ?? 'calm',
    mem: (tag) => mem[tag] ?? 0,
    flag: (f) => ((over.flags as string[]) ?? []).includes(f),
  };
}

describe('conditions', () => {
  it('compares numbers', () => {
    expect(check('drunk>=3', ctx({ nums: { drunk: 3 } }))).toBe(true);
    expect(check('drunk>=3', ctx({ nums: { drunk: 2.9 } }))).toBe(false);
    expect(check('money<150', ctx({ nums: { money: 100 } }))).toBe(true);
    expect(check('esc=2', ctx({ nums: { esc: 2 } }))).toBe(true);
  });
  it('handles negation, memory and items', () => {
    expect(check('!mem:met', ctx())).toBe(true);
    expect(check('mem:met', ctx({ mem: { met: 1 } }))).toBe(true);
    expect(check('count:bought_beer>=3', ctx({ mem: { bought_beer: 3 } }))).toBe(true);
    expect(check('holding=beer', ctx({ holding: 'beer' }))).toBe(true);
    expect(check('!holding=beer', ctx({ holding: 'brick' }))).toBe(true);
    expect(check('has:cigarettes', ctx({ has: ['cigarettes'] }))).toBe(true);
    expect(check('time=night/late', ctx({ time: 'late' }))).toBe(true);
  });
  it('random gates do not count toward specificity', () => {
    expect(specificity(['drunk>=1', 'chance:0.5'])).toBe(1);
  });
  it('rejects nonsense loudly', () => {
    expect(() => check('drunk >>= 3', ctx())).toThrow();
  });
});

describe('most-specific line wins', () => {
  const lines: Line[] = [
    { id: 'a', topic: 'hello', say: 'Hello.' },
    { id: 'b', topic: 'hello', when: ['drunk>=1'], say: 'You smell of beer.' },
    { id: 'c', topic: 'hello', when: ['drunk>=1', 'carrying', 'heard:fought_tibi'], say: 'Drunk, a case, and you fought Tibi.', once: true },
  ];
  it('picks the line matching the most conditions', () => {
    const c = ctx({ nums: { drunk: 2 }, carrying: true, mem: { fought_tibi: 1 } });
    expect(selectLine(lines, 'hello', c, {})?.id).toBe('c');
    expect(selectLine(lines, 'hello', ctx({ nums: { drunk: 2 } }), {})?.id).toBe('b');
    expect(selectLine(lines, 'hello', ctx(), {})?.id).toBe('a');
  });
  it('retires once-lines and penalizes used ones', () => {
    const c = ctx({ nums: { drunk: 2 }, carrying: true, mem: { fought_tibi: 1 } });
    const usage: UsageMap = { c: 1 };
    expect(selectLine(lines, 'hello', c, usage)?.id).toBe('b');
    usage.b = 1;
    expect(selectLine(lines, 'hello', c, usage)?.id).toBe('a');
  });
  it('returns null when nothing fits', () => {
    expect(selectLine(lines, 'nope', ctx(), {})).toBeNull();
  });
});

describe('effects', () => {
  it('parses all forms', () => {
    expect(parseEffect('like+2')).toEqual({ op: 'like', arg: undefined, delta: 2 });
    expect(parseEffect('money-300')).toMatchObject({ op: 'money', delta: -300 });
    expect(parseEffect('drunk+0.34')).toMatchObject({ op: 'drunk', delta: 0.34 });
    expect(parseEffect('mood=angry')).toMatchObject({ op: 'mood', set: 'angry' });
    expect(parseEffect('event:gave_zoli_beer')).toMatchObject({ op: 'event', arg: 'gave_zoli_beer' });
    expect(parseEffect('fight')).toMatchObject({ op: 'fight' });
  });
});

describe('drunk talking', () => {
  it('gets worse', () => {
    expect(garble('Hello.', 0)).toBe('Hello.');
    expect(garble('Sorry about your river.', 5)).toBe('shorry about your river');
    expect(garble('Hi', 7)).toMatch(/bro$/);
  });
});
