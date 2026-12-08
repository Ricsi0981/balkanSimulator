import type { Line, Reply } from './types';
import { checkAll } from './conditions';
import { selectLine, type UsageMap } from './select';
import type { Npc } from '../npc/Npc';
import type { Rules, EffectResult } from '../social/Rules';
import type { Hud, ReplyView } from '../ui/Hud';
import type { Input } from '../core/Input';
import type { PlayerState } from '../player/PlayerState';
import type { TypedReplyProvider } from './TypedReplies';
import { itemName } from '../data/items';
import generic from '../data/generic.json';

const GENERIC_LINES = (generic as { lines: Line[] }).lines;
const GLOBAL_REPLIES = (generic as { replies: Reply[] }).replies;

const DEFAULT_REPLIES: Reply[] = [
  { say: 'Be nice', goto: 'greet' },
  { say: 'Antagonize', goto: 'antagonize', do: ['esc+1'] },
];
/** Offered when a line has nothing written to answer it, so talks never dead-end. */
const BYE: Reply = { say: 'Bye', goto: 'bye' };

/** Seconds a finished beat stays on screen before the next one: reading time. */
export function holdTime(text: string, wired: boolean) {
  return (0.9 + text.length * 0.035) * (wired ? 0.6 : 1);
}

const SILENCE_SECONDS = 6;
const WALKAWAY_DIST = 4.5;
const CHARS_PER_SEC = 42;

type Phase = 'player' | 'speaking' | 'waiting' | 'closing' | 'typing';

export interface ConversationHooks {
  onEnd: (npc: Npc, how: 'ended' | 'walked' | 'leave' | 'fight' | 'hardcut', hardcut?: string) => void;
  distanceTo: (npc: Npc) => number;
  playerSays?: (text: string) => void;
}

/**
 * Runs one conversation. Talking never locks you in place: you can look away, walk off,
 * interrupt, stay silent, offer things, or type. Each of those is an answer.
 */
export class Conversation {
  npc: Npc | null = null;
  private line: Line | null = null;
  private beats: string[] = [];
  private beat = 0;
  private chars = 0;
  private phase: Phase = 'waiting';
  private replies: Reply[] = [];
  private silenceT = 0;
  private silences = 0;
  private wait = 0;
  private pending: EffectResult | null = null;
  private autoPickAt = -1;
  /** Text shown for the player's own line before the NPC answers. */
  private playerLine = '';
  private nextTopic: string | null = null;
  private lastFists = false;
  private endAfterNext = false;
  private complainedAboutInterrupt = false;
  private repliesShown = false;
  private hold = 0;
  private afterInterrupt: Reply | null = null;

  constructor(
    private rules: Rules,
    private hud: Hud,
    private input: Input,
    private player: PlayerState,
    private usage: UsageMap,
    private typedProvider: TypedReplyProvider,
    private hooks: ConversationHooks,
  ) {}

  get active() { return this.npc !== null; }

  /** True if this NPC has anything to say for a topic right now. */
  canSay(npc: Npc, topic: string) {
    return this.pick(npc, topic) !== null;
  }

  start(npc: Npc, topic: string) {
    this.npc = npc;
    npc.brain = 'talk';
    npc.target = null; // stop walking: you're talking now
    this.silences = 0;
    this.complainedAboutInterrupt = false;
    this.afterInterrupt = null;
    this.lastFists = this.player.fists;
    this.hud.showTalk(true);
    if (!this.say(topic)) this.end('ended');
  }

  private pick(npc: Npc, topic: string): Line | null {
    const ctx = this.rules.ctx(npc);
    return selectLine(npc.card.lines, topic, ctx, this.usage) ?? selectLine(GENERIC_LINES, topic, ctx, this.usage);
  }

  /** NPC speaks a line from a topic. Returns false if there's nothing to say. */
  private say(topic: string): boolean {
    const npc = this.npc!;
    const line = this.pick(npc, topic);
    if (!line) return false;
    this.usage[line.id] = (this.usage[line.id] ?? 0) + 1;
    this.line = line;
    this.beats = this.rules.text(line.say, npc).split('|').map((s) => s.trim());
    this.beat = 0;
    this.chars = 0;
    this.phase = 'speaking';
    this.silenceT = 0;
    this.autoPickAt = -1;
    this.hud.silence(0);
    const res = this.rules.apply(line.do, npc);
    res.notes.forEach((n) => this.hud.toast(n));
    if (line.end) res.end = true;
    this.pending = res;
    this.buildReplies();
    // Replies appear once the first beat is out; choosing before the line ends interrupts.
    this.hud.showReplies([]);
    this.repliesShown = false;
    this.hold = 0;
    return true;
  }

