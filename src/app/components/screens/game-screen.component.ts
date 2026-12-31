import { canImprovise, foundHere } from '../../engine/found-items';
import type { FoundItem } from '../../types/world';
import { Component, inject, computed, signal, effect, untracked, output, DestroyRef, viewChild, afterNextRender, ElementRef } from '@angular/core';
import { AmbiencePlayerComponent } from '../audio/ambience-player.component';
import { FREE_ACTION_ATTEMPTS, GameService } from '../../services/game.service';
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
import { ExplorePoint, OptionCheck, StoryNode, StoryOption } from '../../types/game';
import { NPC_NAMES, canonicalNpcId, npcName } from '../../data/npcs';
import { canonicalItemName } from '../../data/items';
import { COMPANIONS } from '../../data/companions';
import { chapterEndingAt } from '../../engine/chapter-summary';
import { CONCLUDE_NODE_ID, MENU_NODE_ID, SUMMARY_NODE_ID, getNode, getPlace } from '../../data/story';
import { HudMoodService } from '../../services/hud-mood.service';
import { GameFeedbackService } from '../../services/game-feedback.service';
import { AutosaveService } from '../../services/autosave.service';
import { ChapterSummaryDialogComponent } from '../notebook/chapter-summary-dialog.component';
import { NotebookDialogComponent } from '../notebook/notebook-dialog.component';
import { DiceService, logLine } from '../../services/dice.service';
import { imageFocus } from '../../data/image-focus';
import { ExploreHotspotsComponent } from '../explore/explore-hotspots.component';
import { CompanionDialogComponent } from '../companion/companion-dialog.component';
import { BetaGateDialogComponent } from './beta-gate-dialog.component';
import { needsBetaPassword } from '../../engine/beta-gate';
import { PackDialogComponent } from '../inventory/pack-dialog.component';
import { RadioDialogComponent } from '../minigames/radio-dialog.component';
import { ArmWrestlingDialogComponent } from '../minigames/arm-wrestling-dialog.component';
import { TrucoDialogComponent } from '../minigames/truco-dialog.component';
import { LaughDialogComponent } from '../minigames/laugh-dialog.component';
import { BafoDialogComponent } from '../minigames/bafo-dialog.component';
import { StopDialogComponent } from '../minigames/stop-dialog.component';
import { CruzadaDialogComponent } from '../minigames/cruzada-dialog.component';
import { TapeDialogComponent } from '../minigames/tape-dialog.component';
import { needsPacking } from '../../engine/backpack';
import type { MinigameResult } from '../../types/world';
import { DiceOverlayComponent } from '../dice/dice-overlay.component';
import { STAT_LABELS, riskLabel } from '../../engine/dice';
import { buildRoll, rollForOption } from '../../engine/option-check';
import { SfxName, SfxService } from '../../services/sfx.service';
import { AMBIENCE_LAYERS, AMBIENCE_LAYER_GAIN } from '../../data/ambience-layers';
import { OpeningLine, greetingOf, pendingBreak, pendingOpening } from '../../engine/npc-initiative';
import { CHASE_MAX_DISTANCE, isDying } from '../../engine/chase';
import { vitalsOf } from '../../engine/companion';
import { staminaOf } from '../../engine/stamina';
import {
  EngineState, OptionSource, Verdict, SceneAction, buttonOptions, callableNpcs, resistsCall, describeWorldForAI, presentNpcs, resolveDescription, resolveSetting, sceneActions,
  suggestedAction, visibleOptions,
} from '../../engine/story-engine';
import { SceneReview, needsReview, openGoals } from '../../engine/scene-review';

// Quando o Vazio perturba o jogador, a cena e o som viram a versão sombria por este tempo
const VOID_DISTURB_MS = 30000;
// Dano de sanidade de uma ação livre que, sozinho, já faz o Vazio perturbar
const VOID_DISTURB_SANITY_COST = 5;
// Abaixo desta sanidade o jogador vê as cenas sempre na versão sombria
const VOID_LOW_SANITY = 30;
// Quantas linhas recentes conferir antes de repetir a descrição da cena (ao carregar um save)
const RECENT_LOG_WINDOW = 8;

// Na fuga não há tempo para insistir: uma ação livre por cena
const CHASE_FREE_ACTION_ATTEMPTS = 1;
// Visão turva na fuga: desfoque da imagem (px) conforme a distância do Nada (0 a 3 passos)
const CHASE_BLUR_PX = [2.4, 2.4, 1.2, 0.5];

// Respiro entre o fim da narração e um personagem puxar conversa
const OPENER_DELAY_MS = 1200;
// NPCs que aparecem de corpo inteiro à direita quando estão na cena
/** Distingue, para o Mestre, os pontos de examinar das opções da cena. */
const EXAMINE_PREFIX = 'examinar_';
// Revisão da cena pelo Mestre: o que ele lê e quanto o jogador espera antes de seguir sem ela
const REVIEW_LOG_LINES = 14;
const REVIEW_CHAT_LINES = 12;
const CHAT_LOG_TAIL = 6;
const REVIEW_TIMEOUT_MS = 10000;
const BODY_NPCS = ['muro', 'mecanica', 'vendedor_posto', 'cambistas'];

// Volume da trilha enquanto o jogo do riso está na tela
const LAUGH_MUSIC_LEVEL = 0.15;

/** Espera antes de guardar o andamento, para juntar as mudanças de uma mesma escolha. */
const AUTOSAVE_DELAY_MS = 400;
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

