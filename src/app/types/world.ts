/**
 * Estado do mundo e a linguagem de condições/efeitos usada pelo storyData.json.
 * Mantido sem dependências do Angular para o motor (engine/story-engine.ts) ser testável em Node.
 */

export type RelAxis = 'confianca' | 'afeto' | 'tensao';
export type Relationship = Record<RelAxis, number>;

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
};

export type StatKey = 'hp' | 'sanity' | 'stamina' | 'strength' | 'agility' | 'intelligence' | 'charisma';

/**
 * Comparação escrita como texto: ">=50", "<30", "==0". Um número sozinho significa ">=".
 */
export type Comparison = string | number;

export type Condition = {
  hasItem?: string;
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
  sanity?: number;
  stamina?: number;
  tokens?: number;
};

/** Variação de texto de uma cena: substitui a descrição base ou é acrescentada a ela. */
export type TextVariant = {
  when?: Condition;
  text: string;
  mode?: 'replace' | 'append' | 'prepend';
};

/** Troca onde a cena acontece (nome, imagem, som) conforme o estado. A primeira que bater vale. */
export type SettingVariant = {
  when?: Condition;
  location?: string;
  image?: string;
  imageTenso?: string;
  ambience?: string;
  ambienceTenso?: string;
};

/** Resultado condicional de uma opção: o primeiro que bater é aplicado. */
export type OptionOutcome = {
  when?: Condition;
  effects?: Effects;
  result?: string;
  nextId?: string;
};
