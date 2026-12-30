/** A fita da pensão: rebobinar com a caneta e gravar segurando o volume. Não se perde; só chia. */
/**
 * Músicas escolhidas pelo Wallace. Os arquivos são dele, ficam só na máquina (fora do git);
 * sem eles, toca o efeito original da opção.
 */
export const OWN_SONGS: Partial<Record<string, string>> = {
  'fita-lenta': '/assets/audio/fita/homem-na-estrada.mp3',
  'fita-barulho': '/assets/audio/fita/jackie-tequila.mp3',
  'fita-forro': '/assets/audio/fita/meu-vaqueiro.mp3',
};
/** Teto de cada música, definido pelo Wallace: nunca passa de 40 segundos. */
export const SONG_MS = 40_000;
export const WIND_TURNS = 5;
export const RECORD_MS = 12_000;
/** A faixa do ponteiro em que a fita grava limpa. */
export const CLEAN_FROM = 0.35;
export const CLEAN_TO = 0.68;

/** A volta mais curta entre dois ângulos. */
export function angleDelta(from: number, to: number): number {
  const full = Math.PI * 2;
  return ((((to - from + Math.PI) % full) + full) % full) - Math.PI;
}

/** `wound` vai de 0 a 1; só o giro no sentido do relógio conta. */
export const wind = (wound: number, radians: number): number =>
  Math.min(1, wound + Math.max(0, radians) / (WIND_TURNS * Math.PI * 2));

export type Recording = { done: number; noisy: number };

export function recordStep(state: Recording, level: number, ms: number): Recording {
  const step = Math.min(1 - state.done, ms / RECORD_MS);
  const clean = level >= CLEAN_FROM && level <= CLEAN_TO;
  return { done: state.done + step >= 1 ? 1 : state.done + step, noisy: state.noisy + (clean ? 0 : step) };
}
