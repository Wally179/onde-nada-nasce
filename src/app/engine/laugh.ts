/**
 * Segurar o riso: quem gargalhar primeiro perde. Cada rodada tem dois momentos: aguentar a bobagem de alguém,
 * prendendo o ar na hora certa, e responder com uma bobagem sua. Funções puras (o tempo real fica no componente).
 */

export type LaughNpc = 'muro' | 'mecanica';
export type JokeKind = 'besta' | 'serio' | 'absurdo';
export type Joke = { kind: JokeKind; text: string };

export type LaughState = {
  round: number;
  /** Barra de riso de cada um, 0 a 100. Em 100, gargalhou. */
  you: number;
  npcs: Partial<Record<LaughNpc, number>>;
  /** Ar do jogador, 0 a 100. */
  air: number;
  /** Ficou sem ar: até isto chegar a 0 (segundos), não dá para segurar. */
  gasp: number;
};

export const LAUGH_MAX = 100;
const AIR_MAX = 100;
const AIR_SPENT = 48;
const AIR_BACK = 62;
const GASP_SECONDS = 0.7;
const GASP_LAUGH = 5;
/** Quanto a barra sobe por segundo na hora da piada, soltando ou segurando, e quanto desce numa pausa. */
const RISE_FREE = 30;
const RISE_HELD = 4;
const CALM_DOWN = 3;
const HARDER_PER_ROUND = 0.12;

/** Uma piada vem em pedaços: antes de cada um, um aviso; depois, uma pausa para respirar. */
export const WARN_SECONDS = 0.6;
export const PUNCH_SECONDS = 1.2;
export const PAUSE_SECONDS = 1.1;
/** De vez em quando o silêncio dura mais do que devia. Ninguém comenta. */
export const LONG_SILENCE_SECONDS = 1.6;
const LONG_SILENCE_EVERY = 3;

export type JokePhase = { part: number; phase: 'aviso' | 'piada' | 'pausa' };

const PART_SECONDS = WARN_SECONDS + PUNCH_SECONDS + PAUSE_SECONDS;

/** Em que pedaço da piada estamos, ou null quando ela acabou. */
export function phaseAt(seconds: number, parts: number): JokePhase | null {
  const part = Math.floor(seconds / PART_SECONDS);
  if (part >= parts) return null;
  const inside = seconds - part * PART_SECONDS;
  if (inside < WARN_SECONDS) return { part, phase: 'aviso' };
  return { part, phase: inside < WARN_SECONDS + PUNCH_SECONDS ? 'piada' : 'pausa' };
}

export const silenceAfter = (round: number): number => (round % LONG_SILENCE_EVERY === LONG_SILENCE_EVERY - 1 ? LONG_SILENCE_SECONDS : 0);

const clamp = (v: number, max = LAUGH_MAX) => Math.min(max, Math.max(0, v));
export const harder = (round: number): number => 1 + round * HARDER_PER_ROUND;

export const startLaugh = (npcs: LaughNpc[]): LaughState => ({
  round: 0, you: 0, npcs: Object.fromEntries(npcs.map(id => [id, 0])), air: AIR_MAX, gasp: 0,
});

/** Passa `dt` segundos de piada, com o jogador prendendo o ar ou não. */
export function holdStep(state: LaughState, phase: JokePhase['phase'], holding: boolean, dt: number): LaughState {
  const held = holding && state.gasp <= 0 && state.air > 0;
  const air = clamp(state.air + (held ? -AIR_SPENT : AIR_BACK) * dt, AIR_MAX);
  const ranOut = held && air <= 0;
  const rise = phase === 'piada' ? (held ? RISE_HELD : RISE_FREE) * harder(state.round) : held ? 0 : -CALM_DOWN;
  return {
    ...state,
    air,
    gasp: ranOut ? GASP_SECONDS : Math.max(0, state.gasp - dt),
    you: clamp(state.you + rise * dt + (ranOut ? GASP_LAUGH : 0)),
  };
}

/** O fraco de cada um. O jogador descobre tentando. */
export const WEAKNESS: Record<LaughNpc, JokeKind> = { muro: 'besta', mecanica: 'serio' };
const STRONG_AGAINST: Record<LaughNpc, JokeKind> = { muro: 'serio', mecanica: 'besta' };
const HIT = { fraco: 34, normal: 17, forte: 8 };
const LAUGH_SPREADS = 8;

export type Reaction = 'fraco' | 'normal' | 'forte';
export const reactionOf = (npc: LaughNpc, kind: JokeKind): Reaction =>
  WEAKNESS[npc] === kind ? 'fraco' : STRONG_AGAINST[npc] === kind ? 'forte' : 'normal';

export const isOut = (state: LaughState, npc: LaughNpc): boolean => (state.npcs[npc] ?? 0) >= LAUGH_MAX;
export const playing = (state: LaughState): LaughNpc[] => (Object.keys(state.npcs) as LaughNpc[]).filter(id => !isOut(state, id));

/** O jogador solta uma bobagem: cada um reage do seu jeito, e gargalhada pega. */
export function attack(state: LaughState, kind: JokeKind): LaughState {
  const before = playing(state);
  const npcs = Object.fromEntries(Object.entries(state.npcs).map(([id, v]) => [
    id, clamp(v + (v >= LAUGH_MAX ? 0 : HIT[reactionOf(id as LaughNpc, kind)] * harder(state.round))),
  ])) as LaughState['npcs'];
  const next = { ...state, npcs, round: state.round + 1, air: AIR_MAX, gasp: 0 };
  const fell = before.filter(id => isOut(next, id)).length;
  // Ver alguém cair faz a sua barra subir, mas nunca decide o jogo sozinho
  return fell && playing(next).length ? { ...next, you: Math.max(next.you, Math.min(LAUGH_MAX - 1, next.you + LAUGH_SPREADS * fell)) } : next;
}

