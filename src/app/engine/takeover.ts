/** O irmão caçula assume: quando isso pode acontecer e com o que ele chega. Funções puras. */
import type { PlayerCharacter } from '../types/game';
import { PLAYER_ATTRIBUTES } from './attributes';
import { COMPANION_MAX_HP, forgetRoad, handOverChaseFlags } from './chase';
import type { EngineState } from './story-engine';

export const BROTHER_CHAPTER_TWO_NODE = 'cap2_irmao';
const BROTHER_CHAPTER_ONE_NODE = 'cap1_delegacia';
/** O que é só de quem viveu a cena: o irmão não lembra. */
const PERSONAL_FLAGS = /^(mural_|cap2_figurinha$)/;

/** Cenas de onde não se volta: a partida guardada some. */
export const isGameOver = (nodeId: string): boolean => nodeId === 'cap2_fim';

/** No capítulo 2, quem estava junto na morte é capturado, e quem ficou de fora vai com o irmão. */
const COMPANIONS = [
  { id: 'muro', captured: 'cap2_muro_capturado' },
  { id: 'mecanica', captured: 'cap2_mecanica_capturada' },
];

/** Para onde o jogo vai se o irmão assumir depois de uma morte; null = fim de jogo. */
export function extraLifeTarget(state: EngineState, nodeId: string, character: PlayerCharacter): string | null {
  if (character !== 'Protagonista') return null;
  if (!nodeId.startsWith('cap2_') || nodeId === 'cap2_start') return BROTHER_CHAPTER_ONE_NODE;
  // no capítulo 2 ele só sabe para onde ir se recebeu a ligação
  return state.world.flags['cap2_recado'] ? BROTHER_CHAPTER_TWO_NODE : null;
}

/** Mesmo mundo, outra pessoa: ficha nova e mochila dele. */
export function brotherSheet(state: EngineState): EngineState {
  const { world } = state;
  const kept = Object.entries(handOverChaseFlags(world.flags)).filter(([flag]) => !PERSONAL_FLAGS.test(flag));
  const called = world.flags['ligou_pro_irmao'] || world.flags['cap2_recado'];
  // o recado só existe no capítulo 2
  const taken = world.flags['cap2_recado'] ? COMPANIONS.filter(c => world.party.includes(c.id)) : [];
  // morto, perdido na névoa ou abandonado não volta
  const gone = (id: string) => world.flags[`perdeu_${id}`] || world.flags[`abandonou_${id}`]
    || (world.companionHarm[id]?.hp ?? 0) >= COMPANION_MAX_HP[id];
  // quem ficou de fora vai com o irmão, mesmo que o protagonista estivesse sozinho
  const free = world.flags['cap2_recado'] ? COMPANIONS.filter(c => !taken.includes(c) && !gone(c.id)).map(c => c.id) : [];
  for (const c of taken) kept.push([c.captured, true]);
  return {
    ...state,
    inventory: ['Revólver .38 raspado (6 balas)', ...(world.flags['cap2_recado'] ? ['Recado do Rio'] : called ? ['Anotações do Orelhão'] : [])],
    stats: { ...state.stats, ...PLAYER_ATTRIBUTES.Cacula, hp: 20, maxHp: 20, sanity: 100, stamina: 100 },
    world: {
      ...world, party: free, guests: [], stash: [], companionHarm: {}, sceneEdits: {},
      usedOptions: forgetRoad(world.usedOptions), flags: Object.fromEntries(kept),
      mural: { readings: {}, conclusion: null },
    },
  };
}
