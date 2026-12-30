import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { CRUZADA_COLS, CRUZADA_ROWS, CRUZADA_SLOTS, CRUZADA_WORDS, Slot, cellsOf, cruzadaDone, fillsSlot, lettersOf } from '../../engine/cruzada';
import { SfxService } from '../../services/sfx.service';
import type { MinigameResult } from '../../types/world';
import { drawMagazine } from './momentos-stage';
import { MINIGAME_ART, STAGE_H, STAGE_W, prefersReducedMotion, runStage } from './pixel-stage';

type Cell = { key: string; open: boolean };
const LETTER_MS = 750;
const LAST = CRUZADA_SLOTS.at(-1)!;

/** Mini game de quem viaja só: a cruzada da revista esquecida. */
@Component({
  selector: 'app-cruzada-dialog',
  standalone: true,
  host: { '(document:keydown.escape)': 'leave()' },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div #dialog tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="cruzada-title"
           class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[94%] max-w-xl max-h-[96dvh] overflow-y-auto font-mono text-gray-300 p-4 deitado:max-w-none deitado:p-3 deitado:grid deitado:grid-cols-[1fr_1fr] deitado:gap-x-4 deitado:content-start">
        <h2 id="cruzada-title" class="deitado:col-start-2 text-xl deitado:text-base text-[#8b9c85] font-bold uppercase tracking-widest">[ Cruzada ]</h2>
        <div class="mt-2 deitado:mt-0 deitado:col-start-1 deitado:row-start-1 deitado:row-span-4 border-2 border-[#5a4632] overflow-hidden w-3/5 mx-auto deitado:hidden" aria-hidden="true">
          <div class="relative">
            <img [src]="road" alt="" class="absolute inset-0 w-full h-full motion-reduce:hidden" />
  <canvas #stage [width]="width" [height]="height" class="relative block w-full"></canvas>
          </div>
        </div>

        <div class="mt-3 deitado:mt-0 deitado:col-start-1 deitado:row-start-1 deitado:row-span-4 deitado:self-center grid justify-center gap-px" [style.gridTemplateColumns]="'repeat(' + cols + ', 1.75rem)'">
          @for (cell of cells; track cell.key) {
            @if (cell.open) {
              <button type="button" (click)="place(cell.key)" [attr.aria-label]="'casa ' + cell.key + ' ' + (letters().get(cell.key) ?? 'vazia')"
                      class="h-7 !min-h-0 !min-w-0 p-0 border border-[#8f8670] text-[#1d2233] font-bold text-sm"
                      [class]="wrong() === cell.key ? 'bg-[#d88a7a] animate-pulse' : 'bg-[#f1ecdc]'">{{ letters().get(cell.key) }}</button>
            } @else { <span class="h-7"></span> }
          }
        </div>

        <div class="flex flex-wrap justify-center gap-2 mt-3 deitado:mt-2 deitado:col-start-2">
          @for (word of words; track word) {
            <button type="button" (click)="pick(word)" [disabled]="placed().includes(word)" [attr.aria-pressed]="chosen() === word"
                    class="px-3 py-1 border text-sm tracking-widest disabled:opacity-30 disabled:line-through"
                    [class]="chosen() === word ? 'border-[#c9a45c] bg-[#2b3028] text-[#f3e3b0]' : 'border-[#495845]'">{{ word }}</button>
          }
        </div>
        <p class="mt-2 min-h-[2.5rem] text-sm text-[#f3e3b0] deitado:col-start-2" aria-live="polite">{{ feedback() }}</p>
        <div class="flex flex-wrap justify-end gap-2 deitado:col-start-2">
          @if (finishedWriting()) {
            <button type="button" (click)="finished.emit('venceu')" class="px-4 py-2 border border-terminal-green/60 text-terminal-green hover:bg-[#2b3028] text-xs uppercase">Fechar a revista</button>
          } @else if (!complete()) {
            <button type="button" (click)="closed.emit()" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Agora não</button>
            <button type="button" (click)="finished.emit('pulou')" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Deixar para lá</button>
          }
        </div>
      </div>
    </div>
  `,
  styles: `canvas, img { image-rendering: pixelated; }`,
})
export class CruzadaDialogComponent {
  readonly option = input<string>('');
  readonly finished = output<MinigameResult>();
  readonly closed = output<void>();

  readonly road = MINIGAME_ART + 'onibus-estrada-noite.webp';
  readonly width = STAGE_W;
  readonly height = STAGE_H;
  readonly cols = CRUZADA_COLS;
  readonly words = CRUZADA_WORDS;
  readonly cells: Cell[] = Array.from({ length: CRUZADA_ROWS * CRUZADA_COLS }, (_, i) => {
    const key = `${Math.floor(i / CRUZADA_COLS)},${i % CRUZADA_COLS}`;
    return { key, open: CRUZADA_SLOTS.some(slot => cellsOf(slot).includes(key)) };
  });
  readonly placed = signal<string[]>([]);
  readonly chosen = signal<string | null>(null);
  readonly wrong = signal<string | null>(null);
  readonly complete = computed(() => cruzadaDone(this.placed()));
  /** Quantas letras da última resposta a caneta já escreveu sozinha. */
  private readonly auto = signal(0);
  readonly finishedWriting = computed(() => this.auto() === LAST.answer.length);
  readonly letters = computed(() => {
    const letters = lettersOf(this.placed());
    cellsOf(LAST).slice(0, this.auto()).forEach((cell, i) => letters.set(cell, LAST.answer[i]));
    return letters;
  });
  readonly feedback = signal('Escolha uma palavra e toque na casa onde ela começa, ou em qualquer casa dela.');

  private readonly stage = viewChild.required<ElementRef<HTMLCanvasElement>>('stage');
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');
  private readonly sfx = inject(SfxService);
  private readonly zone = inject(NgZone);
  private readonly calm = prefersReducedMotion();
  private tick = 0;
  private stopStage: (() => void) | null = null;
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor() {
    this.sfx.preload(['papel', 'clique']);
    afterNextRender(() => {
      this.dialog().nativeElement.focus();
      this.zone.runOutsideAngular(() => (this.stopStage = runStage(() => {
        const ctx = this.stage().nativeElement.getContext('2d');
        if (ctx) drawMagazine(ctx, this.tick++, this.placed().length, this.calm);
      })));
    });
    inject(DestroyRef).onDestroy(() => {
      this.timers.forEach(clearTimeout);
      this.stopStage?.();
    });
  }

  pick(word: string): void {
    this.chosen.set(word);
    this.sfx.play('clique', 0.4);
  }

  place(cell: string): void {
    const word = this.chosen();
    if (!word || this.complete()) return;
    const slot: Slot | undefined = CRUZADA_SLOTS.find(s => fillsSlot(s, word) && cellsOf(s).includes(cell));
    if (!slot) {
      this.wrong.set(cell);
      this.feedback.set(`${word} não cabe aí.`);
      this.timers.push(setTimeout(() => this.wrong.set(null), 600));
      return;
    }
    this.placed.update(words => [...words, word]);
    this.chosen.set(null);
    this.sfx.play('papel', 0.5);
    this.feedback.set('Encaixou.');
    if (this.complete()) this.writeLast();
  }

  leave(): void {
    if (this.finishedWriting()) this.finished.emit('venceu');
    else if (!this.complete()) this.closed.emit();
  }

  /** A última casa: a mão escreve sem pensar, letra por letra. */
  private writeLast(): void {
    this.feedback.set('Sobra uma. Você nem lê a pergunta.');
    for (let i = 1; i <= LAST.answer.length; i++) {
      this.timers.push(setTimeout(() => {
        this.auto.set(i);
        this.sfx.play('clique', 0.25);
        if (i === LAST.answer.length) this.feedback.set('N, A, D, A.');
      }, LETTER_MS * (i + 1)));
    }
  }
}
