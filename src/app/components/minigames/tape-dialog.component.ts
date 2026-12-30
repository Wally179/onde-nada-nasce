import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { angleDelta, recordStep, wind } from '../../engine/fita';
import { SfxName, SfxService } from '../../services/sfx.service';
import type { MinigameResult } from '../../types/world';
import { PEN_REEL, drawTape } from './momentos-stage';
import { STAGE_H, STAGE_W, prefersReducedMotion, runStage } from './pixel-stage';

type Phase = 'rebobinar' | 'pronta' | 'gravando' | 'fim';

const SONGS: Record<string, { name: string; sfx: SfxName }> = {
  A: { name: 'Homem na Estrada', sfx: 'fita-lenta' },
  B: { name: 'Jackie Tequila', sfx: 'fita-barulho' },
  C: { name: 'Meu Vaqueiro, Meu Peão', sfx: 'fita-forro' },
};

/** Mini game: rebobinar a fita com a caneta e gravar segurando o volume. */
@Component({
  selector: 'app-tape-dialog',
  standalone: true,
  host: {
    '(document:keydown.escape)': 'leave()',
    '(document:keydown)': 'onKey($event)',
    '(document:pointerup)': 'drop()',
    '(document:pointercancel)': 'drop()',
  },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div #dialog tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="fita-title"
           class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[94%] max-w-xl max-h-[96dvh] overflow-y-auto font-mono text-gray-300 p-4 deitado:max-w-none deitado:p-3 deitado:grid deitado:grid-cols-[1.25fr_1fr] deitado:gap-x-4 deitado:content-start">
        <h2 id="fita-title" class="deitado:col-start-2 text-xl deitado:text-base text-[#8b9c85] font-bold uppercase tracking-widest">[ Fita ] {{ song().name }}</h2>
        <div class="mt-2 deitado:mt-0 deitado:col-start-1 deitado:row-start-1 deitado:row-span-4 border-2 border-[#5a4632] overflow-hidden self-start touch-none select-none"
             (pointerdown)="grab($event)" (pointermove)="drag($event)" aria-hidden="true">
          <canvas #stage [width]="width" [height]="height" class="block w-full"></canvas>
          <div class="h-2 bg-[#0d0f0c]"><div #progress class="h-full bg-[#c9a45c]" style="width: 0%"></div></div>
        </div>

        <p class="mt-3 min-h-[3.5rem] text-sm leading-relaxed text-[#f3e3b0] deitado:mt-2 deitado:col-start-2" aria-live="polite">{{ feedback() }}</p>
        <div class="flex gap-2 deitado:col-start-2">
          @switch (phase()) {
            @case ('rebobinar') {
              <button type="button" (click)="turn(1.6)" class="flex-1 py-3 border-2 border-[#c9a45c] text-[#f3e3b0] hover:bg-[#2b3028] text-sm uppercase tracking-widest">Girar a caneta</button>
            }
            @case ('pronta') {
              <button type="button" (click)="record()" class="flex-1 py-3 border-2 border-[#a3261c] text-[#f3e3b0] hover:bg-[#2b3028] text-sm uppercase tracking-widest">Apertar REC</button>
            }
            @case ('gravando') {
              <button type="button" (click)="nudge(-0.09)" class="flex-1 py-3 border-2 border-[#495845] hover:bg-[#2b3028] text-sm uppercase">◀ Baixar</button>
              <button type="button" (click)="nudge(0.09)" class="flex-1 py-3 border-2 border-[#495845] hover:bg-[#2b3028] text-sm uppercase">Subir ▶</button>
            }
            @case ('fim') {
              <button type="button" (click)="finished.emit('venceu')" class="flex-1 py-3 border border-terminal-green/60 text-terminal-green hover:bg-[#2b3028] text-sm uppercase">Guardar a fita</button>
            }
          }
        </div>
        @if (phase() === 'rebobinar' || phase() === 'pronta') {
          <div class="flex flex-wrap justify-end gap-2 mt-3 deitado:col-start-2 deitado:mt-2">
            <button type="button" (click)="closed.emit()" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Agora não</button>
            <button type="button" (click)="finished.emit('pulou')" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Deixar para lá</button>
          </div>
        }
      </div>
    </div>
  `,
  styles: `canvas { image-rendering: pixelated; }`,
})
export class TapeDialogComponent {
  readonly option = input.required<string>();
  readonly finished = output<MinigameResult>();
  readonly closed = output<void>();

  readonly width = STAGE_W;
  readonly height = STAGE_H;
  readonly phase = signal<Phase>('rebobinar');
  readonly feedback = signal('A fita veio no meio. Arraste em círculos, no sentido do relógio, para rebobinar com a caneta.');

  private readonly stage = viewChild.required<ElementRef<HTMLCanvasElement>>('stage');
  private readonly progress = viewChild.required<ElementRef<HTMLElement>>('progress');
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');
  private readonly sfx = inject(SfxService);
  private readonly zone = inject(NgZone);
  private readonly calm = prefersReducedMotion();
  private wound = 0;
  private pen = -0.6;
  private holding: number | null = null;
  private level = 0.5;
  private drift = 0;
  private take = { done: 0, noisy: 0 };
  private last = 0;
  private tick = 0;
  private knockUntil = 0;
  private knocks = 0;
  private stopStage: (() => void) | null = null;

  constructor() {
    this.sfx.preload(['fita-lenta', 'fita-barulho', 'fita-forro', 'clique', 'braco-baque']);
    afterNextRender(() => {
      this.dialog().nativeElement.focus();
      this.zone.runOutsideAngular(() => (this.stopStage = runStage(now => this.draw(now))));
    });
    inject(DestroyRef).onDestroy(() => this.stopStage?.());
  }

  song(): { name: string; sfx: SfxName } {
    return SONGS[this.option()] ?? SONGS['A'];
  }

  grab(event: PointerEvent): void {
    if (this.phase() === 'rebobinar') this.holding = this.angleOf(event);
  }

  drag(event: PointerEvent): void {
    if (this.holding === null || this.phase() !== 'rebobinar') return;
    const angle = this.angleOf(event);
    this.turn(angleDelta(this.holding, angle));
    this.holding = angle;
  }

  drop(): void {
    this.holding = null;
  }

  turn(radians: number): void {
    if (this.phase() !== 'rebobinar') return;
    const before = Math.floor(this.wound * 12);
    this.pen += radians;
    this.wound = wind(this.wound, radians);
    this.progress().nativeElement.style.width = this.wound * 100 + '%';
    if (Math.floor(this.wound * 12) > before) this.sfx.play('clique', 0.25);
    if (this.wound === 1) {
      this.phase.set('pronta');
      this.progress().nativeElement.style.width = '0%';
      this.feedback.set('Rebobinada. Agora é apertar o REC.');
    }
  }

  record(): void {
    this.phase.set('gravando');
    this.last = performance.now();
    this.sfx.play('clique', 0.8);
    this.sfx.play(this.song().sfx, 0.9);
    this.feedback.set('Gravando. Segure o ponteiro na faixa verde com o volume (ou as setas).');
  }

  nudge(by: number): void {
    this.level = Math.min(1, Math.max(0, this.level + by));
  }

  onKey(event: KeyboardEvent): void {
    const side = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!side) return;
    event.preventDefault();
    if (this.phase() === 'gravando') this.nudge(side * 0.07);
    else if (side > 0) this.turn(0.8);
  }

  leave(): void {
    if (this.phase() === 'fim') this.finished.emit('venceu');
    else if (this.phase() !== 'gravando') this.closed.emit();
  }

  private angleOf(event: PointerEvent): number {
    const rect = this.stage().nativeElement.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * STAGE_W;
    const y = ((event.clientY - rect.top) / rect.height) * STAGE_H;
    return Math.atan2(y - PEN_REEL.y, x - PEN_REEL.x);
  }

  private draw(now: number): void {
    const ctx = this.stage().nativeElement.getContext('2d');
    if (!ctx) return;
    this.tick++;
    if (this.phase() === 'gravando') this.roll(now);
    drawTape(ctx, {
      tick: this.tick, wound: this.wound, pen: this.phase() === 'rebobinar' ? this.pen : null,
      done: this.take.done, level: this.level, knock: now < this.knockUntil, calm: this.calm,
    });
  }

  private roll(now: number): void {
    // Aba escondida não grava de uma vez
    const ms = Math.min(200, now - this.last);
    this.last = now;
    if (this.tick % 12 === 0) this.drift = (Math.random() - 0.5) * 0.035;
    this.nudge(this.drift);
    // A barulhenta: batem na parede no segundo refrão
    if (this.option() === 'B' && this.knocks < 3 && this.take.done > 0.45 + this.knocks * 0.08) {
      this.knocks++;
      this.knockUntil = now + 500;
      this.level = 0.9;
      this.sfx.play('braco-baque', 0.6);
    }
    this.take = recordStep(this.take, this.level, ms);
    this.progress().nativeElement.style.width = this.take.done * 100 + '%';
    if (this.take.done === 1) {
      this.zone.run(() => {
        this.phase.set('fim');
        this.sfx.play('clique', 0.8);
        const hiss = Math.round(this.take.noisy * 100);
        this.feedback.set(hiss < 10 ? 'Gravou limpa, quase sem chiado.' : hiss < 40 ? 'Gravou, com um pouco de chiado.' : 'Gravou chiando bastante. Fica assim mesmo.');
      });
    }
  }
}
