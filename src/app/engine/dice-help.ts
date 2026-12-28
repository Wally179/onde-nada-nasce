/**
 * Ajuda no dado: quem está por perto joga o dele, com o próprio atributo e o próprio fôlego.
 * A ajuda nunca piora: vale o melhor dos dois resultados.
 */
import { npcProfiles } from '../data/npcProfiles';
import { isDying } from './chase';
import { REROLL_STAMINA, RollTier, canReroll } from './dice';
import { CheckResult, CheckRoll, buildRoll } from './option-check';
import { staminaOf } from './stamina';
import type { EngineState } from './story-engine';

const TIER_RANK: Record<RollTier, number> = { apagado: 0, falha: 1, preco: 2, sucesso: 3 };

export type Helper = { id: string; check: CheckRoll; tired: boolean };

/** Quem pode ser chamado para esta rolagem. `unavailable`: quem já ajudou nela, ou é o alvo da conversa. */
export function helpersFor(state: EngineState, check: CheckRoll, result: CheckResult, unavailable: string[]): Helper[] {
  if (!canReroll(result, REROLL_STAMINA)) return [];
  return [...new Set([...state.world.party, ...state.world.guests])]
    .filter(id => npcProfiles[id] && !isDying(state.world, id) && id !== check.who && !unavailable.includes(id))
    .map(id => ({ id, check: helperRoll(state, check, id), tired: staminaOf(state, id) < REROLL_STAMINA }));
}

/** Mesma tarefa e mesma dificuldade, com o atributo de quem ajuda (e a hesitação dele, não a de quem pediu). */
function helperRoll(state: EngineState, check: CheckRoll, id: string): CheckRoll {
  return { ...buildRoll(state, check.stat, check.taskDc, id), helping: true };
}

export function betterResult(current: CheckResult, helped: CheckResult): CheckResult {
  return TIER_RANK[helped.tier] > TIER_RANK[current.tier] ? helped : current;
}
