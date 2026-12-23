import type { Condition, Effects, OptionCheck, OptionOutcome, SettingVariant, TextVariant, WorldState } from './world';

export * from './world';

/** @deprecated substituído por world.party; mantido só para ler saves antigos. */
export type Companion = 'Mecanica' | 'Muro' | null;

export type PlayerStats = {
  hp: number;
  maxHp: number;
  sanity: number; // 0 to 100
  stamina: number; // 0 to 100
  strength: number; // 1 to 10
  agility: number; // 1 to 10
  intelligence: number; // 1 to 10
  charisma: number; // 1 to 10
};

export type NpcStats = {
  hp: number;
  maxHp: number;
  sanity: number;
  stamina: number;
  strength: number;
  agility: number;
  intelligence: number;
  charisma: number;
};

export type NpcProfile = {
  id: string;
  nomeReal: string;
  codinome: string;
  idade: number;
  aparencia: string;
  personalidade: string;
  passado: string;
  motivoCurso: string;
  relacaoProtagonista: string;
  porqueSeImporta: string;
  medos: string;
  oQueSabe: string;
  oQueNuncaFaria: string;
  estiloDeFala: string;
  atributos: NpcStats;
};

export type PlayerCharacter = 'Protagonista' | 'Cacula';

export type DialogueMessage = {
  /** user = fala do jogador; npc = fala de um personagem; event = algo que o jogador fez na frente dele. */
  role: 'user' | 'npc' | 'event';
  content: string;
  /** Quem falou (id do NPC), para conversas em grupo. */
  speaker?: string;
};

export type NpcMemory = {
  npcId: string;
  summarizedContext: string; // Resumo do que já foi conversado
  recentMessages: DialogueMessage[]; // Últimas falas que este NPC ouviu (inclui conversas em grupo)
  /** Lembranças que não se apagam: promessas, segredos, nomes, presentes, ofensas. */
  facts: string[];
};

export interface PlayerProfile {
  name?: string;
  gender: string;
  pronouns: string;
}

export type GameState = {
  activeCharacter: PlayerCharacter;
  stats: PlayerStats;
  /** @deprecated saves antigos; o grupo agora fica em world.party */
  companion?: Companion | null;
  world: WorldState;
  narrativeLog: string[];
  inventory: string[];
  payphoneTokens: number;
  saveSummary: string | null;
  currentNodeId: string;
  isInDialogueMode: boolean;
  activeNpcDialogueId: string | null;
  npcMemories: Record<string, NpcMemory>;
  hasSeenIntroCutscene: boolean;
  hasCreatedCharacter: boolean;
  playerProfile: PlayerProfile | null;
};

export type StoryOption = {
  id: string;
  text: string;
  nextId?: string; // Se não tiver nextId, mas tiver dialogueTarget, abre o chat
  dialogueTarget?: string; // ID do NPC para conversar (ex: 'muro')
  sanityCost?: number;
  /** Só aparece quando a condição for verdadeira. */
  requires?: Condition;
  /** Se a condição falhar, a opção aparece apagada com este motivo em vez de sumir. */
  lockedHint?: string;
  /** O que muda no mundo ao escolher. */
  effects?: Effects;
  /** Texto narrado ao escolher (útil com stay). */
  result?: string;
  /** Resultados condicionais; o primeiro que bater soma seus efeitos e texto. */
  outcomes?: OptionOutcome[];
  /** Ação com risco: o d20 decide entre os desfechos (no lugar de `outcomes`). */
  check?: OptionCheck;
  /** Fica na cena depois de escolher (cenas-hub). Opções com stay são de uso único. */
  stay?: boolean;
  /** Some depois de escolhida uma vez. */
  once?: boolean;
  /**
   * Não vira botão: fica acessível pela ação livre. A IA reconhece quando o texto do jogador
   * corresponde a esta ação e o jogo aplica os mesmos efeitos.
   */
  hidden?: boolean;
};

export type FreeActionContext = {
  hiddenItems: string[];
  possibleActions: string[];
  forbiddenActions: string[];
  environmentDetails: string;
  hiddenPaths?: { description: string; nodeId: string }[];
};

export type StoryNode = {
  id: string;
  location: string;
  image?: string; // e.g. "mecanica.webp" (cena animada em loop) ou .png/.jpg
  ambience?: string; // som ambiente em /assets/audio/ambience/, e.g. "mecanica.ogg"
  imageTenso?: string; // versão sombria da cena, mostrada quando o Vazio perturba o jogador
  ambienceTenso?: string; // som da versão sombria
  baseDescription: string;
  /** Variações do texto conforme o estado do mundo (a primeira 'replace' que bater troca a base). */
  variants?: TextVariant[];
  /** Variações de lugar (nome, imagem, som) conforme o estado do mundo. */
  settings?: SettingVariant[];
  /** Efeitos aplicados ao entrar na cena (só na primeira visita). */
  onEnter?: Effects;
  orelhaoVisivel: boolean;
  options: StoryOption[];
  allowFourthOption: boolean;
  fourthOptionConstraints: string;
  npcsPresentes: string[]; // IDs dos NPCs presentes fisicamente nesta cena
  freeActionContext?: FreeActionContext;
  vento?: boolean; // cena com vento: cabelo e roupa dos personagens do HUD balançam
  /** Cena de fuga: o Nada vem atrás (ver engine/chase.ts). `start` = distância ao começar a fuga. */
  chase?: { start?: number };
  combate?: boolean; // cena de confronto: rosto do HUD fica em expressão de combate
};
