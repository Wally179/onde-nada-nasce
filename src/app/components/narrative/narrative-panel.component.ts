import { Component, input, ElementRef, viewChild, AfterViewInit, OnDestroy, effect, signal, computed } from '@angular/core';
import { LocationHeaderComponent } from './location-header.component';
import { TypewriterTextComponent } from './typewriter-text.component';
import { NgClass } from '@angular/common';

@Component({
  selector: 'app-narrative-panel',
  standalone: true,
  imports: [LocationHeaderComponent, TypewriterTextComponent, NgClass],
  host: { class: 'flex-1 overflow-hidden flex flex-col min-h-0' },
  template: `
    <div
      #container
      [class.text-tremor-1]="tremor() === 1"
      [class.text-tremor-2]="tremor() === 2"
      class="flex-grow p-4 md:p-6 overflow-y-auto space-y-3 text-xs md:text-sm leading-normal scrollbar-thin scrollbar-thumb-[#495845] scrollbar-track-transparent font-mono"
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
  readonly narrativeLog = input.required<string[]>();
  /** Sanidade baixa: 0 = texto firme, 1 = treme de vez em quando, 2 = treme mais e borra. */
  readonly tremor = input<0 | 1 | 2>(0);

  /** Quantas linhas já terminaram de aparecer; a linha nesse índice é a que está sendo datilografada. */
  readonly shownLines = signal(0);
  /** Ainda há linha sendo datilografada (a tela de jogo esconde as opções até acabar). */
  readonly isTyping = computed(() => this.shownLines() < this.narrativeLog().length);
  private initialized = false;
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
      this.narrativeLog(); // subscribe
      const el = this.containerEl()?.nativeElement;
      if (el) {
        setTimeout(() => el.scrollTop = el.scrollHeight, 0);
      }
    });
  }

  onLineDone(index: number): void {
    if (index === this.shownLines()) this.shownLines.set(index + 1);
  }

  ngAfterViewInit(): void {
    const el = this.containerEl()?.nativeElement;
    if (!el) return;

    this.observer = new MutationObserver(() => {
      const { scrollTop, scrollHeight, clientHeight } = el;
      if (scrollHeight - scrollTop - clientHeight < 300) {
        el.scrollTop = scrollHeight;
      }
    });

    this.observer.observe(el, { childList: true, subtree: true, characterData: true });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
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
