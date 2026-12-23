/**
 * Truco paulista na sala da república: 40 cartas, manilha pela virada, melhor de três vazas.
 * Dois (com o Muro) ou três jogadores (com a Mecânica), cada um por si. Partida curta: até 6 tentos.
 * Só funções puras; quem joga sozinho fica em truco-npc.ts.
 */

export type Suit = 'ouros' | 'espadas' | 'copas' | 'paus';
export type Rank = '4' | '5' | '6' | '7' | 'Q' | 'J' | 'K' | 'A' | '2' | '3';
export type Card = { rank: Rank; suit: Suit };
export type Stake = 1 | 3 | 6;

/** Do mais fraco para o mais forte. */
export const RANKS: Rank[] = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'];
/** Ordem das manilhas: a de ouros é a mais fraca, a de paus (o zap) a mais forte. */
export const SUITS: Suit[] = ['ouros', 'espadas', 'copas', 'paus'];
export const YOU = 'voce';
export const TARGET_SCORE = 6;
const HAND_SIZE = 3;
const NEXT_STAKE: Record<Stake, Stake | null> = { 1: 3, 3: 6, 6: null };

export type TrucoState = {
  /** Na ordem da mesa; o primeiro é o jogador. */
  players: string[];
  score: Record<string, number>;
  hands: Record<string, Card[]>;
  vira: Card;
  /** Quem abriu a mão (a próxima é aberta pelo seguinte). */
  opener: string;
  /** Quem abriu a vaza atual. */
  leader: string;
  /** De quem é a vez de jogar carta. */
  turn: string;
  table: { who: string; card: Card }[];
  /** Quem levou cada vaza (null = empatou). */
  tricks: (string | null)[];
  stake: Stake;
  /** Quem pediu o último aumento: não pode pedir o próximo. */
  raisedBy: string | null;
  /** Aumento pedido, esperando resposta. */
  call: { by: string; value: Stake; waiting: string[] } | null;
  folded: string[];
  phase: 'jogando' | 'fimDaVaza' | 'fimDaMao' | 'fimDoJogo';
  /** Quem levou a mão (null = empate, ninguém marca). */
  handWinner: string | null;
};

export type Answer = 'corre' | 'aceita' | 'aumenta';

export const sameCard = (a: Card, b: Card): boolean => a.rank === b.rank && a.suit === b.suit;

/** O baralho da casa perdeu o sete de copas; no lugar dele vai um papelão escrito à caneta, que todo mundo reconhece de costas. */
export const isMarked = (card: Card): boolean => card.rank === '7' && card.suit === 'copas';

export const manilhaRank = (vira: Card): Rank => RANKS[(RANKS.indexOf(vira.rank) + 1) % RANKS.length];
export const isManilha = (card: Card, vira: Card): boolean => card.rank === manilhaRank(vira);

/** Força da carta: 0 a 9 pela ordem normal, 10 a 13 para as manilhas. */
export function strength(card: Card, vira: Card): number {
  return isManilha(card, vira) ? RANKS.length + SUITS.indexOf(card.suit) : RANKS.indexOf(card.rank);
}

