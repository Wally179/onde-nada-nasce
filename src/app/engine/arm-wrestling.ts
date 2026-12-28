/** Queda de braço com o Muro: empurrar no ritmo, quando o marcador passa pelo meio. Funções puras (a animação fica no componente). */

export type PushQuality = 'cheio' | 'bom' | 'fora' | 'parado';
export type ArmState = {
  /** Onde estão as mãos: -1 = a sua mão na mesa, 0 = no alto, 1 = a dele na mesa. */
  lean: number;
  /** Quantas vezes o marcador já atravessou a barra. */
  sweeps: number;
  last: PushQuality | null;
};

export const ARM_START: ArmState = { lean: 0, sweeps: 0, last: null };
/** Até onde do meio (0 a 1) o empurrão ainda vale. */
export const FULL_ZONE = 0.16;
export const GOOD_ZONE = 0.42;

/** Tempo de uma travessia: começa lento e aperta aos poucos. */
const SWEEP_MS = 1150;
const SWEEP_MIN_MS = 750;
const SWEEP_FASTER_MS = 25;

/** Quanto as mãos andam em cada travessia, já contando a força do Muro. */
const MOVE: Record<PushQuality, number> = { cheio: 0.2, bom: 0.1, fora: -0.12, parado: -0.14 };

export const sweepMs = (sweeps: number): number => Math.max(SWEEP_MIN_MS, SWEEP_MS - sweeps * SWEEP_FASTER_MS);

/** Posição do marcador na barra (-1 a 1). Ele vai e volta, uma travessia de cada vez. */
export function markerAt(progress: number, sweeps: number): number {
  const x = Math.min(1, Math.max(0, progress)) * 2 - 1;
  return sweeps % 2 === 0 ? x : -x;
}

export function qualityAt(marker: number): PushQuality {
  const distance = Math.abs(marker);
  if (distance <= FULL_ZONE) return 'cheio';
  return distance <= GOOD_ZONE ? 'bom' : 'fora';
}

/** Fim de uma travessia: conta o único empurrão dela, ou a falta dele. */
export function endSweep(state: ArmState, push: PushQuality | null): ArmState {
  const last = push ?? 'parado';
  const lean = Math.min(1, Math.max(-1, Math.round((state.lean + MOVE[last]) * 100) / 100));
  return { lean, sweeps: state.sweeps + 1, last };
}

export const armResult = (state: ArmState): 'venceu' | 'perdeu' | null =>
  state.lean >= 1 ? 'venceu' : state.lean <= -1 ? 'perdeu' : null;

/** O que o Muro diz, do pior para o melhor momento do jogador. */
const LINES: [number, string][] = [
  [-1, 'Descansa. Amanhã a gente tenta de novo.'],
  [-0.7, 'Quer que eu use a outra? Tô com o café nela.'],
  [-0.3, 'Respira pelo nariz. Isso. Agora faz força.'],
  [0.1, 'Tá começando ou já começou?'],
  [0.4, 'Opa. Opa. Comeu feijão hoje.'],
  [0.75, 'Ai. Nossa. Que dor. Meu braço.'],
  [1, 'Não acredito. Perdi. Que coisa.'],
];

export function armLine(state: ArmState): string {
  return (LINES.find(([max]) => state.lean <= max) ?? LINES[LINES.length - 1])[1];
}

export const PUSH_LABELS: Record<PushQuality, string> = {
  cheio: 'Em cheio!', bom: 'Boa.', fora: 'Fora do ritmo.', parado: 'Passou.',
};
