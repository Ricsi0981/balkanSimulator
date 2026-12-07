import items from './items.json';
import type { ItemDef } from '../dialogue/types';

export const ITEMS: Record<string, ItemDef> = items as unknown as Record<string, ItemDef>;

export function itemName(id: string) {
  return ITEMS[id]?.name ?? id;
}
