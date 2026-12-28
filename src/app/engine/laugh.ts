/**
 * Segurar o riso: quem gargalhar primeiro perde. Cada rodada tem dois momentos: ler a bobagem de alguém e
 * segurar o riso quando a vontade vem, e responder com uma bobagem sua. Funções puras (o tempo real fica no componente).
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
/** Quanto a barra sobe por segundo na hora de rir, soltando ou segurando, e quanto desce na pausa. */
const RISE_FREE = 13;
const RISE_HELD = 1;
const CALM_DOWN = 3;
/** As bobagens do jogador pegam cada vez mais forte; as deles, não. */
const HARDER_PER_ROUND = 0.12;
/** A primeira piada pega leve, para dar tempo de entender. */
const FIRST_ROUND_RISE = 0.6;

/** O ar dá com folga para uma vontade de rir, mas não para segurar a piada inteira. */
const AIR_MAX = 100;
const AIR_SPENT = 40;
const AIR_BACK = 75;
const GASP_SECONDS = 0.5;
const GASP_LAUGH = 3;

/** Lida a piada, a vontade de rir vem em ondas: um aviso, a hora de segurar e uma pausa para respirar. */
export const WAVES = 3;
export const WARN_SECONDS = 0.7;
export const PUNCH_SECONDS = 1.2;
export const PAUSE_SECONDS = 1.1;
const WAVE_SECONDS = WARN_SECONDS + PUNCH_SECONDS + PAUSE_SECONDS;
/** De vez em quando o silêncio dura mais do que devia. Ninguém comenta. */
export const LONG_SILENCE_SECONDS = 1.6;
const LONG_SILENCE_EVERY = 3;

export type JokePhase = 'aviso' | 'piada' | 'pausa';

/** Em que onda e momento estamos, ou null quando a vontade passou. */
export function phaseAt(seconds: number): { wave: number; phase: JokePhase } | null {
  const wave = Math.floor(seconds / WAVE_SECONDS);
  if (wave >= WAVES) return null;
  const inside = seconds - wave * WAVE_SECONDS;
  if (inside < WARN_SECONDS) return { wave, phase: 'aviso' };
  return { wave, phase: inside < WARN_SECONDS + PUNCH_SECONDS ? 'piada' : 'pausa' };
}

export const silenceAfter = (round: number): number => (round % LONG_SILENCE_EVERY === LONG_SILENCE_EVERY - 1 ? LONG_SILENCE_SECONDS : 0);

const clamp = (v: number, max = LAUGH_MAX) => Math.min(max, Math.max(0, v));
export const harder = (round: number): number => 1 + round * HARDER_PER_ROUND;

export const startLaugh = (npcs: LaughNpc[]): LaughState => ({
  round: 0, you: 0, npcs: Object.fromEntries(npcs.map(id => [id, 0])), air: AIR_MAX, gasp: 0,
});

/** Passa `dt` segundos, com o jogador segurando o riso ou não. */
export function holdStep(state: LaughState, phase: JokePhase, holding: boolean, dt: number): LaughState {
  const held = holding && state.gasp <= 0 && state.air > 0;
  const air = clamp(state.air + (held ? -AIR_SPENT : AIR_BACK) * dt, AIR_MAX);
  const ranOut = held && air <= 0;
  const urge = (held ? RISE_HELD : RISE_FREE) * (state.round === 0 ? FIRST_ROUND_RISE : 1);
  const rise = phase === 'piada' ? urge : held ? 0 : -CALM_DOWN;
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
const HIT = { fraco: 36, normal: 22, forte: 14 };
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

/** As bobagens deles, das quase normais às sem sentido nenhum. `|` separa os pedaços; o último é o desfecho. */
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

/** A piada em duas partes: o começo, que se lê sem pressa, e o desfecho, que traz a vontade de rir. */
export function jokeOf(speaker: LaughNpc, round: number): { setup: string; punch: string } {
  const parts = LINES[speaker][Math.min(round, LINES[speaker].length - 1)].split('|');
  return { setup: parts.slice(0, -1).join(' '), punch: parts[parts.length - 1] };
}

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

/** O jeito de cada bobagem, escrito ao lado dela. */
export const KIND_LABELS: Record<JokeKind, string> = { besta: 'Piada besta', serio: 'Dita a sério', absurdo: 'Sem sentido' };

/** Três respostas, uma de cada jeito, em ordem que muda a cada rodada para a posição não entregar o jeito. */
export function answersFor(round: number): Joke[] {
  const shift = (round * 2 + 1) % KINDS.length;
  return KINDS.map((_, i) => KINDS[(i + shift) % KINDS.length]).map(kind => ({ kind, text: ANSWERS[kind][round % ANSWERS[kind].length] }));
}

const REACTIONS: Record<LaughNpc, Record<Reaction, string>> = {
  muro: {
    fraco: 'O Muro morde o próprio braço. Os ombros dele estão tremendo. Esse é o fraco dele.',
    normal: 'O Muro olha fixo para o teto. Muito fixo.',
    forte: 'O Muro concorda com a cabeça, como se fosse aula.',
  },
  mecanica: {
    fraco: 'A Mecânica tapa a boca com a mão. O nariz dela faz um barulho. Esse é o fraco dela.',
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
