import { Injectable, computed, inject, signal } from '@angular/core';
import { GameService } from './game.service';
import type { CheckRoll } from '../engine/option-check';
import { REROLL_STAMINA, RollResult, STAT_LABELS, TIER_LABELS, canReroll, judge, rollDie } from '../engine/dice';
import { npcName } from '../data/npcs';

export type DiceRoll = {
  /** O que está sendo tentado, mostrado acima do resultado. */
  title: string;
  check: CheckRoll;
  result: RollResult;
  /** Muda a cada arremesso, para a tela lançar o dado de novo. */
  throwId: number;
};

/** Quanto a trilha da cena abaixa enquanto o dado está na tela. */
const DUCKED_MUSIC = 0.35;

/**
 * Rola o d20 na tela. Quem precisa de um teste chama `roll` e espera: o resultado só volta
 * quando o jogador viu o dado parar e escolheu continuar (ou insistiu gastando fôlego).
 */
@Injectable({ providedIn: 'root' })
export class DiceService {
  private readonly game = inject(GameService);
  private resolve: ((result: RollResult) => void) | null = null;
  private throws = 0;
  readonly current = signal<DiceRoll | null>(null);
  /** O dado parou e o resultado está na tela. */
  readonly revealed = signal(false);
  /** Volume da trilha da cena (0 a 1): baixa enquanto o dado rola e some de vez se o número se apagou. */
  readonly musicLevel = computed(() => {
    const roll = this.current();
    if (!roll) return 1;
    return this.revealed() && roll.result.tier === 'apagado' ? 0 : DUCKED_MUSIC;
  });
  /** Tentativas de conversa que já falharam nesta cena: repetir a mesma fala não dá outro dado. */
  private readonly failedTalks = new Set<string>();

  roll(title: string, check: CheckRoll): Promise<RollResult> {
    if (this.current()) return Promise.reject(new Error('Já há um dado rolando.'));
    return new Promise(resolve => {
      this.resolve = resolve;
      this.current.set({ title, check, result: judge(rollDie(), check), throwId: ++this.throws });
    });
  }

  canReroll(): boolean {
    const roll = this.current();
    return !!roll && canReroll(roll.result, this.game.stats().stamina);
  }

  /** Insiste: gasta fôlego e arremessa outra vez. Vale o novo resultado. */
  reroll(): void {
    const roll = this.current();
    if (!roll || !this.canReroll()) return;
    this.game.drainStamina(REROLL_STAMINA);
    this.current.set({ ...roll, result: judge(rollDie(), roll.check), throwId: ++this.throws });
  }

  finish(): void {
    const roll = this.current();
    if (!roll) return;
    this.current.set(null);
    this.resolve?.(roll.result);
    this.resolve = null;
  }

  hasFailedTalk(key: string): boolean {
    return this.failedTalks.has(key);
  }

  rememberFailedTalk(key: string): void {
    this.failedTalks.add(key);
  }

  /** Fecha sem resultado (a tela do jogo saiu no meio da rolagem). */
  cancel(): void {
    this.failedTalks.clear();
    this.current.set(null);
    this.resolve = null;
  }
}

export function rollerName(check: CheckRoll): string {
  return check.who ? npcName(check.who) : 'Você';
}

/** "Agilidade 3 + 9 no dado = 12, contra 12". O número apagado não entra em conta nenhuma. */
export function describeSum(result: RollResult): string {
  if (result.tier === 'apagado') return 'Não há número para somar.';
  return `${result.die} no dado + ${result.bonus} de ${STAT_LABELS[result.stat]} = ${result.total}, contra ${result.dc}`;
}

/** Linha que fica registrada na narrativa. */
export function logLine(result: RollResult): string {
  return `[ d20: ${describeSum(result)} ${TIER_LABELS[result.tier]}. ]`.replace(/(\d) (Conseguiu|Falhou)/, '$1. $2');
}
