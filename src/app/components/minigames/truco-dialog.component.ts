import { Component, ElementRef, OnInit, afterNextRender, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import {
  Answer, Card, RANKS, TARGET_SCORE, TrucoState, YOU, actor, answer, canRaise, canReraise, endTrick, isManilha, isMarked, manilhaRank, newMatch, nextHand, playCard, raise,
} from '../../engine/truco';
import { decide, handComment, lineFor, tellOf } from '../../engine/truco-npc';
import { npcName } from '../../data/npcs';
import { SfxService } from '../../services/sfx.service';
import type { MinigameResult } from '../../types/world';
import { PlayingCardComponent } from './playing-card.component';

/** Tempo para o outro pensar e para dar para ver a vaza antes de recolher. */
const THINK_MS = 1100;
const TRICK_MS = 1700;
const TRICKS = [0, 1, 2];
const CALL_NAMES: Record<number, string> = { 3: 'Truco!', 6: 'Seis!' };
const ANSWER_MOMENTS = { corre: 'corre', aceita: 'aceita', aumenta: 'seis' } as const;

/** Mini game: truco com o Muro (e a Mecânica, se ela estiver ali). */
@Component({
  selector: 'app-truco-dialog',
  standalone: true,
  imports: [PlayingCardComponent],
  host: { '(document:keydown.escape)': 'leave()' },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      @if (state(); as s) {
      <div #dialog tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="truco-title"
           class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[94%] max-w-2xl max-h-[96dvh] overflow-y-auto font-mono text-gray-300 p-4 lg:p-5">
        <div class="flex items-baseline justify-between gap-3">
          <h2 id="truco-title" class="whitespace-nowrap text-xl text-[#8b9c85] font-bold uppercase tracking-widest">[ Truco ]</h2>
          <span class="text-xs text-gray-400">Quem fizer {{ target }} leva. Esta mão vale <strong class="text-[#f3e3b0]">{{ s.stake }}</strong>.</span>
        </div>

        <!-- Os outros: placar, cartas de costas e o jeito de cada um -->
        <div class="mt-3 flex flex-col gap-2">
          @for (npc of npcs(); track npc) {
            <div class="flex items-center gap-3 border border-[#2b3028] p-2" [class.opacity-40]="s.folded.includes(npc)">
              <div class="w-20 shrink-0">
                <p class="text-xs uppercase" [class.text-[#c9a45c]]="waitingFor() === npc">{{ name(npc) }}</p>
                <p class="text-lg leading-tight">{{ s.score[npc] }}</p>
              </div>
              <div class="flex gap-1 shrink-0 min-w-[110px] min-h-[48px]" [attr.aria-label]="s.hands[npc].length + ' cartas na mão'">
                @for (c of s.hands[npc]; track c.rank + c.suit) { <app-playing-card [card]="c" [hidden]="true" /> }
              </div>
              <p class="text-xs text-gray-400 leading-snug">{{ s.folded.includes(npc) ? 'Correu.' : tells()[npc] }}</p>
            </div>
          }
        </div>

        <!-- Mesa -->
        <div class="mt-3 border-2 border-[#5a4632] bg-[#2d241f] p-3 flex items-start gap-4 min-h-[118px]">
          <div class="text-center text-[11px] text-[#d8c3a0]">
            <app-playing-card [card]="s.vira" />
            <p class="mt-1">Virada</p>
          </div>
          <div class="flex gap-3 flex-1 justify-center">
            @for (t of s.table; track t.who) {
              <div class="text-center text-[11px] text-[#d8c3a0]">
                <app-playing-card [card]="t.card" [manilha]="manilha(t.card)" />
                <p class="mt-1">{{ name(t.who) }}</p>
              </div>
            }
          </div>
          <ol class="text-[11px] text-[#d8c3a0] w-[4.75rem] shrink-0" aria-label="Vazas">
            @for (i of tricks; track i) { <li class="truncate">{{ i + 1 }}ª {{ trickLabel(s, i) }}</li> }
          </ol>
        </div>

        <div class="mt-2 min-h-[3rem] text-sm leading-relaxed" aria-live="polite">
          @if (speech(); as talk) { <p class="text-white">{{ name(talk.who).toUpperCase() }}: '{{ talk.text }}'</p> }
          <p class="text-gray-400">{{ status() }}</p>
        </div>

        <!-- Sua mão -->
        <div class="mt-2 flex items-end gap-4">
          <div>
            <p class="text-xs uppercase" [class.text-[#c9a45c]]="waitingFor() === you">Você</p>
            <p class="text-lg leading-tight">{{ s.score[you] }}</p>
          </div>
          <div class="flex gap-3 min-h-[74px]">
            @for (c of s.hands[you]; track c.rank + c.suit) {
              <button type="button" (click)="play(c)" [disabled]="!myTurn()" [attr.aria-label]="describe(c)"
                      class="transition-transform enabled:hover:-translate-y-1 focus-visible:-translate-y-1 disabled:opacity-60">
                <app-playing-card [card]="c" [manilha]="manilha(c)" />
              </button>
            }
          </div>
        </div>

        <div class="flex flex-wrap gap-2 mt-3 min-h-[38px]">
          @if (mustAnswer()) {
            <button type="button" (click)="reply('corre')" [class]="button">Correr</button>
            <button type="button" (click)="reply('aceita')" [class]="button">Aceitar ({{ s.call!.value }})</button>
            @if (canGoHigher()) { <button type="button" (click)="reply('aumenta')" [class]="loud">Seis!</button> }
          } @else if (canCall()) {
            <button type="button" (click)="callTruco()" [class]="loud">{{ s.stake === 1 ? 'Truco!' : 'Seis!' }}</button>
          } @else if (s.phase === 'fimDaMao') {
            <button type="button" (click)="dealNext()" [class]="loud">Dar as cartas</button>
          }
        </div>

        <details class="mt-2 text-xs text-gray-400">
          <summary class="cursor-pointer">Como joga</summary>
          <p class="mt-1 leading-relaxed">Cada mão tem três vazas, e quem levar duas marca. Da mais fraca para a mais forte: {{ order }}.
            A carta seguinte à virada é a manilha (borda dourada) e ganha de todas. Entre manilhas: ouros, espadas, copas, paus.
            Truco faz a mão valer 3. Quem corre entrega o que ela já valia, então dá para ganhar no grito.
            O sete de copas da casa sumiu e virou um papelão: todo mundo vê quem está com ele.</p>
        </details>

        <div class="flex flex-wrap justify-end gap-2 mt-3">
          @if (result(); as end) {
            <button type="button" (click)="restart()" [class]="button">Revanche</button>
            <button type="button" (click)="finished.emit(end)" [class]="button + ' border-terminal-green/60 text-terminal-green'">Guardar o baralho</button>
          } @else {
            <button type="button" (click)="closed.emit()" [class]="button">Agora não</button>
            <button type="button" (click)="finished.emit('pulou')" [class]="button">Deixar para lá</button>
          }
        </div>
      </div>
      }
    </div>
  `,
})
export class TrucoDialogComponent implements OnInit {
  /** Quem joga com você, na ordem da mesa. */
  readonly npcs = input.required<string[]>();
  readonly finished = output<MinigameResult>();
  /** Fechou sem decidir: o baralho continua lá. */
  readonly closed = output<void>();

  readonly you = YOU;
  readonly target = TARGET_SCORE;
  readonly tricks = TRICKS;
  readonly order = RANKS.join(' ');
  readonly button = 'px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase';
  readonly loud = 'px-5 py-2 border-2 border-[#c9a45c] text-[#f3e3b0] hover:bg-[#2b3028] text-xs font-bold uppercase';

  readonly state = signal<TrucoState | null>(null);
  readonly speech = signal<{ who: string; text: string } | null>(null);
  /** O que cada um deixa ver ao receber as cartas. */
  readonly tells = signal<Record<string, string>>({});

  readonly waitingFor = computed(() => { const s = this.state(); return s && actor(s); });
  readonly mustAnswer = computed(() => this.waitingFor() === YOU && !!this.state()?.call);
  readonly myTurn = computed(() => this.waitingFor() === YOU && !this.state()?.call);
  readonly canCall = computed(() => { const s = this.state(); return !!s && canRaise(s, YOU); });
  readonly canGoHigher = computed(() => { const s = this.state(); return !!s && canReraise(s, YOU); });
  readonly result = computed<MinigameResult | null>(() => {
    const s = this.state();
    return s?.phase === 'fimDoJogo' ? (s.handWinner === YOU ? 'venceu' : 'perdeu') : null;
  });
  readonly status = computed(() => { const s = this.state(); return s ? this.describeState(s) : ''; });

  private readonly dialog = viewChild<ElementRef<HTMLElement>>('dialog');
  private readonly sfx = inject(SfxService);

  constructor() {
    afterNextRender(() => this.dialog()?.nativeElement.focus());
    // O que acontece sozinho: a vez dos outros e recolher a mesa
    effect(onCleanup => {
      const s = this.state();
      if (!s) return;
      const who = actor(s);
      if (s.phase !== 'fimDaVaza' && (!who || who === YOU)) return;
      const timer = s.phase === 'fimDaVaza' ? setTimeout(() => this.collect(s), TRICK_MS) : setTimeout(() => this.npcMove(s, who!), THINK_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  ngOnInit(): void {
    this.restart();
  }

  restart(): void {
    this.deal(newMatch(this.npcs()));
    this.speech.set({ who: 'muro', text: 'Mão ruim é só gritar mais alto. O resto é detalhe.' });
  }

  dealNext(): void {
    const s = this.state();
    if (!s) return;
    this.deal(nextHand(s));
    this.speech.set(null);
  }

  play(card: Card): void {
    const s = this.state();
    if (!s || !this.myTurn()) return;
    this.sfx.play('papel', 0.5);
    this.state.set(playCard(s, YOU, card));
  }

  callTruco(): void {
    const s = this.state();
    if (!s || !this.canCall()) return;
    this.sfx.play('dado-mesa-2', 0.7);
    this.speech.set(null);
    this.state.set(raise(s, YOU));
  }

  reply(choice: Answer): void {
    const s = this.state();
    if (!s || !this.mustAnswer()) return;
    this.speech.set(null);
    this.update(s, answer(s, YOU, choice));
  }

  /** Esc: se a partida acabou, vale o resultado. */
  leave(): void {
    const end = this.result();
    if (end) this.finished.emit(end);
    else this.closed.emit();
  }

  name(who: string): string {
    return who === YOU ? 'Você' : npcName(who);
  }

  manilha(card: Card): boolean {
    const s = this.state();
    return !!s && isManilha(card, s.vira);
  }

  describe(card: Card): string {
    return `Jogar ${card.rank} de ${card.suit}${this.manilha(card) ? ', manilha' : ''}${isMarked(card) ? ', o papelão' : ''}`;
  }

  trickLabel(s: TrucoState, index: number): string {
    if (index >= s.tricks.length) return '·';
    const who = s.tricks[index];
    return who ? this.name(who) : 'empate';
  }

  private deal(s: TrucoState): void {
    this.sfx.play('papel', 0.6);
    this.tells.set(Object.fromEntries(this.npcs().map(npc => [npc, tellOf(s, npc)])));
    this.state.set(s);
  }

  private npcMove(s: TrucoState, who: string): void {
    const move = decide(s, who);
    if (move.kind === 'carta') {
      this.sfx.play('papel', 0.5);
      this.state.set(playCard(s, who, move.card));
      return;
    }
    this.sfx.play('dado-mesa-2', 0.6);
    if (move.kind === 'truco') {
      this.speech.set({ who, text: lineFor(who, s.stake === 1 ? 'truco' : 'seis') });
      this.state.set(raise(s, who));
      return;
    }
    this.speech.set({ who, text: lineFor(who, ANSWER_MOMENTS[move.reply]) });
    this.update(s, answer(s, who, move.reply));
  }

  private collect(s: TrucoState): void {
    this.update(s, endTrick(s));
  }

  /** Troca o estado; se a mão acabou nas cartas, alguém comenta (quem correu já disse a sua). */
  private update(before: TrucoState, after: TrucoState): void {
    if (before.phase === 'fimDaVaza' && after.handWinner) this.speech.set(handComment(after));
    if (after.phase === 'fimDoJogo') this.sfx.play(after.handWinner === YOU ? 'dado-sucesso' : 'dado-falha', 0.6);
    this.state.set(after);
  }

  private describeState(s: TrucoState): string {
    const winner = s.handWinner;
    if (s.phase === 'fimDoJogo') return winner === YOU ? 'Você ganhou a partida.' : `${this.name(winner!)} ganhou a partida.`;
    if (s.phase === 'fimDaMao') {
      if (!winner) return 'Empatou tudo. Ninguém marca.';
      return `${this.name(winner)} marcou ${s.stake}.`;
    }
    if (s.phase === 'fimDaVaza') {
      const who = s.tricks[s.tricks.length - 1];
      return who ? `${this.name(who)} levou a vaza.` : 'Vaza empatada.';
    }
    if (s.call) return `${this.name(s.call.by)} pediu: ${CALL_NAMES[s.call.value]} ${s.call.waiting[0] === YOU ? 'E aí?' : ''}`;
    if (s.turn === YOU) return `Sua vez. A manilha é ${manilhaRank(s.vira)}.`;
    return `Vez de ${this.name(s.turn)}.`;
  }
}
