/** Tiny typed event bus. Every system talks through this so later steps plug in without rewiring. */
export type GameEvents = {
  'player:bought': { item: string; price: number; credit: boolean };
  'player:used': { item: string };
  'player:hurt': { amount: number; by?: string };
  'world:event': { tag: string; about?: string; npc?: string; pos?: { x: number; y: number; z: number } };
  'npc:hit': { npc: string; damage: number; item?: string };
  'conversation:start': { npc: string };
  'conversation:end': { npc: string; how: 'ended' | 'walked' | 'fight' | 'hardcut' };
  'hardcut': { id: string };
  'subtitle': { speaker: string; text: string; bark?: boolean };
  'toast': { text: string };
};

type Handler<T> = (payload: T) => void;

export class EventBus {
  private handlers = new Map<string, Set<Handler<any>>>();

  on<K extends keyof GameEvents>(name: K, fn: Handler<GameEvents[K]>): () => void {
    let set = this.handlers.get(name);
    if (!set) this.handlers.set(name, (set = new Set()));
    set.add(fn);
    return () => set!.delete(fn);
  }

  emit<K extends keyof GameEvents>(name: K, payload: GameEvents[K]): void {
    this.handlers.get(name)?.forEach((fn) => fn(payload));
  }
}
