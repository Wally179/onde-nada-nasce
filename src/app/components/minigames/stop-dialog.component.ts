import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { STOP_CATEGORIES, STOP_MS, STOP_ROUNDS, STOP_THEIR_ROUND, judgeStop, stopScore, stopTease, stopWon, validStopWord } from '../../engine/stop';
import { AuthService } from '../../services/auth.service';
import { SfxService } from '../../services/sfx.service';
import type { MinigameResult } from '../../types/world';
import { drawStop } from './momentos-stage';
import { MINIGAME_ART, STAGE_H, STAGE_W, prefersReducedMotion, runStage } from './pixel-stage';

/** O júri demora no máximo isso; depois conta como sem resposta. */
const JUDGE_TIMEOUT_MS = 20_000;
const FRIEND_NAMES: Partial<Record<string, string>> = { muro: 'MURO', mecanica: 'MECÂNICA' };

/** jogando: escrevendo; julgando: esperando a IA; falhou: sem veredito; visto: rodada conferida. */
type Phase = 'jogando' | 'julgando' | 'falhou' | 'visto';

/** A resposta que já vem na folha da rodada do N, conforme a opção escolhida na cena. */
const PRESETS: Partial<Record<string, { index: number; word: string }>> = {
  A: { index: 3, word: 'navalha' },
  B: { index: 1, word: 'nhambu-de-óculos' },
};

