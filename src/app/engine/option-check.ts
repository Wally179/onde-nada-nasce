/**
 * Liga uma opção da história (`check`) ao d20: quem rola, com que atributo e contra qual dificuldade.
 */
import type { OptionCheck } from '../types/world';
import { npcProfiles } from '../data/npcProfiles';
import { DiceStat, HESITATION_DC, HESITATION_TRUST, RollOutcome, RollRequest } from './dice';
import { EngineState, checkCondition } from './story-engine';

export type CheckRoll = RollRequest & {
  /** Id do NPC que rola, ou null quando é o jogador. */
  who: string | null;
  /** O companheiro confia pouco no jogador: a dificuldade já subiu por isso. */
  hesitates: boolean;
  /** Dificuldade da tarefa em si, sem a hesitação de quem rola. */
  taskDc: number;
  /** Está jogando o dado para ajudar quem rolou primeiro. */
  helping?: boolean;
};

export type CheckResult = CheckRoll & RollOutcome;

/** Monta a rolagem. Um NPC sem ficha (ou ausente do catálogo) não rola: age o jogador. */
export function buildRoll(state: EngineState, stat: DiceStat, dc: number, who?: string | null): CheckRoll {
  const npc = who ? npcProfiles[who]?.atributos : undefined;
  const trust = who ? state.world.relations[who]?.confianca : undefined;
  const hesitates = !!npc && trust !== undefined && trust < HESITATION_TRUST;
  return {
    stat,
    bonus: npc ? npc[stat] : state.stats[stat],
    dc: dc + (hesitates ? HESITATION_DC : 0),
    sanity: state.stats.sanity,
    who: npc ? who! : null,
    hesitates,
    taskDc: dc,
  };
}

export function rollForOption(check: OptionCheck, state: EngineState): CheckRoll {
  const extra = (check.mods ?? []).filter(m => checkCondition(m.when, state)).reduce((sum, m) => sum + m.dc, 0);
  return buildRoll(state, check.stat, check.dc + extra, check.who);
}
