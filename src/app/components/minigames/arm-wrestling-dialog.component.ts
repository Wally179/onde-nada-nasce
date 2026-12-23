import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, computed, inject, output, signal, viewChild } from '@angular/core';
import {
  ARM_START, FULL_ZONE, GOOD_ZONE, PUSH_LABELS, PushQuality, armLine, armResult, endSweep, markerAt, qualityAt, sweepMs,
} from '../../engine/arm-wrestling';
import { SfxService } from '../../services/sfx.service';
import type { MinigameResult } from '../../types/world';

/** Quanto os braços inclinam quando a mão encosta na mesa (graus). */
const MAX_TILT = 74;

/** Mini game: queda de braço com o Muro. Um empurrão por travessia do marcador, no ritmo. */
@Component({
  selector: 'app-arm-wrestling-dialog',
  standalone: true,
  host: { '(document:keydown.escape)': 'leave()', '(document:keydown.space)': 'onSpace($event)' },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div #dialog tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="arm-title"
           class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[94%] max-w-xl max-h-[96dvh] overflow-y-auto font-mono text-gray-300 p-5">
        <h2 id="arm-title" class="text-xl text-[#8b9c85] font-bold uppercase tracking-widest">[ Queda de braço ]</h2>
        <p class="text-sm text-gray-400 mt-2">Empurre quando o marcador passar pelo meio. Uma vez por passada.</p>

        <div class="mt-4 border-2 border-[#5a4632] bg-[#2d241f]">
          <svg viewBox="0 0 320 150" class="block w-full" shape-rendering="crispEdges" aria-hidden="true">
            <g class="arms" [style.transform]="'rotate(' + tilt() + 'deg)'">
              <polygon points="166,134 196,134 184,62 164,62" fill="#c69a7b" />
              <polygon points="186,134 196,134 184,62 178,62" fill="#a67a5e" />
              <polygon points="128,134 148,134 158,66 144,66" fill="#7d8da0" />
              <polygon points="128,134 135,134 149,66 144,66" fill="#5b6b7e" />
              <rect x="142" y="58" width="18" height="10" fill="#dfb496" />
              <rect x="146" y="38" width="20" height="22" fill="#dfb496" />
              <rect x="158" y="34" width="26" height="28" fill="#c69a7b" />
              <rect x="158" y="40" width="16" height="4" fill="#a67a5e" />
              <rect x="158" y="47" width="16" height="4" fill="#a67a5e" />
              <rect x="158" y="54" width="16" height="4" fill="#a67a5e" />
              <rect x="150" y="32" width="18" height="8" fill="#dfb496" />
            </g>
            <rect x="0" y="130" width="320" height="6" fill="#8a6a48" />
            <rect x="0" y="136" width="320" height="14" fill="#5a4632" />
            <text x="14" y="146" class="arm-name">MURO GANHA</text>
            <text x="306" y="146" text-anchor="end" class="arm-name">VOCÊ GANHA</text>
          </svg>
        </div>

        <div class="relative mt-4 h-9 bg-[#0d0f0c] border border-[#495845] overflow-hidden" aria-hidden="true">
          <div class="absolute inset-y-0 bg-[#495845]" [style.left.%]="50 - good / 2" [style.width.%]="good"></div>
          <div class="absolute inset-y-0 bg-[#c9a45c]" [style.left.%]="50 - full / 2" [style.width.%]="full"></div>
          <div #marker class="absolute inset-y-0 w-1.5 -ml-[3px] bg-white" style="left: 0%"></div>
        </div>

        <div class="mt-3 min-h-[4.5rem] text-sm leading-relaxed" aria-live="polite">
          <p class="text-gray-400">{{ feedback() }}</p>
          <p class="mt-1 text-white">MURO: '{{ line() }}'</p>
        </div>

        @if (!result()) {
          <button #push type="button" (pointerdown)="onPress()" (click)="onClick($event)" [attr.aria-disabled]="playing() && pushed() !== null"
                  class="w-full py-4 border-2 border-[#c9a45c] text-[#f3e3b0] hover:bg-[#2b3028] text-sm uppercase tracking-widest select-none touch-manipulation aria-disabled:opacity-60">
            {{ playing() ? 'Empurrar' : 'Dar a mão' }} <span class="max-lg:hidden text-gray-400 normal-case">(espaço)</span>
          </button>
        }
        <div class="flex flex-wrap justify-end gap-2 mt-3">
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
    .arms { transform-origin: 160px 132px; transition: transform 350ms ease-out; }
    .arm-name { font-size: 9px; fill: #d8c3a0; letter-spacing: 1px; }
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
  readonly tilt = computed(() => this.state().lean * MAX_TILT);
  readonly line = computed(() => (this.playing() || this.result() ? armLine(this.state()) : 'Cotovelo na mesa. Sem chorar.'));
  readonly feedback = computed(() => {
    const shown = this.pushed() ?? this.state().last;
    return shown ? PUSH_LABELS[shown] : 'Ele senta no chão, apoia o cotovelo na mesinha e abre a mão.';
  });

  private readonly marker = viewChild.required<ElementRef<HTMLElement>>('marker');
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');
  private readonly pushButton = viewChild<ElementRef<HTMLElement>>('push');
  private readonly sfx = inject(SfxService);
  private readonly zone = inject(NgZone);
  private frame = 0;
  private sweepStart = 0;

  constructor() {
    afterNextRender(() => this.pushButton()?.nativeElement.focus());
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  start(): void {
    this.state.set(ARM_START);
    this.pushed.set(null);
    this.playing.set(true);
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
    this.sfx.play(quality === 'fora' ? 'clique' : 'dado-mesa-1', quality === 'cheio' ? 0.7 : 0.4);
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

  private closeSweep(now: number): void {
    this.state.update(s => endSweep(s, this.pushed()));
    this.pushed.set(null);
    this.sweepStart = now;
    if (!this.result()) return;
    this.playing.set(false);
    this.dialog().nativeElement.focus();
    this.sfx.play('dado-parede', 0.8);
  }
}
