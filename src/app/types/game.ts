import type { Condition, Effects, NpcBreak, NpcOpener, OptionCheck, CallableNpc, SceneGoal, OptionMinigame, OptionOutcome, SettingVariant, TextVariant, WorldState } from './world';

export * from './world';

/** @deprecated substituído por world.party; mantido só para ler saves antigos. */
export type Companion = 'Mecanica' | 'Muro' | null;

export type PlayerStats = {
  hp: number;
  maxHp: number;
  sanity: number; // 0 to 100
  stamina: number; // 0 to 100
  strength: number; // 1 to 5
  agility: number; // 1 to 5
  intelligence: number; // 1 to 5
  charisma: number; // 1 to 5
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
  /** Dita na narração da cena, fora do chat. */
  narrated?: boolean;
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
  /** Tentativas de ação livre que restam na cena. Só o andamento usa: voltar ao orelhão devolve todas. */
  freeActionsLeft?: number;
  /** De onde sai o próximo dado: recarregar no meio de uma rolagem não muda o número. */
  diceSeed?: number;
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
  /** Quando é verdade, a opção some, mesmo tendo `lockedHint`. */
  hideWhen?: Condition;
  /** Bloqueada, esta opção é só uma forma de chamar esta pessoa: na ação livre vale o chamado. */
  callsNpc?: string;
  /** O que muda no mundo ao escolher. */
  effects?: Effects;
  /** Efeito que toca ao escolher (arquivo em assets/audio/sfx, sem extensão). */
  sfx?: string;
  /** Texto narrado ao escolher (útil com stay). */
  result?: string;
  /** Resultados condicionais; o primeiro que bater soma seus efeitos e texto. */
  outcomes?: OptionOutcome[];
  /** Ação com risco: o d20 decide entre os desfechos (no lugar de `outcomes`). */
  check?: OptionCheck;
  /** Abre um mini game; o resultado dele decide o desfecho. */
  minigame?: OptionMinigame;
  /** Fica na cena depois de escolher (cenas-hub). Opções com stay são de uso único. */
  stay?: boolean;
  /** Some depois de escolhida uma vez. */
  once?: boolean;
  /**
   * Não vira botão: fica acessível pela ação livre. A IA reconhece quando o texto do jogador
   * corresponde a esta ação e o jogo aplica os mesmos efeitos.
   */
  hidden?: boolean;
  /** Caminho escondido: como `hidden`, mas sem nenhuma pista na tela. Só quem escreve a ação descobre. */
  secret?: boolean;
};

/** Algo para examinar num lugar: sem dado e sem risco. Some depois de examinado. */
export type ExplorePoint = StoryOption & {
  /** Nome curto na lista de "Examinar". */
  label: string;
  /** Posição na imagem do lugar, em % (sem isto, só aparece na lista). */
  x?: number;
  y?: number;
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
  /** NPC da cena que vai embora quando o fato acontece (id do NPC -> flag). */
  leavesOn?: Record<string, string>;
  /** Quem está por perto e pode ser chamado, por id. */
  callable?: Record<string, CallableNpc>;
  /** O que dá para conseguir aqui por qualquer caminho, inclusive ação livre e conversa. */
  goals?: SceneGoal[];
  /** Quem puxa conversa com o jogador ao chegar na cena. */
  opener?: NpcOpener;
  /** Personagens que mudam de vez quando certo assunto aparece. */
  breaks?: NpcBreak[];
  freeActionContext?: FreeActionContext;
  vento?: boolean; // cena com vento: cabelo e roupa dos personagens do HUD balançam
  /** Lugar cujos pontos dá para examinar aqui (chave de `places` no storyData.json). */
  explore?: string;
  /** Chegar aqui é sair de casa: antes, o jogador escolhe o que cabe na mochila. */
  packBefore?: boolean;
  /** Sem botões de conversa nem campo para digitar, mesmo com companheiros por perto. */
  noTalk?: boolean;
  /** Cena de fuga: o Nada vem atrás (ver engine/chase.ts). `start` = distância ao começar a fuga. */
  chase?: { start?: number };
  /** Imprevisto da fuga, sorteado entre as cenas dela (ver engine/chase-events.ts). `after` é narrado ao sair dele. */
  event?: { when?: Condition; after?: string };
  combate?: boolean; // cena de confronto: rosto do HUD fica em expressão de combate
};
