/** O caderno: o que já disseram do lugar e o que fazer agora, tirado só do que o jogador viveu. Funções puras. */
import { NOTEBOOK_ENTRIES, NOTEBOOK_GOALS, NotebookEntry } from '../data/notebook';
import { EngineState, checkCondition } from './story-engine';

export const notebookEntries = (state: EngineState): NotebookEntry[] =>
  NOTEBOOK_ENTRIES.filter(e => checkCondition(e.when, state));

/**
 * O objetivo é o da última etapa alcançada. O Caçula herda as cenas visitadas pelo irmão,
 * então para ele só contam as etapas de depois da delegacia.
 */
export function currentGoal(state: EngineState): string {
  const { visited } = state.world;
  const start = visited.lastIndexOf('cap1_delegacia');
  const own = start < 0 ? visited : visited.slice(start);
  const mine: EngineState = { ...state, world: { ...state.world, visited: own } };
  return NOTEBOOK_GOALS.filter(g => checkCondition(g.when, mine)).at(-1)?.text ?? '';
}
