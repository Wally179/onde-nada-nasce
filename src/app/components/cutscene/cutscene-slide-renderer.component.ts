import { Component, input, output, signal, effect, OnDestroy, inject } from '@angular/core';
import { SfxService } from '../../services/sfx.service';
import { CutsceneSlide } from '../../types/cutscene';

/** Pedaço de uma linha: texto comum ou destaque (trecho entre *asteriscos* no roteiro). */
interface Segment {
  text: string;
  marked: boolean;
}

interface RenderedLine {
  segments: Segment[];
  className?: string;
}

/** Quebra "terá que temer *nada*." em pedaços, sem os asteriscos. */
function parseSegments(content: string): Segment[] {
  return content
    .split(/(\*[^*]+\*)/g)
    .filter(part => part.length > 0)
    .map(part => (part.startsWith('*') && part.endsWith('*') && part.length > 2
      ? { text: part.slice(1, -1), marked: true }
      : { text: part, marked: false }));
}

/** Os primeiros `count` caracteres visíveis da linha, mantendo os destaques. */
function takeVisible(segments: Segment[], count: number): Segment[] {
  const out: Segment[] = [];
  let left = count;
  for (const seg of segments) {
    if (left <= 0) break;
    out.push({ text: seg.text.slice(0, left), marked: seg.marked });
    left -= seg.text.length;
  }
  return out;
}

const visibleLength = (segments: Segment[]) => segments.reduce((n, s) => n + s.text.length, 0);

// Datilografia: tempo por caractere e de quantos em quantos toca a tecla
const CHAR_MS = 22;
const SPACE_MS = 12;
const KEY_SOUND_EVERY = 3;

@Component({
  selector: 'app-cutscene-slide-renderer',
  standalone: true,
  host: { '[class]': 'hostClasses()' },
  template: `
    <div class="flex flex-col justify-center w-full h-full py-8" [class]="columnClass()">
      @for (line of renderedLines(); track $index) {
        <div class="min-h-[1.4em] mb-1 {{ line.className || '' }} {{ effectClass() }}">
          @for (seg of line.segments; track $index) {
            <span [class.cutscene-nada]="seg.marked">{{ seg.text }}</span>
          }
        </div>
      }

      @if (typingLine(); as line) {
        <div class="min-h-[1.4em] mb-1 {{ line.className || '' }}">
          @for (seg of line.segments; track $index) {
            <span [class.cutscene-nada]="seg.marked">{{ seg.text }}</span>
          }
          <span class="inline-block w-[2px] h-[1em] bg-white/70 ml-[2px] align-middle animate-pulse"></span>
        </div>
      }
    </div>
  `,
})
export class CutsceneSlideRendererComponent implements OnDestroy {
  private readonly sfx = inject(SfxService);
  readonly slide = input.required<CutsceneSlide>();
  readonly onAllTextShown = output<void>();

  readonly renderedLines = signal<RenderedLine[]>([]);
  readonly typingLine = signal<RenderedLine | null>(null);

  private activeInstance = 0;
  private isRushing = false;

  hostClasses() {
    const s = this.slide();
    const alignClass = { left: 'text-left', center: 'text-center', right: 'text-right' }[s.alignment] || 'text-center';
    return `w-full h-full block flex flex-col justify-center ${alignClass} ${s.className || ''}`;
  }

  /** Narração numa coluna central de leitura confortável; a carta usa o próprio papel. */
  columnClass() {
    return this.isLetter() ? 'px-4' : 'px-5 md:px-8 mx-auto max-w-[72ch] text-lg md:text-xl leading-relaxed text-gray-200';
  }

  private isLetter() {
    return (this.slide().className ?? '').includes('cutscene-letter-slide');
  }

  effectClass() {
    const eff = this.slide().effect;
    if (eff === 'fade') return 'cutscene-text-fade';
    if (eff === 'glitch') return 'cutscene-glitch';
    return '';
  }

  constructor() {
    effect(() => {
      this.slide();
      this.activeInstance++;
      this.isRushing = false;
      this.renderedLines.set([]);
      this.typingLine.set(null);
      this.runAnimation(this.activeInstance);
    }, { allowSignalWrites: true });
  }

  ngOnDestroy() {
    this.activeInstance = -1; // interrompe a animação em andamento
  }

  /** Chamado pelo motor quando o jogador clica: mostra o resto do slide de uma vez. */
  public forceRush() {
    this.isRushing = true;
  }

  private sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private toLine(index: number): RenderedLine {
    const line = this.slide().lines[index];
    return { segments: parseSegments(line.content), className: line.className };
  }

  private rushAllRemaining(instanceId: number, fromIndex: number, completed: RenderedLine[]) {
    if (this.activeInstance !== instanceId) return;
    const remaining = this.slide().lines.slice(fromIndex).map((_, i) => this.toLine(fromIndex + i));
    this.typingLine.set(null);
    this.renderedLines.set([...completed, ...remaining]);
    this.onAllTextShown.emit();
  }

  /** Espera `ms`, mas para se o slide mudou ou o jogador apressou. Devolve false para interromper. */
  private async wait(ms: number, instanceId: number): Promise<boolean> {
    const start = Date.now();
    while (Date.now() - start < ms) {
      if (this.activeInstance !== instanceId || this.isRushing) return false;
      await this.sleep(30);
    }
    return this.activeInstance === instanceId && !this.isRushing;
  }

  private async typeLine(line: RenderedLine, instanceId: number): Promise<boolean> {
    const total = visibleLength(line.segments);
    const plain = line.segments.map(s => s.text).join('');
    for (let j = 0; j <= total; j++) {
      if (this.activeInstance !== instanceId || this.isRushing) return false;
      this.typingLine.set({ segments: takeVisible(line.segments, j), className: line.className });
      if (j < total) {
        const char = plain[j];
        if (char !== ' ' && j % KEY_SOUND_EVERY === 0) this.sfx.play('tecla', 0.3);
        await this.sleep(char === ' ' ? SPACE_MS : CHAR_MS);
      }
    }
    return true;
  }

  private async runAnimation(instanceId: number) {
    const s = this.slide();
    const completed: RenderedLine[] = [];

    for (let i = 0; i < s.lines.length; i++) {
      if (this.activeInstance !== instanceId) return;
      const raw = s.lines[i];
      const line = this.toLine(i);

      const waited = !raw.delayMs || (await this.wait(raw.delayMs, instanceId));
      const typed = waited && (s.effect !== 'typewriter' || !raw.content || (await this.typeLine(line, instanceId)));
      if (this.activeInstance !== instanceId) return;
      if (!typed) {
        this.rushAllRemaining(instanceId, i, completed);
        return;
      }

      this.typingLine.set(null);
      completed.push(line);
      this.renderedLines.set([...completed]);
    }

    if (this.activeInstance !== instanceId) return;
    this.typingLine.set(null);
    this.onAllTextShown.emit();
  }
}
