import { Component, DestroyRef, ElementRef, Injector, OnInit, afterNextRender, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import {
  Answer, Card, RANKS, TARGET_SCORE, TrucoState, YOU, actor, answer, canRaise, canReraise, endTrick, isManilha, isMarked, manilhaRank, newMatch, nextHand, playCard, raise, trickWinner,
} from '../../engine/truco';
import { decide, handComment, lineFor, tellOf } from '../../engine/truco-npc';
import { npcName } from '../../data/npcs';
import { SfxService } from '../../services/sfx.service';
import type { MinigameResult } from '../../types/world';
import { FLY_MS, GATHER_MS, dealOut, flyIn, gather } from './card-motion';
import { FaceComponent, Mood } from './face.component';
import { PlayingCardComponent } from './playing-card.component';

/** Tempo para o outro pensar e para dar para ver a vaza antes de recolher. */
const THINK_MS = 1100;
const TRICK_MS = 1700;
/** Quanto o grito de truco fica na mesa. */
const SHOUT_MS = 1100;
/** Quando a carta encosta na mesa, dentro do voo. */
const LAND_MS = FLY_MS - 110;
const BEAN_MS = 130;
const LANDING_SOUNDS = ['carta-mesa-1', 'carta-mesa-2', 'carta-mesa-3'] as const;
const TRICKS = [0, 1, 2];
const CALL_NAMES: Record<number, string> = { 3: 'Truco!', 6: 'Seis!' };
const ANSWER_MOMENTS = { corre: 'corre', aceita: 'aceita', aumenta: 'seis' } as const;

/** Mini game: truco com o Muro (e a Mecânica, se ela estiver ali). */
@Component({
  selector: 'app-truco-dialog',
  standalone: true,
  imports: [PlayingCardComponent, FaceComponent],
  host: { '(document:keydown.escape)': 'leave()' },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      @if (state(); as s) {
      <div #dialog tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="truco-title"
           class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[94%] max-w-2xl max-h-[96dvh] overflow-y-auto font-mono text-gray-300 p-3 sm:p-4 lg:p-5 deitado:max-w-none deitado:p-2 deitado:grid deitado:grid-cols-[1.1fr_1fr] deitado:gap-x-3 deitado:content-start">
        <div class="flex items-baseline justify-between gap-3 deitado:col-start-1 deitado:row-start-1">
          <h2 id="truco-title" class="deitado:sr-only whitespace-nowrap text-xl text-[#8b9c85] font-bold uppercase tracking-widest">[ Truco ]</h2>
          <span class="text-xs text-gray-400">Quem fizer {{ target }} leva. Esta mão vale <strong class="text-[#f3e3b0]">{{ s.stake }}</strong>.</span>
        </div>

        <!-- Os outros: placar, cartas de costas e o jeito de cada um -->
        <div class="mt-3 deitado:mt-1 flex flex-col gap-2 max-sm:grid max-sm:grid-cols-[repeat(auto-fit,minmax(125px,1fr))] deitado:grid deitado:grid-cols-2 deitado:col-start-1 deitado:row-start-2">
          @for (npc of npcs(); track npc) {
            <div class="flex max-sm:flex-wrap deitado:flex-wrap content-start items-center gap-x-3 gap-y-1 border p-2 max-lg:p-1.5 transition-colors" [class]="waitingFor() === npc ? 'border-[#c9a45c]' : 'border-[#2b3028]'"
                 [class.opacity-50]="s.folded.includes(npc)">
              <app-face [who]="npc" [mood]="moodOf(s, npc)" class="w-14 h-14 max-sm:w-11 max-sm:h-11 deitado:w-9 deitado:h-9 shrink-0 bg-[#0d0f0c]" />
              <div class="w-[4.75rem] shrink-0">
                <p class="text-xs uppercase" [class.text-[#c9a45c]]="waitingFor() === npc">{{ name(npc) }}</p>
                <p class="beans" role="img" [attr.aria-label]="s.score[npc] + ' pontos'">
                  @for (i of beans(s, npc); track i) { <span class="bean"></span> }
                </p>
              </div>
              <div class="flex gap-1 shrink-0 min-w-[98px] min-h-[42px]" [attr.data-seat]="npc" [attr.aria-label]="s.hands[npc].length + ' cartas na mão'">
                @for (c of s.hands[npc]; track c.rank + c.suit) { <app-playing-card data-deal [card]="c" [hidden]="true" /> }
              </div>
              <p class="text-xs text-gray-400 leading-snug max-sm:basis-full deitado:basis-full max-sm:leading-tight deitado:leading-tight">{{ s.folded.includes(npc) ? 'Correu.' : tells()[npc] }}</p>
            </div>
          }
        </div>

        <!-- Mesa -->
        <div class="felt relative mt-3 border-2 border-[#5a4632] p-3 flex items-start gap-3 min-h-[168px] max-sm:min-h-[124px] max-sm:p-2 deitado:min-h-0 deitado:mt-0 deitado:col-start-2 deitado:row-start-1 deitado:row-span-2" [class.shaken]="shout()">
          <div class="text-center text-[11px] text-[#f3e3b0]">
            <div data-deck><app-playing-card data-deal [card]="s.vira" /></div>
            <p class="tag">Virada</p>
          </div>
          <div class="flex gap-3 flex-1 justify-center">
            @for (t of s.table; track t.who) {
              <div class="text-center text-[11px] text-[#f3e3b0]">
                <div class="relative transition-all duration-200" [attr.data-table]="t.who" [class]="tableLook(s, t.who)">
                  <app-playing-card [card]="t.card" [manilha]="manilha(t.card)" />
                  <app-playing-card data-cover aria-hidden="true" class="absolute inset-0 opacity-0" [card]="t.card" [hidden]="true" [cover]="true" />
                </div>
                <p class="tag">{{ name(t.who) }}</p>
              </div>
            }
          </div>
          <ol class="tag text-[11px] text-[#f3e3b0] w-[4.75rem] shrink-0" aria-label="Vazas">
            @for (i of tricks; track i) { <li class="truncate">{{ i + 1 }}ª {{ trickLabel(s, i) }}</li> }
          </ol>
          @for (word of shout() ? [shout()] : []; track word) { <p class="shout" aria-hidden="true">{{ word }}</p> }
        </div>

        <div class="mt-2 min-h-[3rem] deitado:mt-1 deitado:col-start-1 deitado:row-start-3 text-sm leading-relaxed" aria-live="polite">
          @if (speech(); as talk) { <p class="text-white">{{ name(talk.who).toUpperCase() }}: '{{ talk.text }}'</p> }
          <p class="text-gray-400">{{ status() }}</p>
        </div>

        <!-- Sua mão -->
        <div class="mt-2 deitado:mt-1 flex items-end gap-4 deitado:gap-2 deitado:col-start-2 deitado:row-start-3">
          <div>
            <p class="text-xs uppercase" [class.text-[#c9a45c]]="waitingFor() === you">Você</p>
            <p class="beans" role="img" [attr.aria-label]="s.score[you] + ' pontos'">
              @for (i of beans(s, you); track i) { <span class="bean"></span> }
            </p>
          </div>
          <div class="flex gap-3 deitado:gap-2 min-h-[84px]" [attr.data-seat]="you">
            @for (c of s.hands[you]; track c.rank + c.suit) {
              <button type="button" (click)="play(c)" [disabled]="!myTurn()" [attr.aria-label]="describe(c)" [attr.data-card]="c.rank + c.suit" data-deal
                      class="transition-transform enabled:hover:-translate-y-2 focus-visible:-translate-y-2 disabled:brightness-75">
                <app-playing-card [card]="c" [manilha]="manilha(c)" />
              </button>
            }
          </div>
        </div>

        <div class="flex flex-wrap gap-2 mt-3 min-h-[38px] deitado:mt-0 deitado:max-w-[8.5rem] deitado:justify-end deitado:justify-self-end deitado:self-end deitado:col-start-2 deitado:row-start-3">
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

        <details class="mt-2 text-xs text-gray-400 deitado:col-span-2 deitado:row-start-5">
          <summary class="cursor-pointer">Como joga</summary>
          <p class="mt-1 leading-relaxed">Cada mão tem três vazas, e quem levar duas marca. Da mais fraca para a mais forte: {{ order }}.
            A carta seguinte à virada é a manilha (borda dourada) e ganha de todas. Entre manilhas: ouros, espadas, copas, paus.
            Truco faz a mão valer 3. Quem corre entrega o que ela já valia, então dá para ganhar no grito.
            O sete de copas da casa sumiu e virou um papelão: todo mundo vê quem está com ele.</p>
        </details>

        <div class="flex flex-wrap justify-end gap-2 mt-3 deitado:mt-2 deitado:justify-start deitado:col-start-1 deitado:row-start-4">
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
  styles: `
    .felt { background: #3a2616 url('/assets/minigames/mesa.webp') center / cover; image-rendering: pixelated; }
    .tag { margin-top: 6px; padding: 1px 4px; background: rgba(26, 16, 8, 0.72); }
    .beans { display: grid; grid-template-columns: repeat(3, 16px); gap: 3px 4px; min-height: 27px; margin-top: 4px; }
    .bean { width: 16px; height: 12px; background: url('/assets/minigames/feijao.webp') center / 100% 100%; image-rendering: pixelated; animation: bean 0.3s ease-out; }
    .took { transform: translateY(-6px); filter: drop-shadow(0 0 0 #f0c050) brightness(1.08); }
    .lost { filter: brightness(0.6); }
    .shout {
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none;
      font-size: 52px; font-weight: bold; color: #f3e3b0; text-shadow: 4px 4px 0 #7a1f16, -2px -2px 0 #7a1f16, 2px -2px 0 #7a1f16, -2px 2px 0 #7a1f16;
      transform: rotate(-5deg); animation: shout 0.28s ease-out;
    }
    .shaken { animation: shaken 0.32s steps(4); }
    @keyframes bean { from { transform: translateY(-14px); opacity: 0; } }
    @keyframes shout { from { transform: rotate(-12deg) scale(2.2); opacity: 0; } }
    @keyframes shaken { 25% { transform: translate(-5px, 3px); } 50% { transform: translate(4px, -3px); } 75% { transform: translate(-2px, 2px); } }
    @media (prefers-reduced-motion: reduce) {
      .shaken, .bean { animation: none; }
      .shout { animation-name: shoutCalm; }
      @keyframes shoutCalm { from { opacity: 0; } }
    }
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

  /** O grito estampado na mesa (null = ninguém gritou agora). */
  readonly shout = signal<string | null>(null);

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
  private readonly injector = inject(Injector);
  private shoutTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  constructor() {
    this.sfx.preload([...LANDING_SOUNDS, 'carta-desliza', 'baralho', 'feijao', 'braco-toque']);
    afterNextRender(() => this.dialog()?.nativeElement.focus());
    inject(DestroyRef).onDestroy(() => this.timers.forEach(clearTimeout));
    // O que acontece sozinho: a vez dos outros e recolher a mesa
    effect(onCleanup => {
      const s = this.state();
      if (!s) return;
      const who = actor(s);
      if (s.phase !== 'fimDaVaza' && (!who || who === YOU)) return;
      const timers = s.phase === 'fimDaVaza'
        ? [setTimeout(() => this.pullCards(s), TRICK_MS - GATHER_MS), setTimeout(() => this.collect(s), TRICK_MS)]
        : [setTimeout(() => this.npcMove(s, who!), THINK_MS)];
      onCleanup(() => timers.forEach(clearTimeout));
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
    this.throwCard(s, YOU, card);
  }

  callTruco(): void {
    const s = this.state();
    if (!s || !this.canCall()) return;
    this.callOut(s);
    this.speech.set(null);
    this.state.set(raise(s, YOU));
  }

  reply(choice: Answer): void {
    const s = this.state();
    if (!s || !this.mustAnswer()) return;
    this.speech.set(null);
    if (choice === 'aumenta') this.stamp('Seis!');
    else this.sfx.play(choice === 'corre' ? 'carta-desliza' : 'braco-toque', 0.6);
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

  /** Um feijão por ponto. */
  beans(s: TrucoState, who: string): number[] {
    return Array.from({ length: Math.min(TARGET_SCORE, s.score[who]) }, (_, i) => i);
  }

  /** A cara de cada um: só o que dá para ver na mesa, nada que entregue as cartas. */
  moodOf(s: TrucoState, npc: string): Mood {
    if (s.phase === 'fimDaMao' || s.phase === 'fimDoJogo') {
      if (s.handWinner === npc) return 'feliz';
      return s.handWinner ? 'cansado' : 'neutro';
    }
    if (s.folded.includes(npc)) return 'triste';
    if (s.call) return s.call.by === npc ? 'combate' : 'surpreso';
    if (s.phase === 'fimDaVaza') return trickWinner(s) === npc ? 'feliz' : 'cansado';
    return 'neutro';
  }

  /** No fim da vaza, a carta que ganhou sobe e as outras escurecem. */
  tableLook(s: TrucoState, who: string): string {
    if (s.phase !== 'fimDaVaza') return '';
    return trickWinner(s) === who ? 'took' : 'lost';
  }

  private deal(s: TrucoState): void {
    this.sfx.play('baralho', 0.5);
    this.tells.set(Object.fromEntries(this.npcs().map(npc => [npc, tellOf(s, npc)])));
    this.state.set(s);
    this.afterDraw(() => this.dealCards());
  }

  private npcMove(s: TrucoState, who: string): void {
    const move = decide(s, who);
    if (move.kind === 'carta') {
      this.throwCard(s, who, move.card);
      return;
    }
    if (move.kind === 'truco') {
      this.callOut(s);
      this.speech.set({ who, text: lineFor(who, s.stake === 1 ? 'truco' : 'seis') });
      this.state.set(raise(s, who));
      return;
    }
    if (move.reply === 'aumenta') this.stamp('Seis!');
    else this.sfx.play(move.reply === 'corre' ? 'carta-desliza' : 'braco-toque', 0.6);
    this.speech.set({ who, text: lineFor(who, ANSWER_MOMENTS[move.reply]) });
    this.update(s, answer(s, who, move.reply));
  }

  private collect(s: TrucoState): void {
    this.update(s, endTrick(s));
  }

  /** Troca o estado; se a mão acabou nas cartas, alguém comenta (quem correu já disse a sua). */
  private update(before: TrucoState, after: TrucoState): void {
    if (before.phase === 'fimDaVaza' && after.handWinner) this.speech.set(handComment(after));
    this.countBeans(before, after);
    if (after.phase === 'fimDoJogo') this.later(() => this.sfx.play(after.handWinner === YOU ? 'cavaco-vitoria' : 'cavaco-derrota', 0.6), BEAN_MS * 5);
    this.state.set(after);
  }

  // ---------- Movimento e som ----------

  /** A carta sai da mão de quem jogou, voa e bate na mesa. */
  private throwCard(s: TrucoState, who: string, card: Card): void {
    const hand = this.find(`[data-card="${card.rank + card.suit}"]`) ?? this.find(`[data-seat="${who}"] [data-deal]`);
    const from = hand?.getBoundingClientRect();
    this.sfx.play('carta-desliza', 0.4);
    this.state.set(playCard(s, who, card));
    this.afterDraw(() => {
      const landed = this.find(`[data-table="${who}"]`);
      if (landed && from) flyIn(landed, from, who === YOU ? null : landed.querySelector('[data-cover]'));
    });
    this.later(() => {
      this.sfx.play(LANDING_SOUNDS[Math.floor(Math.random() * LANDING_SOUNDS.length)], 0.6);
      if (isManilha(card, s.vira)) this.sfx.play('braco-toque', 0.7);
    }, LAND_MS);
  }

  private dealCards(): void {
    const deck = this.find('[data-deck]')?.getBoundingClientRect();
    const cards = [...(this.dialog()?.nativeElement.querySelectorAll('[data-deal]') ?? [])];
    if (deck) dealOut(cards, deck).forEach(ms => this.later(() => this.sfx.play('carta-desliza', 0.25), ms));
  }

  /** Quem levou a vaza puxa as cartas; se a mão acabou, elas ficam para todo mundo ver. */
  private pullCards(s: TrucoState): void {
    const winner = trickWinner(s);
    const seat = winner && this.find(`[data-seat="${winner}"]`);
    if (!seat || endTrick(s).phase !== 'jogando') return;
    this.sfx.play('carta-desliza', 0.4);
    gather([...this.dialog()!.nativeElement.querySelectorAll('[data-table]')], seat.getBoundingClientRect());
  }

  private callOut(s: TrucoState): void {
    this.stamp(s.stake === 1 ? 'Truco!' : 'Seis!');
  }

  /** Tapa na mesa e o grito por cima das cartas. */
  private stamp(word: string): void {
    this.sfx.play('braco-baque', 0.7);
    if (this.shoutTimer) clearTimeout(this.shoutTimer);
    this.shout.set(word);
    this.shoutTimer = this.later(() => this.shout.set(null), SHOUT_MS);
  }

  private countBeans(before: TrucoState, after: TrucoState): void {
    const gained = after.handWinner && before.phase !== after.phase ? after.score[after.handWinner] - before.score[after.handWinner] : 0;
    Array.from({ length: Math.min(TARGET_SCORE, gained) }, (_, i) => this.later(() => this.sfx.play('feijao', 0.5), i * BEAN_MS));
  }

  private find(selector: string): HTMLElement | null {
    return this.dialog()?.nativeElement.querySelector<HTMLElement>(selector) ?? null;
  }

  private afterDraw(run: () => void): void {
    afterNextRender(run, { injector: this.injector });
  }

  private later(run: () => void, ms: number): ReturnType<typeof setTimeout> {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      run();
    }, ms);
    this.timers.add(timer);
    return timer;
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
