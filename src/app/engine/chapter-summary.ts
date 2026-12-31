/** O resumo do fim do capítulo: o que o jogador viveu e o que deixou passar. Funções puras. */
import { CHAPTER_ONE_MOMENTS, CHAPTER_TWO_MOMENTS } from '../data/chapter-summary';
import type { OptionSource } from './story-engine';
import { EngineState, checkCondition } from './story-engine';
import { notebookEntries } from './notebook';

const YOUNGER_BROTHER_START = 'cap1_delegacia';
const CHAPTER_TWO_PLACES = ['casa_maria', 'vila_manha', 'onibus_volta', 'arquivo', 'padaria', 'sala_volta', 'pensao', 'central', 'esquina', 'porao'];
const HOME_PLACES = ['quarto', 'sala', 'oficina'];
/** Quantas pistas do que faltou aparecem: o resto fica para descobrir. */
const MAX_HINTS = 3;

export type Chapter = 1 | 2;
/** Cenas em que um capítulo acaba e o resumo dele pode ser lido. */
const CHAPTER_ENDS: Record<string, Chapter> = { cap2_start: 1, cap2_noticia: 2 };
export const chapterEndingAt = (nodeId: string): Chapter | null => CHAPTER_ENDS[nodeId] ?? null;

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

/** No capítulo 2: quem estava junto na queda foi levado, e quem está no grupo chegou até o fim. */
function fateInRio(state: EngineState, id: string): string | null {
  if (state.world.flags[`cap2_${id}_capturad${id === 'mecanica' ? 'a' : 'o'}`]) return 'Não voltou do sobrado.';
  return state.world.party.includes(id) ? 'Está com você.' : null;
}

/** Como terminou quem veio na viagem; null para quem ficou em casa, sem insinuar que dava para trazer. */
function fateOf(state: EngineState, id: string): string | null {
  const { flags, party } = state.world;
  if (flags[`${id}_morreu`]) return 'Ficou na casa da tocha.';
  if (party.includes(id)) return flags[`${id}_salvo`] || flags[`${id}_salva`] ? 'Chegou com você, com muito sangue a menos.' : 'Chegou com você.';
  if (flags[`perdeu_${id}`]) return 'Ficou na névoa.';
  return null;
}

export function chapterSummary(state: EngineState, places: Record<string, OptionSource>, chapter: Chapter = 1): ChapterSummary {
  const younger = state.world.visited.includes(YOUNGER_BROTHER_START);
  const moments = (chapter === 2 ? CHAPTER_TWO_MOMENTS : CHAPTER_ONE_MOMENTS)
    .filter(m => !m.only || m.only === (younger ? 'cacula' : 'primeiro'))
    .filter(m => !m.secret || checkCondition(m.when, state));
  const lived = moments.filter(m => checkCondition(m.when, state));
  const points = Object.entries(places)
    .filter(([name]) => CHAPTER_TWO_PLACES.includes(name) === (chapter === 2))
    .filter(([name]) => !younger || !HOME_PLACES.includes(name))
    .flatMap(([, place]) => place.options.map(o => `${place.id}:${o.id}`));
  return {
    // O Caçula vai atrás do irmão: os companheiros eram do outro
    companions: younger && chapter === 1 ? [] : ['muro', 'mecanica'].flatMap(id => {
      const fate = chapter === 2 ? fateInRio(state, id) : fateOf(state, id);
      return fate ? [{ id, fate }] : [];
    }),
    lived: lived.map(m => m.lived),
    moments: { done: lived.length, total: moments.length },
    examined: points.filter(p => state.world.usedOptions.includes(p)).length,
    warnings: notebookEntries(state).length,
    hints: moments.filter(m => !lived.includes(m)).slice(0, MAX_HINTS).map(m => m.missed),
  };
}
