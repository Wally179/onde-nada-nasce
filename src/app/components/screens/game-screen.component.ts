import { Component, inject, computed, signal, effect, untracked, output, DestroyRef, viewChild } from '@angular/core';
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
import { CutsceneEngineComponent } from '../cutscene/cutscene-engine.component';
import { buildLetterCutscene } from '../../data/cutscenes/intro';
import { CutsceneData } from '../../types/cutscene';
import { OptionCheck, StoryNode, StoryOption } from '../../types/game';
import { NPC_NAMES, canonicalNpcId, npcName } from '../../data/npcs';
import { canonicalItemName } from '../../data/items';
import { MENU_NODE_ID, getNode } from '../../data/story';
import { HudMoodService } from '../../services/hud-mood.service';
import { GameFeedbackService } from '../../services/game-feedback.service';
import { DiceService, logLine } from '../../services/dice.service';
import { DiceOverlayComponent } from '../dice/dice-overlay.component';
import { STAT_LABELS, riskLabel } from '../../engine/dice';
import { buildRoll, rollForOption } from '../../engine/option-check';
import { SfxService } from '../../services/sfx.service';
import { AMBIENCE_LAYERS, AMBIENCE_LAYER_GAIN } from '../../data/ambience-layers';
import { CHASE_MAX_DISTANCE } from '../../engine/chase';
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

// Na fuga não há tempo para insistir: uma ação livre por cena
const CHASE_FREE_ACTION_ATTEMPTS = 1;
// Visão turva na fuga: desfoque da imagem (px) conforme a distância do Nada (0 a 3 passos)
const CHASE_BLUR_PX = [2.4, 2.4, 1.2, 0.5];

