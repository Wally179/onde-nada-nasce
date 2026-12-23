import { Component, DestroyRef, ElementRef, Injector, NgZone, afterNextRender, computed, inject, output, signal, viewChild } from '@angular/core';
import { FM_MAX, FM_MIN, FM_START, FM_STEP, HOLD_MS, ANNOUNCER_LINES, SONG_LINE, commentFor, isTuned, nearestStation } from '../../engine/radio';
import { RadioAudio } from '../../services/radio-audio';
import { SettingsService } from '../../services/settings.service';
import { SfxService } from '../../services/sfx.service';
import type { MinigameResult } from '../../types/world';
import { FaceComponent, Mood } from './face.component';
import { STAGE_H, STAGE_W, runStage } from './pixel-stage';
import { RadioStage } from './radio-stage';
import { RadioVideoComponent } from './radio-video.component';

/** Tempo de cada fala do locutor antes da música. */
const LINE_MS = 4200;
/** Intervalo mínimo entre os estalinhos do botão. */
const DIAL_CLICK_MS = 55;
const NEAR_SIGNAL = 0.35;

/** Mini game: girar o botão do rádio da Mecânica até a estação dela pegar limpa. */
@Component({
  selector: 'app-radio-dialog',
  standalone: true,
  imports: [FaceComponent, RadioVideoComponent],
  host: { '(document:keydown.escape)': 'leave()' },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="radio-title"
           class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[94%] max-h-[96dvh] overflow-y-auto font-mono text-gray-300 p-4 lg:p-5"
           [class]="video() ? 'max-w-5xl' : 'max-w-2xl'">
        <h2 id="radio-title" class="text-xl text-[#8b9c85] font-bold uppercase tracking-widest">[ O rádio dela ]</h2>
        <p class="text-sm text-gray-400 mt-1">Gire até achar a estação da Mecânica e segure ali.</p>

        <div class="mt-3 grid gap-4" [class.lg:grid-cols-2]="video()">
          <div>
            <canvas #stage [width]="width" [height]="height" class="block w-full border-2 border-[#5a4632] [image-rendering:pixelated]" aria-hidden="true"></canvas>
            <div class="flex items-center gap-3 mt-2">
              <span class="text-2xl font-bold tabular-nums text-[#e4c98a] whitespace-nowrap">{{ freq().toFixed(1) }}<span class="text-xs ml-1">FM</span></span>
              <input type="range" class="w-full h-8 accent-[#c9a45c] cursor-pointer" aria-label="Botão de sintonia"
                     [min]="min" [max]="max" [step]="step" [value]="freq()" [disabled]="found()"
                     [attr.aria-valuetext]="freq().toFixed(1) + ' FM'" (input)="turn($event)" />
            </div>
          </div>
          @if (video()) {
            <app-radio-video (playing)="onVideo($event)" (closed)="closeVideo()" />
          }
        </div>

        <div class="mt-3 flex gap-3 min-h-[5.5rem] text-sm leading-relaxed">
          <app-face who="mecanica" [mood]="mood()" class="w-16 h-16 shrink-0 bg-[#0d0f0c] border border-[#2b3028]" />
          <div aria-live="polite">
            <p class="text-gray-400">{{ heard() }}</p>
            <p class="mt-1 text-white">MECÂNICA: '{{ comment() }}'</p>
          </div>
        </div>

        <div class="flex flex-wrap justify-end gap-2 mt-3">
          @if (found()) {
            @if (!video()) {
              <button #openButton type="button" (click)="openVideo()" class="px-4 py-2 border border-[#c9a45c] text-[#f3e3b0] hover:bg-[#2b3028] text-xs uppercase">
                Ouvir Cheia de Manias (YouTube)
              </button>
            }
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
  /** O vídeo da música começou ou parou: a trilha da cena acompanha. */
  readonly videoPlaying = output<boolean>();

  readonly width = STAGE_W;
  readonly height = STAGE_H;
  readonly min = FM_MIN;
  readonly max = FM_MAX;
  readonly step = FM_STEP;

  readonly freq = signal(FM_START);
  readonly found = signal(false);
  readonly video = signal(false);
  /** Fala do locutor na tela (null = já é a música). */
  private readonly line = signal<number | null>(null);
  private readonly near = computed(() => nearestStation(this.freq()));
  private readonly signalNow = computed(() => this.near()?.signal ?? 0);
  readonly heard = computed(() => {
    const near = this.near();
    const line = this.line();
    if (this.found()) return line === null ? SONG_LINE : ANNOUNCER_LINES[line];
    if (!near) return 'Chiado.';
    return near.signal === 1 ? near.station.line : 'Alguma coisa por baixo do chiado...';
  });
  readonly comment = computed(() => commentFor(this.freq()));
  readonly mood = computed<Mood>(() => {
    if (this.found()) return this.line() === null ? 'feliz' : 'neutro';
    const near = this.near();
    if (!near) return 'neutro';
    if (near.station.kind === 'musica') return near.signal > NEAR_SIGNAL ? 'surpreso' : 'neutro';
    return near.signal < 1 ? 'neutro' : near.station.kind === 'nada' ? 'medo' : 'cansado';
  });

  private readonly stage = viewChild.required<ElementRef<HTMLCanvasElement>>('stage');
  private readonly openButton = viewChild<ElementRef<HTMLElement>>('openButton');
  private readonly injector = inject(Injector);
  private readonly sfx = inject(SfxService);
  private readonly audio = new RadioAudio(inject(SettingsService).sfxVolume());
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private lineTimer: ReturnType<typeof setTimeout> | null = null;
  private stopStage: (() => void) | null = null;
  private lastClick = 0;

  constructor() {
    this.audio.tune(this.freq());
    this.sfx.preload(['radio-dial', 'radio-pega']);
    const zone = inject(NgZone);
    afterNextRender(() => {
      this.videoPlaying.emit(false);
      zone.runOutsideAngular(() => this.startStage());
    });
    inject(DestroyRef).onDestroy(() => {
      this.clearHold();
      if (this.lineTimer) clearTimeout(this.lineTimer);
      this.stopStage?.();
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
    this.clickDial();
    this.clearHold();
    if (isTuned(freq)) this.holdTimer = setTimeout(() => this.lock(), HOLD_MS);
  }

  openVideo(): void {
    this.video.set(true);
  }

  onVideo(playing: boolean): void {
    this.audio.mute(playing);
    this.videoPlaying.emit(playing);
  }

  closeVideo(): void {
    this.video.set(false);
    this.onVideo(false);
    afterNextRender(() => this.openButton()?.nativeElement.focus(), { injector: this.injector });
  }

  private startStage(): void {
    const ctx = this.stage().nativeElement.getContext('2d');
    if (!ctx) return;
    const radio = new RadioStage();
    this.stopStage = runStage(() => radio.draw(ctx, {
      freq: this.freq(), signal: this.signalNow(), loudness: this.audio.loudness(), playing: this.audio.playingMusic,
    }));
  }

  /** A estação pegou: o locutor fala e depois a música entra do começo. */
  private lock(): void {
    this.found.set(true);
    this.sfx.play('radio-pega', 0.6);
    this.audio.announce(true);
    this.say(0);
  }

  private say(line: number): void {
    if (line >= ANNOUNCER_LINES.length) {
      this.line.set(null);
      this.audio.restartSong();
      this.audio.announce(false);
      return;
    }
    this.line.set(line);
    this.lineTimer = setTimeout(() => this.say(line + 1), LINE_MS);
  }

  private clickDial(): void {
    const now = performance.now();
    if (now - this.lastClick < DIAL_CLICK_MS) return;
    this.lastClick = now;
    this.sfx.play('radio-dial', 0.35);
  }

  private clearHold(): void {
    if (this.holdTimer) clearTimeout(this.holdTimer);
    this.holdTimer = null;
  }
}
