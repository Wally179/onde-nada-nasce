/** Stop no ônibus: o jogo confere a letra e o júri (a IA) confere se a resposta existe e cabe na coluna. */
export const STOP_ROUNDS = ['B', 'C', 'N'];
export const STOP_CATEGORIES = ['Nome', 'Animal', 'Lugar', 'Coisa'];
/** Quanto o outro lado leva para gritar stop. */
export const STOP_MS = 40_000;
/** O que quem está do lado soma em cada rodada. */
export const STOP_THEIR_ROUND = 20;

const plain = (text: string): string => text.trim().normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();

export function validStopWord(word: string, letter: string): boolean {
  const text = plain(word);
  return text.length > 1 && text.startsWith(letter) && /[AEIOUY]/.test(text);
}

/** Sem veredito (IA fora do ar), nada vale. */
export const judgeStop = (words: readonly string[], letter: string, verdict: readonly boolean[] | null): boolean[] =>
  words.map((word, i) => validStopWord(word, letter) && verdict?.[i] === true);

export const stopScore = (accepted: readonly boolean[]): number => accepted.filter(Boolean).length * 10;

const FRIENDS: Partial<Record<string, string>> = { muro: 'MURO', mecanica: 'MECÂNICA' };

/** Quem está do lado zomba da primeira resposta que o júri recusou; com os dois, um de cada vez. */
export function stopTease(words: readonly string[], letter: string, verdict: readonly boolean[] | null, npcs: readonly string[], round: number): string {
  const friends = npcs.flatMap(id => FRIENDS[id] ?? []);
  const i = words.findIndex((word, j) => validStopWord(word, letter) && verdict?.[j] === false);
  if (i < 0 || !friends.length) return '';
  const word = words[i].trim();
  return `${friends[round % friends.length]}: '${word[0].toUpperCase() + word.slice(1)} é ${STOP_CATEGORIES[i].toLowerCase()} por acaso agora?'`;
}

/** Depois das três rodadas, a folha é sua se passar da soma do outro lado. */
export const stopWon = (total: number): boolean => total > STOP_THEIR_ROUND * STOP_ROUNDS.length;
