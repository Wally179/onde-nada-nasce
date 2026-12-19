import { Component, inject, computed, signal, effect, untracked, output, DestroyRef } from '@angular/core';
import { AmbiencePlayerComponent } from '../audio/ambience-player.component';
import { GameService } from '../../services/game.service';
import { AuthService } from '../../services/auth.service';
import { StatusHUDComponent } from '../hud/status-hud.component';
import { NarrativePanelComponent } from '../narrative/narrative-panel.component';
import { ActionPanelComponent } from '../actions/action-panel.component';
import { DisplayOption } from '../actions/option-button.component';
import { AIThinkingOverlayComponent } from '../actions/ai-thinking-overlay.component';
import { SettingsDialogComponent } from './settings-dialog.component';
import { InventoryDialogComponent } from '../inventory/inventory-dialog.component';
import { NpcChatDialogComponent } from '../chat/npc-chat-dialog.component';
import { StoryNode, StoryOption } from '../../types/game';
import { NPC_NAMES, canonicalNpcId, npcName } from '../../data/npcs';
import { canonicalItemName } from '../../data/items';
import { MENU_NODE_ID, getNode } from '../../data/story';
import { HudMoodService } from '../../services/hud-mood.service';
import {
  EngineState, buttonOptions, describeWorldForAI, presentNpcs, resolveDescription, resolveSetting, sceneActions,
} from '../../engine/story-engine';

// Quando o Vazio perturba o jogador, a cena e o som viram a versão sombria por este tempo
const VOID_DISTURB_MS = 30000;
// Dano de sanidade de uma ação livre que, sozinho, já faz o Vazio perturbar
const VOID_DISTURB_SANITY_COST = 5;
// Abaixo desta sanidade o jogador vê as cenas sempre na versão sombria
const VOID_LOW_SANITY = 30;
// Tentativas de ação livre por cena
const FREE_ACTION_ATTEMPTS = 3;
// Quantas linhas recentes conferir antes de repetir a descrição da cena (ao carregar um save)
const RECENT_LOG_WINDOW = 8;

const OPTION_LABELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

