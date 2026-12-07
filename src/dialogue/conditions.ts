import type { TimeOfDay } from '../core/GameClock';

/** Everything a condition can ask about. Implemented by the conversation layer; faked in tests. */
export interface CondCtx {
  num(name: string): number | undefined;
  holding(): string | null;
  has(item: string): boolean;
  carrying(): boolean;
  fists(): boolean;
  time(): TimeOfDay;
  mood(): string;
  /** How many memories with this tag. kind: any, saw (firsthand), heard (gossip). */
  mem(tag: string, kind: 'any' | 'saw' | 'heard'): number;
  flag(name: string): boolean;
}

export interface ParsedCond {
  neg: boolean;
  key: string;
  arg?: string;
  op?: '>=' | '<=' | '=' | '>' | '<' | '!=';
  value?: string;
}

const RE = /^(!)?([a-z_]+)(?::([\w.\-]+))?\s*(?:(>=|<=|!=|=|>|<)\s*(.+))?$/i;
const cache = new Map<string, ParsedCond>();

export function parseCond(src: string): ParsedCond {
  const hit = cache.get(src);
  if (hit) return hit;
  const m = RE.exec(src.trim());
  if (!m) throw new Error(`Bad condition: "${src}"`);
  const c: ParsedCond = { neg: !!m[1], key: m[2], arg: m[3], op: m[4] as ParsedCond['op'], value: m[5]?.trim() };
  if (c.op && c.op !== '=' && c.op !== '!=' && Number.isNaN(Number(c.value))) throw new Error(`Bad number in condition: "${src}"`);
  cache.set(src, c);
  return c;
}

function compare(a: number, op: ParsedCond['op'], b: number): boolean {
  switch (op) {
    case '>=': return a >= b;
    case '<=': return a <= b;
    case '>': return a > b;
    case '<': return a < b;
    case '!=': return a !== b;
    case '=': return a === b;
    default: return a > 0;
  }
}

function evalOne(c: ParsedCond, ctx: CondCtx): boolean {
  switch (c.key) {
    case 'holding':
      return c.value ? ctx.holding() === c.value : ctx.holding() !== null;
    case 'has':
      return ctx.has(c.arg ?? c.value ?? '');
    case 'carrying':
      return ctx.carrying();
    case 'fists':
      return ctx.fists();
    case 'time':
      return c.value!.split('/').includes(ctx.time());
    case 'mood':
      return c.value!.split('/').includes(ctx.mood());
    case 'mem':
    case 'saw':
    case 'heard':
      return ctx.mem(c.arg ?? '', c.key === 'mem' ? 'any' : c.key) > 0;
    case 'count': {
      const n = ctx.mem(c.arg ?? '', 'any');
      return compare(n, c.op, Number(c.value ?? 1));
    }
    case 'flag':
      return ctx.flag(c.arg ?? c.value ?? '');
    case 'chance':
      return Math.random() < Number(c.arg ?? c.value);
    default: {
      const v = ctx.num(c.key);
      if (v === undefined) throw new Error(`Unknown condition key "${c.key}"`);
      return compare(v, c.op, Number(c.value ?? 0));
    }
  }
}

export function check(src: string, ctx: CondCtx): boolean {
  const c = parseCond(src);
  const r = evalOne(c, ctx);
  return c.neg ? !r : r;
}

export function checkAll(conds: string[] | undefined, ctx: CondCtx): boolean {
  return !conds || conds.every((s) => check(s, ctx));
}

/** How specific a condition list is. Random gates don't count. */
export function specificity(conds: string[] | undefined): number {
  if (!conds) return 0;
  return conds.filter((s) => parseCond(s).key !== 'chance').length;
}
