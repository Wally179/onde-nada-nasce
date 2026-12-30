import type { SfxName } from '../services/sfx.service';

/** Um som preso a uma fala: toca quando a escrita chega ao fim de `phrase`. */
export type SoundCue = { phrase: string } & ({ sfx: SfxName } | { byFlag: Record<string, SfxName> });

const FITA: Record<string, SfxName> = { cap2_fita_lenta: 'fita-lenta', cap2_fita_barulho: 'fita-barulho', cap2_fita_forro: 'fita-forro' };

export const SOUND_CUES: SoundCue[] = [
  { phrase: 'ouve, atrás de você: madeira rangendo', sfx: 'casa-rangido' },
  { phrase: 'Seus dedos encostam na madeira.', sfx: 'caixa-toque' },
  { phrase: 'Ou apenas uma caixa.', sfx: 'caixa-estalo' },
  { phrase: 'Quando os seus dedos encostam', sfx: 'caixa-toque' },
  { phrase: 'Você encosta, e o Rio inteiro fica mudo.', sfx: 'caixa-toque' },
  { phrase: 'até o sinal ficar ocupado', sfx: 'orelhao-ocupado' },
  { phrase: 'A ficha cai antes do tchau.', sfx: 'orelhao-cai' },
  { phrase: 'Passos no andar de cima.', sfx: 'passos-cima' },
  { phrase: 'A tábua range.', sfx: 'casa-rangido' },
  // a fita que o irmão ouve é a que foi escolhida na pensão
  { phrase: 'Você ouve a primeira música até o fim', byFlag: FITA },
  { phrase: 'Você cantarola a primeira música da fita', byFlag: FITA },
];
