/**
 * A mochila: quanto cabe, o que vai e o que fica em casa, e o uso de itens. Funções puras.
 * Itens sem `size` no catálogo vão no bolso e não ocupam espaço.
 */
import { itemDefFor } from '../data/items';
import type { StoryNode } from '../types/game';
import type { EngineState } from './story-engine';
import { applyEffects } from './story-engine';

/** Espaços da mochila. Tudo o que há na república soma mais que isto, de propósito. */
export const BACKPACK_SLOTS = 5;

export const sizeOf = (name: string): number => itemDefFor(name).size ?? 0;

export const spaceUsed = (names: string[]): number => names.reduce((sum, n) => sum + sizeOf(n), 0);

/** O que disputa espaço: o que já estava na mochila e o que foi separado pela casa. */
export function packables(state: EngineState): string[] {
  return [...new Set([...state.inventory.filter(i => sizeOf(i) > 0), ...state.world.stash])];
}

/** Só há o que arrumar se algo foi separado e a próxima cena é fora de casa. */
export function needsPacking(state: EngineState, next: StoryNode | null): boolean {
  return !!next?.packBefore && state.world.stash.length > 0;
}

/** Põe ou tira um item da seleção; devolve a mesma lista se ele não couber. */
export function togglePacked(chosen: string[], name: string): string[] {
  if (chosen.includes(name)) return chosen.filter(i => i !== name);
  return spaceUsed([...chosen, name]) <= BACKPACK_SLOTS ? [...chosen, name] : chosen;
}

/** Enche a mochila na ordem da lista, com o que couber. */
export function fillBackpack(names: string[]): string[] {
  return names.reduce<string[]>((chosen, name) => (chosen.includes(name) ? chosen : togglePacked(chosen, name)), []);
}

export function packBackpack(state: EngineState, chosen: string[]): EngineState {
  const available = packables(state);
  const taken = fillBackpack(chosen.filter(i => available.includes(i)));
  const pockets = state.inventory.filter(i => sizeOf(i) === 0);
  return { ...state, inventory: [...pockets, ...taken], world: { ...state.world, stash: [] } };
}

const sameStats = (a: EngineState, b: EngineState) =>
  a.stats.hp === b.stats.hp && a.stats.sanity === b.stats.sanity && a.stats.stamina === b.stats.stamina;

/** Usa um item da mochila. Se agora não faria diferença, ele não se gasta. */
export function useItem(state: EngineState, name: string): { state: EngineState; text: string } | null {
  const use = itemDefFor(name, state.world.foundItems[name]).use;
  if (!use || !state.inventory.includes(name)) return null;
  const after = applyEffects(state, use.effects);
  if (sameStats(after, state)) return { state, text: use.notNeeded };
  return { state: applyEffects(after, { removeItem: [name] }), text: use.result };
}
