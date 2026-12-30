import { Injectable, signal, computed } from '@angular/core';
import {
  GameState, PlayerStats, DialogueMessage, PlayerProfile, PlayerCharacter, RelAxis, StoryNode, StoryOption, WorldState,
} from '../types/game';
import {
  ChoiceResult, EngineState, OptionSource, Verdict, applyEffects, chaseAfterFreeAction, chooseOption, createWorld, enterNode, moveGuests, refuseCall, normalizeWorld,
} from '../engine/story-engine';
import { randomSeed, rollFromSeed, type RollTier } from '../engine/dice';
import { PLAYER_ATTRIBUTES, withCurrentAttributes } from '../engine/attributes';
import { BROTHER_CHAPTER_TWO_NODE, brotherSheet, extraLifeTarget } from '../engine/takeover';
import { nextScene } from '../engine/chase-events';
import { markOpened } from '../engine/npc-initiative';
import { SceneReview, applyReview } from '../engine/scene-review';
import { giveItem, packBackpack, useItem } from '../engine/backpack';
import { addFound, leaveKeysBehind, spendKey } from '../engine/found-items';
import type { FoundItem } from '../types/world';
import { canonicalItemName } from '../data/items';
import {
  NpcMemories, addFacts, appendMessages, describeEvent, mergeMemories, normalizeMemories, setSummaries,
} from '../engine/npc-memory';
import { rememberNarration } from '../engine/narrated-speech';
import { changeStamina } from '../engine/stamina';
import { PARTY_HP_BONUS, getNode, storyNodes } from '../data/story';

const BASE_MAX_HP = 20;
/** Tentativas de ação livre ao chegar numa cena. */
export const FREE_ACTION_ATTEMPTS = 3;
/** Quantas linhas da narrativa vão no save (o suficiente para lembrar onde você estava). */
const SAVED_LOG_LINES = 60;

const initialStats: PlayerStats = {
  hp: 20,
  maxHp: BASE_MAX_HP,
  sanity: 100,
  stamina: 100,
  ...PLAYER_ATTRIBUTES.Protagonista,
};

const initialInventory = ['Carta da Tia Maria', '300 Cruzeiros Reais'];

const initialState: GameState = {
  activeCharacter: 'Protagonista',
  stats: initialStats,
  world: createWorld(),
  narrativeLog: [],
  inventory: initialInventory,
  payphoneTokens: 3,
  saveSummary: null,
  currentNodeId: 'cap1_republica_start',
  isInDialogueMode: false,
  activeNpcDialogueId: null,
  npcMemories: {},
  hasSeenIntroCutscene: false,
  hasCreatedCharacter: false,
  playerProfile: null,
};

@Injectable({ providedIn: 'root' })
export class GameService {
  // --- Signals ---
  readonly activeCharacter = signal<PlayerCharacter>(initialState.activeCharacter);
  readonly stats = signal<PlayerStats>({ ...initialStats });
  readonly world = signal<WorldState>(createWorld());
  readonly narrativeLog = signal<string[]>([]);
  readonly inventory = signal<string[]>([...initialInventory]);
  readonly payphoneTokens = signal<number>(initialState.payphoneTokens);
  readonly saveSummary = signal<string | null>(initialState.saveSummary);
  readonly currentNodeId = signal<string>(initialState.currentNodeId);
  readonly isInDialogueMode = signal<boolean>(initialState.isInDialogueMode);
  readonly activeNpcDialogueId = signal<string | null>(initialState.activeNpcDialogueId);
  readonly npcMemories = signal<GameState['npcMemories']>({});
  readonly hasSeenIntroCutscene = signal<boolean>(initialState.hasSeenIntroCutscene);
  readonly hasCreatedCharacter = signal<boolean>(initialState.hasCreatedCharacter);
  readonly playerProfile = signal<PlayerProfile | null>(initialState.playerProfile);

  readonly freeActionsLeft = signal(FREE_ACTION_ATTEMPTS);
  readonly diceSeed = signal(randomSeed());

  // --- Computed ---
  readonly party = computed(() => this.world().party);
  readonly hpPercent = computed(() => (this.stats().hp / this.stats().maxHp) * 100);
  readonly sanityPercent = computed(() => this.stats().sanity);
  readonly staminaPercent = computed(() => this.stats().stamina);

  /** Retrato do estado atual no formato que o motor da história entende. */
  readonly engineState = computed<EngineState>(() => ({
    world: this.world(),
    inventory: this.inventory(),
    stats: this.stats(),
    tokens: this.payphoneTokens(),
  }));

  // --- Motor da história ---

