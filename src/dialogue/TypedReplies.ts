import type { Npc } from '../npc/Npc';

/**
 * "Type anything" (design §4, §16). The AI version works out your intent and writes the NPC's
 * line in character; the game's rules still decide what happens. For step 1 it's OFF and
 * this offline keyword reader maps what you typed to the same intents, so the feature works
 * without a server. Swap in an AI provider later without touching Conversation.
 */
export interface TypedIntent {
  /** Topics to try in order; first one the NPC has a line for wins. */
  topics: string[];
  /** Effects applied before the NPC answers. */
  effects: string[];
}

export interface TypedReplyProvider {
  interpret(text: string, npc: Npc): Promise<TypedIntent>;
}

const INTENTS: { name: string; words: RegExp; effects?: string[] }[] = [
  { name: 'flirt', words: /\b(beautiful|pretty|gorgeous|date|kiss|sexy|love you|marry|cute)\b/i, effects: ['mem:flirted'] },
  { name: 'insult', words: /\b(fuck|shit|idiot|stupid|ugly|fat|old hag|loser|bitch|crazy|moron|dumb|kurva|hülye|bazd)\w*/i, effects: ['esc+1'] },
  { name: 'wizard', words: /\b(wizard|magic|spell|river|wand|potion|curse)\b/i },
  { name: 'sorry', words: /\b(sorry|apolog|my bad|bocs|forgive)\w*/i, effects: ['esc-1'] },
  { name: 'gossip', words: /\b(heard|rumou?r|gossip|who|what happened|news|tell me)\b/i },
  { name: 'buy', words: /\b(beer|s[oö]r|cigarette|smokes?|energy|case|buy|cigi)\b/i },
  { name: 'money', words: /\b(money|forint|ft|loan|borrow|credit|debt|pay)\b/i },
  { name: 'greet', words: /\b(hi|hello|hey|szia|sziasztok|good (morning|evening|day)|jó napot|csókolom|yo)\b/i },
  { name: 'agree', words: /^(ok(ay)?|yes|sure|yeah|igen|fine|alright)\b/i },
  { name: 'question', words: /\?\s*$/ },
];

export class KeywordReplies implements TypedReplyProvider {
  async interpret(text: string): Promise<TypedIntent> {
    for (const i of INTENTS) {
      if (i.words.test(text)) {
        const fallback = i.name === 'insult' ? 'antagonize' : i.name === 'greet' || i.name === 'sorry' ? 'greet' : 'typed';
        return { topics: [`typed:${i.name}`, fallback], effects: i.effects ?? [] };
      }
    }
    return { topics: ['typed'], effects: [] };
  }
}
