/** O estado de quem viaja com o jogador, para o HUD, a tela do companheiro e o Mestre. Funções puras. */
import { COMPANIONS, CompanionItem } from '../data/companions';
import { npcProfiles } from '../data/npcProfiles';
import { staminaOf } from './stamina';
import { checkCondition } from './story-engine';
import type { EngineState } from './story-engine';

export type CompanionVitals = { hp: number; maxHp: number; sanity: number; stamina: number };

/** Vida, sanidade e fôlego agora: o máximo está no perfil, as perdas no mundo. */
export function vitalsOf(state: EngineState, id: string): CompanionVitals {
  const attrs = npcProfiles[id]?.atributos;
  const harm = state.world.companionHarm[id] ?? { hp: 0, sanity: 0 };
  return {
    hp: Math.max(0, (attrs?.hp ?? 0) - harm.hp),
    maxHp: attrs?.maxHp ?? 0,
    sanity: Math.max(0, (attrs?.sanity ?? 0) - harm.sanity),
    stamina: staminaOf(state, id),
  };
}

/** O que está com ele agora. */
export function belongingsOf(state: EngineState, id: string): CompanionItem[] {
  return (COMPANIONS[id]?.items ?? []).filter(i => checkCondition(i.when, state));
}

/** Para o Mestre (IA): o que cada companheiro leva, para ele não inventar nem dar isso ao jogador. */
export function describeBelongings(state: EngineState, name: (id: string) => string): string[] {
  return state.world.party
    .map(id => ({ id, items: belongingsOf(state, id) }))
    .filter(({ items }) => items.length > 0)
    .map(({ id, items }) => `${name(id)} leva (é dele(a), não do jogador): ${items.map(i => i.name).join(', ')}.`);
}

/** O passado que o Mestre lê na conversa é o mesmo que o jogador lê na tela. */
export function profileForMaster(id: string) {
  const profile = npcProfiles[id];
  if (!profile) return null;
  const before = COMPANIONS[id]?.before;
  return before ? { ...profile, passado: before.join(' ') } : profile;
}
