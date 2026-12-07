import type { NpcSave } from '../npc/Npc';
import type { PlayerState } from '../player/PlayerState';
import type { UsageMap } from '../dialogue/select';

const KEY = 'panel-save-v1';

export interface SaveData {
  version: 1;
  hours: number;
  player: ReturnType<PlayerState['toJSON']>;
  pos: [number, number, number];
  yaw: number;
  npcs: Record<string, NpcSave>;
  usage: UsageMap;
}

export const Save = {
  load(): SaveData | null {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const d = JSON.parse(raw) as SaveData;
      return d.version === 1 ? d : null;
    } catch {
      return null;
    }
  },
  write(d: SaveData) {
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage full or blocked: ignore */ }
  },
  wipe() {
    localStorage.removeItem(KEY);
  },
};
