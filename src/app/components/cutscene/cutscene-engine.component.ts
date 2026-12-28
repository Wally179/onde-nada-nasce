import { Component, input, output, signal, HostListener, OnDestroy, viewChild, computed, inject, effect, untracked } from '@angular/core';
import { SfxService } from '../../services/sfx.service';
import { CutsceneData, CutsceneSlide } from '../../types/cutscene';
import { CutsceneSlideRendererComponent } from './cutscene-slide-renderer.component';
import { AmbiencePlayerComponent } from '../audio/ambience-player.component';

type Phase = 'animating' | 'waiting' | 'transitioning';

const LETTER_CLASS = 'cutscene-letter-slide';
const SKIP_HINT_MS = 3000;
const EXIT_FADE_MS = 900;
// Volume da camada de som do slide em relação ao volume da música
const SLIDE_AMBIENT_GAIN = 0.55;
/** Enquanto a carta está na tela, o efeito de monitor (scanlines) some para o papel parecer papel. */
const NO_CRT_BODY_CLASS = 'no-crt';

@Component({
  selector: 'app-cutscene-engine',
  standalone: true,
  imports: [CutsceneSlideRendererComponent, AmbiencePlayerComponent],
  template: `
    <app-ambience-player [src]="currentSlide()?.ambientSrc" [gain]="slideAmbientGain" />

    <div class="fixed inset-0 z-[60] bg-black text-white font-mono overflow-hidden flex items-center justify-center"
         [style.opacity]="isFadingOut() ? 0 : 1"
         [style.transition]="'opacity ' + exitFadeMs + 'ms ease-in'">

      <!-- Fundo do slide: imagem escurecida, desfocada e com zoom lento; troca com crossfade -->
      @for (bg of backgrounds(); track bg.key) {
        <div class="absolute inset-0 cutscene-bg"
             [style.opacity]="bg.visible ? 1 : 0"
             [style.background-image]="'url(/assets/' + bg.src + ')'"></div>
      }
      <div class="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.35)_0%,rgba(0,0,0,0.9)_75%)] pointer-events-none"
           [style.opacity]="currentSlide()?.backgroundImage ? 1 : 0"
           style="transition: opacity 1200ms ease"></div>

      <div
        class="w-full h-full absolute inset-0 flex flex-col items-center justify-center cutscene-letter-slide-container"
        [class.cutscene-letter-enter]="isLetter() && !wasLetter()"
        [style.opacity]="isVisible() ? 1 : 0"
        [style.transition]="'opacity ' + cutscene().transitionDurationMs + 'ms ease-in-out'"
      >
        @if (currentSlide()) {
          <app-cutscene-slide-renderer
            #renderer
            [slide]="currentSlide()!"
            (onAllTextShown)="handleAllTextShown()"
          />
        }
      </div>

      @if (phase() === 'waiting') {
        <div class="absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 cutscene-text-fade pointer-events-none"
             [class]="isLetter() ? 'bottom-3 max-lg:bottom-1' : 'bottom-10 max-lg:bottom-4'">
          <span class="text-xs tracking-[0.3em] uppercase" [class]="isLetter() ? 'text-[#c9b48f]' : 'text-white/40'">Continuar</span>
          <span class="text-lg animate-bounce" [class]="isLetter() ? 'text-[#c9b48f]' : 'text-white/50'">▼</span>
        </div>
      }

      @if (cutscene().allowSkip) {
        <button
          (click)="exit($event)"
          class="absolute bottom-8 right-8 max-lg:bottom-auto max-lg:top-2 max-lg:right-2 max-lg:p-3 max-lg:text-gray-300 text-gray-500 hover:text-gray-300 text-xs tracking-widest transition-opacity duration-500 z-50"
          [style.opacity]="showSkipHint() && !isFadingOut() ? 0.7 : 0"
          [style.pointer-events]="showSkipHint() ? 'auto' : 'none'"
        >
          [ <span class="max-lg:hidden">ESC ] </span>Pular<span class="lg:hidden"> ]</span>
        </button>
      }
    </div>
  `
})
export class CutsceneEngineComponent implements OnDestroy {
  private readonly sfx = inject(SfxService);
  readonly cutscene = input.required<CutsceneData>();
  readonly cutsceneComplete = output<void>();

