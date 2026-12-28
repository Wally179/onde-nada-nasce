import { Component, input, ElementRef, viewChild, AfterViewInit, OnDestroy, effect, signal, computed, untracked } from '@angular/core';
import { LocationHeaderComponent } from './location-header.component';
import { TypewriterTextComponent } from './typewriter-text.component';
import { NgClass } from '@angular/common';

/** Respiro acima do começo do texto novo. */
const FRESH_TEXT_MARGIN_PX = 12;

@Component({
  selector: 'app-narrative-panel',
  standalone: true,
  imports: [LocationHeaderComponent, TypewriterTextComponent, NgClass],
  host: { class: 'flex-1 max-lg:flex-none lg:overflow-hidden flex flex-col min-h-0' },
  template: `
    <div
      #container
      [class.text-tremor-1]="tremor() === 1"
      [class.text-tremor-2]="tremor() === 2"
      class="flex-grow p-3 lg:p-6 lg:overflow-y-auto space-y-3 text-base lg:text-sm leading-normal scrollbar-thin scrollbar-thumb-[#495845] scrollbar-track-transparent font-mono"
    >
      <app-location-header [location]="location()" />

      <!-- Uma linha por vez: a próxima só começa a ser datilografada quando a anterior termina -->
      @for (log of narrativeLog(); track $index) {
        @if ($index <= shownLines()) {
          <p [ngClass]="getColorClass(log)" class="whitespace-pre-wrap">
            <app-typewriter-text
              [text]="log"
              [animate]="$index === shownLines()"
              [delayMs]="15"
              (complete)="onLineDone($index)"
            />
          </p>
        }
      }
    </div>
  `,
})
export class NarrativePanelComponent implements AfterViewInit, OnDestroy {
  readonly location = input.required<string>();
  readonly narrativeLog = input<string[]>([]);
  /** Sanidade baixa: 0 = texto firme, 1 = treme de vez em quando, 2 = treme mais e borra. */
  readonly tremor = input<0 | 1 | 2>(0);

  /** Quantas linhas já terminaram de aparecer; a linha nesse índice é a que está sendo datilografada. */
  readonly shownLines = signal(0);
  /** Ainda há linha sendo datilografada (a tela de jogo esconde as opções até acabar). */
  readonly isTyping = computed(() => this.shownLines() < this.narrativeLog().length);
  private initialized = false;
  /** Primeira linha do trecho mais novo, e quantas linhas já tinham chegado. */
  private freshFrom = 0;
  private knownLines = 0;
  private following = true;
  private containerEl = viewChild<ElementRef<HTMLDivElement>>('container');
  private observer: MutationObserver | null = null;

  constructor() {
    effect(() => {
      const length = this.narrativeLog().length;
      // Ao abrir um save, só a última linha é datilografada; o histórico aparece pronto.
      if (!this.initialized) {
        this.initialized = true;
        this.shownLines.set(Math.max(0, length - 1));
      } else if (this.shownLines() > length) {
        this.shownLines.set(length); // narrativa reiniciada (novo jogo)
      }
    });

    // Auto-scroll when log changes
    effect(() => {
      const length = this.narrativeLog().length;
      const el = this.containerEl()?.nativeElement;
      if (!el) return;
      // linhas que chegam durante a leitura das anteriores fazem parte do mesmo trecho
      if (untracked(this.shownLines) >= this.knownLines) {
        // ao abrir uma partida guardada, o histórico já foi lido: o novo é a última linha
        this.freshFrom = Math.max(0, this.knownLines ? Math.min(this.knownLines, length - 1) : length - 1);
      }
      this.knownLines = length;
      this.following = true;
      setTimeout(() => this.sharedScroller() ? this.follow() : el.scrollTop = el.scrollHeight, 0);
    });
  }

  onLineDone(index: number): void {
    if (index === this.shownLines()) this.shownLines.set(index + 1);
  }

  ngAfterViewInit(): void {
    const el = this.containerEl()?.nativeElement;
    if (!el) return;

    this.observer = new MutationObserver(() => {
      if (this.sharedScroller()) return this.follow();
      const { scrollTop, scrollHeight, clientHeight } = el;
      if (scrollHeight - scrollTop - clientHeight < 300) {
        el.scrollTop = scrollHeight;
      }
    });

    this.sharedScrollerEvents(true);
    this.observer.observe(el, { childList: true, subtree: true, characterData: true });
  }

  /** Em tela pequena quem rola é o painel inteiro (texto e opções juntos), não só o texto. */
  private sharedScroller(): HTMLElement | null {
    const el = this.containerEl()?.nativeElement;
    return el && getComputedStyle(el).overflowY === 'visible' ? el.parentElement!.parentElement : null;
  }

  /** Acompanha o texto novo, sem empurrar o começo dele para fora da tela antes de ser lido. */
  private follow(): void {
    const el = this.containerEl()?.nativeElement;
    const scroller = this.sharedScroller();
    if (!el || !scroller || !this.following) return;
    const fresh = el.querySelectorAll('p')[this.freshFrom];
    if (!fresh) return;
    const top = scroller.scrollTop - scroller.getBoundingClientRect().top;
    const start = fresh.getBoundingClientRect().top + top - FRESH_TEXT_MARGIN_PX;
    const end = el.getBoundingClientRect().bottom + top - scroller.clientHeight;
    scroller.scrollTop = Math.max(0, Math.min(start, end));
  }

  /** O jogador rolou com o dedo ou a roda: para de acompanhar até chegar texto novo. */
  readonly stopFollowing = () => { this.following = false; };

  ngOnDestroy(): void {
    this.sharedScrollerEvents(false);
    this.observer?.disconnect();
  }

  private sharedScrollerEvents(on: boolean): void {
    const scroller = this.containerEl()?.nativeElement.parentElement?.parentElement;
    for (const event of ['touchmove', 'wheel'] as const) {
      if (on) scroller?.addEventListener(event, this.stopFollowing, { passive: true });
      else scroller?.removeEventListener(event, this.stopFollowing);
    }
  }

  getColorClass(log: string): string {
    if (!log) return 'opacity-90';
    if (log.startsWith('> ')) return 'text-terminal-blue font-bold opacity-100';
    if (log.startsWith('[-') || log.includes('Item perdido')) return 'text-terminal-red font-bold opacity-100';
    if (log.startsWith('[+') || log.includes('Item obtido') || log.includes('novo caminho')) return 'text-terminal-green font-bold opacity-100';
    if (log.startsWith('[')) return 'text-[#8b9c85] font-bold opacity-100';
    return 'opacity-90';
  }
}
