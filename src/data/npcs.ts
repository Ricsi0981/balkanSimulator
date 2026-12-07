import type { NpcCard } from '../dialogue/types';
import marika from './npcs/marika.json';
import bozsi from './npcs/bozsi.json';
import zoli from './npcs/zoli.json';

/** Add a person: write a JSON card in data/npcs and list it here. */
export const NPC_CARDS: NpcCard[] = [marika, bozsi, zoli] as NpcCard[];
