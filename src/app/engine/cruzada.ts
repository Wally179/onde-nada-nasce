/** A cruzada largada no banco: encaixar as palavras. A última casa sobra, e é sempre NADA. */
export type Slot = { row: number; col: number; down?: boolean; answer: string };

export const CRUZADA_SLOTS: Slot[] = [
  { row: 0, col: 0, answer: 'NAVIO' },
  { row: 0, col: 0, down: true, answer: 'NOITE' },
  { row: 4, col: 0, answer: 'ESTRADA' },
  { row: 4, col: 2, down: true, answer: 'TREM' },
  // N, A, D, A: cruza o D da estrada e ninguém precisa dar a palavra
  { row: 2, col: 5, down: true, answer: 'NADA' },
];
export const CRUZADA_ROWS = 8;
export const CRUZADA_COLS = 7;
export const CRUZADA_WORDS = ['ESTRADA', 'NOITE', 'NAVIO', 'TREM'];

export const cellsOf = (slot: Slot): string[] =>
  [...slot.answer].map((_, i) => `${slot.row + (slot.down ? i : 0)},${slot.col + (slot.down ? 0 : i)}`);

export const fillsSlot = (slot: Slot, word: string): boolean => slot.answer === word;

export const cruzadaDone = (placed: readonly string[]): boolean => CRUZADA_WORDS.every(word => placed.includes(word));

export function lettersOf(placed: readonly string[]): Map<string, string> {
  const letters = new Map<string, string>();
  CRUZADA_SLOTS.filter(slot => placed.includes(slot.answer))
    .forEach(slot => cellsOf(slot).forEach((cell, i) => letters.set(cell, slot.answer[i])));
  return letters;
}
