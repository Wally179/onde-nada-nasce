import { Component, DestroyRef, effect, inject, input, untracked } from '@angular/core';
import { SettingsService } from '../../services/settings.service';

const FADE_MS = 1500;
/** Mudança de volume no meio da faixa (ex.: abaixar para o dado): rápida, mas sem degrau. */
const RAMP_MS = 350;
const AMBIENCE_DIR = '/assets/audio/ambience/';

/**
 * Toca o som ambiente da cena em loop e faz uma transição suave (crossfade) quando a cena muda.
 * O navegador só deixa tocar som depois de um clique/tecla: se o play for recusado, tenta de novo
 * na primeira interação do jogador.
 */
@Component({
  selector: 'app-ambience-player',
  standalone: true,
  template: '',
})
export class AmbiencePlayerComponent {
  /** Arquivo em /assets/audio/ambience/ (ex.: "sala.ogg"). Sem valor, o som some aos poucos. */
  readonly src = input<string | undefined>(undefined);
  /** Multiplica o volume do jogo (ex.: 0.5 para uma camada de fundo mais baixa). */
  readonly gain = input<number>(1);

  private readonly settings = inject(SettingsService);
  private current: HTMLAudioElement | null = null;
  private cancelTransition: (() => void) | null = null;
  private rampFrame = 0;
  /** Volume que já vale agora, a caminho do pedido. */
  private level = 0;
  /** Entrada da faixa atual (0 a 1), multiplicada pelo volume. */
  private fadeIn = 0;

  constructor() {
    effect(() => {
      const volume = this.targetVolume();
      untracked(() => this.rampTo(volume));
    });

    effect(() => {
      const src = this.src();
      untracked(() => this.crossfadeTo(src));
    });

    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.rampFrame);
      this.cancelTransition?.();
      stopAudio(this.current);
      this.current = null;
    });
  }

  private targetVolume(): number {
    return Math.min(1, Math.max(0, this.settings.musicVolume() * this.gain()));
  }

  private rampTo(target: number): void {
    cancelAnimationFrame(this.rampFrame);
    const from = this.level;
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - start) / RAMP_MS));
      this.level = from + (target - from) * k;
      if (this.current) this.current.volume = this.level * this.fadeIn;
      if (k < 1) this.rampFrame = requestAnimationFrame(step);
    };
    this.rampFrame = requestAnimationFrame(step);
  }

  private crossfadeTo(src: string | undefined): void {
    this.cancelTransition?.();

    const prev = this.current;
    const next = src ? createLoopingAudio(AMBIENCE_DIR + src) : null;
    this.current = next;
    this.fadeIn = 0;
    const prevVolume = prev?.volume ?? 0;

    let raf = 0;
    let cancelled = false;
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - start) / FADE_MS));
      this.fadeIn = k;
      if (next) next.volume = this.level * k;
      if (prev) prev.volume = prevVolume * (1 - k);
      if (k < 1) raf = requestAnimationFrame(step);
      else stopAudio(prev);
    };

    const retry = () => {
      next?.play().catch(() => {});
      removeRetryListeners();
    };
    const removeRetryListeners = () => {
      window.removeEventListener('pointerdown', retry);
      window.removeEventListener('keydown', retry);
    };

    next?.play().catch((err: DOMException) => {
      // só espera um clique quando o navegador bloqueou o autoplay
      if (cancelled || err.name !== 'NotAllowedError') return;
      window.addEventListener('pointerdown', retry, { once: true });
      window.addEventListener('keydown', retry, { once: true });
    });
    raf = requestAnimationFrame(step);

    this.cancelTransition = () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      removeRetryListeners();
      stopAudio(prev);
    };
  }
}

function createLoopingAudio(url: string): HTMLAudioElement {
  const audio = new Audio(url);
  audio.loop = true;
  audio.volume = 0;
  return audio;
}

function stopAudio(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  audio.pause();
  audio.src = '';
}
