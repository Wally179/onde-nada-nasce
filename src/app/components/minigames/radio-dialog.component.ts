import { Component, DestroyRef, computed, inject, output, signal } from '@angular/core';
import { FM_MAX, FM_MIN, FM_START, FM_STEP, HOLD_MS, commentFor, isTuned, nearestStation } from '../../engine/radio';
import { RadioAudio } from '../../services/radio-audio';
import { SettingsService } from '../../services/settings.service';
import type { MinigameResult } from '../../types/world';

const SIGNAL_BARS = 8;
const SCALE_MARKS = [88, 92, 96, 100, 104, 108];

/** Mini game: girar o botão do rádio da Mecânica até a estação dela pegar limpa. */
@Component({
  selector: 'app-radio-dialog',
  standalone: true,
  host: { '(document:keydown.escape)': 'leave()' },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="radio-title"
           class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[94%] max-w-xl font-mono text-gray-300 p-5">
        <h2 id="radio-title" class="text-xl text-[#8b9c85] font-bold uppercase tracking-widest">[ O rádio dela ]</h2>
        <p class="text-sm text-gray-400 mt-2">Gire até achar a estação da Mecânica e segure ali.</p>

        <div class="mt-5 border-2 border-[#5a4632] bg-[#2d241f] p-4">
          <div class="bg-[#e4c98a] text-[#2d1f10] px-3 py-3">
            <div class="flex items-end justify-between gap-3">
              <span class="text-3xl font-bold tabular-nums">{{ freq().toFixed(1) }}<span class="text-sm ml-1">FM</span></span>
              <span class="flex items-end gap-1 h-6" aria-hidden="true">
                @for (bar of bars; track bar) {
                  <span class="w-2 border border-[#2d1f10]" [style.height.%]="25 + bar * 9" [class.bg-[#2d1f10]]="bar <= level()"></span>
                }
              </span>
            </div>
            <div class="flex justify-between text-[11px] mt-2" aria-hidden="true">
              @for (mark of marks; track mark) { <span>{{ mark }}</span> }
            </div>
          </div>
          <input type="range" class="w-full mt-4 h-8 accent-[#c9a45c] cursor-pointer" aria-label="Botão de sintonia"
                 [min]="min" [max]="max" [step]="step" [value]="freq()" [disabled]="found()"
                 [attr.aria-valuetext]="freq().toFixed(1) + ' FM'" (input)="turn($event)" />
        </div>

        <div class="mt-4 min-h-[5.5rem] text-sm leading-relaxed" aria-live="polite">
          <p class="text-gray-400">{{ heard() }}</p>
          <p class="mt-2 text-white">MECÂNICA: '{{ comment() }}'</p>
        </div>

        <div class="flex flex-wrap justify-end gap-2 mt-3">
          @if (found()) {
            <button type="button" (click)="finished.emit('venceu')"
                    class="px-4 py-2 border border-terminal-green/60 text-terminal-green hover:bg-[#2b3028] text-xs uppercase">
              Ouvir até o fim
            </button>
          } @else {
            <button type="button" (click)="closed.emit()" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">
              Agora não
            </button>
            <button type="button" (click)="finished.emit('pulou')" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">
              Deixar com ela
            </button>
          }
        </div>
      </div>
    </div>
  `,
})
export class RadioDialogComponent {
  readonly finished = output<MinigameResult>();
  /** Fechou sem decidir: o rádio continua lá. */
  readonly closed = output<void>();

  readonly min = FM_MIN;
  readonly max = FM_MAX;
  readonly step = FM_STEP;
  readonly marks = SCALE_MARKS;
  readonly bars = Array.from({ length: SIGNAL_BARS }, (_, i) => i + 1);

  readonly freq = signal(FM_START);
  readonly found = signal(false);
  private readonly near = computed(() => nearestStation(this.freq()));
  readonly level = computed(() => {
    const near = this.near();
    return near && near.station.kind !== 'nada' ? Math.round(near.signal * SIGNAL_BARS) : 0;
  });
  readonly heard = computed(() => {
    const near = this.near();
    if (!near) return 'Chiado.';
    return near.signal === 1 ? near.station.line : 'Alguma coisa por baixo do chiado...';
  });
  readonly comment = computed(() => commentFor(this.freq()));

  private readonly audio = new RadioAudio(inject(SettingsService).sfxVolume());
  private holdTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.audio.tune(this.freq());
    inject(DestroyRef).onDestroy(() => {
      this.clearHold();
      this.audio.stop();
    });
  }

  /** Esc: se a estação já pegou, vale como ouvida. */
  leave(): void {
    if (this.found()) this.finished.emit('venceu');
    else this.closed.emit();
  }

  turn(event: Event): void {
    const freq = Number((event.target as HTMLInputElement).value);
    this.freq.set(freq);
    this.audio.tune(freq);
    this.clearHold();
    if (isTuned(freq)) this.holdTimer = setTimeout(() => this.found.set(true), HOLD_MS);
  }

  private clearHold(): void {
    if (this.holdTimer) clearTimeout(this.holdTimer);
    this.holdTimer = null;
  }
}
