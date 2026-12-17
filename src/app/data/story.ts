import storyDataRaw from './storyData.json';
import { StoryNode } from '../types/game';

/** Todas as cenas da história, por id. */
export const storyNodes = storyDataRaw.nodes as unknown as Record<string, StoryNode>;

export function getNode(id: string): StoryNode | null {
  return storyNodes[id] ?? null;
}

/** Cena especial: a opção que aponta para cá volta ao menu. */
export const MENU_NODE_ID = '__menu__';

/** Bônus de vida máxima que cada companheiro dá enquanto está no grupo. */
export const PARTY_HP_BONUS: Record<string, number> = { muro: 10, mecanica: 5 };