@Component({
  selector: 'app-game-screen',
  standalone: true,
  imports: [
    StatusHUDComponent,
    NarrativePanelComponent,
    ActionPanelComponent,
    AIThinkingOverlayComponent,
    SettingsDialogComponent,
    AmbiencePlayerComponent,
    InventoryDialogComponent,
    NpcChatDialogComponent,
  ],
  template: `
    <div class="w-full h-full relative font-mono text-gray-300">

      <app-ambience-player [src]="ambienceSrc()" />

      <!-- AI Thinking Overlay — blocks all interaction -->
      @if (isProcessingFreeAction()) {
        <app-ai-thinking-overlay />
      }

      <!-- Top Controls -->
      <div class="absolute top-4 right-6 z-50 flex gap-4">
        <button
          (click)="isInventoryOpen.set(true)"
          class="bg-[#2d372b]/80 border-2 border-[#495845] px-4 py-2 text-xs uppercase tracking-widest hover:bg-[#495845] hover:text-white transition-colors"
          title="Mochila (I)"
        >
          [ MOCHILA ] ({{ game.inventory().length }})
        </button>
        <button 
          (click)="isSettingsOpen.set(true)"
          class="bg-[#2d372b]/80 border-2 border-[#495845] w-9 h-9 flex items-center justify-center text-gray-300 hover:bg-[#495845] hover:text-white transition-colors"
          title="Configurações"
        >
          ⚙
        </button>
        <button 
          (click)="saveGame()"
          [disabled]="auth.isLoading() || isProcessingFreeAction()"
          class="bg-[#2d372b]/80 border-2 border-[#495845] px-4 py-2 text-xs uppercase tracking-widest hover:bg-[#495845] hover:text-white transition-colors disabled:opacity-50 disabled:pointer-events-none"
        >
          [ SALVAR ] Orelhão ({{ game.payphoneTokens() }})
        </button>
      </div>

      <!-- Top Left: HUDs -->
      <div class="absolute top-4 left-6 z-50 pointer-events-none">
        <app-status-hud (companionClick)="openChat([$event])" />
      </div>

      <!-- Main Content Area: Scene + Text -->
      <div class="absolute top-[15vh] left-6 bottom-[15vh] w-[75vw] max-w-[1400px] flex items-stretch z-10">
        
        <!-- Left Panel: Scene Image -->
        <div class="hidden md:block w-[45%] border-[4px] border-[#2b3028] border-r-0 bg-[#0d0f0c] shadow-2xl relative overflow-hidden shrink-0">
          <div class="absolute inset-0 bg-[#2d372b]/20 flex flex-col items-center justify-center text-[#495845] font-bold text-xl uppercase tracking-widest text-center px-4">
            <span>[Cena do Local]</span>
            <span class="text-sm mt-2 opacity-50">{{ setting()?.location || 'Desconhecido' }}</span>
          </div>

          <img 
            [src]="locationImageSrc()" 
            [alt]="setting()?.location" 
            class="absolute inset-0 w-full h-full object-cover z-10"
            style="image-rendering: pixelated;"
            (error)="handleImageError($event)"
            (load)="handleImageLoad($event)"
          />
          @if (tenseImageSrc(); as tenseSrc) {
            <img
              [src]="tenseSrc"
              alt=""
              aria-hidden="true"
              class="absolute inset-0 w-full h-full object-cover z-20 transition-opacity duration-[1500ms] ease-in-out"
              style="image-rendering: pixelated;"
              [style.opacity]="isTense() ? 1 : 0"
            />
          }
        </div>

        <!-- Center Panel: Narrative and Actions -->
        <div class="flex-1 flex flex-col bg-[#161815]/95 border-[4px] border-[#2b3028] shadow-2xl relative backdrop-blur-sm min-w-[500px]">
          <app-narrative-panel
            [location]="setting()?.location || 'Desconhecido'"
            [narrativeLog]="game.narrativeLog()"
          />

          <!-- Conversar com quem está na cena: sempre disponível -->
          @if (talkTargets().length) {
            <div class="flex flex-wrap items-center gap-2 px-6 pt-3 text-[11px] uppercase tracking-widest">
              <span class="text-[#495845]">Conversar:</span>
              @for (t of talkTargets(); track t.key) {
                <button
                  type="button"
                  (click)="openChat(t.ids)"
                  [disabled]="isProcessingFreeAction()"
                  class="px-2 py-1 border border-[#2b3028] text-gray-400 hover:border-[#495845] hover:text-white transition-colors disabled:opacity-40"
                >
                  {{ t.label }}
                </button>
              }
            </div>
          }

          <app-action-panel
            [options]="currentOptions()"
            [allowFourthOption]="currentNode()?.allowFourthOption || false"
            [loading]="isProcessingFreeAction()"
            [freeActionAttemptsRemaining]="freeActionAttemptsRemaining()"
            [freeActionMaxAttempts]="maxFreeActions"
            [freeActionHint]="freeActionHint()"
            (optionClick)="handleOptionClick($event)"
            (freeAction)="handleFreeAction($event)"
          />
        </div>
      </div>

      <!-- Bottom Right: corpos dos personagens, lado a lado, no espaço à direita do painel (sem invadir) -->
      @if (sceneBodies().length) {
        <div class="absolute bottom-0 right-4 left-[calc(min(75vw,1400px)+2.5rem)] h-[55vh] z-20 pointer-events-none flex justify-center items-end gap-3">
          @for (body of sceneBodies(); track body.id) {
            <div class="relative h-full flex-1 min-w-0 max-w-[26vh]">
              <img
                [src]="mood.bodySrc(body.id)"
                [alt]="body.name"
                class="absolute bottom-0 inset-x-0 w-full h-full object-contain object-bottom drop-shadow-2xl opacity-90"
                style="image-rendering: pixelated;"
              />
            </div>
          }
        </div>
      }

      <!-- Conversa com NPCs -->
      @if (chatWith(); as ids) {
        <app-npc-chat-dialog
          [npcIds]="ids"
          [freeActionsLeft]="freeActionAttemptsRemaining()"
          (closed)="chatWith.set(null)"
          (freeAction)="handleFreeActionFromChat($event)"
        />
      }

      <!-- Inventory Modal -->
      @if (isInventoryOpen()) {
        <app-inventory-dialog (close)="isInventoryOpen.set(false)" />
      }

      <!-- Settings Modal -->
      @if (isSettingsOpen()) {
        <app-settings-dialog
          (close)="isSettingsOpen.set(false)"
          (onReset)="handleGameReset()"
        />
      }

    </div>
  `,
  host: { '(document:keydown)': 'handleKeydown($event)' },
})
export class GameScreenComponent {
  readonly game = inject(GameService);
  readonly auth = inject(AuthService);
  readonly mood = inject(HudMoodService);

