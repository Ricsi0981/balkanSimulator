/** Graphics quality presets. Stored in localStorage; applied live by Game.applyQuality(). */
export type QualityLevel = 'low' | 'medium' | 'high';

export interface QualityPreset {
  /** Max device pixel ratio. */
  pixelRatio: number;
  /** MSAA samples on the post-processing target (0 = off). */
  msaa: number;
  shadowMap: number;
  /** Half-size of the sun's shadow box around the player, metres. */
  shadowRange: number;
  bloom: boolean;
}

export const QUALITY: Record<QualityLevel, QualityPreset> = {
  low: { pixelRatio: 1, msaa: 0, shadowMap: 1024, shadowRange: 22, bloom: false },
  medium: { pixelRatio: 1.25, msaa: 4, shadowMap: 2048, shadowRange: 28, bloom: true },
  high: { pixelRatio: 2, msaa: 4, shadowMap: 4096, shadowRange: 34, bloom: true },
};

const KEY = 'panel-quality';

export function loadQuality(): QualityLevel {
  const q = localStorage.getItem(KEY);
  return q === 'low' || q === 'medium' || q === 'high' ? q : 'high';
}

export function saveQuality(q: QualityLevel) {
  localStorage.setItem(KEY, q);
}