export function laughResult(state: LaughState): 'venceu' | 'perdeu' | null {
  if (state.you >= LAUGH_MAX) return 'perdeu';
  return playing(state).length ? null : 'venceu';
}

/** Quem fala nesta rodada: os que ainda estão no jogo, um de cada vez. */
export function speakerOf(state: LaughState): LaughNpc {
  const left = playing(state);
  return left[state.round % left.length];
}

/** As bobagens deles, das quase normais às sem sentido nenhum. `|` separa os pedaços. */
const LINES: Record<LaughNpc, string[]> = {
  muro: [
    'E se o Real|for só o Cruzeiro|de peruca?',
    'O pato nada porque quer|ou porque é pato?',
    'Se eu levanto o halter|e o chão fica,|quem é que tá malhando?',
    'O telefone tocou.|A gente não tem telefone.|Era a geladeira.',
    'Fiquei olhando pro meu pé.|Ele me reconheceu.',
    'O sofá|é que tá sentado|na gente.',
    'Joelho.|Joelho.|Jo-e-lho.',
    'Pão.|...|Pão.',
  ],
  mecanica: [
    'Tecnicamente,|uma janela|é uma parede tímida.',
    'Sobraram três parafusos.|O ventilador funciona.|Eles só estavam visitando.',
    'Eu abri o rádio.|Dentro tinha|um rádio menor, decepcionado.',
    'Eu fiz a conta.|Existe um número certo de colheres.|A gente passou.',
    'O iogurte tinha o meu nome.|E se o iogurte|for a Débora?',
    'Norma técnica número um:|a porta só abre|por educação.',
    'Eu não tô rindo.|É o meu rosto|que tá solto.',
    'Rebimboca.|...|Rebimboca.',
  ],
};

export const jokeParts = (speaker: LaughNpc, round: number): string[] =>
  LINES[speaker][Math.min(round, LINES[speaker].length - 1)].split('|');

/** As bobagens do jogador, por jeito de falar. */
const ANSWERS: Record<JokeKind, string[]> = {
  besta: [
    'Qual é o contrário de volátil? Vem cá, sobrinho.',
    'O Muro fez agachamento e o chão pediu desculpa.',
    'Meu dedão tem cara de quem se chama Osvaldo.',
    'Pum de astronauta faz barulho?',
    'Se a vaca tossir, é leite batido?',
    'Bunda é uma palavra que já vem rindo.',
    'Bu.',
  ],
  serio: [
    'Declaro aberta a assembleia do sofá. Pauta única: a almofada.',
    'Segundo as fontes, Dom Pedro também não achou o controle.',
    'Solicito, por escrito, que a pizza se pronuncie.',
    'Senhores, perdemos o garfo bom. Ele deixa dois filhos.',
    'Consta nos autos que o tapete sabia.',
    'A história julgará quem comeu a última bolacha.',
    'Sem mais, atenciosamente, eu.',
  ],
  absurdo: [
    'E se terça-feira for uma pessoa?',
    'A lâmpada tá acesa ou a gente que tá apagado?',
    'Eu consigo ouvir a cor do tapete. Ela é fofoqueira.',
    'O teto é o chão de alguém muito mal informado.',
    'Alguém já perguntou pra escada se ela sobe?',
    'Meu cabelo tá pensando sem mim.',
    'Esqueci como se senta. Eu tô fazendo certo?',
  ],
};
const KINDS: JokeKind[] = ['besta', 'serio', 'absurdo'];

/** Três respostas, uma de cada jeito, em ordem que muda a cada rodada para a posição não entregar o jeito. */
export function answersFor(round: number): Joke[] {
  const shift = (round * 2 + 1) % KINDS.length;
  return KINDS.map((_, i) => KINDS[(i + shift) % KINDS.length]).map(kind => ({ kind, text: ANSWERS[kind][round % ANSWERS[kind].length] }));
}

const REACTIONS: Record<LaughNpc, Record<Reaction, string>> = {
  muro: {
    fraco: 'O Muro morde o próprio braço. Os ombros dele estão tremendo.',
    normal: 'O Muro olha fixo para o teto. Muito fixo.',
    forte: 'O Muro concorda com a cabeça, como se fosse aula.',
  },
  mecanica: {
    fraco: 'A Mecânica tapa a boca com a mão. O nariz dela faz um barulho.',
    normal: 'A Mecânica aperta os lábios e finge que lê a caixa de pizza.',
    forte: 'A Mecânica ergue uma sobrancelha. Só uma.',
  },
};
const FELL: Record<LaughNpc, string> = {
  muro: 'O Muro desaba. A risada dele acorda um cachorro na rua.',
  mecanica: 'A Mecânica solta um ronco de riso e escorrega do sofá.',
};

/** O que se vê depois da bobagem do jogador. */
export function reactionLines(before: LaughState, after: LaughState, kind: JokeKind): string[] {
  return playing(before).map(id => (isOut(after, id) ? FELL[id] : REACTIONS[id][reactionOf(id, kind)]));
}