  /** Aplica um estado vindo do motor (grupo, itens, sanidade, fichas...). */
  private commitEngineState(next: EngineState): void {
    this.world.set(next.world);
    this.inventory.set(next.inventory);
    this.payphoneTokens.set(next.tokens);
    const maxHp = BASE_MAX_HP + next.world.party.reduce((sum, id) => sum + (PARTY_HP_BONUS[id] ?? 0), 0);
    this.stats.update(s => {
      const gained = Math.max(0, maxHp - s.maxHp);
      return {
        ...s,
        sanity: next.stats.sanity,
        stamina: next.stats.stamina,
        maxHp,
        hp: next.stats.hp <= 0 ? 0 : Math.min(next.stats.hp + gained, maxHp),
      };
    });
  }

  /** Grava uma mudança no mural (ligar, desligar, confirmar). */
  changeMural(change: (state: EngineState) => EngineState): void {
    this.world.set(change(this.engineState()).world);
  }

  /** O próximo d20 desta partida. */
  nextDie(): number {
    const { die, seed } = rollFromSeed(this.diceSeed());
    this.diceSeed.set(seed);
    return die;
  }

  /** Escolhe uma opção da cena atual e devolve o que deve ser narrado e para onde ir. */
  choose(node: OptionSource, option: StoryOption, verdict?: Verdict): ChoiceResult {
    const result = chooseOption(this.engineState(), node, option, verdict);
    this.commitEngineState(result.state);
    return result;
  }

  /** Adapta a cena ao que o jogador acabou de fazer; devolve o que narrar e para onde ir. */
  applyReview(node: StoryNode, review: SceneReview): ChoiceResult {
    const result = applyReview(this.engineState(), node, review);
    this.commitEngineState(result.state);
    return result;
  }

  /** Alguém chamado chegou, reclamou sem vir, ou foi embora. */
  moveGuests(node: StoryNode, { arrived, refused, left }: { arrived: string[]; refused: string[]; left: string[] }): void {
    this.commitEngineState(refuseCall(moveGuests(this.engineState(), node, arrived, left), node, refused));
  }

  /** Fecha a mochila com os itens escolhidos; o resto fica em casa. */
  pack(chosen: string[]): void {
    this.commitEngineState(packBackpack(this.engineState(), chosen));
  }

  /** Usa um item da mochila, no jogador ou em quem viaja com ele; devolve o que narrar, ou null se ele não se usa assim. */
  useItem(name: string, who: string | null = null): string | null {
    const used = who ? giveItem(this.engineState(), name, who) : useItem(this.engineState(), name);
    if (!used) return null;
    this.commitEngineState(used.state);
    return used.text;
  }

  /** Numa fuga, a ação livre também gasta tempo; devolve o que narrar se o Nada alcançar o grupo. */
  spendChaseTime(approved: boolean, tier?: RollTier): string[] {
    const result = chaseAfterFreeAction(this.engineState(), approved, tier);
    this.commitEngineState(result.state);
    return result.log;
  }

  goToNode(target: string): void {
    if (target === BROTHER_CHAPTER_TWO_NODE && this.activeCharacter() !== 'Cacula') this.becomeBrother();
    // na fuga, um imprevisto sorteado pode entrar na frente
    const { state, nodeId } = nextScene(this.engineState(), target, storyNodes);
    this.currentNodeId.set(nodeId);
    const node = getNode(nodeId);
    if (!node) return;
    const { state: ready, left } = leaveKeysBehind(state, node, storyNodes);
    this.commitEngineState(enterNode(ready, node));
    this.appendLog(...left.map(name => '[- ' + name + ': ficou para trás, só servia ali.]'));
  }

  /** Registra fatos vindos de fora das opções (ex.: uma ação livre que destruiu um item). */
  setFlags(flags: string[]): void {
    if (!flags.length) return;
    this.world.update(w => ({ ...w, flags: { ...w.flags, ...Object.fromEntries(flags.map(f => [f, true])) } }));
  }

  appendLog(...lines: string[]): void {
    if (!lines.length) return;
    this.narrativeLog.update(l => [...l, ...lines]);
  }

  /** Narra a história: vai para o texto, e quem falou ou ouviu ali lembra das falas no chat. */
  narrate(...lines: string[]): void {
    this.appendLog(...lines);
    this.npcMemories.update(m => rememberNarration(m, lines, [...this.party(), ...this.world().guests]));
  }

  /** Save de antes de as falas da narração virarem memória: completa com o que está na tela. */
  recallNarration(lines: string[]): void {
    this.npcMemories.update(m => rememberNarration(m, lines, this.party(), true));
  }

