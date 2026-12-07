/** Effect strings from data files, parsed into ops. Applied by Conversation / HardCuts. */
export interface Effect {
  op: string;
  arg?: string;
  /** For +n / -n / =n forms. */
  delta?: number;
  set?: string;
}

const RE = /^([a-z_]+)(?::([\w.\-]+))?\s*(?:([+\-])(\d+(?:\.\d+)?)|=(.+))?$/i;

export function parseEffect(src: string): Effect {
  const m = RE.exec(src.trim());
  if (!m) throw new Error(`Bad effect: "${src}"`);
  const e: Effect = { op: m[1], arg: m[2] };
  if (m[3]) e.delta = (m[3] === '-' ? -1 : 1) * Number(m[4]);
  if (m[5] !== undefined) e.set = m[5].trim();
  return e;
}

export const KNOWN_EFFECTS = new Set([
  'like', 'respect', 'fear', 'mood', 'esc',
  'mem', 'event', 'give', 'take', 'buy', 'credit', 'return_empties',
  'money', 'drunk', 'wired', 'health', 'flag', 'unflag',
  'hardcut', 'fight', 'leave', 'end', 'follow', 'pay_debt', 'calm',
]);
