import type { SfxName } from '../services/sfx.service';

/** Um som preso a uma fala: toca quando a escrita chega ao fim de `phrase`. */
export type SoundCue = { phrase: string; sfx: SfxName };

export const SOUND_CUES: SoundCue[] = [
  { phrase: 'ouve, atrás de você: madeira rangendo', sfx: 'casa-rangido' },
];