  // --- Actions ---

  resetToInitialState(): void {
    this.activeCharacter.set(initialState.activeCharacter);
    this.stats.set({ ...initialStats });
    this.world.set(createWorld());
    this.narrativeLog.set([]);
    this.inventory.set([...initialInventory]);
    this.payphoneTokens.set(initialState.payphoneTokens);
    this.saveSummary.set(initialState.saveSummary);
    this.currentNodeId.set(initialState.currentNodeId);
    this.isInDialogueMode.set(initialState.isInDialogueMode);
    this.activeNpcDialogueId.set(initialState.activeNpcDialogueId);
    this.npcMemories.set({});
    this.hasSeenIntroCutscene.set(initialState.hasSeenIntroCutscene);
    this.hasCreatedCharacter.set(initialState.hasCreatedCharacter);
    this.playerProfile.set(initialState.playerProfile);
    this.freeActionsLeft.set(FREE_ACTION_ATTEMPTS);
    this.diceSeed.set(randomSeed());
  }

  updateStats(updates: Partial<PlayerStats>): void {
    this.stats.update(s => ({ ...s, ...updates }));
  }

  takeSanityDamage(amount: number): void {
    // passa pelo motor para a perda também contar na fuga
    this.commitEngineState(applyEffects(this.engineState(), { sanity: -amount }));
  }

  /** Cansa quem fez a força: um companheiro, ou o jogador (null). */
  drainStamina(amount: number, who: string | null = null): void {
    this.commitEngineState(changeStamina(this.engineState(), who, -amount));
  }

  usePayphoneToken(): boolean {
    if (this.payphoneTokens() > 0) {
      this.payphoneTokens.update(t => t - 1);
      return true;
    }
    return false;
  }

  setSaveSummary(summary: string): void {
    this.saveSummary.set(summary);
  }

  /** Guarda um achado de ação livre (quem confere se ele pode existir ali é o servidor). */
  addFoundItem(name: string, info: FoundItem | null): void {
    this.commitEngineState(addFound(this.engineState(), name, info, this.currentNodeId()));
  }

  /** A narração já usou o item: a chave abriu o que abria, ou o consumível fez efeito. Devolve false se não era o caso. */
  spendInStory(name: string): boolean {
    const opened = spendKey(this.engineState(), name);
    if (opened) {
      this.commitEngineState(opened);
      return true;
    }
    if (this.useItem(name) === null) return false;
    this.inventory.update(inv => inv.filter(i => i !== name)); // comeu mesmo sem precisar
    return true;
  }

  /** Remove o item (reconhecendo apelidos); devolve o nome removido ou null se não estava lá. */
  removeFromInventory(item: string): string | null {
    const name = [...this.inventory(), ...this.world().stash].find(i => i === item.trim()) ?? canonicalItemName(item);
    if (this.world().stash.includes(name)) {
      this.world.update(w => ({ ...w, stash: w.stash.filter(i => i !== name) }));
      return name;
    }
    if (!this.inventory().includes(name)) return null;
    this.inventory.update(inv => inv.filter(i => i !== name));
    return name;
  }

  /** O irmão pode assumir depois desta morte? No capítulo 2, só se recebeu a ligação. */
  readonly canUseExtraLife = computed(() => extraLifeTarget(this.engineState(), this.currentNodeId(), this.activeCharacter()) !== null);

  /** O Caçula assume: mesmo mundo (o que o irmão contou continua valendo), grupo vazio. */
  activateExtraLife(): void {
    const target = extraLifeTarget(this.engineState(), this.currentNodeId(), this.activeCharacter());
    if (!target) return;
    if (target === BROTHER_CHAPTER_TWO_NODE) return this.goToNode(target);
    this.becomeBrother();
    this.appendLog('[ Três dias depois. Você é o irmão caçula. ]');
    this.goToNode(target);
  }

  private becomeBrother(): void {
    const next = brotherSheet(this.engineState());
    this.activeCharacter.set('Cacula');
    this.stats.set({ ...initialStats, ...next.stats });
    this.world.set(next.world);
    this.inventory.set(next.inventory);
  }

  // --- Memória dos personagens ---

  /**
   * Guarda uma troca de falas na memória de cada NPC que participou: cada um lembra do que
   * ouviu, inclusive o que os outros disseram numa conversa em grupo.
   */
  recordChat(npcIds: string[], playerMessage: string, replies: { npcId: string; reply: string }[]): void {
    const exchange: DialogueMessage[] = [
      { role: 'user', content: playerMessage },
      ...replies.map(r => ({ role: 'npc' as const, content: r.reply, speaker: r.npcId })),
    ];
    this.npcMemories.update(m => appendMessages(m, npcIds, exchange));
  }

