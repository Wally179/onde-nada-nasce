import { DestroyRef, Component, ElementRef, afterNextRender, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { NgClass } from '@angular/common';
import { GameService } from '../../services/game.service';
import { AuthService } from '../../services/auth.service';
import { HudMoodService } from '../../services/hud-mood.service';
import { DiceService, describeSum } from '../../services/dice.service';
import { RollTier, TIER_LABELS } from '../../engine/dice';
import { buildRoll } from '../../engine/option-check';
import { profileForMaster } from '../../engine/companion';
import { NPC_NAMES, npcName } from '../../data/npcs';
import { getNode } from '../../data/story';
import { describeWorldForAI, presentNpcs, relationOf, resolveDescription } from '../../engine/story-engine';
import { OpeningLine, npcSceneStates, pendingBreak } from '../../engine/npc-initiative';
import { splitJustSaid } from '../../engine/narrated-speech';
import { DialogueMessage, RelAxis } from '../../types/game';

/** Quantas falas antigas aparecem ao abrir a conversa (o NPC lembra de mais via resumo). */
const HISTORY_ON_OPEN = 8;
const MAX_MESSAGE_CHARS = 600;
/** Tempo para ler alguém quebrando antes de os outros reagirem. */
const BREAK_PAUSE_MS = 4500;

const AXES: { key: RelAxis; label: string }[] = [
  { key: 'confianca', label: 'Confiança' },
  { key: 'afeto', label: 'Afeto' },
  { key: 'tensao', label: 'Tensão' },
];

type RelDeltas = Partial<Record<RelAxis, number>>;

type ChatLine =
  | { kind: 'player'; text: string }
  | { kind: 'npc'; speaker: string; text: string }
  | { kind: 'scene'; text: string }
  | { kind: 'rel'; text: string; positive: boolean }
  | { kind: 'divider'; text: string };

type TalkKind = 'mentir' | 'convencer' | 'intimidar';

const TALK_TITLES: Record<TalkKind, string> = {
  mentir: 'Mentir para', convencer: 'Convencer', intimidar: 'Intimidar',
};
/** Quando o número se apaga no meio de uma conversa, a palavra que faltou custa sanidade. */
const ERASED_TALK_SANITY = 5;

type DialogueResponse = {
  /** A fala é uma tentativa que o dado decide; ninguém respondeu ainda. */
  test?: { kind: TalkKind; dc: number } | null;
  replies?: { npcId: string; reply: string }[];
  relChanges?: Record<string, RelDeltas>;
  summaries?: Record<string, string>;
  newFacts?: Record<string, string[]>;
  actionIntent?: string | null;
  /** Personagens em que o jogador tocou no assunto que os quebra. */
  broke?: string[];
};

function signed(n: number): string {
  return (n > 0 ? '+' : '−') + Math.abs(n);
}

/** "+2 confiança · −1 afeto". Para tensão, subir é ruim. */
function describeDeltas(deltas: RelDeltas): { text: string; positive: boolean } {
  const parts = AXES.filter(a => deltas[a.key]).map(a => signed(deltas[a.key]!) + ' ' + a.label.toLowerCase());
  const score = (deltas.confianca ?? 0) + (deltas.afeto ?? 0) - (deltas.tensao ?? 0);
  return { text: parts.join(' · '), positive: score >= 0 };
}

/**
 * Conversa livre com um ou mais NPCs presentes: só diálogo, sem ações.
 * Cada NPC lembra do que ouviu e a conversa mexe na relação com ele.
 */
@Component({
  selector: 'app-npc-chat-dialog',
  standalone: true,
  imports: [NgClass],
  host: { '(document:keydown.escape)': 'close()' },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm" (click)="close()">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-title"
        class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[92%] max-w-2xl h-[78vh] max-lg:h-[98dvh] font-mono text-gray-300 flex flex-col"
        (click)="$event.stopPropagation()"
      >
        <!-- Quem está na conversa e como está a relação com cada um -->
        <div class="flex items-start justify-between gap-2 lg:gap-4 px-3 lg:px-5 pt-3 lg:pt-4 pb-3 border-b-2 max-lg:max-h-[45%] max-lg:overflow-y-auto border-[#2b3028]">
          <div class="min-w-0 flex flex-wrap gap-x-5 gap-y-2 lg:gap-5 deitado:flex-nowrap">
            @for (p of participants(); track p.id) {
              <div class="flex items-center gap-3">
                @if (p.face) {
                  <img [src]="p.face" alt="" class="w-12 h-12 shrink-0 rounded-full object-cover object-top bg-[#4E4A4E] border-2 border-[#2b3028]" style="image-rendering: pixelated" />
                }
                <div>
                  <p class="text-sm text-white font-bold">{{ p.name }}</p>
                  @if (p.rel; as rel) {
                    <div class="mt-1 space-y-0.5">
                      @for (axis of axes; track axis.key) {
                        <div class="flex items-center gap-2 text-[10px] uppercase tracking-widest max-lg:tracking-normal text-gray-500">
                          <span class="w-16 max-lg:w-[5rem]">{{ axis.label }}</span>
                          <span class="w-20 max-lg:w-8 sm:max-lg:w-12 h-1.5 bg-[#2b3028] overflow-hidden">
                            <span class="block h-full transition-all duration-700"
                              [ngClass]="axis.key === 'tensao' ? 'bg-[#a0524a]' : 'bg-[#6f8f62]'"
                              [style.width.%]="rel[axis.key]"></span>
                          </span>
                          <span class="w-6 text-right">{{ rel[axis.key] }}</span>
                        </div>
                      }
                    </div>
                  }
                </div>
              </div>
            }
          </div>
          <button type="button" (click)="close()" class="shrink-0 whitespace-nowrap text-xs uppercase tracking-widest text-gray-500 hover:text-white border border-[#2b3028] px-2 py-1">
            [ Sair ]
          </button>
        </div>
        <h2 id="chat-title" class="sr-only">Conversa com {{ title() }}</h2>

        <!-- Falas -->
        <div #scroller class="flex-1 overflow-y-auto px-3 lg:px-5 py-4 space-y-3 text-sm leading-relaxed">
          @for (line of lines(); track $index) {
            @switch (line.kind) {
              @case ('player') {
                <p class="text-gray-400"><span class="text-[#495845]">Você:</span> {{ line.text }}</p>
              }
              @case ('npc') {
                <p><span class="text-terminal-green font-bold">{{ line.speaker }}:</span> {{ line.text }}</p>
              }
              @case ('scene') {
                <p class="whitespace-pre-line text-gray-200 border-l-2 border-[#495845] pl-3 my-4">{{ line.text }}</p>
              }
              @case ('rel') {
                <p class="text-[11px] italic" [ngClass]="line.positive ? 'text-[#6f8f62]' : 'text-[#a0524a]'">{{ line.text }}</p>
              }
              @case ('divider') {
                <p class="text-[10px] uppercase tracking-widest text-gray-600 text-center">— {{ line.text }} —</p>
              }
            }
          } @empty {
            <p class="text-gray-600 text-xs">Diga alguma coisa. {{ title() }} vai lembrar do que você falar.</p>
          }
          @if (sending()) {
            <p class="text-gray-600 text-xs animate-pulse">{{ title() }} {{ participants().length > 1 ? 'pensam' : 'pensa' }} no que dizer...</p>
          }
        </div>

        <!-- O jogador tentou agir: conversa é só conversa; a ação vira ação livre -->
        @if (pendingAction(); as action) {
          <div class="px-5 py-3 border-t-2 border-[#2b3028] bg-[#0d0f0c] text-sm" role="alert">
            <p class="text-gray-300">Isso é uma ação. <span class="text-white">Deseja usar uma ação livre?</span></p>
            <p class="text-gray-500 text-xs mt-1 italic">"{{ action }}"</p>
            @if (freeActionsLeft() > 0) {
              <div class="flex flex-wrap gap-2 mt-2">
                <button type="button" (click)="confirmAction()" class="px-3 py-1 border-2 border-[#495845] bg-[#2d372b] text-xs uppercase tracking-widest hover:bg-[#495845] hover:text-white">
                  Sim, agir ({{ freeActionsLeft() }} {{ freeActionsLeft() === 1 ? 'restante' : 'restantes' }})
                </button>
                <button type="button" (click)="pendingAction.set(null)" class="px-3 py-1 border border-[#2b3028] text-xs uppercase tracking-widest text-gray-400 hover:text-white">
                  Não, só conversar
                </button>
              </div>
            } @else {
              <p class="text-[#a0524a] text-xs mt-2">Você não tem mais ações livres nesta cena.</p>
              <button type="button" (click)="pendingAction.set(null)" class="mt-2 px-3 py-1 border border-[#2b3028] text-xs uppercase tracking-widest text-gray-400 hover:text-white">
                Continuar conversando
              </button>
            }
          </div>
        }

        <!-- Entrada -->
        <form class="flex gap-2 px-3 lg:px-5 py-3 border-t-2 border-[#2b3028]" (submit)="$event.preventDefault(); send()">
          <input
            #messageInput
            type="text"
            [value]="draft()"
            (input)="draft.set(messageInput.value)"
            [maxLength]="maxChars"
            [disabled]="sending()"
            placeholder="Fale com {{ title() }}..."
            aria-label="Sua fala"
            class="flex-1 min-w-0 bg-[#0d0f0c] border-2 border-[#2b3028] px-3 py-2 text-sm text-gray-200 outline-none focus:border-[#495845] disabled:opacity-50"
          />
          <button
            type="submit"
            [disabled]="sending() || !draft().trim()"
            class="px-4 py-2 border-2 border-[#495845] bg-[#2d372b] text-xs uppercase tracking-widest hover:bg-[#495845] hover:text-white disabled:opacity-40 disabled:pointer-events-none"
          >
            Falar
          </button>
        </form>
      </div>
    </div>
  `,
})
export class NpcChatDialogComponent {
  readonly game = inject(GameService);
  private readonly auth = inject(AuthService);
  private readonly mood = inject(HudMoodService);
  private readonly dice = inject(DiceService);

  readonly npcIds = input.required<string[]>();
  /** Ações livres que ainda restam na cena (para oferecer agir a partir da conversa). */
  readonly freeActionsLeft = input<number>(0);
  /** Fala de quem puxou a conversa (null = foi o jogador que chamou). */
  readonly opening = input<OpeningLine | null>(null);
  /** Aplica na história o momento em que o personagem quebra e devolve o que mostrar. */
  readonly breakNpc = input.required<(npcId: string) => string[]>();
  readonly closed = output<void>();
  /** O jogador decidiu agir: a conversa fecha e a ação segue com o contexto dela. */
  readonly freeAction = output<{ action: string; npcIds: string[] }>();
  /** Ação que o jogador tentou fazer no meio da conversa, aguardando confirmação. */
  readonly pendingAction = signal<string | null>(null);

  readonly axes = AXES;
  readonly maxChars = MAX_MESSAGE_CHARS;
  readonly draft = signal('');
  readonly sending = signal(false);
  private readonly session = signal<ChatLine[]>([]);
  /** Soma do que mudou nesta conversa, para registrar na narrativa ao sair. */
  private readonly totals = signal<Record<string, RelDeltas>>({});
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly messageInput = viewChild<ElementRef<HTMLInputElement>>('messageInput');

  readonly title = computed(() => {
    const names = this.npcIds().map(npcName);
    return names.length > 1 ? names.slice(0, -1).join(', ') + ' e ' + names[names.length - 1] : names[0] ?? '';
  });

  readonly participants = computed(() => {
    const world = this.game.world();
    return this.npcIds().map(id => ({
      id,
      name: npcName(id),
      face: this.mood.hasHud(id) ? this.mood.faceSrc(id, this.smiling(id) ? 'feliz' : undefined) : '',
      rel: id in world.relations ? relationOf(world, id) : null,
    }));
  });

  /** Falas anteriores (memória do primeiro participante) seguidas das desta conversa. */
  private readonly history = computed<ChatLine[]>(() => {
    const memory = this.game.npcMemories()[this.npcIds()[0]];
    const previous = (memory?.recentMessages ?? []).filter(m => m.role !== 'event').slice(-HISTORY_ON_OPEN);
    // O que acabou de ser dito na narração já faz parte do "agora"
    const { before, justSaid } = splitJustSaid(previous);
    if (!before.length) return justSaid.map(m => this.toLine(m));
    return [
      { kind: 'divider', text: 'da última vez' },
      ...before.map(m => this.toLine(m)),
      { kind: 'divider', text: 'agora' },
      ...justSaid.map(m => this.toLine(m)),
    ];
  });

  private toLine(m: DialogueMessage): ChatLine {
    return m.role === 'user'
      ? { kind: 'player', text: m.content }
      : { kind: 'npc', speaker: npcName(m.speaker ?? this.npcIds()[0]), text: m.content };
  }

  private readonly openingHistory = signal<ChatLine[] | null>(null);

  readonly lines = computed(() => [...(this.openingHistory() ?? []), ...this.session()]);

  /** A janela fechou enquanto o Mestre respondia: a resposta não vale mais. */
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
    // Congela o histórico de quando a janela abriu (o que for dito agora entra em "session").
    effect(() => {
      if (this.openingHistory() !== null) return;
      this.openingHistory.set(this.history());
      const opening = this.opening();
      if (opening) untracked(() => this.showOpening(opening));
    });
    // Sempre mostra a última fala.
    effect(() => {
      this.lines();
      this.sending();
      queueMicrotask(() => {
        const el = this.scroller()?.nativeElement;
        if (el) el.scrollTop = el.scrollHeight;
      });
    });
    afterNextRender(() => this.messageInput()?.nativeElement.focus());
  }

  /** Quem ainda não quebrou sorri, aconteça o que acontecer. */
  private smiling(id: string): boolean {
    const node = getNode(this.game.currentNodeId());
    return !!node && !!pendingBreak(node, this.game.world(), id);
  }

  private showOpening({ npcId, text }: OpeningLine) {
    this.session.set([{ kind: 'npc', speaker: npcName(npcId), text }]);
    this.game.recordOpening(this.npcIds(), npcId, text);
  }

  /** O assunto proibido apareceu: a cena escrita entra no lugar da fala de quem quebrou. */
  private playBreaks(ids: string[]): { npcId: string; reply: string }[] {
    const node = getNode(this.game.currentNodeId());
    const breaking = ids.filter(id => this.npcIds().includes(id) && node && pendingBreak(node, this.game.world(), id));
    return breaking.map(npcId => {
      const text = this.breakNpc()(npcId).join('\n\n');
      this.session.update(l => [...l, { kind: 'scene', text }]);
      return { npcId, reply: text };
    });
  }

  async send() {
    const message = this.draft().trim().slice(0, MAX_MESSAGE_CHARS);
    if (!message || this.sending()) return;
    const ids = this.npcIds();
    this.draft.set('');
    this.session.update(l => [...l, { kind: 'player', text: message }]);
    this.sending.set(true);

    try {
      const body = this.requestBody(ids, message);
      let data = await this.auth.postApi<DialogueResponse>('/dialogue', body);
      if (this.destroyed) return;
      if (data.test) {
        const tier = await this.rollTalk(data.test);
        data = await this.auth.postApi<DialogueResponse>('/dialogue', { ...body, diceResult: { kind: data.test.kind, tier } });
        if (this.destroyed) return;
      }
      const broken = this.playBreaks(data.broke ?? []);
      const replies = (data.replies ?? []).filter(r => ids.includes(r.npcId) && r.reply && !broken.some(b => b.npcId === r.npcId));
      this.game.recordChat(ids, message, [...broken, ...replies]);
      if (broken.length && replies.length) await new Promise(resolve => setTimeout(resolve, BREAK_PAUSE_MS));
      this.session.update(l => [...l, ...replies.map((r): ChatLine => ({ kind: 'npc', speaker: npcName(r.npcId), text: r.reply }))]);
      if (data.summaries) this.game.updateNpcSummaries(data.summaries);
      if (data.newFacts) this.game.addNpcFacts(data.newFacts);
      this.pendingAction.set(typeof data.actionIntent === 'string' && data.actionIntent.trim() ? data.actionIntent.trim() : null);
      this.applyRelations(data.relChanges ?? {});
    } catch (e) {
      this.session.update(l => [...l, { kind: 'divider', text: 'ninguém responde (sem conexão com o Mestre)' }]);
    } finally {
      this.sending.set(false);
      setTimeout(() => this.messageInput()?.nativeElement.focus());
    }
  }

  /** Mentir, convencer ou intimidar: o Carisma do jogador contra o risco que o Mestre deu. */
  private async rollTalk(test: { kind: TalkKind; dc: number }): Promise<RollTier> {
    const attempt = [this.game.currentNodeId(), ...[...this.npcIds()].sort(), test.kind].join('|');
    if (this.dice.hasFailedTalk(attempt)) {
      this.session.update(l => [...l, { kind: 'divider', text: `você já tentou ${test.kind} aqui; insistir não muda nada` }]);
      return 'falha';
    }
    const roll = await this.dice.roll(TALK_TITLES[test.kind] + ' ' + this.title(), buildRoll(this.game.engineState(), 'charisma', test.dc), this.npcIds());
    this.session.update(l => [...l, { kind: 'divider', text: `d20: ${describeSum(roll)} · ${TIER_LABELS[roll.tier]}` }]);
    if (roll.tier === 'falha' || roll.tier === 'apagado') this.dice.rememberFailedTalk(attempt);
    if (roll.tier === 'apagado') this.game.takeSanityDamage(ERASED_TALK_SANITY);
    return roll.tier;
  }

  private requestBody(ids: string[], message: string) {
    const node = getNode(this.game.currentNodeId());
    const state = this.game.engineState();
    const memories = this.game.npcMemories();
    const body: Record<string, unknown> = {
      npcIds: ids,
      npcNames: NPC_NAMES,
      npcProfiles: Object.fromEntries(ids.map(id => [id, profileForMaster(id)])),
      memoryContexts: Object.fromEntries(ids.map(id => [id, memories[id] ?? null])),
      npcStates: node ? npcSceneStates(node, state.world, ids) : {},
      message,
      gameContext: {
        currentNode: node?.location,
        sceneDescription: node ? resolveDescription(node, state) : '',
        othersPresent: (node ? presentNpcs(node, state.world) : []).filter(id => !ids.includes(id)).map(npcName),
        playerProfile: this.game.playerProfile(),
        worldSummary: describeWorldForAI(state, NPC_NAMES),
      },
    };
    const apiKey = this.auth.customGeminiKey();
    if (apiKey) body['customApiKey'] = apiKey;
    return body;
  }

  private applyRelations(changes: Record<string, RelDeltas>) {
    const known = this.game.world().relations;
    const relevant = Object.entries(changes).filter(([id, d]) => id in known && this.npcIds().includes(id) && Object.values(d).some(Boolean));
    if (!relevant.length) return;
    this.game.adjustRelations(Object.fromEntries(relevant));
    this.totals.update(t => {
      const next = { ...t };
      for (const [id, d] of relevant) {
        const sum = { ...(next[id] ?? {}) };
        for (const axis of AXES) sum[axis.key] = (sum[axis.key] ?? 0) + (d[axis.key] ?? 0);
        next[id] = sum;
      }
      return next;
    });
    this.session.update(l => [
      ...l,
      ...relevant.map(([id, d]): ChatLine => {
        const { text, positive } = describeDeltas(d);
        return { kind: 'rel', text: npcName(id) + ': ' + text, positive };
      }),
    ]);
  }

  close() {
    if (this.sending()) return;
    this.logConversation();
    this.closed.emit();
  }

  confirmAction() {
    const action = this.pendingAction();
    if (!action || this.sending() || this.freeActionsLeft() <= 0) return;
    this.logConversation();
    this.freeAction.emit({ action, npcIds: this.npcIds() });
  }

  /** Registra na narrativa que houve conversa e o que mudou nas relações. */
  private logConversation() {
    if (this.session().some(l => l.kind === 'player')) {
      const lines = ['[ Você conversou com ' + this.title() + '. ]'];
      for (const [id, d] of Object.entries(this.totals())) {
        const { text, positive } = describeDeltas(d);
        if (text) lines.push('[' + (positive ? '+' : '-') + ' ' + npcName(id) + ': ' + text + ']');
      }
      this.game.appendLog(...lines);
    } else if (this.opening()) {
      this.game.appendLog('[ ' + npcName(this.opening()!.npcId) + ' puxou conversa. Você não respondeu. ]');
    }
  }
}
