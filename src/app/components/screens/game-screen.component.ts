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
import { StoryNode } from '../../types/game';
import { npcProfiles } from '../../data/npcProfiles';
import { canonicalItemName } from '../../data/items';
import { MENU_NODE_ID, getNode } from '../../data/story';
import { HudMoodService } from '../../services/hud-mood.service';
import {
  EngineState, describeWorldForAI, presentNpcs, resolveDescription, visibleOptions,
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

/** Nomes que o Mestre (IA) usa para cada NPC. */
const NPC_NAMES: Record<string, string> = Object.fromEntries(
  Object.entries(npcProfiles).map(([id, p]) => [id, p.codinome]),
);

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
    InventoryDialogComponent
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
        <app-status-hud />
      </div>

      <!-- Main Content Area: Scene + Text -->
      <div class="absolute top-[15vh] left-6 bottom-[15vh] w-[75vw] max-w-[1400px] flex items-stretch z-10">
        
        <!-- Left Panel: Scene Image -->
        <div class="hidden md:block w-[45%] border-[4px] border-[#2b3028] border-r-0 bg-[#0d0f0c] shadow-2xl relative overflow-hidden shrink-0">
          <div class="absolute inset-0 bg-[#2d372b]/20 flex flex-col items-center justify-center text-[#495845] font-bold text-xl uppercase tracking-widest text-center px-4">
            <span>[Cena do Local]</span>
            <span class="text-sm mt-2 opacity-50">{{ currentNode()?.location || 'Desconhecido' }}</span>
          </div>

          <img 
            [src]="locationImageSrc()" 
            [alt]="currentNode()?.location" 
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
            [location]="currentNode()?.location || 'Desconhecido'"
            [narrativeLog]="game.narrativeLog()"
          />

          <app-action-panel
            [options]="currentOptions()"
            [allowFourthOption]="currentNode()?.allowFourthOption || false"
            [loading]="isProcessingFreeAction()"
            [freeActionAttemptsRemaining]="freeActionAttemptsRemaining()"
            [freeActionMaxAttempts]="maxFreeActions"
            (optionClick)="handleOptionClick($event)"
            (freeAction)="handleFreeAction($event)"
          />
        </div>
      </div>

      <!-- Bottom Right: Character Full Body Sprites -->
      <div class="absolute bottom-0 right-[5%] z-20 pointer-events-none h-[50vh] flex gap-4 items-end">
        @if (npcsInScene().includes('mecanica')) {
          <div class="relative h-full w-[30vh]">
            <img 
              [src]="mood.bodySrc('mecanica')" 
              alt="Mecânica" 
              class="absolute bottom-0 w-full h-full object-contain object-bottom drop-shadow-2xl opacity-90"
              style="image-rendering: pixelated;"
            />
          </div>
        }
        @if (npcsInScene().includes('muro') || npcsInScene().includes('ed_fisica')) {
          <div class="relative h-full w-[30vh]">
            <img 
              [src]="mood.bodySrc('muro')" 
              alt="Muro" 
              class="absolute bottom-0 w-full h-full object-contain object-bottom drop-shadow-2xl opacity-90"
              style="image-rendering: pixelated;"
            />
          </div>
        }
      </div>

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

  readonly currentOptions = computed<DisplayOption[]>(() => {
    if (this.game.isInDialogueMode() && this.game.activeNpcDialogueId()) {
      return [{ id: 'Sair', label: 'X', text: 'Encerrar conversa', locked: false }];
    }
    const node = this.currentNode();
    if (!node) return [];
    return visibleOptions(node, this.game.engineState()).map(({ option, locked }, i) => ({
      id: option.id,
      label: OPTION_LABELS[i] ?? String(i + 1),
      text: option.text,
      locked,
      hint: option.lockedHint,
    }));
  });

  readonly locationImageSrc = computed(() => {
    const node = this.currentNode();
    if (!node) return '';
    if (node.image) return '/assets/locations/' + node.image;

    // Fallback based on slug
    const locationSlug = node.location
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/\s+/g, '-');
    return '/assets/locations/' + locationSlug + '.png';
  });

  /** Versão sombria da cena: quando o Vazio perturba ou quando a sanidade está baixa. */
  readonly isTense = computed(() => this.voidDisturbed() || this.game.stats().sanity <= VOID_LOW_SANITY);

  readonly tenseImageSrc = computed(() => {
    const tense = this.currentNode()?.imageTenso;
    return tense ? '/assets/locations/' + tense : null;
  });

  readonly ambienceSrc = computed(() => {
    const node = this.currentNode();
    if (!node) return undefined;
    return this.isTense() && node.ambienceTenso ? node.ambienceTenso : node.ambience;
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

    const currentLoc = this.currentNode()?.location || 'Desconhecido';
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

  handleOptionClick(optionId: string) {
    if (this.game.isInDialogueMode()) {
      this.game.exitDialogue();
      this.game.appendLog('[ Conversa encerrada. ]');
      return;
    }

    const node = this.currentNode();
    const option = node?.options.find(o => o.id === optionId);
    if (!node || !option) return;
    if (this.currentOptions().find(o => o.id === optionId)?.locked) return;

    if (option.dialogueTarget) {
      this.game.enterDialogue(option.dialogueTarget);
      const name = NPC_NAMES[option.dialogueTarget] ?? option.dialogueTarget;
      this.game.appendLog('[ Você se aproxima de ' + name + ' ]');
      return;
    }

    const before = this.game.engineState();
    const choice = this.game.choose(node, option);
    this.game.appendLog('> ' + option.text, ...choice.log, ...this.describeChanges(before, choice.state));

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

  async handleFreeAction(action: string) {
    if (this.game.isInDialogueMode()) {
      await this.handleDialogueChat(action);
      return;
    }

    const node = this.currentNode();
    if (!node || this.freeActionAttemptsRemaining() <= 0) return;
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
        playerProfile: this.game.playerProfile(),
      };
      if (apiKey) reqBody['customKey'] = apiKey;

      const data = await this.postToApi('/free-action', reqBody);
      this.applyFreeActionResult(node, data);
    } catch (e) {
      this.game.appendLog('[- O universo não respondeu à sua ação. (Erro de API)]');
    } finally {
      this.isProcessingFreeAction.set(false);
    }
  }

  private applyFreeActionResult(node: StoryNode, data: any) {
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

  async handleDialogueChat(message: string) {
    const npcId = this.game.activeNpcDialogueId();
    if (!npcId) return;

    this.game.appendLog('> ' + message);
    this.isProcessingFreeAction.set(true);

    const memory = this.game.npcMemories()[npcId];
    this.game.addDialogueMessage(npcId, { role: 'user', content: message });

    try {
      const apiKey = this.auth.customGeminiKey();
      const node = this.currentNode();
      const reqBody: Record<string, unknown> = {
        npcId,
        npcProfile: npcProfiles[npcId] ?? null,
        message,
        gameContext: {
          currentNode: node?.location,
          sceneDescription: node ? resolveDescription(node, this.game.engineState()) : '',
          othersPresent: this.npcsInScene().filter(id => id !== npcId).map(id => NPC_NAMES[id] ?? id),
          playerStats: this.game.stats(),
          playerProfile: this.game.playerProfile(),
          worldSummary: this.worldSummary(),
        },
        memoryContext: memory ? {
          summarizedContext: memory.summarizedContext,
          recentMessages: memory.recentMessages,
        } : null,
      };
      if (apiKey) reqBody['customApiKey'] = apiKey;

      const data = await this.postToApi('/dialogue', reqBody);
      const npcName = NPC_NAMES[npcId] ?? npcId;
      this.game.appendLog(npcName + ': ' + data.reply);
      this.game.addDialogueMessage(npcId, { role: 'npc', content: data.reply });

      if (data.newSummarizedContext) {
        this.game.updateNpcMemory(npcId, data.newSummarizedContext);
      }
    } catch (e) {
      this.game.appendLog('[- O NPC te ignora confusamente. (Erro de API)]');
    } finally {
      this.isProcessingFreeAction.set(false);
    }
  }

  private async postToApi(path: string, body: unknown): Promise<any> {
    const token = this.auth.token();
    const res = await fetch(this.auth.apiBaseUrl + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': 'Bearer ' + token } : {})
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('Falha na resposta do servidor: ' + res.status);
    return res.json();
  }
}
