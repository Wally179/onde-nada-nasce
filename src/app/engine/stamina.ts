/**
 * O fôlego é de quem faz a força: o do jogador fica em `stats`, o de cada companheiro em `companionHarm`. Funções puras.
 */
import type { WorldState } from '../types/world';
import { npcProfiles } from '../data/npcProfiles';
import type { EngineState } from './story-engine';

const FULL = 100;

function companionStamina(world: WorldState, id: string): number {
  return Math.max(0, (npcProfiles[id]?.atributos.stamina ?? 0) - (world.companionHarm[id]?.stamina ?? 0));
}

/** Fôlego de um companheiro, ou do jogador quando `who` é null. */
export function staminaOf(state: Pick<EngineState, 'world' | 'stats'>, who: string | null): number {
  return who ? companionStamina(state.world, who) : state.stats.stamina;
}

/** Muda o fôlego de uma pessoa só: negativo cansa, positivo descansa. */
export function changeStamina(state: EngineState, who: string | null, delta: number): EngineState {
  if (!who) return { ...state, stats: { ...state.stats, stamina: Math.min(FULL, Math.max(0, state.stats.stamina + delta)) } };
  const harm = state.world.companionHarm[who] ?? { hp: 0, sanity: 0 };
  const spent = Math.min(FULL, Math.max(0, (harm.stamina ?? 0) - delta));
  return { ...state, world: { ...state.world, companionHarm: { ...state.world.companionHarm, [who]: { ...harm, stamina: spent } } } };
}

/** Quando a cena deixa o jogador descansar, quem está com ele descansa também. */
export function restCompanions(state: EngineState, amount: number): EngineState {
  if (amount <= 0) return state;
  return state.world.party.reduce((s, id) => (s.world.companionHarm[id]?.stamina ? changeStamina(s, id, amount) : s), state);
}
