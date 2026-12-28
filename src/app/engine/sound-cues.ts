/** Deixas sonoras: em que ponto de um texto cada efeito toca. Funções puras. */
import { SOUND_CUES } from '../data/sound-cues';
import type { SfxName } from '../services/sfx.service';

export function cuesIn(text: string): { at: number; sfx: SfxName }[] {
  return SOUND_CUES
    .flatMap(({ phrase, sfx }) => {
      const start = text.indexOf(phrase);
      return start < 0 ? [] : [{ at: start + phrase.length, sfx }];
    })
    .sort((a, b) => a.at - b.at);
}
