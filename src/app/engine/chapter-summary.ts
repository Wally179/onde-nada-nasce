/** O resumo do fim do capítulo: o que o jogador viveu e o que deixou passar. Funções puras. */
import { CHAPTER_ONE_MOMENTS } from '../data/chapter-summary';
import type { OptionSource } from './story-engine';
import { EngineState, checkCondition } from './story-engine';
import { notebookEntries } from './notebook';

const YOUNGER_BROTHER_START = 'cap1_delegacia';
const HOME_PLACES = ['quarto', 'sala', 'oficina'];
/** Quantas pistas do que faltou aparecem: o resto fica para descobrir. */
const MAX_HINTS = 3;

export type Tally = { done: number; total: number };
export type ChapterSummary = {
  companions: { id: string; fate: string }[];
  lived: string[];
  moments: Tally;
  /** Sem total: o que dá para examinar e ouvir muda com o caminho. */
  examined: number;
  warnings: number;
  hints: string[];
};

/** Como terminou quem veio na viagem; null para quem ficou em casa, sem insinuar que dava para trazer. */
function fateOf(state: EngineState, id: string): string | null {
  const { flags, party } = state.world;
  if (flags[`${id}_morreu`]) return 'Ficou na casa da tocha.';
  if (party.includes(id)) return flags[`${id}_salvo`] || flags[`${id}_salva`] ? 'Chegou com você, com muito sangue a menos.' : 'Chegou com você.';
  if (flags[`perdeu_${id}`]) return 'Ficou na névoa.';
  return null;
}

export function chapterSummary(state: EngineState, places: Record<string, OptionSource>): ChapterSummary {
  const younger = state.world.visited.includes(YOUNGER_BROTHER_START);
  const moments = CHAPTER_ONE_MOMENTS
    .filter(m => !m.only || m.only === (younger ? 'cacula' : 'primeiro'))
    .filter(m => !m.secret || checkCondition(m.when, state));
  const lived = moments.filter(m => checkCondition(m.when, state));
  const points = Object.entries(places)
    .filter(([name]) => !younger || !HOME_PLACES.includes(name))
    .flatMap(([, place]) => place.options.map(o => `${place.id}:${o.id}`));
  return {
    // O Caçula vai atrás do irmão: os companheiros eram do outro
    companions: younger ? [] : ['muro', 'mecanica'].flatMap(id => {
      const fate = fateOf(state, id);
      return fate ? [{ id, fate }] : [];
    }),
    lived: lived.map(m => m.lived),
    moments: { done: lived.length, total: moments.length },
    examined: points.filter(p => state.world.usedOptions.includes(p)).length,
    warnings: notebookEntries(state).length,
    hints: moments.filter(m => !lived.includes(m)).slice(0, MAX_HINTS).map(m => m.missed),
  };
}