  /** Um personagem puxou conversa: não repete nesta cena, e quem está na roda lembra do que ele disse. */
  recordOpening(npcIds: string[], speaker: string, text: string): void {
    this.world.update(w => markOpened(w, this.currentNodeId()));
    this.npcMemories.update(m => appendMessages(m, npcIds, [{ role: 'npc', content: text, speaker }]));
  }

  /** Quem estava por perto lembra do que o jogador fez numa ação livre. */
  recordEvent(npcIds: string[], action: string, narrative: string): void {
    if (!npcIds.length) return;
    this.npcMemories.update(m => appendMessages(m, npcIds, [{ role: 'event', content: describeEvent(action, narrative) }]));
  }

  updateNpcSummaries(summaries: Record<string, string>): void {
    this.npcMemories.update(m => setSummaries(m, summaries));
  }

  /** Lembranças permanentes (promessas, segredos, nomes...) que não saem com o resumo. */
  addNpcFacts(facts: Record<string, string[]>): void {
    this.npcMemories.update(m => addFacts(m, facts));
  }

  /** Junta o que o servidor lembra (sempre o mais novo) com o que veio no save. */
  mergeRemoteMemories(remote: NpcMemories): void {
    this.npcMemories.update(m => mergeMemories(m, normalizeMemories(remote)));
  }

  /** Muda as relações por causa de uma conversa. Só vale para quem tem relação registrada. */
  adjustRelations(changes: Record<string, Partial<Record<RelAxis, number>>>): void {
    const known = this.world().relations;
    const rel = Object.fromEntries(Object.entries(changes).filter(([id]) => id in known));
    if (Object.keys(rel).length) this.commitEngineState(applyEffects(this.engineState(), { rel }));
  }

  setHasSeenIntroCutscene(hasSeen: boolean): void {
    this.hasSeenIntroCutscene.set(hasSeen);
  }

  setHasCreatedCharacter(hasCreated: boolean): void {
    this.hasCreatedCharacter.set(hasCreated);
  }

  setPlayerProfile(profile: PlayerProfile): void {
    this.playerProfile.set(profile);
  }

  // --- Snapshot for save/load ---

  getState(): GameState {
    return {
      activeCharacter: this.activeCharacter(),
      stats: this.stats(),
      world: this.world(),
      narrativeLog: this.narrativeLog().slice(-SAVED_LOG_LINES),
      inventory: this.inventory(),
      payphoneTokens: this.payphoneTokens(),
      saveSummary: this.saveSummary(),
      currentNodeId: this.currentNodeId(),
      isInDialogueMode: this.isInDialogueMode(),
      activeNpcDialogueId: this.activeNpcDialogueId(),
      npcMemories: this.npcMemories(),
      hasSeenIntroCutscene: this.hasSeenIntroCutscene(),
      hasCreatedCharacter: this.hasCreatedCharacter(),
      playerProfile: this.playerProfile(),
      freeActionsLeft: this.freeActionsLeft(),
      diceSeed: this.diceSeed(),
    };
  }

  loadState(state: GameState): void {
    const world = normalizeWorld(state.world, state.companion ?? null);
    // Saves antigos apontavam para as três rodoviárias separadas, que viraram uma só.
    const nodeId = /^cap1_rodoviaria_/.test(state.currentNodeId) ? 'cap1_rodoviaria' : state.currentNodeId;

    this.activeCharacter.set(state.activeCharacter);
    this.stats.set(withCurrentAttributes(state.stats, state.activeCharacter));
    this.world.set(world);
    this.narrativeLog.set(state.narrativeLog ?? []);
    this.inventory.set(state.inventory);
    this.payphoneTokens.set(state.payphoneTokens);
    this.saveSummary.set(state.saveSummary);
    this.currentNodeId.set(nodeId);
    this.isInDialogueMode.set(false); // a conversa agora é uma janela; saves antigos não reabrem o modo antigo
    this.activeNpcDialogueId.set(null);
    this.npcMemories.set(normalizeMemories(state.npcMemories));
    this.hasSeenIntroCutscene.set(state.hasSeenIntroCutscene);
    this.hasCreatedCharacter.set(state.hasCreatedCharacter);
    this.playerProfile.set(state.playerProfile);
    this.freeActionsLeft.set(state.freeActionsLeft ?? FREE_ACTION_ATTEMPTS);
    this.diceSeed.set(state.diceSeed ?? randomSeed());
  }
}
