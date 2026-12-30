/** O caderno: o que já disseram do lugar e o que fazer agora, tirado só do que o jogador viveu. Funções puras. */
import { NOTEBOOK_ENTRIES, NOTEBOOK_GOALS, NotebookEntry } from '../data/notebook';
import { EngineState, checkCondition } from './story-engine';

/** O Caçula herda as cenas visitadas pelo irmão: para ele só contam as de depois da delegacia. */
function ownRoad(state: EngineState): EngineState {
  const { visited } = state.world;
  const start = Math.max(visited.lastIndexOf('cap1_delegacia'), visited.lastIndexOf('cap2_irmao'));
  const own = start < 0 ? visited : visited.slice(start);
  return { ...state, world: { ...state.world, visited: own } };
}

export function notebookEntries(state: EngineState): NotebookEntry[] {
  const mine = ownRoad(state);
  return NOTEBOOK_ENTRIES.filter(e => checkCondition(e.when, mine));
}

/** O objetivo é o da última etapa alcançada. */
export function currentGoal(state: EngineState): string {
  const mine = ownRoad(state);
  return NOTEBOOK_GOALS.filter(g => checkCondition(g.when, mine)).at(-1)?.text ?? '';
}
