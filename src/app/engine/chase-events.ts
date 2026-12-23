/**
 * Imprevistos da fuga: entre uma cena fixa e a próxima, o jogo sorteia um deles. Funções puras.
 * São 3 passagens, então cada partida mostra 3 imprevistos diferentes do total escrito no storyData.json.
 */
import type { StoryNode } from '../types/game';
import type { EngineState } from './story-engine';
import { checkCondition } from './story-engine';

/** Destino das opções de um imprevisto: a cena da fuga que ele interrompeu. */
export const BACK_TO_CHASE = '$volta';

export type NextScene = { state: EngineState; nodeId: string };

/** Imprevistos que ainda podem acontecer agora: não repetem na mesma fuga e respeitam a condição. */
export function eventPool(state: EngineState, nodes: Record<string, StoryNode>): StoryNode[] {
  const seen = state.world.chase?.events ?? [];
  return Object.values(nodes).filter(n => n.event && !seen.includes(n.id) && checkCondition(n.event.when, state));
}

/** Para onde a história vai de verdade: talvez um imprevisto entre na frente da próxima cena da fuga. */
export function nextScene(
  state: EngineState, target: string, nodes: Record<string, StoryNode>, random: () => number = Math.random,
): NextScene {
  const { chase } = state.world;
  const withChase = (change: Partial<NonNullable<typeof chase>>): EngineState =>
    ({ ...state, world: { ...state.world, chase: { ...chase!, ...change } } });

  if (target === BACK_TO_CHASE) {
    if (!chase?.returnTo) throw new Error('Imprevisto da fuga sem cena para voltar.');
    return { state: withChase({ returnTo: undefined }), nodeId: chase.returnTo };
  }

  const rule = nodes[target]?.chase;
  if (!chase || chase.returnTo || !rule || rule.start !== undefined) return { state, nodeId: target };

  const pool = eventPool(state, nodes);
  if (!pool.length) return { state, nodeId: target };
  const event = pool[Math.floor(random() * pool.length)];
  return { state: withChase({ returnTo: target, events: [...(chase.events ?? []), event.id] }), nodeId: event.id };
}
