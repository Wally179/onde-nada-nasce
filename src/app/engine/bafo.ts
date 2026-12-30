/** Bafo: mirar a mão em concha no monte, armar a força e soltar. Funções puras (a animação fica no componente). */
import { DICE_FACES, blankFaces } from './dice';

export type BafoHit = 'todas' | 'uma' | 'nenhuma';
export type BafoEnd = 'venceu' | 'preco' | 'perdeu' | 'apagado';
/** Quais figurinhas foram para você (`mine`) e para o menino (`his`). */
export type BafoState = { slaps: number; misses: number; mine: number[]; his: number[]; end: BafoEnd | null };

export const BAFO_START: BafoState = { slaps: 0, misses: 0, mine: [], his: [], end: null };
/** O monte tem cinco: saem de cima para baixo (4, 3, 2, 1) e o Romário (0) é o último. */
export const BAFO_CARDS = 5;
/** O menino leva a de cima a cada tantos erros seus. */
const BOY_EVERY = 2;

export const cardsLeft = (state: BafoState): number => BAFO_CARDS - state.mine.length - state.his.length;
/** O tapa que pegaria o Romário: é nele, e só nele, que a mão pode parar no ar. */
export const romarioAtStake = (state: BafoState, hit: BafoHit): boolean =>
  hit !== 'nenhuma' && cardsLeft(state) <= (hit === 'todas' ? 2 : 1);
export const BAFO_IDEAL_POWER = 0.7;

/** A mão vai e volta por cima do monte, e aperta um pouco a cada rodada. */
const SWAY_MS = 1900;
const SWAY_FASTER_MS = 180;
/** Tempo para a força ir do nada ao máximo. */
const RISE_MS = 900;
const RISE_FASTER_MS = 80;

export const aimAt = (ms: number, slaps: number): number => Math.sin((ms / (SWAY_MS - slaps * SWAY_FASTER_MS)) * Math.PI * 2);

/** Enquanto segura, a força sobe até o máximo e volta. */
export function powerAt(ms: number, slaps: number): number {
  const phase = (ms / (RISE_MS - slaps * RISE_FASTER_MS)) % 2;
  return phase <= 1 ? phase : 2 - phase;
}

/** Folga da força (em volta do ideal) e da mira (em volta do meio). A agilidade alarga as duas. */
export function bafoZones(agility: number) {
  const extra = Math.max(0, agility);
  return {
    todas: { power: 0.05 + extra * 0.006, aim: 0.14 + extra * 0.015 },
    uma: { power: 0.16 + extra * 0.01, aim: 0.36 + extra * 0.02 },
  };
}

export function hitOf(power: number, aim: number, agility: number): BafoHit {
  const zones = bafoZones(agility);
  const inside = (z: { power: number; aim: number }) => Math.abs(power - BAFO_IDEAL_POWER) <= z.power && Math.abs(aim) <= z.aim;
  if (inside(zones.todas)) return 'todas';
  return inside(zones.uma) ? 'uma' : 'nenhuma';
}

/** A chance de a mão parar no ar é a mesma de cair uma face sem número no d20. */
export const voidChance = (sanity: number): number => blankFaces(sanity) / DICE_FACES;

export function slap(state: BafoState, hit: BafoHit, blank = false): BafoState {
  if (state.end) return state;
  const slaps = state.slaps + 1;
  if (blank && romarioAtStake(state, hit)) return { ...state, slaps, end: 'apagado' };
  const misses = state.misses + (hit === 'nenhuma' ? 1 : 0);
  const left = cardsLeft(state);
  const boy = hit === 'nenhuma' && misses % BOY_EVERY === 0;
  const count = Math.min(left, hit === 'todas' ? 2 : hit === 'uma' || boy ? 1 : 0);
  const taken = Array.from({ length: count }, (_, i) => left - 1 - i);
  const mine = boy ? state.mine : [...state.mine, ...taken];
  const his = boy ? [...state.his, ...taken] : state.his;
  const end = left > count ? null : mine.length === BAFO_CARDS ? 'venceu' : mine.length ? 'preco' : 'perdeu';
  return { slaps, misses, mine, his, end };
}

/** Por que não virou, para a próxima rodada. */
export function missLine(power: number, aim: number): string {
  if (Math.abs(aim) > 0.45) return 'Pegou fora do monte.';
  if (power < BAFO_IDEAL_POWER - 0.12) return 'Fraco demais. O vento não levantou nada.';
  if (power > BAFO_IDEAL_POWER + 0.12) return 'Forte demais. A mão chapou em cima.';
  return 'Quase. Levantaram e caíram de volta.';
}
