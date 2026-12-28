/**
 * Personagens com iniciativa: quem puxa conversa ao chegar na cena e quem muda de vez quando certo assunto aparece.
 * Só funções puras; o conteúdo (falas, gatilhos) fica em cada cena do storyData.json.
 */
import type { StoryNode } from '../types/game';
import type { NpcBreak, WorldState } from '../types/world';
import { EngineState, checkCondition, presentNpcs } from './story-engine';

export type OpeningLine = { npcId: string; text: string };

/** Como o personagem está agora, para o Mestre (IA). Sem `trigger`, nada mais o quebra. */
export type NpcSceneState = { behavior: string; trigger: string | null };

const openerKey = (nodeId: string) => `${nodeId}:opener`;

/** A fala de quem ainda vai abrir o chat sozinho nesta cena, ou null se ninguém vai (ou já abriu). */
export function pendingOpening(node: StoryNode, state: EngineState): OpeningLine | null {
  return node.opener?.waits ? null : greetingOf(node, state);
}

/** A primeira fala de quem recebe o jogador nesta cena, ou null se ninguém recebe (ou já falou). */
export function greetingOf(node: StoryNode, state: EngineState): OpeningLine | null {
  if (!node.opener || state.world.chase || state.world.usedOptions.includes(openerKey(node.id))) return null;
  const { npcId } = node.opener;
  const lost = (node.breaks ?? []).some(b => b.npcId === npcId && state.world.flags[b.flag]);
  if (lost || !presentNpcs(node, state.world).includes(npcId)) return null;
  const line = node.opener.lines.find(l => checkCondition(l.when, state));
  return line ? { npcId, text: line.text } : null;
}

/** Cada personagem puxa conversa uma vez só por cena. */
export function markOpened(world: WorldState, nodeId: string): WorldState {
  return { ...world, usedOptions: [...world.usedOptions, openerKey(nodeId)] };
}

/** O que ainda pode quebrar este personagem nesta cena. */
export function pendingBreak(node: StoryNode, world: WorldState, npcId: string): NpcBreak | null {
  return (node.breaks ?? []).find(b => b.npcId === npcId && !world.flags[b.flag]) ?? null;
}

export function npcSceneStates(node: StoryNode, world: WorldState, npcIds: string[]): Record<string, NpcSceneState> {
  const breaks = (node.breaks ?? []).filter(b => npcIds.includes(b.npcId));
  return Object.fromEntries(breaks.map((b): [string, NpcSceneState] => [
    b.npcId,
    world.flags[b.flag] ? { behavior: b.after, trigger: null } : { behavior: b.before, trigger: b.trigger },
  ]));
}