  readonly maxFreeActions = FREE_ACTION_ATTEMPTS;
  readonly isProcessingFreeAction = signal(false);
  readonly freeActionAttemptsRemaining = signal(FREE_ACTION_ATTEMPTS);
  readonly isSettingsOpen = signal(false);
  readonly isInventoryOpen = signal(false);
  /** NPCs da conversa aberta (null = nenhuma). */
  readonly chatWith = signal<string[] | null>(null);
  readonly voidDisturbed = signal(false);
  private voidTimer: ReturnType<typeof setTimeout> | null = null;
  /** Última cena cuja descrição já foi narrada (evita repetir ao sair de um diálogo). */
  private describedNodeId: string | null = null;

  readonly returnToMenu = output<void>();

  readonly currentNode = computed<StoryNode | null>(() => getNode(this.game.currentNodeId()));

  /** NPCs fisicamente na cena: os da cena mais o grupo do jogador. */
  readonly npcsInScene = computed(() => {
    const node = this.currentNode();
    return node ? presentNpcs(node, this.game.world()) : [];
  });

  /** Corpos para desenhar à direita: só NPCs que têm arte de corpo. */
  readonly sceneBodies = computed(() =>
    this.npcsInScene()
      .map(canonicalNpcId)
      .filter((id, i, all) => all.indexOf(id) === i && !!this.mood.bodySrc(id) && (id === 'muro' || id === 'mecanica'))
      .map(id => ({ id, name: NPC_NAMES[id] ?? id })),
  );

  readonly currentOptions = computed<DisplayOption[]>(() => {
    const node = this.currentNode();
    if (!node) return [];
    return buttonOptions(node, this.game.engineState()).map(({ option, locked }, i) => ({
      id: option.id,
      label: OPTION_LABELS[i] ?? String(i + 1),
      text: option.text,
      locked,
      hint: option.lockedHint,
    }));
  });

  /** Sugestão no campo de ação livre: uma das ações da cena que não viraram botão. */
  readonly freeActionHint = computed(() => {
    const node = this.currentNode();
    if (!node) return null;
    const action = sceneActions(node, this.game.engineState()).find(a => a.available);
    return action ? 'Ex.: ' + action.text.replace(/[."]+$/g, '').replace(/^"/, '').toLowerCase() : null;
  });

  /** Onde a cena acontece agora (a mesma cena pode mudar de lugar conforme o estado, ex.: o trio no quarto dela). */
  readonly setting = computed(() => {
    const node = this.currentNode();
    return node ? resolveSetting(node, this.game.engineState()) : null;
  });

  /** Botões de conversa: cada NPC presente e, se houver mais de um, todos juntos. */
  readonly talkTargets = computed(() => {
    const ids = this.npcsInScene().map(canonicalNpcId).filter((id, i, all) => all.indexOf(id) === i);
    const targets = ids.map(id => ({ key: id, ids: [id], label: npcName(id) }));
    if (ids.length > 1) targets.push({ key: 'todos', ids, label: ids.length === 2 ? 'Os dois' : 'Todos' });
    return targets;
  });

  readonly locationImageSrc = computed(() => {
    const setting = this.setting();
    if (!setting) return '';
    if (setting.image) return '/assets/locations/' + setting.image;

    // Fallback based on slug
    const locationSlug = setting.location
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/\s+/g, '-');
    return '/assets/locations/' + locationSlug + '.png';
  });