const OPTION_LABELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
// Silêncio antes da trilha virar a versão tensa (ms): a música some e volta já sombria
const TENSE_SILENCE_MS = 2500;
// Quanto tempo a imagem anterior fica por baixo enquanto a nova cena aparece (crossfade)
const SCENE_CROSSFADE_MS = 1200;
// Cartão com o nome do lugar ao trocar de cena
const LOCATION_CARD_MS = 2600;
// Sanidade em que começam o tremor do texto e a distorção de cor da imagem
const TEXT_TREMOR_SANITY = 45;
const COLOR_SPLIT_SANITY = 20;
// A primeira cena do jogo ganha data e hora no cartão de lugar, como continuação da abertura
const START_NODE_ID = 'cap1_republica_start';
const START_CARD_KICKER = '2 de maio de 1994 · 23h';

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
    CutsceneEngineComponent,
    DiceOverlayComponent,
  ],
  template: `
    <!-- Abaixo de 1024 px tudo empilha: botões, barras, cena e texto -->
    <div class="w-full h-full relative font-mono text-gray-300 game-screen-enter max-lg:flex max-lg:flex-col max-lg:p-2" [class.feedback-shake]="feedback.flash() === 'dano'">

      <app-ambience-player [src]="ambienceSrc()" [gain]="dice.musicLevel()" />
      <app-ambience-player [src]="ambienceLayerSrc()" [gain]="layerGain * dice.musicLevel()" />

      <!-- Bordas escurecendo conforme a sanidade cai, e o clarão curto de dano/sanidade -->
      <div class="fixed inset-0 pointer-events-none z-40 transition-[box-shadow] duration-[1500ms]"
           [style.box-shadow]="vignetteShadow()"></div>
      <div class="fixed inset-0 pointer-events-none z-40 feedback-flash"
           [class.feedback-flash-dano]="feedback.flash() === 'dano'"
           [class.feedback-flash-sanidade]="feedback.flash() === 'sanidade'"></div>

      <!-- AI Thinking Overlay — blocks all interaction -->
      @if (isProcessingFreeAction()) {
        <app-ai-thinking-overlay />
      }

      <!-- Top Controls -->
      <div class="relative lg:absolute lg:top-4 lg:right-6 z-50 flex justify-end gap-2 mb-2 lg:gap-4 lg:mb-0 shrink-0">
        <button
          (click)="openInventory()"
          [class.item-glow]="feedback.itemGlow()"
          class="bg-[#2d372b]/80 border-2 border-[#495845] px-2 lg:px-4 py-2 text-[10px] lg:text-xs whitespace-nowrap uppercase tracking-wide lg:tracking-widest hover:bg-[#495845] hover:text-white transition-colors"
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
          class="bg-[#2d372b]/80 border-2 border-[#495845] px-2 lg:px-4 py-2 text-[10px] lg:text-xs whitespace-nowrap uppercase tracking-wide lg:tracking-widest hover:bg-[#495845] hover:text-white transition-colors disabled:opacity-50 disabled:pointer-events-none"
        >
          [ SALVAR ] Orelhão ({{ game.payphoneTokens() }})
        </button>
      </div>

      <!-- Top Left: HUDs -->
      <div class="relative lg:absolute lg:top-4 lg:left-6 z-50 pointer-events-none mb-2 lg:mb-0 shrink-0">
        <app-status-hud (companionClick)="openChat([$event])" />
      </div>

      <!-- Main Content Area: Scene + Text -->
      <div class="relative flex-1 min-h-0 lg:absolute lg:top-[15vh] lg:bottom-[15vh] lg:left-6 lg:w-[75vw] lg:max-w-[1400px] flex flex-col md:flex-row items-stretch z-10">
        
        <!-- Left Panel: Scene Image -->
        <div class="h-[18vh] md:h-auto w-full md:w-[45%] border-[4px] border-[#2b3028] max-md:border-b-0 md:border-r-0 bg-[#0d0f0c] shadow-2xl relative overflow-hidden shrink-0">
          <div class="absolute inset-0 bg-[#2d372b]/20 flex flex-col items-center justify-center text-[#495845] font-bold text-xl uppercase tracking-widest text-center px-4">
            <span>[Cena do Local]</span>
            <span class="text-sm mt-2 opacity-50">{{ setting()?.location || 'Desconhecido' }}</span>
          </div>

          <!-- Imagem da cena: zoom bem lento enquanto se lê; ao trocar de cena, a anterior some por baixo -->
          <div class="absolute inset-0 z-10 scene-kenburns" [class.scene-color-split]="colorSplit()"
               [class.chase-blur]="!!chase()" [style.--chase-blur]="chaseBlur()">
            @if (previousImageSrc(); as prev) {
              <img [src]="prev" alt="" aria-hidden="true"
                   class="absolute inset-0 w-full h-full object-cover" style="image-rendering: pixelated;" />
            }
            @for (src of [locationImageSrc()]; track src) {
              <img
                [src]="src"
                [alt]="setting()?.location"
                class="absolute inset-0 w-full h-full object-cover scene-fade-in"
                style="image-rendering: pixelated;"
                (error)="handleImageError($event)"
                (load)="handleImageLoad($event)"
              />
            }
            @if (tenseImageSrc(); as tenseSrc) {
              <img
                [src]="tenseSrc"
                alt=""
                aria-hidden="true"
                class="absolute inset-0 w-full h-full object-cover transition-opacity duration-[1500ms] ease-in-out"
                style="image-rendering: pixelated;"
                [style.opacity]="isTense() ? 1 : 0"
              />
            }
          </div>

          <!-- Fuga: o Nada fecha as bordas da imagem -->
          @if (chase(); as c) {
            <div class="absolute inset-0 z-20 pointer-events-none chase-closing" [style.box-shadow]="chaseShadow(c.distance)"></div>
          }

          <!-- Nome do lugar ao chegar numa cena nova -->
          @if (locationCard(); as card) {
            <div class="absolute inset-x-0 bottom-0 z-30 location-card pointer-events-none">
              <div class="bg-gradient-to-t from-black/90 via-black/60 to-transparent px-6 pt-16 pb-6">
                <p class="text-[10px] uppercase tracking-[0.4em] text-[#8b9c85]">{{ card.kicker }}</p>
                <p class="text-xl md:text-2xl text-white uppercase tracking-widest">{{ card.title }}</p>
              </div>
            </div>
          }
        </div>

        <!-- Center Panel: Narrative and Actions -->
        <div class="flex-1 flex flex-col bg-[#161815]/95 border-[4px] border-[#2b3028] shadow-2xl relative backdrop-blur-sm min-w-0 min-h-0 lg:min-w-[500px]">
          <app-narrative-panel
            [location]="setting()?.location || 'Desconhecido'"
            [narrativeLog]="game.narrativeLog()"
            [tremor]="textTremor()"
          />

          @if (chase(); as c) {
            <div class="flex items-center gap-3 px-6 pt-3 text-[11px] uppercase tracking-widest" role="status">
              <span class="text-terminal-red">Atrás de você</span>
              <span class="flex gap-1" aria-hidden="true">
                @for (step of chaseSteps; track step) {
                  <span class="w-6 h-2 border border-[#495845] transition-colors duration-700"
                        [class.bg-[#8b9c85]]="step <= c.distance"></span>
                }
              </span>
              <span class="text-gray-400">{{ c.distance === 1 ? '1 passo' : c.distance + ' passos' }}</span>
            </div>
          }

          <!-- Conversar com quem está na cena: sempre disponível -->
          @if (talkTargets().length && optionsReady()) {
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
            class="block transition-opacity duration-700 max-lg:max-h-[32vh] max-lg:overflow-y-auto"
            [style.opacity]="optionsReady() ? 1 : 0"
            [style.pointer-events]="optionsReady() ? 'auto' : 'none'"
            [options]="currentOptions()"
            [allowFourthOption]="currentNode()?.allowFourthOption || false"
            [loading]="isProcessingFreeAction()"
            [freeActionAttemptsRemaining]="freeActionAttemptsRemaining()"
            [freeActionMaxAttempts]="maxFreeActions()"
            [freeActionHint]="freeActionHint()"
            (optionClick)="handleOptionClick($event)"
            (freeAction)="handleFreeAction($event)"
          />
        </div>
      </div>

      <!-- Bottom Right: corpos dos personagens, lado a lado, no espaço à direita do painel (sem invadir) -->
      @if (rightSideBodies().length) {
        <div class="absolute bottom-0 right-4 left-[calc(min(75vw,1400px)+2.5rem)] h-[55vh] z-20 pointer-events-none hidden lg:flex justify-center items-end gap-3">
          @for (body of rightSideBodies(); track body.id) {
            <div class="relative h-full flex-1 min-w-0 max-w-[26vh] body-enter">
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

      <!-- d20 arremessado por cima de tudo -->
      <app-dice-overlay [hushed]="!ambienceSrc()" />

      <!-- Releitura da carta da tia-avó (pela mochila) -->
      @if (letter(); as l) {
        <app-cutscene-engine [cutscene]="l" (cutsceneComplete)="letter.set(null)" />
      }

      <!-- Inventory Modal -->
      @if (isInventoryOpen()) {
        <app-inventory-dialog (close)="isInventoryOpen.set(false)" (rereadLetter)="openLetter()" />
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
  readonly feedback = inject(GameFeedbackService);
  private readonly sfx = inject(SfxService);
  readonly dice = inject(DiceService);
  readonly layerGain = AMBIENCE_LAYER_GAIN;
  private readonly narrative = viewChild(NarrativePanelComponent);

  readonly chaseSteps = Array.from({ length: CHASE_MAX_DISTANCE }, (_, i) => i + 1);
  /** Fuga em andamento (null fora dela). */
  readonly chase = computed(() => (this.currentNode()?.chase ? this.game.world().chase : null));
  readonly chaseBlur = computed(() => {
    const c = this.chase();
    return c ? CHASE_BLUR_PX[c.distance] + 'px' : null;
  });
  readonly maxFreeActions = computed(() => (this.currentNode()?.chase ? CHASE_FREE_ACTION_ATTEMPTS : FREE_ACTION_ATTEMPTS));
  readonly isProcessingFreeAction = signal(false);
  private destroyed = false;
  readonly freeActionAttemptsRemaining = signal(FREE_ACTION_ATTEMPTS);
  readonly isSettingsOpen = signal(false);
  readonly isInventoryOpen = signal(false);
  /** NPCs da conversa aberta (null = nenhuma). */
  readonly chatWith = signal<string[] | null>(null);
  readonly voidDisturbed = signal(false);
  /** Carta aberta para reler (null = fechada). */
  readonly letter = signal<CutsceneData | null>(null);
  /** Imagem da cena anterior, mantida por baixo durante o crossfade. */
  readonly previousImageSrc = signal<string | null>(null);
  /** Cartão com o nome do lugar (aparece ao entrar numa cena de outro lugar). */
  readonly locationCard = signal<{ kicker: string; title: string } | null>(null);
  /** Silêncio curto antes de a trilha virar a versão tensa. */
  readonly tenseSilence = signal(false);
  private crossfadeTimer: ReturnType<typeof setTimeout> | null = null;
  private cardTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private lastImageSrc: string | null = null;
  private lastLocation: string | null = null;
  private wasTense = false;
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
  /** Quem aparece de corpo inteiro à direita: os NPCs da cena ou, sem ninguém, o próprio jogador. */
  readonly rightSideBodies = computed(() => {
    const npcs = this.sceneBodies();
    if (npcs.length) return npcs;
    const id = this.mood.playerId();
    return this.mood.bodySrc(id) ? [{ id, name: this.game.playerProfile()?.name || 'Você' }] : [];
  });

  /** As opções só aparecem quando a narração terminou de ser datilografada. */
  readonly optionsReady = computed(() => !(this.narrative()?.isTyping() ?? false));

  /** Bordas escuras que fecham conforme a sanidade cai (vermelhas perto do fim). */
  readonly vignetteShadow = computed(() => {
    const lost = 1 - Math.max(0, Math.min(100, this.game.stats().sanity)) / 100;
    const blur = Math.round(120 + lost * 260);
    const spread = Math.round(lost * lost * 160);
    const red = lost > 0.75 ? 'rgba(60,0,0,0.85)' : 'rgba(0,0,0,' + (0.25 + lost * 0.6).toFixed(2) + ')';
    return `inset 0 0 ${blur}px ${spread}px ${red}`;
  });

  readonly textTremor = computed(() => {
    const s = this.game.stats().sanity;
    return s <= COLOR_SPLIT_SANITY ? 2 : s <= TEXT_TREMOR_SANITY ? 1 : 0;
  });
  readonly colorSplit = computed(() => this.game.stats().sanity <= COLOR_SPLIT_SANITY);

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
      check: option.check && this.describeCheck(option.check),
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
    if (this.chase()) return []; // correndo, ninguém conversa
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
  readonly isTense = computed(() => !!this.chase() || this.voidDisturbed() || this.game.stats().sanity <= VOID_LOW_SANITY);

  readonly tenseImageSrc = computed(() => {
    const tense = this.setting()?.imageTenso;
    return tense ? '/assets/locations/' + tense : null;
  });

  readonly ambienceSrc = computed(() => {
    const setting = this.setting();
    if (!setting) return undefined;
    if (this.tenseSilence()) return undefined;
    return this.isTense() && setting.ambienceTenso ? setting.ambienceTenso : setting.ambience;
  });

  readonly ambienceLayerSrc = computed(() => {
    const main = this.ambienceSrc();
    return main ? AMBIENCE_LAYERS[main] : undefined;
  });

  constructor() {
    this.feedback.start();
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.dice.cancel();
      this.feedback.stop();
      for (const t of [this.voidTimer, this.crossfadeTimer, this.cardTimer, this.silenceTimer]) if (t) clearTimeout(t);
    });

    // Troca de cena: a imagem anterior fica por baixo até a nova aparecer; lugar novo ganha cartão
    effect(() => {
      const src = this.locationImageSrc();
      const location = this.setting()?.location ?? null;
      untracked(() => this.onSceneChange(src, location));
    });

    // Antes de a trilha virar tensa, alguns segundos de silêncio
    effect(() => {
      const tense = this.isTense();
      untracked(() => {
        if (tense && !this.wasTense) {
          this.tenseSilence.set(true);
          if (this.silenceTimer) clearTimeout(this.silenceTimer);
          this.silenceTimer = setTimeout(() => this.tenseSilence.set(false), TENSE_SILENCE_MS);
        } else if (!tense) {
          this.tenseSilence.set(false);
        }
        this.wasTense = tense;
      });
    });

    // Narra a cena uma vez quando ela muda (o texto já sai com as variações do estado atual).
    effect(() => {
      const node = this.currentNode();
      untracked(() => {
        if (!node || node.id === this.describedNodeId) return;
        this.describedNodeId = node.id;
        this.freeActionAttemptsRemaining.set(this.maxFreeActions());
        const desc = resolveDescription(node, this.game.engineState());
        const recent = this.game.narrativeLog().slice(-RECENT_LOG_WINDOW);
        if (!recent.includes(desc)) this.game.appendLog(desc);
      });
    });
  }

  handleKeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
    if (this.chatWith() || this.letter() || this.dice.current()) return;
    if (event.key === 'i' || event.key === 'I') {
      if (!this.isInventoryOpen()) this.sfx.play('ziper', 0.6);
      this.isInventoryOpen.update(v => !v);
    }
  }

  private onSceneChange(src: string, location: string | null) {
    if (src !== this.lastImageSrc) {
      this.previousImageSrc.set(this.lastImageSrc);
      this.lastImageSrc = src;
      if (this.crossfadeTimer) clearTimeout(this.crossfadeTimer);
      this.crossfadeTimer = setTimeout(() => this.previousImageSrc.set(null), SCENE_CROSSFADE_MS);
    }
    if (location && location !== this.lastLocation) {
      const first = this.lastLocation === null;
      this.lastLocation = location;
      const [title, sub] = location.split(' - ');
      const kicker = sub ?? (first ? this.game.currentNodeId() === START_NODE_ID ? START_CARD_KICKER : 'Agora' : 'Você chega a');
      this.locationCard.set({ kicker, title });
      if (this.cardTimer) clearTimeout(this.cardTimer);
      this.cardTimer = setTimeout(() => this.locationCard.set(null), LOCATION_CARD_MS);
    }
  }

  openInventory() {
    this.sfx.play('ziper', 0.6);
    this.isInventoryOpen.set(true);
  }

  /** Relê a carta da tia-avó, com o mesmo visual da abertura. */
  openLetter() {
    this.isInventoryOpen.set(false);
    this.letter.set(buildLetterCutscene(this.game.playerProfile()));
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

  /** Quanto mais perto o Nada, mais as bordas da imagem somem. */
  chaseShadow(distance: number): string {
    const closeness = 1 - distance / CHASE_MAX_DISTANCE;
    return `inset 0 0 ${Math.round(40 + closeness * 90)}px ${Math.round(closeness * 55)}px #000`;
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
    if (this.dice.current() || this.isProcessingFreeAction()) return;
    if (this.chase()) return;
    const present = this.npcsInScene().map(canonicalNpcId);
    const ids = npcIds.map(canonicalNpcId).filter((id, i, all) => present.includes(id) && all.indexOf(id) === i);
    if (ids.length) this.chatWith.set(ids);
  }

  handleOptionClick(optionId: string) {
    const node = this.currentNode();
    const option = node?.options.find(o => o.id === optionId);
    if (!node || !option) return;
    if (this.currentOptions().find(o => o.id === optionId)?.locked) return;
    if (this.dice.current() || this.isProcessingFreeAction()) return;

    if (option.dialogueTarget) {
      this.openChat([option.dialogueTarget]);
      return;
    }

    this.game.appendLog('> ' + option.text);
    void this.runOption(node, option);
  }

  /** "Mecânica: Carisma +8 · difícil": o que o botão avisa antes de rolar. */
  private describeCheck(check: OptionCheck): string {
    const roll = rollForOption(check, this.game.engineState());
    const who = roll.who ? npcName(roll.who) + ': ' : '';
    return `d20 · ${who}${STAT_LABELS[roll.stat]} +${roll.bonus} · ${riskLabel(roll.dc)}${roll.hesitates ? ' (hesita)' : ''}`;
  }

  /** Aplica a escolha (vinda de um botão ou de uma ação livre reconhecida) e segue para a próxima cena. */
  private async runOption(node: StoryNode, option: StoryOption) {
    const roll = option.check
      ? await this.dice.roll(option.text, rollForOption(option.check, this.game.engineState()))
      : null;
    if (roll) this.game.appendLog(logLine(roll));
    if (roll?.tier === 'apagado') this.triggerVoidDisturbance();

    const before = this.game.engineState();
    const choice = this.game.choose(node, option, roll?.tier);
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
    const stamina = after.stats.stamina - before.stats.stamina;
    if (before.world.chase && stamina < 0) lines.push('[- ' + -stamina + ' de Fôlego]');
    const hp = after.stats.hp - before.stats.hp;
    if (hp < 0) lines.push('[- ' + -hp + ' de Vida]');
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
    if (!node || this.freeActionAttemptsRemaining() <= 0 || this.dice.current()) return;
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

      const proposal = await this.auth.postApi('/free-action', reqBody);
      // A tela fechou ou a cena mudou enquanto o Mestre respondia: a resposta não vale mais
      if (this.destroyed || this.game.currentNodeId() !== node.id) return;
      this.isProcessingFreeAction.set(false); // o Mestre já respondeu; agora é com o dado
      const data = await this.rollFreeAction(action, proposal);
      this.rememberFreeAction(witnesses, action, data);
      this.applyFreeActionResult(node, data);
    } catch (e) {
      this.game.appendLog('[- O universo não respondeu à sua ação. (Erro de API)]');
    } finally {
      this.isProcessingFreeAction.set(false);
    }
  }

  /** Se a ação pede um teste, rola o d20 e fica só com o desfecho que ele deu. */
  private async rollFreeAction(action: string, proposal: any): Promise<any> {
    const { test, outcomes } = proposal ?? {};
    if (!test || !outcomes || proposal.sceneActionId || proposal.talkTo?.length) return proposal;
    if (typeof proposal.narrative === 'string') this.game.appendLog(proposal.narrative);
    const roll = await this.dice.roll(action, buildRoll(this.game.engineState(), test.stat, test.dc, test.who && canonicalNpcId(test.who)));
    this.game.appendLog(logLine(roll));
    return { ...outcomes[roll.tier], tier: roll.tier, approved: roll.tier === 'sucesso' || roll.tier === 'preco' };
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
      this.freeActionAttemptsRemaining.update(v => Math.min(this.maxFreeActions(), v + 1));
      if (data.narrative) this.game.appendLog(data.narrative);
      // Quem foi chamado só chega; a conversa o jogador abre quando quiser.
      void this.runOption(node, sceneOption);
      return;
    }

    // O jogador só quis puxar conversa: não gasta tentativa nem abre o chat sozinho.
    if (!node.chase && Array.isArray(data.talkTo) && data.talkTo.length) {
      this.freeActionAttemptsRemaining.update(v => Math.min(this.maxFreeActions(), v + 1));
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

    // Correndo, tentar e falhar custa tempo
    const before = this.game.engineState();
    const caught = this.game.spendChaseTime(data.approved === true, data.tier);
    if (caught.length) this.game.appendLog(...caught, ...this.describeChanges(before, this.game.engineState()));
    if (this.game.stats().hp <= 0) return;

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