  readonly exitFadeMs = EXIT_FADE_MS;
  readonly slideAmbientGain = SLIDE_AMBIENT_GAIN;

  readonly currentSlideIndex = signal(0);
  readonly phase = signal<Phase>('animating');
  readonly isVisible = signal(true);
  readonly showSkipHint = signal(false);
  readonly isFadingOut = signal(false);

  /** Camadas de fundo já usadas (a última fica visível; as outras somem com crossfade). */
  readonly backgrounds = signal<{ key: number; src: string; visible: boolean }[]>([]);
  private bgKey = 0;

  private skipTimer: ReturnType<typeof setTimeout> | null = null;
  private hasExited = false;

  readonly renderer = viewChild<CutsceneSlideRendererComponent>('renderer');

  readonly currentSlide = computed<CutsceneSlide | null>(() => this.cutscene().slides[this.currentSlideIndex()] ?? null);
  readonly isLetter = computed(() => this.isLetterAt(this.currentSlideIndex()));
  /** O slide anterior também era carta (aí não repete a animação de desdobrar). */
  readonly wasLetter = computed(() => this.currentSlideIndex() > 0 && this.isLetterAt(this.currentSlideIndex() - 1));

  constructor() {
    effect(() => {
      const src = this.currentSlide()?.backgroundImage;
      const layers = untracked(this.backgrounds);
      const top = layers[layers.length - 1];
      if (top?.visible ? top.src === src : !src) return;
      const faded = layers.filter(l => l.visible).map(l => ({ ...l, visible: false })).slice(-1);
      this.backgrounds.set(src ? [...faded, { key: ++this.bgKey, src, visible: true }] : faded);
    }, { allowSignalWrites: true });

    effect(() => {
      document.body.classList.toggle(NO_CRT_BODY_CLASS, this.isLetter() && !this.isFadingOut());
    });
  }

  private isLetterAt(i: number): boolean {
    return (this.cutscene()?.slides?.[i]?.className ?? '').includes(LETTER_CLASS);
  }

  ngOnDestroy() {
    if (this.skipTimer) clearTimeout(this.skipTimer);
    document.body.classList.remove(NO_CRT_BODY_CLASS);
  }

  @HostListener('window:mousemove')
  onMouseMove() {
    if (!this.cutscene().allowSkip) return;
    this.showSkipHint.set(true);
    if (this.skipTimer) clearTimeout(this.skipTimer);
    this.skipTimer = setTimeout(() => this.showSkipHint.set(false), SKIP_HINT_MS);
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(e: KeyboardEvent) {
    if (e.code === 'Escape' && this.cutscene().allowSkip) {
      this.exit();
      return;
    }
    if (this.cutscene().allowSkip) this.onMouseMove();
    this.handleInteraction();
  }

  @HostListener('window:click')
  onClick() {
    this.handleInteraction();
  }

  handleAllTextShown() {
    this.phase.set('waiting');
  }

  handleInteraction() {
    if (this.hasExited) return;
    const p = this.phase();
    if (p === 'animating') this.renderer()?.forceRush();
    else if (p === 'waiting') this.advanceToNextSlide();
  }

  advanceToNextSlide() {
    this.phase.set('transitioning');
    this.isVisible.set(false);

    setTimeout(() => {
      const next = this.currentSlideIndex() + 1;
      if (next >= this.cutscene().slides.length) {
        this.exit();
        return;
      }
      if (this.isLetterAt(next)) this.sfx.play(this.isLetterAt(next - 1) ? 'papel' : 'carta-abrir');
      else this.sfx.play('transicao', 0.7);
      this.currentSlideIndex.set(next);
      this.phase.set('animating');
      // pequena espera para o Angular desenhar o slide novo antes do fade-in
      setTimeout(() => this.isVisible.set(true), 50);
    }, this.cutscene().transitionDurationMs);
  }

  exit(event?: Event) {
    event?.stopPropagation();
    if (this.hasExited) return;
    this.hasExited = true;
    this.isFadingOut.set(true);
    this.sfx.play('transicao', 0.6);
    setTimeout(() => this.cutsceneComplete.emit(), EXIT_FADE_MS);
  }
}
