/** Deixas sonoras: em que ponto de um texto cada efeito toca. Funções puras. */
import { SOUND_CUES } from '../data/sound-cues';
import type { SfxName } from '../services/sfx.service';

export function cuesIn(text: string, flags: Record<string, boolean> = {}): { at: number; sfx: SfxName }[] {
  return SOUND_CUES
    .flatMap(cue => {
      const start = text.indexOf(cue.phrase);
      const sfx = 'sfx' in cue ? cue.sfx : Object.entries(cue.byFlag).find(([flag]) => flags[flag])?.[1];
      return start < 0 || !sfx ? [] : [{ at: start + cue.phrase.length, sfx }];
    })
    .sort((a, b) => a.at - b.at);
}
