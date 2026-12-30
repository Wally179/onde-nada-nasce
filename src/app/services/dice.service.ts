import { Injectable, computed, inject, signal } from '@angular/core';
import { GameService } from './game.service';
import { AutosaveService } from './autosave.service';
import type { CheckResult, CheckRoll } from '../engine/option-check';
import { REROLL_STAMINA, RollResult, STAT_LABELS, TIER_LABELS, canReroll, judge } from '../engine/dice';
import { Helper, betterResult, helpersFor } from '../engine/dice-help';
import { staminaOf } from '../engine/stamina';
import { npcName } from '../data/npcs';

export type DiceRoll = {
  /** O que está sendo tentado, mostrado acima do resultado. */
  title: string;
  check: CheckRoll;
  /** O que está valendo. */
  result: CheckResult;
  /** O dado que está na tela: numa ajuda que não melhorou nada, difere de `result`. */
  thrown: CheckResult;
  /** Quem não pode ajudar nesta rolagem: já ajudou, ou é com quem se está falando. */
  unavailable: string[];
  /** Muda a cada arremesso, para a tela lançar o dado de novo. */
  throwId: number;
};

/** Quanto a trilha da cena abaixa enquanto o dado está na tela. */
const DUCKED_MUSIC = 0.35;

/**
 * Rola o d20 na tela. Quem precisa de um teste chama `roll` e espera: o resultado só volta
 * quando o jogador viu o dado parar e escolheu continuar (ou insistiu, ou chamou alguém para ajudar).
 */
@Injectable({ providedIn: 'root' })
export class DiceService {
  private readonly game = inject(GameService);
  private resolve: ((result: CheckResult) => void) | null = null;
  private throws = 0;
  private readonly autosave = inject(AutosaveService);
  /** A semente que repete o dado que está valendo. */
  private standingSeed = 0;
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

  roll(title: string, check: CheckRoll, unavailable: string[] = []): Promise<CheckResult> {
    if (this.current()) return Promise.reject(new Error('Já há um dado rolando.'));
    return new Promise(resolve => {
      this.resolve = resolve;
      this.standingSeed = this.game.diceSeed();
      const result = judge(this.game.nextDie(), check);
      this.current.set({ title, check, result, thrown: result, unavailable, throwId: ++this.throws });
    });
  }

  canReroll(): boolean {
    const roll = this.current();
    return !!roll && canReroll(roll.result, staminaOf(this.game.engineState(), roll.check.who));
  }

  /** Quem o jogador pode chamar para ajudar agora. */
  helpers(): Helper[] {
    const roll = this.current();
    return roll ? helpersFor(this.game.engineState(), roll.check, roll.result, roll.unavailable) : [];
  }

  /** Quem ajuda gasta o próprio fôlego e joga o dado dele; vale o melhor resultado. */
  help(id: string): void {
    const roll = this.current();
    const helper = this.helpers().find(h => h.id === id && !h.tired);
    if (!roll || !helper) return;
    this.game.drainStamina(REROLL_STAMINA, id);
    const seed = this.game.diceSeed();
    const thrown = judge(this.game.nextDie(), helper.check);
    this.current.set({ ...roll, thrown, result: betterResult(roll.result, thrown), unavailable: [...roll.unavailable, id], throwId: ++this.throws });
    if (this.current()!.result === thrown) this.standingSeed = seed;
    this.keep();
  }

  /** Insiste: quem está rolando gasta o próprio fôlego e arremessa outra vez. Vale o novo resultado. */
  reroll(): void {
    const roll = this.current();
    if (!roll || !this.canReroll()) return;
    this.game.drainStamina(REROLL_STAMINA, roll.check.who);
    this.standingSeed = this.game.diceSeed();
    const result = judge(this.game.nextDie(), roll.check);
    this.current.set({ ...roll, result, thrown: result, throwId: ++this.throws });
    this.keep();
  }

  /** Guarda o fôlego gasto e o dado válido, para recarregar a página não desfazer. */
  private keep(): void {
    this.autosave.store({ ...this.game.getState(), diceSeed: this.standingSeed });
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
export function logLine(result: CheckResult): string {
  return `[ d20${result.helping ? ` (${rollerName(result)} ajudou)` : ''}: ${describeSum(result)} ${TIER_LABELS[result.tier]}. ]`.replace(/(\d) (Conseguiu|Falhou)/, '$1. $2');
}