  /** Versão sombria da cena: quando o Vazio perturba ou quando a sanidade está baixa. */
  readonly isTense = computed(() => this.voidDisturbed() || this.game.stats().sanity <= VOID_LOW_SANITY);

  readonly tenseImageSrc = computed(() => {
    const tense = this.setting()?.imageTenso;
    return tense ? '/assets/locations/' + tense : null;
  });

  readonly ambienceSrc = computed(() => {
    const setting = this.setting();
    if (!setting) return undefined;
    return this.isTense() && setting.ambienceTenso ? setting.ambienceTenso : setting.ambience;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.voidTimer) clearTimeout(this.voidTimer);
    });

    // Narra a cena uma vez quando ela muda (o texto já sai com as variações do estado atual).
    effect(() => {
      const node = this.currentNode();
      untracked(() => {
        if (!node || node.id === this.describedNodeId) return;
        this.describedNodeId = node.id;
        this.freeActionAttemptsRemaining.set(FREE_ACTION_ATTEMPTS);
        const desc = resolveDescription(node, this.game.engineState());
        const recent = this.game.narrativeLog().slice(-RECENT_LOG_WINDOW);
        if (!recent.includes(desc)) this.game.appendLog(desc);
      });
    });
  }

  handleKeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
    if (this.chatWith()) return;
    if (event.key === 'i' || event.key === 'I') this.isInventoryOpen.update(v => !v);
  }

  handleGameReset() {
    this.isSettingsOpen.set(false);
    this.returnToMenu.emit();
  }

  handleImageError(event: Event) {
    const img = event.target as HTMLImageElement;
    img.style.display = 'none';
  }

  handleImageLoad(event: Event) {
    const img = event.target as HTMLImageElement;
    img.style.display = 'block';
  }

  /** O Vazio invade a mente: cena e som sombrios por VOID_DISTURB_MS (reinicia se acontecer de novo). */
  private triggerVoidDisturbance() {
    this.voidDisturbed.set(true);
    if (this.voidTimer) clearTimeout(this.voidTimer);
    this.voidTimer = setTimeout(() => this.voidDisturbed.set(false), VOID_DISTURB_MS);
  }

  async saveGame() {
    if (!this.game.usePayphoneToken()) {
      this.game.appendLog('[- Você não tem fichas para ligar do orelhão.]');
      return;
    }

    const currentLoc = this.setting()?.location || 'Desconhecido';
    const char = this.game.activeCharacter();
    const sum = '[' + new Date().toLocaleTimeString() + '] ' + char + ' em ' + currentLoc;

    this.game.setSaveSummary(sum);

    const success = await this.auth.saveGame(this.game.getState());
    if (success) {
      this.game.appendLog('[+ Progresso salvo com sucesso no servidor.]');
    } else {
      this.game.appendLog('[- Falha na conexão do orelhão (Erro ao salvar).]');
      this.game.payphoneTokens.update(t => t + 1);
    }
  }

  /** Abre a conversa com quem está na cena (sem ações: só diálogo). */
  openChat(npcIds: string[]) {
    const present = this.npcsInScene().map(canonicalNpcId);
    const ids = npcIds.map(canonicalNpcId).filter((id, i, all) => present.includes(id) && all.indexOf(id) === i);
    if (ids.length) this.chatWith.set(ids);
  }

  handleOptionClick(optionId: string) {
    const node = this.currentNode();
    const option = node?.options.find(o => o.id === optionId);
    if (!node || !option) return;
    if (this.currentOptions().find(o => o.id === optionId)?.locked) return;

    if (option.dialogueTarget) {
      this.openChat([option.dialogueTarget]);
      return;
    }

    this.game.appendLog('> ' + option.text);
    this.runOption(node, option);
  }

  /** Aplica a escolha (vinda de um botão ou de uma ação livre reconhecida) e segue para a próxima cena. */
  private runOption(node: StoryNode, option: StoryOption) {
    const before = this.game.engineState();
    const choice = this.game.choose(node, option);
    this.game.appendLog(...choice.log, ...this.describeChanges(before, choice.state));

    if (choice.nextId === MENU_NODE_ID) {
      this.returnToMenu.emit();
    } else if (choice.nextId === 'death') {
      this.game.updateStats({ hp: 0 });
    } else if (choice.nextId) {
      this.game.goToNode(choice.nextId);
    }
  }

  /** Linhas curtas mostrando o que mudou de concreto: grupo, itens, sanidade, fichas. */
  private describeChanges(before: EngineState, after: EngineState): string[] {
    const name = (id: string) => NPC_NAMES[id] ?? id;
    const lines: string[] = [];
    for (const id of after.world.party) if (!before.world.party.includes(id)) lines.push('[+ ' + name(id) + ' está com você.]');
    for (const id of before.world.party) if (!after.world.party.includes(id)) lines.push('[- ' + name(id) + ' não está mais com você.]');
    for (const item of after.inventory) if (!before.inventory.includes(item)) lines.push('[+ Item obtido: ' + item + ']');
    for (const item of before.inventory) if (!after.inventory.includes(item)) lines.push('[- Item perdido: ' + item + ']');
    const sanity = after.stats.sanity - before.stats.sanity;
    if (sanity > 0) lines.push('[+ ' + sanity + ' de Sanidade]');
    if (sanity < 0) lines.push('[- ' + -sanity + ' de Sanidade]');
    const tokens = after.tokens - before.tokens;
    if (tokens < 0) lines.push('[- ' + -tokens + ' ficha de orelhão]');
    return lines;
  }

  /** Cena como o Mestre (IA) precisa ver: texto atual e só os itens escondidos que ainda não foram achados. */
  private nodeContextForAI(node: StoryNode) {
    const inventory = this.game.inventory();
    const ctx = node.freeActionContext;
    return {
      ...node,
      location: this.setting()?.location ?? node.location,
      baseDescription: resolveDescription(node, this.game.engineState()),
      npcsPresentes: this.npcsInScene(),
      freeActionContext: ctx && {
        ...ctx,
        hiddenItems: ctx.hiddenItems.filter(h => !inventory.includes(canonicalItemName(h))),
      },
    };
  }

  private worldSummary(): string {
    return describeWorldForAI(this.game.engineState(), NPC_NAMES);
  }

  /** Testemunhas: quem está na cena agora (antes da ação, que pode mudar de lugar). */
  private witnesses(): string[] {
    return this.npcsInScene().map(canonicalNpcId).filter((id, i, all) => all.indexOf(id) === i);
  }

  /** Memória de quem está na cena, para o Mestre manter os NPCs coerentes. */
  private witnessMemories(ids: string[]) {
    const memories = this.game.npcMemories();
    return Object.fromEntries(ids.filter(id => memories[id]).map(id => [id, memories[id]]));
  }

  /** O jogador quis agir no meio de uma conversa: fecha o chat e age com o contexto da conversa. */
  handleFreeActionFromChat(event: { action: string; npcIds: string[] }) {
    this.chatWith.set(null);
    void this.handleFreeAction(event.action, event.npcIds);
  }

  async handleFreeAction(action: string, fromChatWith: string[] = []) {
    const node = this.currentNode();
    if (!node || this.freeActionAttemptsRemaining() <= 0) return;
    const witnesses = this.witnesses();
    this.freeActionAttemptsRemaining.update(v => v - 1);
    this.game.appendLog('> ' + action);
    this.isProcessingFreeAction.set(true);

    try {
      const apiKey = this.auth.customGeminiKey();
      const reqBody: Record<string, unknown> = {
        action,
        nodeContext: this.nodeContextForAI(node),
        playerStats: this.game.stats(),
        inventory: this.game.inventory(),
        companion: this.game.party().map(id => NPC_NAMES[id] ?? id).join(' e ') || null,
        worldSummary: this.worldSummary(),
        sceneActions: sceneActions(node, this.game.engineState()),
        playerProfile: this.game.playerProfile(),
        npcMemories: this.witnessMemories(witnesses),
        npcNames: NPC_NAMES,
        fromChatWith,
      };
      if (apiKey) reqBody['customKey'] = apiKey;

      const data = await this.auth.postApi('/free-action', reqBody);
      this.rememberFreeAction(witnesses, action, data);
      this.applyFreeActionResult(node, data);
    } catch (e) {
      this.game.appendLog('[- O universo não respondeu à sua ação. (Erro de API)]');
    } finally {
      this.isProcessingFreeAction.set(false);
    }
  }

  /** Quem estava na cena lembra do que o jogador fez (e das partes marcantes para sempre). */
  private rememberFreeAction(witnesses: string[], action: string, data: any) {
    this.game.recordEvent(witnesses, action, typeof data?.narrative === 'string' ? data.narrative : '');
    const facts = data?.npcFacts;
    if (facts && typeof facts === 'object') {
      this.game.addNpcFacts(Object.fromEntries(Object.entries(facts).filter(([id]) => witnesses.includes(id))) as Record<string, string[]>);
    }
  }

  private applyFreeActionResult(node: StoryNode, data: any) {
    const sceneOption = this.matchedSceneOption(node, data.sceneActionId);
    if (sceneOption) {
      // A ação livre era uma das ações da cena: aplica as consequências escritas e não gasta tentativa.
      this.freeActionAttemptsRemaining.update(v => Math.min(FREE_ACTION_ATTEMPTS, v + 1));
      if (data.narrative) this.game.appendLog(data.narrative);
      // Quem foi chamado só chega; a conversa o jogador abre quando quiser.
      this.runOption(node, sceneOption);
      return;
    }

    // O jogador só quis puxar conversa: não gasta tentativa nem abre o chat sozinho.
    if (Array.isArray(data.talkTo) && data.talkTo.length) {
      this.freeActionAttemptsRemaining.update(v => Math.min(FREE_ACTION_ATTEMPTS, v + 1));
      if (data.narrative) this.game.appendLog(data.narrative);
      this.game.appendLog('[ Use "Conversar" para falar com ' + data.talkTo.map((id: string) => npcName(canonicalNpcId(id))).join(' e ') + '. ]');
      return;
    }

    const logs: string[] = [data.narrative || 'Nada acontece.'];

    if (data.vazioPerturba === true || data.sanityCost >= VOID_DISTURB_SANITY_COST) {
      this.triggerVoidDisturbance();
    }
    if (data.sanityCost > 0) {
      this.game.takeSanityDamage(data.sanityCost);
      logs.push('[- ' + data.sanityCost + ' de Sanidade]');
    }
    if (data.staminaCost > 0) {
      this.game.drainStamina(data.staminaCost);
      logs.push('[- ' + data.staminaCost + ' de Fôlego]');
    }
    if (data.hpDamage > 0) {
      this.game.updateStats({ hp: Math.max(0, this.game.stats().hp - data.hpDamage) });
      logs.push('[- ' + data.hpDamage + ' de Vida]');
    }
    if (data.itemFound) {
      const name = this.game.addToInventory(data.itemFound);
      logs.push('[+ Item obtido: ' + name + ']');
    }
    if (data.itemLost) {
      // Só perde o que realmente estava com o jogador; a perda fica registrada como fato do mundo.
      const name = this.game.removeFromInventory(data.itemLost);
      if (name) {
        this.game.setFlags(['perdeu_' + name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '_')]);
        logs.push('[- Item perdido: ' + name + ']');
      }
    }
    this.game.appendLog(...logs);

    const allowedPaths = (node.freeActionContext?.hiddenPaths ?? []).map(p => p.nodeId);
    if (data.hiddenPathFound && data.approved && allowedPaths.includes(data.hiddenPathFound)) {
      this.game.appendLog('[+ Você encontrou um novo caminho.]');
      this.game.goToNode(data.hiddenPathFound);
    }
  }

  private matchedSceneOption(node: StoryNode, id: unknown): StoryOption | null {
    if (typeof id !== 'string') return null;
    const action = sceneActions(node, this.game.engineState()).find(a => a.id === id && a.available);
    return action ? node.options.find(o => o.id === action.id) ?? null : null;
  }
}