/** Quanto das opções precisa aparecer no fim da tela para dispensar o aviso "Ver opções". */
const OPTIONS_PEEK_PX = 100;
/** Folga para considerar que a rolagem chegou ao fim. */
const SCROLL_END_PX = 8;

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
    ExploreHotspotsComponent,
    PackDialogComponent,
    BetaGateDialogComponent,
    CompanionDialogComponent,
    NotebookDialogComponent,
    ChapterSummaryDialogComponent,
    RadioDialogComponent,
    ArmWrestlingDialogComponent,
    TrucoDialogComponent,
    LaughDialogComponent, BafoDialogComponent, StopDialogComponent, CruzadaDialogComponent, TapeDialogComponent,
  ],
  template: `
    <!-- Abaixo de 1024 px tudo empilha: botões, barras, cena e texto -->
    <div class="w-full h-full relative font-mono text-gray-300 game-screen-enter max-lg:flex max-lg:flex-col max-lg:p-2 deitado:p-1.5 deitado:grid deitado:grid-cols-[minmax(0,1fr)_auto] deitado:grid-rows-[auto_minmax(0,1fr)] deitado:gap-x-3" [class.feedback-shake]="feedback.flash() === 'dano'">

      <app-ambience-player [src]="ambienceSrc()" [gain]="musicLevel()" />
      <app-ambience-player [src]="ambienceLayerSrc()" [gain]="layerGain * musicLevel()" />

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
      <div class="relative lg:absolute lg:top-4 lg:right-6 z-50 flex flex-wrap justify-end gap-1 sm:gap-2 mb-2 lg:w-80 lg:mb-0 shrink-0 max-lg:flex-nowrap max-lg:justify-stretch deitado:col-start-2 deitado:row-start-1 deitado:mb-1">
        <button
          (click)="openInventory()"
          [class.item-glow]="feedback.itemGlow()"
          class="bg-[#2d372b]/80 border-2 border-[#495845] botao-topo px-1.5 sm:px-2 lg:px-4 py-2 lg:text-xs whitespace-nowrap uppercase tracking-normal lg:tracking-widest hover:bg-[#495845] hover:text-white transition-colors"
          title="Mochila (I)"
        >
          <span class="max-lg:hidden">[</span> MOCHILA <span class="max-lg:hidden">]</span> ({{ game.inventory().length }})
        </button>
        <button
          type="button"
          (click)="openNotebook()"
          class="bg-[#2d372b]/80 border-2 border-[#495845] botao-topo px-1.5 sm:px-2 lg:px-4 py-2 lg:text-xs whitespace-nowrap uppercase tracking-normal lg:tracking-widest hover:bg-[#495845] hover:text-white transition-colors"
          title="Caderno (C)"
        >
          <span class="max-lg:hidden">[</span> {{ isChapterOver() ? 'RESUMO' : 'CADERNO' }} <span class="max-lg:hidden">]</span>
        </button>
        <button 
          (click)="isSettingsOpen.set(true)"
          class="bg-[#2d372b]/80 border-2 border-[#495845] botao-topo w-9 h-9 max-lg:w-11 max-lg:shrink-0 flex items-center justify-center text-gray-300 hover:bg-[#495845] hover:text-white transition-colors"
          title="Configurações"
          aria-label="Configurações"
        >
          ⚙
        </button>
        <button 
          (click)="saveGame()"
          [disabled]="auth.isLoading() || isProcessingFreeAction()"
          class="bg-[#2d372b]/80 border-2 border-[#495845] botao-topo px-1.5 sm:px-2 lg:px-4 py-2 lg:text-xs whitespace-nowrap uppercase tracking-normal lg:tracking-widest hover:bg-[#495845] hover:text-white transition-colors disabled:opacity-50 disabled:pointer-events-none"
        >
          <span class="max-lg:hidden">[</span> SALVAR <span class="max-lg:hidden">]</span>&ngsp;<span class="hidden sm:inline deitado:hidden">Orelhão</span> ({{ game.payphoneTokens() }})
        </button>
      </div>

      <!-- Top Left: HUDs -->
      <div class="relative lg:absolute lg:top-4 lg:left-6 z-50 pointer-events-none mb-2 lg:mb-0 shrink-0 deitado:col-start-1 deitado:row-start-1 deitado:self-center deitado:mb-1">
        <app-status-hud (companionClick)="openCompanion($event)" />
      </div>

      <!-- Main Content Area: Scene + Text -->
      <div class="area-jogo relative flex-1 min-h-0 lg:absolute lg:top-[15vh] lg:bottom-[15vh] lg:left-6 lg:w-[75vw] lg:max-w-[1400px] flex flex-col md:flex-row items-stretch z-10 deitado:col-span-2 deitado:row-start-2 deitado:flex-row tablet-em-pe:flex-col">
        
        <!-- Left Panel: Scene Image -->
        <div class="h-[20vh] md:h-auto w-full md:w-[45%] md:max-lg:w-[38%] deitado:h-auto deitado:w-[34%] tablet-em-pe:h-[34vh] tablet-em-pe:w-full border-2 lg:border-[4px] border-[#2b3028] retrato:border-b-0 deitado:border-r-0 md:border-r-0 bg-[#0d0f0c] shadow-2xl relative overflow-hidden shrink-0">
          <div class="absolute inset-0 bg-[#2d372b]/20 flex flex-col items-center justify-center text-[#495845] font-bold text-xl uppercase tracking-widest text-center px-4">
            <span>[Cena do Local]</span>
            <span class="text-sm mt-2 opacity-50">{{ setting()?.location || 'Desconhecido' }}</span>
          </div>

          <!-- Imagem da cena: zoom bem lento enquanto se lê; ao trocar de cena, a anterior some por baixo -->
          <div class="absolute inset-0 z-10 scene-kenburns" [class.scene-color-split]="colorSplit()"
               [class.chase-blur]="!!chase()" [style.--chase-blur]="chaseBlur()">
            @if (previousImageSrc(); as prev) {
              <img [src]="prev" alt="" aria-hidden="true" [style.object-position]="imageFocus(prev) + '% 50%'"
                   class="absolute inset-0 w-full h-full object-cover" style="image-rendering: pixelated;" />
            }
            @for (src of [locationImageSrc()]; track src) {
              <img
                [src]="src"
                [alt]="setting()?.location"
                class="absolute inset-0 w-full h-full object-cover scene-fade-in"
                [style.object-position]="imageFocus(src) + '% 50%'"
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
                [style.object-position]="imageFocus(tenseSrc) + '% 50%'"
                [style.opacity]="isTense() ? 1 : 0"
              />
            }
            @if (explorePoints().length && optionsReady()) {
              <app-explore-hotspots [points]="explorePoints()" [focus]="imageFocus(locationImageSrc())" (examine)="examine($event)" />
            }
          </div>

          <!-- Fuga: o Nada fecha as bordas da imagem -->
          @if (chase(); as c) {
            <div class="absolute inset-0 z-20 pointer-events-none chase-closing" [style.box-shadow]="chaseShadow(c.distance)"></div>
          }

          <!-- Nome do lugar ao chegar numa cena nova -->
          @if (locationCard(); as card) {
            <div class="absolute inset-x-0 bottom-0 z-30 location-card pointer-events-none">
              <div class="bg-gradient-to-t from-black/90 via-black/60 to-transparent px-4 lg:px-6 pt-16 pb-3 lg:pb-6">
                <p class="text-[10px] uppercase tracking-[0.4em] text-[#8b9c85]">{{ card.kicker }}</p>
                <p class="text-lg md:text-2xl text-white uppercase tracking-widest">{{ card.title }}</p>
              </div>
            </div>
          }
        </div>

        <!-- Center Panel: Narrative and Actions -->
        <div #painel (scroll)="checkOptionsBelow()" class="flex-1 flex flex-col max-lg:overflow-y-auto max-lg:overscroll-contain bg-[#161815]/95 border-2 lg:border-[4px] border-[#2b3028] shadow-2xl relative backdrop-blur-sm min-w-0 min-h-0 xl:min-w-[500px]">
          <app-narrative-panel
            [location]="setting()?.location || 'Desconhecido'"
            [narrativeLog]="game.narrativeLog()"
            [tremor]="textTremor()"
          />

          @if (chase(); as c) {
            <div class="flex items-center gap-2 lg:gap-3 px-3 lg:px-6 pt-3 text-[11px] uppercase tracking-widest" role="status">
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

          @if (reviewing() && !isTyping()) {
            <p class="px-3 lg:px-6 pt-3 text-[#495845] animate-pulse" role="status" aria-label="A cena está mudando">...</p>
          }

          <!-- Conversar com quem está na cena: sempre disponível -->
          @if (talkTargets().length && optionsReady()) {
            <div class="flex flex-wrap items-center gap-2 px-3 lg:px-6 pt-3 text-[11px] uppercase tracking-wide lg:tracking-widest">
              <span class="text-[#495845]">Conversar:</span>
              @for (t of talkTargets(); track t.key) {
                <button
                  type="button"
                  (click)="openChat(t.ids)"
                  [disabled]="isProcessingFreeAction()"
                  class="px-2 max-lg:px-3 py-1 border border-[#2b3028] text-gray-400 hover:border-[#495845] hover:text-white transition-colors disabled:opacity-40"
                >
                  {{ t.label }}
                </button>
              }
            </div>
          }

          <!-- Examinar o lugar: sem dado e sem risco -->
          @if (explorePoints().length && optionsReady()) {
            <div class="flex flex-wrap items-center gap-2 px-3 lg:px-6 pt-3 pb-2 text-[11px] uppercase tracking-wide lg:tracking-widest">
              <span class="text-[#c9a45c]">Examinar:</span>
              @for (p of explorePoints(); track p.id) {
                <button
                  type="button"
                  (click)="examine(p.id)"
                  [disabled]="isProcessingFreeAction()"
                  class="px-2 max-lg:px-3 py-1 border border-[#5a4632] text-gray-300 hover:border-[#c9a45c] hover:text-white transition-colors disabled:opacity-40"
                >
                  {{ p.label }}
                </button>
              }
            </div>
          }

          <app-action-panel
            #acoes
            class="block transition-opacity duration-700 max-lg:mt-3"
            [class.max-lg:hidden]="!optionsReady()"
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

          <!-- Tela pequena: texto e opções rolam juntos; o aviso leva às opções que ficaram abaixo -->
          @if (optionsReady() && optionsBelow()) {
            <!-- altura zero: o aviso flutua sobre o texto, senão mudaria o tamanho da rolagem ao aparecer e sumir -->
            <div class="lg:hidden sticky bottom-0 h-0 shrink-0 z-10">
              <button type="button" (click)="showOptions()"
                      class="absolute inset-x-0 bottom-0 py-2 border-t-2 border-[#495845] bg-[#2d372b] text-white text-sm uppercase tracking-widest">
                Ver opções ▼
              </button>
            </div>
          }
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
          [opening]="chatOpening()"
          [breakNpc]="breakNpc"
          (closed)="closeChat(ids)"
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
        <app-inventory-dialog (close)="isInventoryOpen.set(false)" (rereadLetter)="openLetter()" (use)="useItem($event.name, $event.who)" />
      }

      <!-- O que fazer agora e o que disseram do lugar -->
      @if (isNotebookOpen()) {
        @if (isChapterOver()) {
          <app-chapter-summary-dialog (closed)="isNotebookOpen.set(false)" />
        } @else {
          <app-notebook-dialog [concluding]="isConcluding()" (closed)="isNotebookOpen.set(false); isConcluding.set(false)" />
        }
      }

      <!-- Mochila, ficha e passado de um companheiro -->
      @if (companionSheet(); as id) {
        <app-companion-dialog [npcId]="id" (closed)="companionSheet.set(null)" />
      }

      <!-- Senha de beta tester para abrir o capítulo 2 -->
      @if (betaGate(); as pending) {
        <app-beta-gate-dialog (unlocked)="unlockBeta(pending)" (closed)="betaGate.set(null)" />
      }

      <!-- Arrumar a mochila antes de sair de casa -->
      @if (packingFor()) {
        <app-pack-dialog (done)="finishPacking($event)" />
      }

      <!-- Mini games: o rádio da Mecânica, a queda de braço, o truco com o Muro e o bafo na padaria -->
      @if (minigameFor(); as option) {
        @switch (option.minigame?.id) {
          @case ('bafo') { <app-bafo-dialog [agility]="game.engineState().stats.agility" [sanity]="game.engineState().stats.sanity" (finished)="finishMinigame(option, $event)" (closed)="minigameFor.set(null)" /> }
          @case ('stop') { <app-stop-dialog [option]="option.id" [npcs]="game.world().party" (finished)="finishMinigame(option, $event)" (closed)="minigameFor.set(null)" /> }
          @case ('cruzada') { <app-cruzada-dialog (finished)="finishMinigame(option, $event)" (closed)="minigameFor.set(null)" /> }
          @case ('fita') { <app-tape-dialog [option]="option.id" (finished)="finishMinigame(option, $event)" (closed)="minigameFor.set(null)" /> }
          @case ('radio') { <app-radio-dialog (finished)="finishMinigame(option, $event)" (closed)="minigameFor.set(null)" /> }
          @case ('braco') { <app-arm-wrestling-dialog (finished)="finishMinigame(option, $event)" (closed)="minigameFor.set(null)" /> }
          @case ('truco') { <app-truco-dialog [npcs]="friendsHere()" (finished)="finishMinigame(option, $event)" (closed)="minigameFor.set(null)" /> }
          @case ('riso') { <app-laugh-dialog [npcs]="friendsHere()" (finished)="finishMinigame(option, $event)" (closed)="minigameFor.set(null)" /> }
        }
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
  host: { '(document:keydown)': 'handleKeydown($event)', '(window:resize)': 'checkOptionsBelow()' },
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
  private readonly panel = viewChild<ElementRef<HTMLElement>>('painel');
  private readonly actions = viewChild('acoes', { read: ElementRef<HTMLElement> });
  /** As opções estão abaixo do que aparece na tela (só acontece onde texto e opções rolam juntos). */
  readonly optionsBelow = signal(false);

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
  readonly freeActionAttemptsRemaining = this.game.freeActionsLeft;
  readonly isSettingsOpen = signal(false);
  readonly isInventoryOpen = signal(false);
  readonly isNotebookOpen = signal(false);
  /** O mural foi aberto pela história, para fechar a conclusão do capítulo. */
  readonly isConcluding = signal(false);
  /** No fim do capítulo o caderno vira o resumo do que foi vivido; só abre quando o jogador pede. */
  readonly isChapterOver = computed(() => chapterEndingAt(this.game.currentNodeId()) !== null);
  private readonly autosave = inject(AutosaveService);
  /** Companheiro cuja mochila e ficha estão na tela (null = nenhum). */
  readonly companionSheet = signal<string | null>(null);
  /** NPCs da conversa aberta (null = nenhuma). */
  readonly chatWith = signal<string[] | null>(null);
  /** Fala de quem puxou a conversa aberta (null = foi o jogador). */
  readonly chatOpening = signal<OpeningLine | null>(null);
  /** A tela já foi desenhada: antes disso o painel de narração ainda não sabe se está digitando. */
  private readonly rendered = signal(false);
  readonly voidDisturbed = signal(false);
  /** Cena que espera a mochila ser fechada (null = mochila já arrumada). */
  readonly packingFor = signal<string | null>(null);
  /** Ponto examinado ou opção de cena que abriu o mini game (null = fechado). */
  readonly minigameFor = signal<StoryOption | null>(null);
  /** Escolha que espera a senha do capítulo 2 (null = nada pendente). */
  readonly betaGate = signal<{ node: OptionSource; option: StoryOption } | null>(null);
  private betaUnlocked = false;
  /** Com o rádio ligado, a trilha da cena dá lugar a ele. */
  readonly musicLevel = computed(() => {
    const game = this.minigameFor()?.minigame?.id;
    if (game === 'radio') return 0; // no quarto só se ouve o rádio dela
    return game === 'riso' ? LAUGH_MUSIC_LEVEL : this.dice.musicLevel();
  });
  /** Quem da casa está aqui para jogar: o Muro, a Mecânica ou os dois. */
  readonly friendsHere = computed(() => ['muro', 'mecanica'].filter(id => this.npcsInScene().includes(id)));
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

  /** O Mestre está vendo o que ainda faz sentido na cena. */
  readonly reviewing = signal(false);
  private lastReview = 0;

  readonly isTyping = computed(() => this.narrative()?.isTyping() ?? false);
  /** As opções só aparecem quando a narração terminou de ser datilografada e a cena já se adaptou. */
  readonly optionsReady = computed(() => !this.reviewing() && !this.isTyping());

  /** Bordas escuras que fecham conforme a sanidade cai (vermelhas perto do fim). */
  readonly vignetteShadow = computed(() => {
    const lost = 1 - Math.max(0, Math.min(100, this.game.stats().sanity)) / 100;
    const blur = Math.round(120 + lost * 260);
    const spread = Math.round(lost * lost * 160);
    const red = lost > 0.75 ? 'rgba(60,0,0,0.85)' : 'rgba(0,0,0,' + (0.25 + lost * 0.6).toFixed(2) + ')';
    // em tela estreita a borda encolhe (styles.css); inteira, ela cobriria o texto
    return `inset 0 0 calc(${blur}px * var(--borda-escura, 1)) calc(${spread}px * var(--borda-escura, 1)) ${red}`;
  });

  readonly textTremor = computed(() => {
    const s = this.game.stats().sanity;
    return s <= COLOR_SPLIT_SANITY ? 2 : s <= TEXT_TREMOR_SANITY ? 1 : 0;
  });
  readonly colorSplit = computed(() => this.game.stats().sanity <= COLOR_SPLIT_SANITY);

  readonly sceneBodies = computed(() =>
    this.npcsInScene()
      // quem está morrendo está no chão, não de pé ao lado da cena
      .filter(id => !isDying(this.game.world(), id))
      .map(canonicalNpcId)
      .filter((id, i, all) => all.indexOf(id) === i && !!this.mood.bodySrc(id) && BODY_NPCS.includes(id))
      .map(id => ({ id, name: NPC_NAMES[id] ?? id })),
  );

  readonly currentOptions = computed<DisplayOption[]>(() => {
    const node = this.currentNode();
    if (!node) return [];
    return buttonOptions(node, this.game.engineState()).map(({ option, locked }, i) => ({
      id: option.id,
      label: String(i + 1),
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
    const action = suggestedAction(node, this.game.engineState());
    return action ? 'Ex.: ' + action.replace(/[."]+$/g, '').replace(/^"/, '').toLowerCase() : null;
  });

  /** Onde a cena acontece agora (a mesma cena pode mudar de lugar conforme o estado, ex.: o trio no quarto dela). */
  readonly setting = computed(() => {
    const node = this.currentNode();
    return node ? resolveSetting(node, this.game.engineState()) : null;
  });

  /** O lugar desta cena, com o que dá para examinar. */
  private readonly place = computed(() => (this.chase() ? null : getPlace(this.setting()?.explore)));
  /** O que ainda não foi examinado aqui, contando os segredos. */
  private readonly allPoints = computed(() => {
    const place = this.place();
    return place ? visibleOptions(place, this.game.engineState()).filter(v => !v.locked).map(v => v.option as ExplorePoint) : [];
  });
  /** O que a tela mostra para examinar: um segredo só aparece para quem o escreve. */
  readonly explorePoints = computed(() => this.allPoints().filter(p => !p.secret));

  /** Botões de conversa: cada NPC presente e, se houver mais de um, todos juntos. */
  readonly talkTargets = computed(() => {
    if (this.chase()) return []; // correndo, ninguém conversa
    if (this.currentNode()?.noTalk) return []; // a cena só aceita as próprias opções
    const ids = this.npcsInScene().map(canonicalNpcId).filter((id, i, all) => all.indexOf(id) === i);
    const targets = ids.map(id => ({ key: id, ids: [id], label: npcName(id) }));
    if (ids.length > 1) targets.push({ key: 'todos', ids, label: ids.length === 2 ? 'Os dois' : 'Todos' });
    return targets;
  });

  readonly imageFocus = imageFocus;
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
    // as opções acabaram de aparecer (ou mudaram): estão à vista?
    effect(() => {
      this.optionsReady();
      this.currentOptions();
      setTimeout(() => this.checkOptionsBelow());
    });
    this.feedback.start();
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.dice.cancel();
      this.feedback.stop();
      for (const t of [this.voidTimer, this.crossfadeTimer, this.cardTimer, this.silenceTimer]) if (t) clearTimeout(t);
    });

    // Guarda o andamento a cada mudança (com a mochila, um dado ou um mini game na tela, a escolha ainda não acabou)
    effect(onCleanup => {
      const state = this.game.getState();
      if (this.hasTaskOpen() || this.dice.current()) return;
      const timer = setTimeout(() => this.autosave.store(state), AUTOSAVE_DELAY_MS);
      onCleanup(() => clearTimeout(timer));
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
        // Andar de um cômodo para o outro e voltar não devolve as tentativas
        const resumed = this.describedNodeId === null;
        const cameBack = !resumed && !!node.explore && this.game.world().visited.filter(id => id === node.id).length > 1;
        this.describedNodeId = node.id;
        if (resumed) this.freeActionAttemptsRemaining.update(left => Math.min(left, this.maxFreeActions()));
        else if (!cameBack) this.freeActionAttemptsRemaining.set(this.maxFreeActions());
        const desc = resolveDescription(node, this.game.engineState());
        const recent = this.game.narrativeLog().slice(-RECENT_LOG_WINDOW);
        if (!recent.includes(desc)) this.game.narrate(desc);
        else this.game.recallNarration(this.narratedSince(desc));
      });
    });

    // Quem tem iniciativa puxa conversa quando a narração termina e o jogador não está em outra janela.
    afterNextRender(() => this.rendered.set(true));
    effect(onCleanup => {
      if (!this.rendered()) return;
      const node = this.currentNode();
      const opening = node && pendingOpening(node, this.game.engineState());
      if (!opening || !this.optionsReady() || this.isBusy()) return;
      const timer = setTimeout(() => this.openChatFrom(opening), OPENER_DELAY_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  handleKeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
    if (this.hasTaskOpen()) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (this.chatWith() || this.letter() || this.dice.current() || this.companionSheet() || this.isSettingsOpen()) return;
    if (event.key === 'c' || event.key === 'C') {
      if (this.isNotebookOpen()) { this.isNotebookOpen.set(false); this.isConcluding.set(false); }
      else this.openNotebook();
      return;
    }
    if (this.isNotebookOpen()) return;
    if (/^[1-9]$/.test(event.key)) {
      const option = this.currentOptions()[Number(event.key) - 1];
      if (option && !this.isInventoryOpen() && this.optionsReady()) this.handleOptionClick(option.id);
      return;
    }
    if (event.key === 'i' || event.key === 'I') {
      if (!this.isInventoryOpen()) this.sfx.play('ziper', 0.6);
      this.isInventoryOpen.update(v => !v);
    }
  }

  /** O que foi narrado nesta cena desde a última conversa. */
  private narratedSince(description: string): string[] {
    const log = this.game.narrativeLog();
    const lastChat = log.map(l => l.startsWith('[ Você conversou com')).lastIndexOf(true);
    return log.slice(Math.max(log.lastIndexOf(description), lastChat + 1));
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

  openNotebook() {
    if (this.isBusy() || this.hasTaskOpen()) return;
    this.sfx.play('papel', 0.5);
    this.isNotebookOpen.set(true);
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
      this.autosave.markOtherGame(false);
      this.game.appendLog('[+ Progresso salvo com sucesso no servidor.]');
    } else {
      this.game.appendLog('[- Falha na conexão do orelhão (Erro ao salvar).]');
      this.game.payphoneTokens.update(t => t + 1);
    }
  }

  private isBusy(): boolean {
    return !!this.chatWith() || !!this.letter() || !!this.dice.current() || this.isProcessingFreeAction()
      || this.isInventoryOpen() || this.isSettingsOpen() || this.isNotebookOpen() || !!this.companionSheet();
  }

  /** Um personagem puxa conversa com o jogador e com quem viaja com ele. */
  private openChatFrom(opening: OpeningLine) {
    this.chatOpening.set(opening);
    this.chatWith.set([opening.npcId, ...this.game.party()]);
  }

  /** O assunto proibido apareceu numa conversa: aplica a opção da cena que quebra o personagem. */
  readonly breakNpc = (npcId: string): string[] => {
    const node = this.currentNode();
    const broken = node && pendingBreak(node, this.game.world(), npcId);
    const option = broken && node.options.find(o => o.id === broken.optionId);
    if (!node || !option) return [];
    const before = this.game.engineState();
    const choice = this.game.choose(node, option);
    this.game.appendLog(...choice.log, ...this.describeChanges(before, choice.state));
    this.triggerVoidDisturbance();
    return choice.log;
  };

  /** Fecha a conversa; se o jogador falou, a cena se adapta ao que foi dito. */
  closeChat(npcIds: string[]) {
    this.chatWith.set(null);
    const node = this.currentNode();
    const talked = this.game.narrativeLog().slice(-CHAT_LOG_TAIL).some(l => l.startsWith('[ Você conversou com'));
    if (!node || !talked) return;
    const heard = this.game.npcMemories()[npcIds[0]]?.recentMessages.slice(-REVIEW_CHAT_LINES) ?? [];
    const conversation = heard.map(m => (m.role === 'user' ? 'Jogador' : npcName(m.speaker ?? npcIds[0])) + ': ' + m.content);
    void this.reviewScene(node, { conversation });
  }

  /**
   * Depois de uma ação livre ou conversa, o Mestre confere se o texto e as opções da cena ainda fazem sentido.
   * Depois de um botão, não: a cena já traz escrito o que ele muda, e a IA só teria o que inventar.
   */
  private async reviewScene(node: StoryNode, { failed = false, conversation = [] }: { failed?: boolean; conversation?: string[] } = {}) {
    const stillHere = () => !this.destroyed && this.game.currentNodeId() === node.id && !this.packingFor() && this.game.stats().hp > 0;
    const state = this.game.engineState();
    if (!stillHere() || !needsReview(node, state)) return;
    const ticket = ++this.lastReview;
    this.reviewing.set(true);
    try {
      const apiKey = this.auth.customGeminiKey();
      const review = await Promise.race([
        this.auth.postApi<SceneReview>('/scene-review', {
          description: resolveDescription(node, state),
          recentLog: this.game.narrativeLog().slice(-REVIEW_LOG_LINES),
          conversation,
          failed,
          worldSummary: this.worldSummary(),
          constraints: node.fourthOptionConstraints,
          goals: openGoals(node, state).map(g => ({ id: g.id, text: g.text })),
          options: buttonOptions(node, state).filter(v => !v.locked).map(v => ({ id: v.option.id, text: v.option.text, leaves: !v.option.stay })),
          ...(apiKey ? { customKey: apiKey } : {}),
        }),
        new Promise<null>(resolve => setTimeout(() => resolve(null), REVIEW_TIMEOUT_MS)),
      ]);
      if (!review || ticket !== this.lastReview || !stillHere()) return;
      const before = this.game.engineState();
      const { state: after, log, nextId } = this.game.applyReview(node, review);
      this.game.narrate(...log, ...this.describeChanges(before, after));
      if (nextId) this.travelTo(nextId);
    } catch (e) {
      // Sem o Mestre, a cena fica com as condições escritas nela
      console.warn('Revisão da cena falhou:', e);
    } finally {
      if (ticket === this.lastReview) this.reviewing.set(false);
    }
  }

  checkOptionsBelow(): void {
    const panel = this.panel()?.nativeElement;
    const actions = this.actions()?.nativeElement.getBoundingClientRect();
    if (!panel || !actions?.height) return this.optionsBelow.set(false);
    // no fim da rolagem as opções já estão inteiras na tela, mesmo quando são poucas
    const left = panel.scrollHeight - panel.clientHeight - panel.scrollTop;
    this.optionsBelow.set(left > SCROLL_END_PX && actions.top > panel.getBoundingClientRect().bottom - OPTIONS_PEEK_PX);
  }

  /** Rola o painel até as opções. */
  showOptions(): void {
    this.actions()?.nativeElement.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  /** Clique no rosto de um companheiro: mostra o que ele leva, a ficha e o passado. */
  openCompanion(id: string) {
    if (!COMPANIONS[id] || this.isBusy() || this.hasTaskOpen()) return;
    this.sfx.play('ziper', 0.6);
    this.companionSheet.set(id);
  }

  /** Abre a conversa com quem está na cena (sem ações: só diálogo). */
  openChat(npcIds: string[]) {
    if (this.hasTaskOpen()) return;
    if (this.dice.current() || this.isProcessingFreeAction()) return;
    if (this.chase()) return;
    const present = this.npcsInScene().map(canonicalNpcId);
    const ids = npcIds.map(canonicalNpcId).filter((id, i, all) => present.includes(id) && all.indexOf(id) === i);
    if (!ids.length) return;
    const node = this.currentNode();
    const greeting = node && greetingOf(node, this.game.engineState());
    this.chatOpening.set(greeting && ids.includes(greeting.npcId) ? greeting : null);
    this.chatWith.set(ids);
  }

  /** Mochila ou mini game na tela: a cena por trás espera. */
  private hasTaskOpen(): boolean {
    return !!this.packingFor() || !!this.minigameFor() || !!this.betaGate();
  }

  handleOptionClick(optionId: string) {
    if (this.hasTaskOpen()) return;
    const node = this.currentNode();
    const shown = node && buttonOptions(node, this.game.engineState()).find(v => v.option.id === optionId);
    if (!node || !shown || shown.locked || this.reviewing()) return;
    const { option } = shown;
    if (this.dice.current() || this.isProcessingFreeAction()) return;

    if (option.dialogueTarget) {
      this.openChat([option.dialogueTarget]);
      return;
    }

    if (option.nextId === SUMMARY_NODE_ID) {
      this.openNotebook();
      return;
    }

    if (option.nextId === CONCLUDE_NODE_ID) {
      this.isConcluding.set(true);
      this.openNotebook();
      return;
    }

    // O botão da próxima cena pode reaproveitar este: com o foco nele, o Espaço que pula o texto escolheria por engano
    (document.activeElement as HTMLElement | null)?.blur();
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
    if (option.minigame) {
      this.minigameFor.set(option);
      return;
    }
    const roll = option.check
      ? await this.dice.roll(option.text, rollForOption(option.check, this.game.engineState()))
      : null;
    if (roll) this.game.appendLog(logLine(roll));
    if (roll?.tier === 'apagado') this.triggerVoidDisturbance();

    if (node.breaks?.some(b => b.optionId === option.id)) this.triggerVoidDisturbance();
    this.applyChoice(node, option, roll?.tier);
  }

  unlockBeta({ node, option }: { node: OptionSource; option: StoryOption }) {
    this.betaUnlocked = true;
    this.betaGate.set(null);
    this.applyChoice(node, option);
  }

  /** Aplica o resultado de uma opção (de cena ou de um ponto examinado), narra e segue para onde ela leva. */
  private applyChoice(node: OptionSource, option: StoryOption, verdict?: Verdict) {
    if (!this.betaUnlocked && needsBetaPassword(this.game.currentNodeId(), option.nextId)) {
      this.betaGate.set({ node, option });
      return;
    }
    const before = this.game.engineState();
    const choice = this.game.choose(node, option, verdict);
    if (option.sfx) this.sfx.play(option.sfx as SfxName);
    this.game.narrate(...choice.log, ...this.describeChanges(before, choice.state));

    if (choice.nextId === MENU_NODE_ID) {
      this.returnToMenu.emit();
    } else if (choice.nextId === 'death') {
      this.game.updateStats({ hp: 0 });
    } else if (choice.nextId) {
      this.travelTo(choice.nextId);
    }
  }

  /** Vai para a cena; se for sair de casa com coisas separadas, primeiro arruma a mochila. */
  private travelTo(nodeId: string) {
    if (needsPacking(this.game.engineState(), getNode(nodeId))) {
      this.sfx.play('ziper', 0.6);
      this.packingFor.set(nodeId);
      return;
    }
    this.game.goToNode(nodeId);
  }

  finishPacking(chosen: string[]) {
    const next = this.packingFor();
    if (!next) return;
    this.sfx.play('ziper', 0.6);
    this.game.pack(chosen);
    this.game.appendLog(chosen.length ? '[ Na mochila: ' + chosen.join(', ') + '. ]' : '[ A mochila vai vazia. ]');
    this.packingFor.set(null);
    this.game.goToNode(next);
  }

  /** Examina um ponto do lugar. Não gasta tentativa de ação livre. */
  examine(pointId: string) {
    if (this.hasTaskOpen()) return;
    const place = this.place();
    const point = this.allPoints().find(p => p.id === pointId);
    if (!place || !point || this.dice.current() || this.isProcessingFreeAction()) return;
    if (point.minigame) {
      this.minigameFor.set(point);
      return;
    }
    this.game.appendLog('> ' + point.text);
    this.sfx.play(point.effects?.stash || point.effects?.addItem || point.outcomes ? 'item' : 'papel', 0.5);
    this.applyChoice(place, point);
  }

  finishMinigame(option: StoryOption, result: MinigameResult) {
    this.minigameFor.set(null);
    // Opção da própria cena (o bafo): a escolha já foi narrada ao clicar
    const node = this.currentNode();
    if (node?.options.includes(option)) {
      if (result === 'apagado') this.triggerVoidDisturbance();
      this.applyChoice(node, option, result);
      return;
    }
    const place = this.place();
    if (!place) return;
    this.game.appendLog('> ' + option.text);
    this.applyChoice(place, option, result);
  }

  /** Usa um item pela mochila, em si (null) ou num companheiro. */
  useItem(name: string, who: string | null) {
    if (this.dice.current() || this.isProcessingFreeAction()) return;
    this.isInventoryOpen.set(false);
    // Se dá para dividir com quem está aqui, usar pela mochila é o mesmo que escolher isso na cena
    const shared = !who && this.explorePoints().find(p => p.minigame && p.requires?.hasItem === name);
    if (shared) {
      this.examine(shared.id);
      return;
    }
    const before = this.game.engineState();
    const text = this.game.useItem(name, who);
    if (text) this.game.narrate(text, ...this.describeChanges(before, this.game.engineState()));
  }

  /** Linhas curtas mostrando o que mudou de concreto: grupo, itens, sanidade, fichas. */
  private describeChanges(before: EngineState, after: EngineState): string[] {
    const name = (id: string) => NPC_NAMES[id] ?? id;
    const lines: string[] = [];
    for (const id of after.world.party) if (!before.world.party.includes(id)) lines.push('[+ ' + name(id) + ' está com você.]');
    for (const id of before.world.party) if (!after.world.party.includes(id)) lines.push('[- ' + name(id) + ' não está mais com você.]');
    for (const item of after.inventory) if (!before.inventory.includes(item)) lines.push('[+ Item obtido: ' + item + ']');
    for (const item of before.inventory) if (!after.inventory.includes(item)) lines.push('[- Item perdido: ' + item + ']');
    for (const item of after.world.stash) if (!before.world.stash.includes(item)) lines.push('[+ Separado para a mochila: ' + item + ']');
    const sanity = after.stats.sanity - before.stats.sanity;
    if (sanity > 0) lines.push('[+ ' + sanity + ' de Sanidade]');
    if (sanity < 0) lines.push('[- ' + -sanity + ' de Sanidade]');
    const stamina = after.stats.stamina - before.stats.stamina;
    if (stamina > 0) lines.push('[+ ' + stamina + ' de Fôlego]');
    if (before.world.chase && stamina < 0) lines.push('[- ' + -stamina + ' de Fôlego]');
    for (const id of after.world.party) {
      const spent = staminaOf(before, id) - staminaOf(after, id);
      if (spent < 0) lines.push('[+ ' + -spent + ' de Fôlego: ' + name(id) + ']');
      if (before.world.chase && spent > 0) lines.push('[- ' + spent + ' de Fôlego: ' + name(id) + ']');
    }
    for (const id of after.world.party) {
      const now = vitalsOf(after, id).hp;
      const gained = now - vitalsOf(before, id).hp;
      if (isDying(after.world, id) && !isDying(before.world, id)) lines.push('[- ' + name(id) + ' está morrendo: 0 de Vida.]');
      else if (gained > 0) lines.push('[+ ' + gained + ' de Vida: ' + name(id) + ']');
      const calmer = vitalsOf(after, id).sanity - vitalsOf(before, id).sanity;
      if (calmer > 0) lines.push('[+ ' + calmer + ' de Sanidade: ' + name(id) + ']');
    }
    const hp = after.stats.hp - before.stats.hp;
    if (hp < 0) lines.push('[- ' + -hp + ' de Vida]');
    if (hp > 0) lines.push('[+ ' + hp + ' de Vida]');
    const tokens = after.tokens - before.tokens;
    if (tokens < 0) lines.push('[- ' + -tokens + ' ficha de orelhão]');
    return lines;
  }

  /** Cena como o Mestre (IA) precisa ver: texto atual e só os itens escondidos que ainda não foram achados. */
  private nodeContextForAI(node: StoryNode) {
    const inventory = [...this.game.inventory(), ...this.game.world().stash];
    const ctx = node.freeActionContext;
    return {
      ...node,
      location: this.setting()?.location ?? node.location,
      baseDescription: resolveDescription(node, this.game.engineState()),
      npcsPresentes: this.npcsInScene(),
      npcsPorPerto: callableNpcs(node, this.game.world()).map(id => this.nearbyForAI(node, id)),
      npcsDeVisita: this.game.world().guests,
      emFuga: this.game.world().chase !== null,
      achadosAqui: foundHere(this.game.engineState(), node.id),
      podeImprovisar: canImprovise(this.game.engineState(), node.id),
      freeActionContext: ctx && {
        ...ctx,
        hiddenItems: [
          ...ctx.hiddenItems.filter(h => !inventory.includes(canonicalItemName(h))),
          ...this.explorePoints().flatMap(p => [...(p.effects?.stash ?? []), ...(p.effects?.addItem ?? [])].filter(i => !inventory.includes(i)).map(i => `${i} (${p.label})`)),
        ],
      },
    };
  }

  private nearbyForAI(node: StoryNode, id: string) {
    const { where, resists } = node.callable![id];
    const refuses = resistsCall(node, this.game.world(), id);
    return { id, name: npcName(id), where, refuses, how: refuses ? undefined : resists?.insisted };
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
    if (this.hasTaskOpen()) return;
    const node = this.currentNode();
    if (!node || this.freeActionAttemptsRemaining() <= 0 || this.dice.current()) return;
    const witnesses = this.witnesses();
    this.freeActionAttemptsRemaining.update(v => v - 1);
    this.game.appendLog('> ' + action);
    this.isProcessingFreeAction.set(true);
    let answered = false;

    try {
      const apiKey = this.auth.customGeminiKey();
      const reqBody: Record<string, unknown> = {
        action,
        nodeContext: this.nodeContextForAI(node),
        playerStats: this.game.stats(),
        inventory: this.game.inventory(),
        companion: this.game.party().map(id => NPC_NAMES[id] ?? id).join(' e ') || null,
        worldSummary: this.worldSummary(),
        sceneActions: this.actionsForAI(node),
        playerProfile: this.game.playerProfile(),
        npcMemories: this.witnessMemories(witnesses),
        npcNames: NPC_NAMES,
        fromChatWith,
      };
      if (apiKey) reqBody['customKey'] = apiKey;

      const proposal = await this.auth.postApi('/free-action', reqBody);
      answered = true;
      // A tela fechou ou a cena mudou enquanto o Mestre respondia: a resposta não vale mais
      if (this.destroyed || this.game.currentNodeId() !== node.id) return;
      this.isProcessingFreeAction.set(false); // o Mestre já respondeu; agora é com o dado
      const data = await this.rollFreeAction(action, proposal);
      const { arrived, refused, left } = this.moveGuests(node, data);
      this.rememberFreeAction([...witnesses, ...arrived, ...refused], action, data);
      this.applyFreeActionResult(node, data, arrived.length + refused.length + left.length > 0);
      this.game.narrate(...refused.flatMap(id => node.callable?.[id]?.resists?.reply ?? []));
      // Chamar alguém é como puxar conversa: não gasta tentativa
      if (arrived.length + refused.length > 0) this.freeActionAttemptsRemaining.update(v => Math.min(this.maxFreeActions(), v + 1));
      this.game.appendLog(...arrived.map(id => '[ ' + npcName(id) + ' está aqui. ]'), ...left.map(id => '[ ' + npcName(id) + ' saiu. ]'));
    } catch (e) {
      // Sem resposta do Mestre, a tentativa não foi usada
      if (!answered) this.freeActionAttemptsRemaining.update(v => Math.min(this.maxFreeActions(), v + 1));
      this.game.appendLog(answered
        ? '[- O universo não respondeu à sua ação. (Erro de API)]'
        : '[ O Mestre não respondeu. Sua tentativa não foi gasta: tente de novo. ]');
    } finally {
      this.isProcessingFreeAction.set(false);
    }
  }

  /** Se a ação pede um teste, rola o d20 e fica só com o desfecho que ele deu. */
  private async rollFreeAction(action: string, proposal: any): Promise<any> {
    const { test, outcomes } = proposal ?? {};
    if (!test || !outcomes || proposal.sceneActionId || proposal.talkTo?.length) return proposal;
    if (typeof proposal.narrative === 'string') this.game.narrate(proposal.narrative);
    const roll = await this.dice.roll(action, buildRoll(this.game.engineState(), test.stat, test.dc, test.who && canonicalNpcId(test.who)));
    this.game.appendLog(logLine(roll));
    return { ...outcomes[roll.tier], doer: roll.who, tier: roll.tier, approved: roll.tier === 'sucesso' || roll.tier === 'preco' };
  }

  /** Quem a narração trouxe entra de verdade na cena; quem ela mandou embora sai. */
  private moveGuests(node: StoryNode, data: any): { arrived: string[]; refused: string[]; left: string[] } {
    const before = this.game.world().guests;
    // Uma ação da cena já diz quem vem ou não
    if (this.matchedSceneOption(node, data?.sceneActionId)) return { arrived: [], refused: [], left: [] };
    const refused: string[] = data?.refused ?? [];
    this.game.moveGuests(node, { arrived: data?.arrived ?? [], refused, left: data?.left ?? [] });
    const after = this.game.world().guests;
    return { arrived: after.filter(id => !before.includes(id)), refused, left: before.filter(id => !after.includes(id)) };
  }

  /** Quem estava na cena lembra do que o jogador fez (e das partes marcantes para sempre). */
  private rememberFreeAction(witnesses: string[], action: string, data: any) {
    this.game.recordEvent(witnesses, action, typeof data?.narrative === 'string' ? data.narrative : '');
    const facts = data?.npcFacts;
    if (facts && typeof facts === 'object') {
      this.game.addNpcFacts(Object.fromEntries(Object.entries(facts).filter(([id]) => witnesses.includes(id))) as Record<string, string[]>);
    }
  }

  /** `moved`: alguém chegou ou saiu, e a cena já tem texto e opções escritos para isso. */
  private applyFreeActionResult(node: StoryNode, data: any, moved = false) {
    const point = this.allPoints().find(p => EXAMINE_PREFIX + p.id === data.sceneActionId);
    if (point) {
      this.freeActionAttemptsRemaining.update(v => Math.min(this.maxFreeActions(), v + 1));
      this.examine(point.id);
      return;
    }

    const sceneOption = this.matchedSceneOption(node, data.sceneActionId);
    if (sceneOption) {
      // A ação livre era uma das ações da cena: aplica as consequências escritas e não gasta tentativa.
      this.freeActionAttemptsRemaining.update(v => Math.min(this.maxFreeActions(), v + 1));
      if (data.narrative) this.game.narrate(data.narrative);
      // Quem foi chamado só chega; a conversa o jogador abre quando quiser.
      void this.runOption(node, sceneOption);
      return;
    }

    // O jogador só quis puxar conversa: não gasta tentativa nem abre o chat sozinho.
    // (Quem ele mandou embora já não está aqui para conversar.)
    const talkTo = (!moved && Array.isArray(data.talkTo) ? data.talkTo : []).map(canonicalNpcId).filter((id: string) => this.witnesses().includes(id));
    if (!node.chase && talkTo.length) {
      this.freeActionAttemptsRemaining.update(v => Math.min(this.maxFreeActions(), v + 1));
      if (data.narrative) this.game.narrate(data.narrative);
      this.game.appendLog('[ Use "Conversar" para falar com ' + talkTo.map(npcName).join(' e ') + '. ]');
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
      this.game.drainStamina(data.staminaCost, data.doer ?? null);
      logs.push('[- ' + data.staminaCost + ' de Fôlego' + (data.doer ? ': ' + npcName(data.doer) : '') + ']');
    }
    if (data.hpDamage > 0) {
      this.game.updateStats({ hp: Math.max(0, this.game.stats().hp - data.hpDamage) });
      logs.push('[- ' + data.hpDamage + ' de Vida]');
    }
    if (data.itemFound) {
      logs.push(...this.takeFoundItem(node, data.itemFound, data.itemInfo ?? null));
    }
    if (data.itemUsed) {
      const beforeUse = this.game.engineState();
      if (this.game.spendInStory(data.itemUsed)) {
        logs.push(...this.describeChanges(beforeUse, this.game.engineState()).map(l => l.replace('Item perdido', 'Item usado')));
      }
    }
    if (data.itemLost) {
      // Só perde o que realmente estava com o jogador; a perda fica registrada como fato do mundo.
      const name = this.game.removeFromInventory(data.itemLost);
      if (name) {
        this.game.setFlags(['perdeu_' + name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '_')]);
        logs.push('[- Item perdido: ' + name + ']');
      }
    }
    this.game.narrate(...logs);

    // Correndo, tentar e falhar custa tempo
    const before = this.game.engineState();
    const caught = this.game.spendChaseTime(data.approved === true, data.tier);
    if (caught.length) this.game.narrate(...caught, ...this.describeChanges(before, this.game.engineState()));
    if (this.game.stats().hp <= 0) return;

    const allowedPaths = (node.freeActionContext?.hiddenPaths ?? []).map(p => p.nodeId);
    if (data.hiddenPathFound && data.approved && allowedPaths.includes(data.hiddenPathFound)) {
      this.game.appendLog('[+ Você encontrou um novo caminho.]');
      this.game.goToNode(data.hiddenPathFound);
    }
    if (!moved) void this.reviewScene(node, { failed: data.approved !== true });
  }

  /** Achado numa ação livre: o que é de um ponto de "Examinar" conta como examinado; o resto vai para a mochila. */
  private takeFoundItem(node: StoryNode, item: string, info: FoundItem | null): string[] {
    const place = this.place();
    const hidden = (node.freeActionContext?.hiddenItems ?? []).some(h => canonicalItemName(h) === item);
    const point = hidden ? undefined : this.allPoints().find(p => p.effects?.stash?.includes(item) || p.effects?.addItem?.includes(item));
    if (!place || !point) {
      this.game.addFoundItem(item, info);
      return ['[+ Item obtido: ' + item + ']'];
    }
    const before = this.game.engineState();
    return this.describeChanges(before, this.game.choose(place, point).state);
  }

  /** O que o jogador pode escrever para valer como escolha: as opções da cena e o que dá para examinar. */
  private actionsForAI(node: StoryNode): SceneAction[] {
    const points = this.allPoints().map(p => ({ id: EXAMINE_PREFIX + p.id, text: p.text, available: true, leaves: false, secret: p.secret }));
    return [...sceneActions(node, this.game.engineState()), ...points];
  }

  private matchedSceneOption(node: StoryNode, id: unknown): StoryOption | null {
    if (typeof id !== 'string') return null;
    const action = sceneActions(node, this.game.engineState()).find(a => a.id === id && a.available);
    return action ? node.options.find(o => o.id === action.id) ?? null : null;
  }
}
