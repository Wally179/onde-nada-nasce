/**
 * Mural de pistas: o jogador liga duas cartas e escolhe como entender. Nada avisa se errou.
 * Dá para refazer até confirmar a conclusão; depois ela vale. Funções puras.
 */
import {
  MURAL_CARDS, MURAL_CONCLUSIONS, MURAL_DEFAULT_CONCLUSION, MURAL_LINKS,
  MuralCard, MuralConclusion, MuralLink, MuralReading,
} from '../data/mural';
import type { EngineState } from './story-engine';

export function muralCards(state: EngineState): MuralCard[] {
  return MURAL_CARDS.filter(c => state.world.flags[`mural_${c.id}`]);
}

export function linkFor(a: string, b: string): MuralLink | undefined {
  return MURAL_LINKS.find(l => a !== b && l.cards.includes(a) && l.cards.includes(b));
}

/** As ligações feitas, com a leitura escolhida em cada uma. */
export function muralLinks(state: EngineState): { link: MuralLink; reading: MuralReading }[] {
  return MURAL_LINKS.flatMap(link => {
    const reading = link.readings.find(r => r.id === state.world.mural.readings[link.id]);
    return reading ? [{ link, reading }] : [];
  });
}

function withReadings(state: EngineState, readings: Record<string, string>): EngineState {
  return { ...state, world: { ...state.world, mural: { ...state.world.mural, readings } } };
}

export function setReading(state: EngineState, linkId: string, readingId: string): EngineState {
  if (state.world.mural.conclusion) return state;
  const link = MURAL_LINKS.find(l => l.id === linkId);
  const found = new Set(muralCards(state).map(c => c.id));
  if (!link?.readings.some(r => r.id === readingId) || !link.cards.every(c => found.has(c))) return state;
  return withReadings(state, { ...state.world.mural.readings, [linkId]: readingId });
}

export function unlink(state: EngineState, linkId: string): EngineState {
  if (state.world.mural.conclusion) return state;
  const { [linkId]: _, ...readings } = state.world.mural.readings;
  return withReadings(state, readings);
}

export function availableConclusions(state: EngineState): MuralConclusion[] {
  const led = new Set(muralLinks(state).map(l => l.reading.leads));
  const open = MURAL_CONCLUSIONS.filter(c => led.has(c.id));
  return open.length ? open : MURAL_CONCLUSIONS.filter(c => c.id === MURAL_DEFAULT_CONCLUSION);
}

/** Grava a conclusão e o fato `mural_conclusao_<id>`, para as cenas seguintes usarem como condição. */
export function confirmConclusion(state: EngineState, id: string): EngineState {
  if (state.world.mural.conclusion || !availableConclusions(state).some(c => c.id === id)) return state;
  return {
    ...state,
    world: {
      ...state.world,
      flags: { ...state.world.flags, [`mural_conclusao_${id}`]: true },
      mural: { ...state.world.mural, conclusion: id },
    },
  };
}
