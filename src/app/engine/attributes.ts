/**
 * Atributos de quem o jogador controla. Escala de 1 a 5: 5 é o ponto forte, 1 o fraco.
 * Todos os que rolam o dado somam o mesmo total; os dos companheiros ficam em data/npcProfiles.ts.
 */
import type { PlayerCharacter, PlayerStats } from '../types/game';
import type { DiceStat } from './dice';

export const MAX_ATTRIBUTE = 5;
export const ATTRIBUTE_TOTAL = 13;

export type Attributes = Record<DiceStat, number>;

export const PLAYER_ATTRIBUTES: Record<PlayerCharacter, Attributes> = {
  Protagonista: { strength: 2, agility: 3, intelligence: 5, charisma: 3 },
  Cacula: { strength: 5, agility: 5, intelligence: 2, charisma: 1 },
};

/** Atributos não mudam durante o jogo: um save antigo, com a escala de 1 a 10, passa a valer a atual. */
export function withCurrentAttributes(stats: PlayerStats, character: PlayerCharacter): PlayerStats {
  return { ...stats, ...PLAYER_ATTRIBUTES[character] };
}