function shuffledDeck(rng: () => number): Card[] {
  const deck = SUITS.flatMap(suit => RANKS.map(rank => ({ rank, suit })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function deal(players: string[], score: Record<string, number>, opener: string, rng: () => number): TrucoState {
  const deck = shuffledDeck(rng);
  return {
    players, score, opener, leader: opener, turn: opener,
    hands: Object.fromEntries(players.map((p, i) => [p, deck.slice(i * HAND_SIZE, (i + 1) * HAND_SIZE)])),
    vira: deck[players.length * HAND_SIZE],
    table: [], tricks: [], stake: 1, raisedBy: null, call: null, folded: [], phase: 'jogando', handWinner: null,
  };
}

export function newMatch(npcs: string[], rng: () => number = Math.random): TrucoState {
  const players = [YOU, ...npcs];
  return deal(players, Object.fromEntries(players.map(p => [p, 0])), YOU, rng);
}

export const activePlayers = (s: TrucoState): string[] => s.players.filter(p => !s.folded.includes(p));

/** O próximo na mesa que ainda está na mão. */
function nextActive(s: TrucoState, who: string): string {
  const from = s.players.indexOf(who);
  const order = s.players.map((_, i) => s.players[(from + 1 + i) % s.players.length]);
  return order.find(p => !s.folded.includes(p)) ?? who;
}

/** De quem se espera alguma coisa agora: uma resposta ao truco ou uma carta. */
export function actor(s: TrucoState): string | null {
  if (s.phase !== 'jogando') return null;
  return s.call ? s.call.waiting[0] : s.turn;
}

// ---------- Vazas e mão ----------

/** Quem está ganhando a vaza (null = empatada). Carta de quem correu não conta. */
export function trickWinner(s: TrucoState): string | null {
  const played = s.table.filter(t => !s.folded.includes(t.who));
  const best = Math.max(...played.map(t => strength(t.card, s.vira)));
  const winners = played.filter(t => strength(t.card, s.vira) === best);
  return winners.length === 1 ? winners[0].who : null;
}

/** Duas vazas levam a mão; empate vale para quem levou a primeira. undefined = ainda não acabou. */
export function handResult(tricks: (string | null)[]): string | null | undefined {
  const won = tricks.filter((t): t is string => t !== null);
  const twice = won.find((t, i) => won.indexOf(t) !== i);
  if (twice) return twice;
  if (won.length && won.length < tricks.length) return won[0];
  return tricks.length === HAND_SIZE ? won[0] ?? null : undefined;
}

function finishHand(s: TrucoState, winner: string | null): TrucoState {
  const score = winner ? { ...s.score, [winner]: s.score[winner] + s.stake } : s.score;
  const over = winner !== null && score[winner] >= TARGET_SCORE;
  return { ...s, score, call: null, handWinner: winner, phase: over ? 'fimDoJogo' : 'fimDaMao' };
}

/** Todos que estão na mão já jogaram: fecha a vaza. */
function closeTrickIfDone(s: TrucoState): TrucoState {
  if (!activePlayers(s).every(p => s.table.some(t => t.who === p))) return s;
  return { ...s, tricks: [...s.tricks, trickWinner(s)], phase: 'fimDaVaza' };
}

export function playCard(s: TrucoState, who: string, card: Card): TrucoState {
  if (actor(s) !== who || s.call || !s.hands[who].some(c => sameCard(c, card))) return s;
  const played: TrucoState = {
    ...s,
    hands: { ...s.hands, [who]: s.hands[who].filter(c => !sameCard(c, card)) },
    table: [...s.table, { who, card }],
    turn: nextActive(s, who),
  };
  return closeTrickIfDone(played);
}

/** Recolhe a mesa: segue para a próxima vaza ou encerra a mão. */
export function endTrick(s: TrucoState): TrucoState {
  if (s.phase !== 'fimDaVaza') return s;
  // Vaza de quem correu depois não decide mais nada
  const standing = s.tricks.filter(t => t === null || !s.folded.includes(t));
  const result = handResult(standing);
  if (result !== undefined) return finishHand(s, result);
  if (s.tricks.length === HAND_SIZE) return finishHand(s, standing.find(t => t !== null) ?? null);
  const last = s.tricks[s.tricks.length - 1] ?? s.leader;
  const leader = s.folded.includes(last) ? nextActive(s, last) : last;
  return { ...s, table: [], leader, turn: leader, phase: 'jogando' };
}

export function nextHand(s: TrucoState, rng: () => number = Math.random): TrucoState {
  if (s.phase !== 'fimDaMao') return s;
  const opener = s.players[(s.players.indexOf(s.opener) + 1) % s.players.length];
  return deal(s.players, s.score, opener, rng);
}

// ---------- Truco ----------

export function canRaise(s: TrucoState, who: string): boolean {
  return s.phase === 'jogando' && !s.call && s.turn === who && s.raisedBy !== who && NEXT_STAKE[s.stake] !== null;
}

/** Quem responde ao pedido, na ordem da mesa a partir de quem pediu. */
function others(s: TrucoState, who: string): string[] {
  const from = s.players.indexOf(who);
  return s.players.map((_, i) => s.players[(from + i) % s.players.length]).filter(p => p !== who && !s.folded.includes(p));
}

export function raise(s: TrucoState, who: string): TrucoState {
  if (!canRaise(s, who)) return s;
  return { ...s, call: { by: who, value: NEXT_STAKE[s.stake]!, waiting: others(s, who) } };
}

export const canReraise = (s: TrucoState, who: string): boolean => !!s.call && s.call.waiting[0] === who && NEXT_STAKE[s.call.value] !== null;

export function answer(s: TrucoState, who: string, reply: Answer): TrucoState {
  const { call } = s;
  if (!call || call.waiting[0] !== who) return s;
  if (reply === 'aumenta') {
    if (!canReraise(s, who)) return s;
    // Pedir mais é aceitar o que foi pedido
    return { ...s, stake: call.value, raisedBy: call.by, call: { by: who, value: NEXT_STAKE[call.value]!, waiting: others(s, who) } };
  }
  const folded = reply === 'corre' ? [...s.folded, who] : s.folded;
  const next: TrucoState = { ...s, folded };
  const active = activePlayers(next);
  if (active.length === 1) return finishHand(next, active[0]);
  const waiting = call.waiting.slice(1);
  if (waiting.length) return { ...next, call: { ...call, waiting } };
  const settled: TrucoState = { ...next, stake: call.value, raisedBy: call.by, call: null };
  return closeTrickIfDone(folded.includes(settled.turn) ? { ...settled, turn: nextActive(settled, settled.turn) } : settled);
}