  private buildReplies() {
    const line = this.line!;
    const ctx = this.rules.ctx(this.npc);
    const p = this.pending!;
    if (p.end || p.fight || p.hardcut) { this.replies = []; this.renderReplies(); return; }
    let list = (line.replies ?? []).filter((r) => checkAll(r.when, ctx));
    if (!line.noDefaults) {
      // Up to 3 written replies, then one item offer if there's room, then Be nice / Antagonize.
      list = list.slice(0, 3);
      if (list.length < 3) list = list.concat(GLOBAL_REPLIES.filter((r) => checkAll(r.when, ctx)).slice(0, 1));
      list = list.concat(DEFAULT_REPLIES);
      if (!line.replies?.length) list.push(BYE);
    }
    list = list.slice(0, 5);
    // Wasted: one reply, misspelled. You don't get to choose anymore.
    if (this.player.drunkLevel === 'wasted' && list.length > 1) list = [list[Math.floor(Math.random() * list.length)]];
    if (this.player.drunkLevel === 'drunk' && list.length > 1 && Math.random() < 0.3) this.autoPickAt = 1.8;
    this.replies = list;
    this.renderReplies();
  }

  private renderReplies() {
    const views: ReplyView[] = this.replies.map((r, i) => ({
      key: i + 1,
      text: garble(r.say, this.player.drunk),
      isDefault: DEFAULT_REPLIES.includes(r) || r === BYE,
    }));
    this.hud.showReplies(views);
  }

  private choose(i: number, auto = false) {
    const reply = this.replies[i];
    if (!reply || !this.npc) return;
    const npc = this.npc;
    // Cutting someone off only counts if they still had a lot to say.
    const total = this.beats.join(' ').length;
    const said = this.beats.slice(0, this.beat).join(' ').length + this.chars;
    const interrupted = this.phase === 'speaking' && total - said > 18 && said / total < 0.7;
    this.hud.markPicked(i);
    if (auto) this.hud.toast('You said it before you could stop yourself.');
    if (interrupted) {
      npc.remember('interrupted', 'self', 0, false);
      if (npc.card.pride >= 7) {
        npc.nudge('like', -1);
        if (!this.complainedAboutInterrupt && this.pick(npc, 'interrupted')) {
          // Proud people make you hear about it (once per conversation), then answer what you said.
          this.complainedAboutInterrupt = true;
          this.afterInterrupt = reply;
          this.showPlayer(reply.say, 'interrupted');
          return;
        }
      }
    }
    const res = this.rules.apply(reply.do, npc);
    res.notes.forEach((n) => this.hud.toast(n));
    if (res.hardcut || res.fight || res.leave || (res.end && !reply.goto)) {
      this.pending = res;
      this.showPlayer(reply.say, null);
      return;
    }
    if (!reply.goto) { this.showPlayer(reply.say, null); this.pending = { notes: [], end: true }; return; }
    this.endAfterNext = !!res.end;
    this.showPlayer(reply.say, reply.goto);
  }

  private showPlayer(text: string, next: string | null) {
    this.playerLine = garble(text, this.player.drunk);
    this.hud.subtitle('You', this.playerLine);
    this.hud.showReplies([]);
    this.repliesShown = false;
    this.phase = 'player';
    this.wait = Math.min(1.4, 0.5 + text.length * 0.025);
    this.nextTopic = next;
    this.hooks.playerSays?.(text);
  }

  /** G during a conversation: hand them what you're holding. */
  offer() {
    if (!this.npc || !this.player.holding) return;
    const id = this.player.holding;
    if (id === 'cigarette_lit') {
      // Hand them your lit one. Some people take it.
      this.showPlayer('(offers your cigarette)', 'offer:cigarette');
      this.rules.apply(['take:held'], this.npc);
      return;
    }
    if (id === 'cigarettes') {
      // You offer one, not the pack.
      this.rules.apply(['take:cigarette'], this.npc);
      this.showPlayer('(offers a cigarette)', 'offer:cigarette');
      return;
    }
    const topic = `offer:${id}`;
    this.showPlayer(`(offers ${itemName(id).toLowerCase()})`, this.pick(this.npc, topic) ? topic : 'offer');
  }

  async typeReply() {
    if (!this.npc) return;
    const prev = this.phase;
    this.phase = 'typing';
    this.input.typing = true;
    const text = await this.hud.typed();
    this.input.typing = false;
    this.input.lock();
    if (!this.npc) return;
    if (!text) { this.phase = prev; return; }
    const intent = await this.typedProvider.interpret(text, this.npc);
    const npc = this.npc;
    if (!npc) return;
    const res = this.rules.apply(intent.effects, npc);
    res.notes.forEach((n) => this.hud.toast(n));
    const topic = intent.topics.find((t) => this.pick(npc, t)) ?? 'typed';
    this.showPlayer(text, topic);
  }

  end(how: 'ended' | 'walked' | 'leave' | 'fight' | 'hardcut', hardcut?: string) {
    const npc = this.npc;
    if (!npc) return;
    this.npc = null;
    this.line = null;
    this.hud.showTalk(false);
    if (!npc.knows('met')) npc.remember('met', 'self', 0, false);
    this.hooks.onEnd(npc, how, hardcut);
  }

