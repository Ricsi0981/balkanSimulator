import type { Outfit } from './Body';

/** What each regular wears. Placeholder until the Blender look test swaps in real meshes. */
export const OUTFITS: Record<string, Outfit> = {
  bozsi: {
    skin: '#e3b59a', hair: '#c9c4bd', top: '#5a3b4e', topAccent: '#7a5468', legs: '#3a2f3a', shoes: '#2a211c',
    skirt: true, hairStyle: 'scarf', scarf: '#a8382f', build: 1.12, hunch: 0.75, glasses: false,
  },
  marika: {
    skin: '#e8b99c', hair: '#6e2350', top: '#3b6fa8', legs: '#2c2c34', shoes: '#ece8e0',
    hairStyle: 'curly', build: 1.08, hunch: 0.1, glasses: true, apron: '#e9e4d6',
  },
  zoli: {
    skin: '#d9a88a', hair: '#6b6258', top: '#4a3a6a', topAccent: '#2e2546', legs: '#3a3f4a', shoes: '#5a4030',
    hairStyle: 'short', build: 0.92, hunch: 0.25, beard: true, hat: 'party', cape: '#c9a23a',
  },
};

export const DEFAULT_OUTFIT: Outfit = {
  skin: '#e0b090', hair: '#2a2420', top: '#555a60', legs: '#2b2b30', shoes: '#222',
  hairStyle: 'short', build: 1, hunch: 0.1,
};
