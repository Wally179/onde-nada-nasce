import { Component, ElementRef, afterNextRender, inject, output, signal, viewChild } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

/** "Cheia de Manias" no canal oficial do Raça Negra. */
const VIDEO_ID = 'uJz0F36TGoc';
const PLAYER_ORIGIN = 'https://www.youtube-nocookie.com';
const PLAYING = 1;
const PAUSED = 2;
const ENDED = 0;

/** O vídeo da música ao lado do rádio. Regra do YouTube: player visível, com 200x200 ou mais e nada por cima. */
@Component({
  selector: 'app-radio-video',
  standalone: true,
  host: { class: 'block', '(window:message)': 'onMessage($event)' },
  template: `
    <iframe #player [src]="src" (load)="listen()" title="Raça Negra, Cheia de Manias, no YouTube"
            class="block w-full aspect-video min-h-[200px] border-2 border-[#5a4632] bg-black"
            allow="autoplay; encrypted-media; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe>
    <div class="flex flex-wrap items-center justify-between gap-2 mt-2">
      <p class="text-xs text-gray-400" aria-live="polite">
        @if (failed()) { O vídeo não abriu aqui, então o rádio continua. <a [href]="link" target="_blank" rel="noopener" class="underline text-[#f3e3b0]">Abrir no YouTube</a> }
        @else { Raça Negra, no canal oficial deles. }
      </p>
      <button #back type="button" (click)="closed.emit()" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Voltar ao rádio</button>
    </div>
  `,
})
export class RadioVideoComponent {
  readonly closed = output<void>();
  /** true só quando o vídeo toca de verdade; se não abrir, o rádio continua. */
  readonly playing = output<boolean>();

  readonly link = `https://www.youtube.com/watch?v=${VIDEO_ID}`;
  /** O dono só libera o vídeo em endereços com nome (localhost, um site); pelo número do IP ele recusa. */
  readonly failed = signal(false);
  readonly src = inject(DomSanitizer).bypassSecurityTrustResourceUrl(`${PLAYER_ORIGIN}/embed/${VIDEO_ID}?autoplay=1&playsinline=1&rel=0&enablejsapi=1`);
  private readonly player = viewChild.required<ElementRef<HTMLIFrameElement>>('player');
  private readonly back = viewChild.required<ElementRef<HTMLElement>>('back');

  constructor() {
    afterNextRender(() => this.back().nativeElement.focus());
  }

  /** Pede ao player para avisar quando toca, para ou falha. */
  listen(): void {
    this.player().nativeElement.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: VIDEO_ID, channel: 'widget' }), PLAYER_ORIGIN);
  }

  onMessage(event: MessageEvent): void {
    if (event.origin !== PLAYER_ORIGIN || event.source !== this.player().nativeElement.contentWindow) return;
    const message = this.parse(event.data);
    if (message?.event === 'onError') {
      this.failed.set(true);
      this.playing.emit(false);
      return;
    }
    const state = message?.event === 'onStateChange' ? message.info : (message?.info as { playerState?: unknown } | null)?.playerState;
    if (state === PLAYING) this.playing.emit(true);
    else if (state === PAUSED || state === ENDED) this.playing.emit(false);
  }

  private parse(data: unknown): { event?: string; info?: unknown } | null {
    if (typeof data !== 'string') return null;
    try {
      return JSON.parse(data);
    } catch {
      return null; // aviso que não é do player
    }
  }
}