/** Mini game: stop no ônibus, contra o lápis de quem está do lado. */
@Component({
  selector: 'app-stop-dialog',
  standalone: true,
  host: { '(document:keydown.escape)': 'leave()' },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div #dialog tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="stop-title"
           class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[94%] max-w-xl max-h-[96dvh] overflow-y-auto font-mono text-gray-300 p-4 deitado:max-w-none deitado:p-3 deitado:grid deitado:grid-cols-[1fr_1fr] deitado:gap-x-4 deitado:content-start">
        <h2 id="stop-title" class="deitado:col-start-2 text-xl deitado:text-base text-[#8b9c85] font-bold uppercase tracking-widest">[ Stop ] letra {{ letter() }} <span class="text-sm text-gray-400">rodada {{ round() + 1 }} de {{ rounds }}</span></h2>
        <div class="mt-2 deitado:mt-0 deitado:col-start-1 deitado:row-start-1 deitado:row-span-4 border-2 border-[#5a4632] overflow-hidden self-start" aria-hidden="true">
          <div class="relative">
            <img [src]="road" alt="" class="absolute inset-0 w-full h-full motion-reduce:hidden" />
  <canvas #stage [width]="width" [height]="height" class="relative block w-full"></canvas>
          </div>
          <div class="h-2 bg-[#0d0f0c]"><div #clock class="h-full bg-[#c9a45c]" style="width: 0%"></div></div>
        </div>

        <form class="grid grid-cols-2 gap-2 mt-3 deitado:mt-1 deitado:col-start-2" (submit)="$event.preventDefault(); shout()">
          @for (category of categories; track category; let i = $index) {
            <label class="text-[11px] uppercase tracking-widest text-gray-400">{{ category }}
              <input type="text" maxlength="24" autocomplete="off" [value]="words()[i]" [readOnly]="i === preset()?.index || phase() !== 'jogando'"
                     (input)="write(i, $any($event.target).value)"
                     class="mt-1 w-full bg-[#e6dfc8] text-[#1d2233] px-2 py-1.5 deitado:py-1 text-base normal-case border-2"
                     [class]="border(i)" />
              @if (verdict(); as seen) {
                <span class="block mt-0.5 normal-case tracking-normal" [class]="seen[i] ? 'text-terminal-green' : 'text-[#d88a7a]'">{{ seen[i] ? 'vale 10' : 'não vale' }}</span>
              }
            </label>
          }
          <button type="submit" class="hidden">Stop</button>
        </form>

        <p class="mt-2 min-h-[1.5rem] whitespace-pre-line text-sm text-[#f3e3b0] deitado:col-start-2" aria-live="polite">{{ feedback() }}</p>
        <div class="flex flex-wrap justify-end gap-2 mt-2 deitado:col-start-2">
          @switch (phase()) {
            @case ('visto') {
              @if (last()) {
                <button type="button" (click)="finished.emit('venceu')" class="px-4 py-2 border border-terminal-green/60 text-terminal-green hover:bg-[#2b3028] text-xs uppercase">Guardar a folha</button>
              } @else {
                <button type="button" (click)="next()" class="px-5 py-2 border-2 border-[#c9a45c] text-[#f3e3b0] hover:bg-[#2b3028] text-sm uppercase tracking-widest">Próxima letra</button>
              }
            }
            @case ('falhou') {
              <button type="button" (click)="judge()" class="px-4 py-2 border-2 border-[#c9a45c] text-[#f3e3b0] hover:bg-[#2b3028] text-xs uppercase">Chamar o júri de novo</button>
              <button type="button" (click)="settle(null)" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Seguir sem pontos</button>
            }
            @default {
              <button type="button" (click)="closed.emit()" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Agora não</button>
              <button type="button" (click)="finished.emit('pulou')" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Deixar para lá</button>
              <button type="button" (click)="shout()" [disabled]="!full() || phase() !== 'jogando'" class="px-5 py-2 border-2 border-[#c9a45c] text-[#f3e3b0] hover:bg-[#2b3028] text-sm uppercase tracking-widest disabled:opacity-40">Stop!</button>
            }
          }
        </div>
      </div>
    </div>
  `,
  styles: `canvas, img { image-rendering: pixelated; }`,
})
export class StopDialogComponent {
  readonly option = input.required<string>();
  readonly npcs = input<readonly string[]>([]);
  readonly finished = output<MinigameResult>();
  readonly closed = output<void>();

  readonly rounds = STOP_ROUNDS.length;
  readonly categories = STOP_CATEGORIES;
  readonly road = MINIGAME_ART + 'onibus-estrada-noite.webp';
  readonly width = STAGE_W;
  readonly height = STAGE_H;
  readonly round = signal(0);
  readonly letter = computed(() => STOP_ROUNDS[this.round()]);
  readonly last = computed(() => this.round() === this.rounds - 1);
  readonly preset = computed(() => (this.last() ? PRESETS[this.option()] : undefined));
  private readonly typed = signal<string[]>(['', '', '', '']);
  readonly words = computed(() => this.typed().map((word, i) => (i === this.preset()?.index ? this.preset()!.word : word)));
  readonly full = computed(() => this.words().every(word => validStopWord(word, this.letter())));
  readonly phase = signal<Phase>('jogando');
  readonly verdict = signal<boolean[] | null>(null);
  private readonly total = signal(0);
  readonly feedback = signal(`Quatro respostas com ${STOP_ROUNDS[0]}, antes do stop de lá.`);

  private readonly stage = viewChild.required<ElementRef<HTMLCanvasElement>>('stage');
  private readonly clock = viewChild.required<ElementRef<HTMLElement>>('clock');
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');
  private readonly sfx = inject(SfxService);
  private readonly auth = inject(AuthService);
  private readonly zone = inject(NgZone);
  private readonly calm = prefersReducedMotion();
  /** Só começa a contar quando você escreve a primeira letra. */
  private since: number | null = null;
  private rush = 0;
  private tick = 0;
  private stopStage: (() => void) | null = null;
  private destroyed = false;

  constructor() {
    this.sfx.preload(['papel', 'clique', 'item']);
    afterNextRender(() => {
      this.dialog().nativeElement.focus();
      this.zone.runOutsideAngular(() => (this.stopStage = runStage(now => this.draw(now))));
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.stopStage?.();
    });
  }

  valid(i: number): boolean {
    return validStopWord(this.words()[i], this.letter());
  }

  border(i: number): string {
    const seen = this.verdict();
    if (seen) return seen[i] ? 'border-terminal-green' : 'border-[#d88a7a] line-through';
    return this.valid(i) ? 'border-[#c9a45c]' : 'border-[#5a4632]';
  }

  write(i: number, value: string): void {
    this.since ??= performance.now();
    const had = this.valid(i);
    this.typed.update(words => words.map((word, j) => (j === i ? value : word)));
    if (!had && this.valid(i)) this.sfx.play('clique', 0.4);
  }

  shout(): void {
    if (this.phase() !== 'jogando' || !this.full()) return;
    void this.judge();
  }

  /** A IA diz o que existe e cabe na coluna. A resposta que veio na folha não passa pelo júri. */
  async judge(): Promise<void> {
    const letter = this.letter();
    const words = this.words();
    const preset = this.preset()?.index;
    const asked = words.map((word, i) => i).filter(i => i !== preset && validStopWord(words[i], letter));
    const verdict = words.map((_, i) => i === preset);
    this.phase.set('julgando');
    this.sfx.play('papel', 0.7);
    this.feedback.set('STOP! O júri está conferindo...');
    if (!asked.length) return this.settle(verdict);
    try {
      const key = this.auth.customGeminiKey();
      const reply = await Promise.race([
        this.auth.postApi<{ valid?: boolean[] }>('/stop-judge', {
          letter,
          answers: asked.map(i => ({ category: STOP_CATEGORIES[i], word: words[i].trim() })),
          ...(key ? { customKey: key } : {}),
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('o júri demorou')), JUDGE_TIMEOUT_MS)),
      ]);
      if (this.destroyed) return;
      if (reply.valid?.length !== asked.length) throw new Error('veredito incompleto');
      asked.forEach((column, n) => (verdict[column] = reply.valid![n]));
      this.settle(verdict);
    } catch (err) {
      if (this.destroyed) return;
      console.warn('Júri do stop falhou:', err);
      this.phase.set('falhou');
      this.feedback.set('O júri não respondeu. Nada foi contado ainda.');
    }
  }

  settle(verdict: boolean[] | null): void {
    const accepted = judgeStop(this.words(), this.letter(), verdict);
    const points = stopScore(accepted);
    this.verdict.set(accepted);
    this.total.update(total => total + points);
    this.phase.set('visto');
    this.sfx.play(points ? 'item' : 'papel', 0.5);
    const tease = stopTease(this.words(), this.letter(), verdict, this.npcs(), this.round());
    const said = tease ? tease + '\n' : '';
    if (!this.last()) {
      this.feedback.set(`${said}${points} pontos nesta. Você soma ${this.total()}.`);
      return;
    }
    const friend = FRIEND_NAMES[this.npcs()[0]];
    const theirs = STOP_THEIR_ROUND * this.rounds;
    this.feedback.set(`${said}${friend ? `Hora de ler o Lugar. ${friend}: 'Nada.' ` : ''}Você ${this.total()}, do lado ${theirs}. ${stopWon(this.total()) ? 'A folha é sua.' : 'A folha fica do lado de lá.'}`);
  }

  next(): void {
    this.round.update(round => round + 1);
    this.typed.set(['', '', '', '']);
    this.verdict.set(null);
    this.since = null;
    this.rush = 0;
    this.clock().nativeElement.style.width = '0%';
    this.phase.set('jogando');
    this.feedback.set(`Agora é ${this.letter()}. Quatro respostas, antes do stop de lá.`);
  }

  leave(): void {
    if (this.phase() === 'visto' && this.last()) this.finished.emit('venceu');
    else this.closed.emit();
  }

  private draw(now: number): void {
    const ctx = this.stage().nativeElement.getContext('2d');
    if (!ctx) return;
    this.tick++;
    if (this.phase() === 'jogando' && this.since !== null) {
      this.rush = Math.min(1, (now - this.since) / STOP_MS);
      this.clock().nativeElement.style.width = this.rush * 100 + '%';
      // Acabou o tempo: vai para o júri o que estiver escrito
      if (this.rush === 1) this.zone.run(() => void this.judge());
    }
    const written = this.words().filter(word => validStopWord(word, this.letter())).length;
    drawStop(ctx, this.tick, this.npcs()[0] ?? null, this.phase() === 'jogando' ? this.rush : 0, written, this.calm);
  }
}