  update(dt: number) {
    const npc = this.npc;
    if (!npc) return;

    // Walking off is an answer.
    if (this.phase !== 'closing' && this.hooks.distanceTo(npc) > WALKAWAY_DIST) {
      npc.remember('walked_off', 'self', 0, false);
      const line = this.pick(npc, 'walkaway');
      if (line) {
        this.usage[line.id] = (this.usage[line.id] ?? 0) + 1;
        const r = this.rules.apply(line.do, npc);
        this.hud.bark(npc.card.name, this.rules.text(line.say, npc).replace(/\|/g, ' '));
        this.end(r.fight ? 'fight' : r.leave ? 'leave' : 'walked');
      } else this.end('walked');
      return;
    }

    // Raising your fists mid-conversation is a statement.
    if (this.player.fists && !this.lastFists && this.phase !== 'closing' && this.pick(npc, 'fists')) {
      this.lastFists = true;
      this.showPlayer('(raises fists)', 'fists');
      return;
    }
    this.lastFists = this.player.fists;

    if (this.phase === 'typing') return;

    if (this.input.pressed('KeyT')) { void this.typeReply(); return; }
    if (this.input.pressed('KeyG') && this.player.holding && this.phase !== 'closing') { this.offer(); return; }
    for (let k = 1; k <= 5; k++) {
      if (this.input.pressed(`Digit${k}`) && this.repliesShown && (this.phase === 'speaking' || this.phase === 'waiting')) {
        this.choose(k - 1);
        return;
      }
    }

    switch (this.phase) {
      case 'player':
        this.wait -= dt;
        if (this.wait <= 0) {
          const p = this.pending;
          if (p?.hardcut) { this.end('hardcut', p.hardcut); return; }
          if (p?.fight) { this.end('fight'); return; }
          if (p?.leave) { this.end('leave'); return; }
          if (this.nextTopic) {
            const t = this.nextTopic;
            this.nextTopic = null;
            if (t === 'interrupted') { this.sayInterrupted(); return; }
            if (!this.say(t)) this.end('ended');
            else if (this.endAfterNext) { this.pending!.end = true; this.replies = []; this.renderReplies(); }
            this.endAfterNext = false;
          } else this.end('ended');
        }
        break;
      case 'speaking': {
        const speed = CHARS_PER_SEC * (this.player.wired >= 1 ? 1.6 : 1);
        this.chars += dt * speed;
        const text = this.beats[this.beat];
        this.hud.subtitle(npc.card.name, text.slice(0, Math.floor(this.chars)));
        if (this.chars >= text.length) {
          if (!this.repliesShown) { this.repliesShown = true; this.renderReplies(); }
          this.hold += dt;
          if (this.beat < this.beats.length - 1) {
            if (this.hold >= holdTime(text, this.player.wired >= 1)) { this.beat++; this.chars = 0; this.hold = 0; }
          } else this.finishLine();
        }
        break;
      }
      case 'waiting': {
        if (this.autoPickAt > 0) {
          this.autoPickAt -= dt;
          if (this.autoPickAt <= 0 && this.replies.length) { this.choose(Math.floor(Math.random() * this.replies.length), true); return; }
        }
        // Silence is an answer. Wired: replies vanish faster.
        const limit = this.player.wired >= 1 ? SILENCE_SECONDS * 0.55 : SILENCE_SECONDS;
        this.silenceT += dt;
        this.hud.silence(this.silenceT / limit);
        if (this.silenceT >= limit) {
          this.silences++;
          npc.remember('stared', 'self', 0, false);
          this.hud.silence(0);
          if (this.silences >= 3 || !this.say('silence')) this.end('ended');
        }
        break;
      }
      case 'closing':
        this.wait -= dt;
        if (this.wait <= 0) {
          const p = this.pending;
          this.end(p?.hardcut ? 'hardcut' : p?.fight ? 'fight' : p?.leave ? 'leave' : 'ended', p?.hardcut);
        }
        break;
    }
  }

  private sayInterrupted() {
    if (!this.say('interrupted')) { this.end('ended'); return; }
    this.replies = [];
    this.renderReplies();
  }

  private finishLine() {
    if (this.afterInterrupt) {
      // ...and now, what you were trying to say.
      this.replies = [this.afterInterrupt];
      this.afterInterrupt = null;
      this.phase = 'waiting';
      this.choose(0);
      return;
    }
    const p = this.pending!;
    if (p.end || p.fight || p.hardcut || p.leave || this.replies.length === 0) {
      this.phase = 'closing';
      this.wait = p.hardcut ? 1.2 : holdTime(this.beats[this.beats.length - 1] ?? '', false) + 0.4;
    } else {
      this.phase = 'waiting';
      this.silenceT = 0;
    }
  }
}

/** Drunk talking (design §11): braver, then dumber, then misspelled. */
export function garble(text: string, drunk: number): string {
  if (drunk < 3) return text;
  let out = text;
  if (drunk >= 3) out = out.replace(/\./g, '').replace(/\?/g, '??');
  if (drunk >= 4.5) out = out.toLowerCase().replace(/s/g, 'sh');
  if (drunk >= 6) {
    out = out.split('').map((c, i) => (i % 5 === 3 && /[a-z]/.test(c) ? c + c : c)).join('') + ' bro';
  }
  return out;
}
