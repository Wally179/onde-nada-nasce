import storyDataRaw from './storyData.json';
import { ExplorePoint, StoryNode } from '../types/game';

/** Todas as cenas da história, por id. */
export const storyNodes = storyDataRaw.nodes as unknown as Record<string, StoryNode>;

export function getNode(id: string): StoryNode | null {
  return storyNodes[id] ?? null;
}

/** Um lugar da casa e o que dá para examinar nele; as cenas que passam ali dividem os mesmos pontos. */
export type ExplorePlace = { id: string; options: ExplorePoint[] };

/** Todos os lugares que dá para examinar, por nome. */
export const storyPlaces = storyDataRaw.places as unknown as Record<string, ExplorePlace>;

export function getPlace(id: string | undefined): ExplorePlace | null {
  return (id && storyPlaces[id]) || null;
}

/** Cena especial: a opção que aponta para cá volta ao menu. */
export const MENU_NODE_ID = '__menu__';

/** Cena especial: a opção que aponta para cá abre o resumo do capítulo, sem sair da cena. */
export const SUMMARY_NODE_ID = '__resumo__';

/** Cena especial: a opção que aponta para cá abre o mural para fechar a conclusão, sem sair da cena. */
export const CONCLUDE_NODE_ID = '__conclusao__';

/** Bônus de vida máxima que cada companheiro dá enquanto está no grupo. */
export const PARTY_HP_BONUS: Record<string, number> = { muro: 10, mecanica: 5 };
