/**
 * Estado do mundo e a linguagem de condições/efeitos usada pelo storyData.json.
 * Mantido sem dependências do Angular para o motor (engine/story-engine.ts) ser testável em Node.
 */

import type { DiceStat, RollTier } from '../engine/dice';

export type RelAxis = 'confianca' | 'afeto' | 'tensao';
export type Relationship = Record<RelAxis, number>;

/** Fuga em andamento: o Nada vem atrás e o grupo corre. */
export type ChaseState = {
  /** Passos entre o grupo e o Nada; em 0 ele alcança. */
  distance: number;
  /** Sanidade que o jogador já perdeu desde que a fuga começou. */
  sanityLost: number;
};

/** O que um companheiro já perdeu (o máximo dele está no perfil do NPC). */
export type CompanionHarm = { hp: number; sanity: number };

export type WorldState = {
  /** Fatos que aconteceram: "mostrou_carta_trio", "ligou_pro_irmao"... */
  flags: Record<string, boolean>;
  /** Quem está viajando com o jogador (ids de NPC: "muro", "mecanica"). */
  party: string[];
  /** Como cada NPC se sente em relação ao jogador (0 a 100). */
  relations: Record<string, Relationship>;
  /** Cenas já visitadas, em ordem. */
  visited: string[];
  /** Opções de uso único já escolhidas ("nodeId:optionId"). */
  usedOptions: string[];
  /** null fora de uma fuga. */
  chase: ChaseState | null;
  /** O que foi separado em casa para a mala; vai (ou não) para o inventário ao arrumar a mochila. */
  stash: string[];
  /** Ferimentos dos companheiros, por id. */
  companionHarm: Record<string, CompanionHarm>;
  /** Cenas adaptadas ao que o jogador já fez, por id. */
  sceneEdits: Record<string, SceneEdits>;
};

export type StatKey = 'hp' | 'sanity' | 'stamina' | 'strength' | 'agility' | 'intelligence' | 'charisma';

/**
 * Comparação escrita como texto: ">=50", "<30", "==0". Um número sozinho significa ">=".
 */
export type Comparison = string | number;

export type Condition = {
  /** Numa lista, precisa ter todos. */
  hasItem?: string | string[];
  lacksItem?: string;
  flag?: string | string[];
  notFlag?: string | string[];
  inParty?: string;
  notInParty?: string;
  partySize?: Comparison;
  rel?: Record<string, Partial<Record<RelAxis, Comparison>>>;
  stat?: Partial<Record<StatKey, Comparison>>;
  tokens?: Comparison;
  visited?: string;
  notVisited?: string;
  /** Verdadeiro se qualquer uma das condições for verdadeira. */
  any?: Condition[];
};

export type Effects = {
  set?: string[];
  unset?: string[];
  /** Soma ao valor atual de cada eixo (limitado a 0..100). */
  rel?: Record<string, Partial<Record<RelAxis, number>>>;
  /** Substitui o grupo inteiro. */
  party?: string[];
  joinParty?: string[];
  leaveParty?: string[];
  addItem?: string[];
  removeItem?: string[];
  /** Separa itens para a mala (ver engine/backpack.ts). */
  stash?: string[];
  hp?: number;
  sanity?: number;
  stamina?: number;
  tokens?: number;
  /** Numa fuga: quantos passos o Nada se afasta (positivo) ou se aproxima (negativo). */
  chase?: number;
};

/** Variação de texto de uma cena: substitui a descrição base ou é acrescentada a ela. */
export type TextVariant = {
  when?: Condition;
  text: string;
  mode?: 'replace' | 'append' | 'prepend';
};

/** Um personagem da cena que puxa conversa sozinho, uma vez, quando a narração termina. */
export type NpcOpener = {
  npcId: string;
  /** Primeira fala dele; vale a primeira cuja condição bater. */
  lines: { when?: Condition; text: string }[];
};

/** Um personagem que age de um jeito na cena até alguém tocar no assunto que o quebra. */
export type NpcBreak = {
  npcId: string;
  /** Opção da cena com o que acontece quando ele quebra (texto, efeitos); ela grava `flag`. */
  optionId: string;
  flag: string;
  /** Para o Mestre (IA): o que precisa ser dito ou mostrado para ele quebrar. */
  trigger: string;
  /** Para o Mestre (IA): como ele age antes e depois. */
  before: string;
  after: string;
};

/** Troca onde a cena acontece (nome, imagem, som) conforme o estado. A primeira que bater vale. */
export type SettingVariant = {
  when?: Condition;
  location?: string;
  image?: string;
  imageTenso?: string;
  ambience?: string;
  ambienceTenso?: string;
  explore?: string;
};

/** Algo que o jogador pode conseguir numa cena, seja qual for o caminho. */
export type SceneGoal = {
  id: string;
  when?: Condition;
  /** Para o Mestre (IA): o que conta como conseguido, seja quem for que fez. */
  text: string;
  /** Fatos gravados; com todos eles no mundo, o objetivo já foi cumprido. */
  set?: string[];
  /** Narrado ao ser alcançado (algo que o jogador não pode deixar de saber). */
  result?: string;
  /** Na fuga: conseguir isto já leva à próxima cena. */
  nextId?: string;
};

/** O que o Mestre mudou numa cena depois do que o jogador fez. */
export type SceneEdits = {
  /** Opções que deixaram de fazer sentido. */
  removed: string[];
  /** Opções com o texto adaptado (o efeito é o mesmo). */
  texts: Record<string, string>;
  /** Como a cena está agora, se a descrição original não basta mais. */
  now: string | null;
};

/** Resultado condicional de uma opção: o primeiro que bater é aplicado. */
export type OptionOutcome = {
  when?: Condition;
  effects?: Effects;
  result?: string;
  nextId?: string;
};

/**
 * Opção com risco: rola um d20 + atributo contra a dificuldade (12 arriscado, 16 difícil, 20 desesperador).
 * Os `effects`/`result` da opção valem sempre; depois soma-se o resultado que o dado deu.
 */
export type OptionCheck = {
  stat: DiceStat;
  dc: number;
  /** Id do companheiro que age; sem isto, quem rola é o jogador. */
  who?: string;
  /** Ajustes na dificuldade conforme o estado (positivo = mais difícil). */
  mods?: { when: Condition; dc: number }[];
  /** Um resultado por desfecho; numa lista, vale o primeiro cuja condição bater. */
  results: Record<RollTier, OptionOutcome | OptionOutcome[]>;
};

/** Como um mini game terminou: não existe derrota, só jogar até o fim ou deixar para lá. */
export type MinigameResult = 'venceu' | 'pulou';

/** Opção que abre um mini game antes de aplicar o resultado. */
export type OptionMinigame = {
  id: 'radio';
  /** Um resultado por desfecho; numa lista, vale o primeiro cuja condição bater. */
  results: Record<MinigameResult, OptionOutcome | OptionOutcome[]>;
};
