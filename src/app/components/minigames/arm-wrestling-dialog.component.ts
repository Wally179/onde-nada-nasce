import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, computed, inject, output, signal, viewChild } from '@angular/core';
import {
  ARM_START, FULL_ZONE, GOOD_ZONE, PUSH_LABELS, PushQuality, armLine, armResult, endSweep, markerAt, qualityAt, sweepMs,
} from '../../engine/arm-wrestling';
import { SfxService } from '../../services/sfx.service';
import type { MinigameResult } from '../../types/world';
import { ArmStage } from './arm-stage';
import { FaceComponent, Mood } from './face.component';
import { STAGE_H, STAGE_W, runStage } from './pixel-stage';

/** Som de mesa rangendo e de força: não em toda passada, para não cansar. */
const CREAK_EVERY = 3;
/** A mão bate na mesa e só depois vem a reação. */
const END_SOUND_MS = 420;

/** Mini game: queda de braço com o Muro. Um empurrão por travessia do marcador, no ritmo. */
@Component({
  selector: 'app-arm-wrestling-dialog',
  standalone: true,
  imports: [FaceComponent],
  host: { '(document:keydown.escape)': 'leave()', '(document:keydown.space)': 'onSpace($event)' },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div #dialog tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="arm-title"
           class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[94%] max-w-xl max-h-[96dvh] overflow-y-auto font-mono text-gray-300 p-4 lg:p-5 deitado:max-w-none deitado:p-3 deitado:grid deitado:grid-cols-[1.25fr_1fr] deitado:gap-x-4 deitado:content-start">
        <h2 id="arm-title" class="deitado:col-start-2 text-xl deitado:text-lg text-[#8b9c85] font-bold uppercase tracking-widest">[ Queda de braço ]</h2>
        <p class="text-sm text-gray-400 mt-2 deitado:mt-1 deitado:col-start-2">Empurre quando o marcador passar pelo meio. Uma vez por passada.</p>

        <div class="arena relative mt-3 deitado:mt-0 deitado:col-start-1 deitado:row-start-1 deitado:row-span-4 deitado:self-start border-2 border-[#5a4632] overflow-hidden" aria-hidden="true">
          <canvas #room [width]="width" [height]="height" class="block w-full"></canvas>
          <canvas #front [width]="width" [height]="height" class="absolute inset-0 w-full h-full"></canvas>
          <div class="react" [class.strain]="straining()" [class.winning]="lead() === 'muro'" [class.losing]="lead() === 'voce'">
            <app-face who="muro" [mood]="mood()" class="w-full h-full" />
          </div>
          <span class="arm-name left-2">Você ganha</span>
          <span class="arm-name right-2">Muro ganha</span>
        </div>

        <div class="relative mt-3 h-9 deitado:col-start-1 deitado:row-start-5 deitado:self-end bg-[#0d0f0c] border border-[#495845] overflow-hidden" aria-hidden="true">
          <div class="absolute inset-y-0 bg-[#495845]" [style.left.%]="50 - good / 2" [style.width.%]="good"></div>
          <div class="absolute inset-y-0" [class]="pushed() === 'cheio' ? 'bg-[#f3e3b0]' : 'bg-[#c9a45c]'" [style.left.%]="50 - full / 2" [style.width.%]="full"></div>
          <div #marker class="absolute inset-y-0 w-1.5 -ml-[3px] bg-white" style="left: 0%"></div>
        </div>

        <div class="mt-3 min-h-[4.5rem] deitado:mt-1 deitado:col-start-2 text-sm leading-relaxed" aria-live="polite">
          <p class="text-gray-400">{{ feedback() }}</p>
          <p class="mt-1 text-white">MURO: '{{ line() }}'</p>
        </div>

        @if (!result()) {
          <button #push type="button" (pointerdown)="onPress()" (click)="onClick($event)" [attr.aria-disabled]="playing() && pushed() !== null"
                  class="w-full py-4 deitado:col-start-2 deitado:row-start-5 deitado:self-end deitado:py-3 border-2 border-[#c9a45c] text-[#f3e3b0] hover:bg-[#2b3028] text-sm uppercase tracking-widest select-none touch-manipulation aria-disabled:opacity-60">
            {{ playing() ? 'Empurrar' : 'Dar a mão' }} <span class="max-lg:hidden text-gray-400 normal-case">(espaço)</span>
          </button>
        }
        <div class="flex flex-wrap justify-end gap-2 mt-3 deitado:col-span-2 deitado:mt-2">
          @if (result(); as end) {
            <button type="button" (click)="start()" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Revanche</button>
            <button type="button" (click)="finished.emit(end)"
                    class="px-4 py-2 border border-terminal-green/60 text-terminal-green hover:bg-[#2b3028] text-xs uppercase">
              Soltar a mão
            </button>
          } @else {
            <button type="button" (click)="closed.emit()" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Agora não</button>
            <button type="button" (click)="finished.emit('pulou')" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Deixar para lá</button>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    canvas { image-rendering: pixelated; }
    /* O rosto dele num círculo no canto, como num vídeo de react; a borda mostra quem está na frente. */
    .react {
      position: absolute; right: 2.5%; top: 4%; width: 21%; aspect-ratio: 1; border-radius: 50%; overflow: hidden;
      border: 3px solid #c9a45c; background: #2d241f; box-shadow: 0 3px 0 rgb(0 0 0 / 0.5); transition: border-color 0.2s;
    }
    .react.winning { border-color: #b5483a; }
    .react.losing { border-color: #8fb573; }
    .strain { animation: strain 0.28s steps(2) infinite; }
    .arm-name { position: absolute; bottom: 2px; font-size: 10px; color: #d8c3a0; letter-spacing: 1px; text-transform: uppercase; text-shadow: 1px 1px 0 #1a1512; }
    @keyframes strain { 50% { transform: translate(1px, 1px); } }
    @media (prefers-reduced-motion: reduce) { .strain { animation: none; } }
  `,
})
export class ArmWrestlingDialogComponent {
  readonly finished = output<MinigameResult>();
  /** Fechou sem decidir: o Muro continua disposto. */
  readonly closed = output<void>();

  /** Largura das faixas na barra, em %. */
  readonly full = FULL_ZONE * 100;
  readonly good = GOOD_ZONE * 100;

  private readonly state = signal(ARM_START);
  readonly playing = signal(false);
  /** O empurrão desta passada (null = ainda não empurrou). */
  readonly pushed = signal<PushQuality | null>(null);
  readonly result = computed(() => armResult(this.state()));
  /** Os dois estão fazendo força de verdade: alguém passou da metade do caminho. */
  readonly straining = computed(() => this.playing() && Math.abs(this.state().lean) > 0.25);
  /** A cara dele acompanha a mão, e ele disfarça mal. */
  readonly mood = computed<Mood>(() => {
    const { lean } = this.state();
    if (this.result()) return lean > 0 ? 'surpreso' : 'feliz';
    if (!this.playing()) return 'neutro';
    if (lean >= 0.6) return 'dor';
    if (lean >= 0.25) return 'raiva';
    return lean <= -0.4 ? 'feliz' : 'combate';
  });
  /** Quem está na frente, para a borda do círculo dele. */
  readonly lead = computed<'voce' | 'muro' | null>(() => {
    const { lean } = this.state();
    if (Math.abs(lean) < 0.25) return null;
    return lean > 0 ? 'voce' : 'muro';
  });
  readonly line = computed(() => (this.playing() || this.result() ? armLine(this.state()) : 'Cotovelo na mesa. Sem chorar.'));
  readonly feedback = computed(() => {
    const shown = this.pushed() ?? this.state().last;
    return shown ? PUSH_LABELS[shown] : 'Ele senta no chão, apoia o cotovelo na mesinha e abre a mão.';
  });

  readonly width = STAGE_W;
  readonly height = STAGE_H;

  private readonly room = viewChild.required<ElementRef<HTMLCanvasElement>>('room');
  private readonly front = viewChild.required<ElementRef<HTMLCanvasElement>>('front');
  private readonly marker = viewChild.required<ElementRef<HTMLElement>>('marker');
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');
  private readonly pushButton = viewChild<ElementRef<HTMLElement>>('push');
  private readonly sfx = inject(SfxService);
  private readonly zone = inject(NgZone);
  private frame = 0;
  private sweepStart = 0;
  private endTimer: ReturnType<typeof setTimeout> | null = null;
  private arena: ArmStage | null = null;
  private stopStage: (() => void) | null = null;

  constructor() {
    this.sfx.preload(['braco-toque', 'braco-tique', 'braco-baque', 'braco-forca-1', 'braco-forca-2', 'braco-range']);
    afterNextRender(() => {
      this.pushButton()?.nativeElement.focus();
      this.zone.runOutsideAngular(() => this.startStage());
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.frame);
      if (this.endTimer) clearTimeout(this.endTimer);
      this.stopStage?.();
    });
  }

  start(): void {
    this.state.set(ARM_START);
    this.pushed.set(null);
    this.playing.set(true);
    this.sfx.play('braco-toque', 0.6);
    this.sweepStart = performance.now();
    this.zone.runOutsideAngular(() => this.loop());
  }

  onSpace(event: Event): void {
    const button = event.target instanceof Element ? event.target.closest('button') : null;
    const dialog = this.dialog().nativeElement;
    // Os outros botões da janela seguem funcionando com espaço
    if (this.result() || (button && dialog.contains(button) && button !== this.pushButton()?.nativeElement)) return;
    event.preventDefault();
    if (!(event as KeyboardEvent).repeat) this.onPress();
  }

  /** O toque vale ao encostar; o clique só conta quando vem do teclado (Enter) ou de leitor de tela. */
  onClick(event: MouseEvent): void {
    if (event.detail === 0) this.onPress();
  }

  onPress(): void {
    if (this.result()) return;
    if (!this.playing()) {
      this.start();
      return;
    }
    if (this.pushed()) return;
    const quality = qualityAt(this.position(performance.now()));
    this.pushed.set(quality);
    this.arena?.push(quality);
    this.sfx.play(quality === 'fora' ? 'clique' : 'braco-toque', quality === 'cheio' ? 0.8 : 0.4);
    if (quality === 'cheio') this.sfx.play(this.state().sweeps % 2 ? 'braco-forca-1' : 'braco-forca-2', 0.45);
  }

  /** Esc: se já acabou, vale o resultado. */
  leave(): void {
    const end = this.result();
    if (end) this.finished.emit(end);
    else this.closed.emit();
  }

  private position(now: number): number {
    const { sweeps } = this.state();
    return markerAt((now - this.sweepStart) / sweepMs(sweeps), sweeps);
  }

  private loop(): void {
    this.frame = requestAnimationFrame(now => {
      if (now - this.sweepStart >= sweepMs(this.state().sweeps)) this.closeSweep(now);
      this.marker().nativeElement.style.left = (this.position(now) + 1) * 50 + '%';
      if (this.playing()) this.loop();
    });
  }

  private startStage(): void {
    const [room, front] = [this.room(), this.front()].map(c => c.nativeElement.getContext('2d'));
    if (!room || !front) return;
    const arena = new ArmStage();
    this.arena = arena;
    this.stopStage = runStage(() => {
      arena.drawRoom(room);
      arena.drawFront(front, this.state().lean, this.straining());
    });
  }

  private closeSweep(now: number): void {
    this.state.update(s => endSweep(s, this.pushed()));
    this.pushed.set(null);
    this.sweepStart = now;
    const end = this.result();
    if (!end) {
      this.sfx.play('braco-tique', 0.35);
      if (this.straining() && this.state().sweeps % CREAK_EVERY === 0) this.sfx.play('braco-range', 0.4);
      return;
    }
    this.playing.set(false);
    this.dialog().nativeElement.focus();
    this.arena?.slam(end === 'venceu');
    this.sfx.play('braco-baque', 0.9);
    this.endTimer = setTimeout(() => this.sfx.play(end === 'venceu' ? 'cavaco-vitoria' : 'muro-risada', 0.6), END_SOUND_MS);
  }
}
