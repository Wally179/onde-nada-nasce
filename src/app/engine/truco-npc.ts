/** Como o Muro e a Mecânica jogam truco. Ele não sabe blefar; ela sabe demais. */
import {
  Answer, Card, TrucoState, actor, activePlayers, canRaise, canReraise, strength,
} from './truco';

export type Move = { kind: 'carta'; card: Card } | { kind: 'truco' } | { kind: 'resposta'; reply: Answer };

type Style = {
  /** Força da mão (0 a 1) a partir da qual pede truco, aceita ou aumenta. */
  call: number; accept: number; reraise: number;
  /** Chance de pedir truco tendo a mão, de pedir sem ter nada e de aceitar por teimosia. */
  boldness: number; bluff: number; stubborn: number;
};

const STYLES: Record<string, Style> = {
  muro: { call: 0.72, accept: 0.58, reraise: 0.88, boldness: 0.7, bluff: 0.02, stubborn: 0.2 },
  mecanica: { call: 0.68, accept: 0.55, reraise: 0.85, boldness: 0.5, bluff: 0.12, stubborn: 0.08 },
};

const MAX_STRENGTH = 13;
const TRICK_EDGE = 0.25;

/** Quanto vale a mão de alguém agora, de 0 a 1, contando as cartas e a vaza já levada. */
export function handPower(s: TrucoState, who: string): number {
  const mine = s.table.filter(t => t.who === who).map(t => t.card);
  const [best = 0, second = 0] = [...s.hands[who], ...mine].map(c => strength(c, s.vira) / MAX_STRENGTH).sort((a, b) => b - a);
  const taken = s.tricks.filter(t => t !== null);
  const edge = !taken.length ? 0 : taken.includes(who) ? TRICK_EDGE : -TRICK_EDGE;
  return Math.min(1, Math.max(0, best * 0.6 + second * 0.4 + edge));
}

function pickCard(s: TrucoState, who: string): Card {
  const weakFirst = [...s.hands[who]].sort((a, b) => strength(a, s.vira) - strength(b, s.vira));
  const strongest = weakFirst[weakFirst.length - 1];
  const onTable = s.table.filter(t => !s.folded.includes(t.who));
  // Abrindo: a mais forte primeiro; com a primeira vaza na mão, guarda a boa para o fim
  if (!onTable.length) return s.tricks.includes(who) ? weakFirst[0] : strongest;
  const toBeat = Math.max(...onTable.map(t => strength(t.card, s.vira)));
  return weakFirst.find(c => strength(c, s.vira) > toBeat) ?? weakFirst[0];
}

/** A jogada de quem não é o jogador. Só olha a própria mão e a mesa. */
export function decide(s: TrucoState, who: string, rng: () => number = Math.random): Move {
  if (actor(s) !== who) throw new Error(`Não é a vez de ${who} no truco.`);
  const style = STYLES[who] ?? STYLES['muro'];
  const power = handPower(s, who);
  if (s.call) {
    if (canReraise(s, who) && power >= style.reraise) return { kind: 'resposta', reply: 'aumenta' };
    return { kind: 'resposta', reply: power >= style.accept || rng() < style.stubborn ? 'aceita' : 'corre' };
  }
  if (canRaise(s, who) && rng() < (power >= style.call ? style.boldness : style.bluff)) return { kind: 'truco' };
  return { kind: 'carta', card: pickCard(s, who) };
}

// ---------- O que eles deixam ver e dizem ----------

const STRONG_HAND = 0.7;
const WEAK_HAND = 0.45;

/** O jeito de cada um ao olhar as cartas: o do Muro entrega a mão dele. */
export function tellOf(s: TrucoState, who: string): string {
  if (who === 'mecanica') return 'A Mecânica olha as cartas uma vez só e não mexe mais um músculo.';
  const power = handPower(s, who);
  if (power >= STRONG_HAND) return 'O Muro ficou quieto demais e ajeitou a postura.';
  if (power <= WEAK_HAND) return 'O Muro assobia olhando para o teto.';
  return 'O Muro coça a barba e conta as cartas de novo. São três.';
}

type Moment = 'truco' | 'seis' | 'aceita' | 'corre' | 'ganhouMao' | 'perdeuMao';

const LINES: Record<string, Record<Moment, string[]>> = {
  muro: {
    truco: ['TRUCO! Desculpa. Truco.', 'Truco. E eu tô sério, ó a minha cara.'],
    seis: ['SEIS! Os vizinhos que lutem.', 'Meu pai me ensinou uma coisa só na vida: SEIS!'],
    aceita: ['Desce.', 'Pode vir. Já perdi coisa pior que isso.'],
    corre: ['Leva. Leva, vai.', 'Tô fora. Cê tá com cara de zap.'],
    ganhouMao: ['Opa. Essa é minha.', 'Viu? Quem disse que eu não penso?'],
    perdeuMao: ['Eu ia ganhar essa.', 'Isso aí foi sorte. E um pouco eu.'],
  },
  mecanica: {
    truco: ['Truco.', 'Truco. Pensa com calma, a noite é longa.'],
    seis: ['Seis. E não encosta no meu copo.', 'Seis. Eu avisei que contava carta.'],
    aceita: ['Mostra.', 'Aceito. Estatisticamente, você tá mentindo.'],
    corre: ['Nem gasto meu tempo.', 'Corro. Isso se chama gestão de risco.'],
    ganhouMao: ['Matemática.', 'Obrigada, obrigada. Próxima.'],
    perdeuMao: ['Tá. Embaralha isso direito.', 'Quem deu essas cartas?'],
  },
};

export function lineFor(who: string, moment: Moment, rng: () => number = Math.random): string {
  const options = (LINES[who] ?? LINES['muro'])[moment];
  return options[Math.min(options.length - 1, Math.floor(rng() * options.length))];
}

/** Quem fala no fim da mão: quem ganhou ou, se foi o jogador, quem perdeu para ele. */
export function handComment(s: TrucoState, rng: () => number = Math.random): { who: string; text: string } | null {
  if (!s.handWinner) return null;
  const npcs = s.players.slice(1);
  if (npcs.includes(s.handWinner)) return { who: s.handWinner, text: lineFor(s.handWinner, 'ganhouMao', rng) };
  const loser = npcs.find(p => activePlayers(s).includes(p));
  return loser ? { who: loser, text: lineFor(loser, 'perdeuMao', rng) } : null;
}

