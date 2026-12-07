import type { Line } from './types';
import { checkAll, specificity, type CondCtx } from './conditions';

/** Per-line usage counts, saved with the game so lines retire across sessions. */
export type UsageMap = Record<string, number>;

/** Each past use costs this much score: a used line loses to a less specific fresh one. */
export const USE_PENALTY = 1.5;

/**
 * Most-specific line wins (design §16).
 * Score = number of conditions met + weight - uses * USE_PENALTY, tiny random tiebreak.
 * `once` lines never come back.
 */
export function selectLine(lines: Line[], topic: string, ctx: CondCtx, usage: UsageMap, rnd = Math.random): Line | null {
  let best: Line | null = null;
  let bestScore = -Infinity;
  for (const line of lines) {
    if (line.topic !== topic) continue;
    const uses = usage[line.id] ?? 0;
    if (line.once && uses > 0) continue;
    if (!checkAll(line.when, ctx)) continue;
    const score = specificity(line.when) + (line.weight ?? 0) - uses * USE_PENALTY + rnd() * 0.1;
    if (score > bestScore) {
      bestScore = score;
      best = line;
    }
  }
  return best;
}

export function hasTopic(lines: Line[], topic: string, ctx: CondCtx, usage: UsageMap): boolean {
  return selectLine(lines, topic, ctx, usage) !== null;
}
