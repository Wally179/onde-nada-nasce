import { Component, ElementRef, afterRenderEffect, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { GameService } from '../../services/game.service';
import { MURAL_GROUPS, MuralCard, MuralLink } from '../../data/mural';
import { stringPath } from '../../engine/mural-strings';
import { availableConclusions, confirmConclusion, linkFor, muralCards, muralLinks, setReading, unlink } from '../../engine/mural';

/** O quadro de cortiça: tocar em duas cartas liga o que tiver relação; o resto não acontece nada. */
@Component({
  selector: 'app-mural-board',
  standalone: true,
  template: `
    <div class="space-y-5">
      <!-- moldura de madeira e cortiça em pixel art; as cartas presas por alfinete e ligadas por barbante -->
      <div class="mural-quadro">
        <div #quadro class="relative grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-4 p-4">
          @for (g of groups(); track g.name) {
            <section class="space-y-4">
              <h3 class="mural-fita w-fit mx-auto px-5 py-1 text-[#12111c] text-[11px] font-bold uppercase tracking-widest">{{ g.name }}</h3>
              @for (c of g.cards; track c.id) {
                <button type="button" (click)="pick(c)" [disabled]="!!conclusion()" [attr.aria-pressed]="picked() === c.id" [attr.data-card]="c.id"
                  [class]="picked() === c.id ? 'mural-carta-ativa -translate-y-1' : 'enabled:hover:-translate-y-0.5'"
                  class="mural-carta relative block w-full text-left text-[#12111c] text-xs leading-snug px-3 pt-4 pb-3 min-h-[3.75rem] transition-transform">
                  <span aria-hidden="true" class="mural-alfinete"
                    [class.mural-alfinete-ligado]="marks()[c.id]" [class.mural-alfinete-ativo]="picked() === c.id"></span>
                  <span class="block">{{ c.text }}</span>
                  @if (marks()[c.id]; as n) {
                    <span class="absolute right-3 top-1.5 text-[10px] font-bold text-[#975142]">{{ n }}</span>
                  }
                </button>
              }
            </section>
          }
          <svg aria-hidden="true" class="absolute inset-0 w-full h-full pointer-events-none overflow-visible" fill="none" shape-rendering="crispEdges">
            @for (d of strings(); track $index) {
              <path [attr.d]="d" stroke="#2d1a16" stroke-width="3" opacity="0.5" transform="translate(2 3)" />
              <path [attr.d]="d" stroke="#c17960" stroke-width="2" />
            }
          </svg>
        </div>
      </div>

      @if (choosing(); as link) {
        <section class="border-2 border-[#b7ab78] p-3 space-y-2" aria-live="polite">
          <h3 class="text-[11px] uppercase tracking-widest text-[#b7ab78]">{{ pair(link) }}</h3>
          @for (r of link.readings; track r.id) {
            <button type="button" (click)="read(link, r.id)" class="block w-full text-left text-sm text-white p-2 border border-[#545f53] hover:bg-[#31322c]">"{{ r.text }}"</button>
          }
        </section>
      }

      <ul class="space-y-3">
        @for (l of links(); track l.link.id; let i = $index) {
          <li class="border-l-2 border-[#975142] pl-3 flex items-start gap-3">
            <span class="text-sm font-bold text-[#c17960]">{{ i + 1 }}</span>
            <div class="flex-1">
              <p class="text-xs text-gray-400">{{ pair(l.link) }}</p>
              <p class="text-sm text-white leading-relaxed">"{{ l.reading.text }}"</p>
            </div>
            @if (!conclusion()) {
              <button type="button" (click)="undo(l.link)" class="text-xs uppercase text-gray-400 underline p-2">Desligar</button>
            }
          </li>
        }
      </ul>

      @if (concluding() && !conclusion()) {
        <section #pergunta class="border-t-2 border-[#31322c] pt-4 space-y-2">
          <h3 class="text-[11px] uppercase tracking-widest text-[#b7ab78]">Você já sabe o que vai fazer?</h3>
          @for (c of options(); track c.id) {
            <button type="button" (click)="chosen.set(c.id)" [attr.aria-pressed]="selected() === c.id"
              [class]="selected() === c.id ? 'border-[#b7ab78] text-white' : 'border-[#545f53] text-gray-400'"
              class="block w-full text-left text-sm p-2 border">"{{ c.text }}"</button>
          }
          <div class="flex gap-3 pt-2">
            <button type="button" (click)="confirm()" [disabled]="!selected()" class="px-4 py-2 bg-[#545f53] text-white text-xs uppercase disabled:opacity-40">É isso</button>
            <button type="button" (click)="done.emit()" class="px-4 py-2 border border-[#545f53] text-xs uppercase">Deixa eu pensar mais</button>
          </div>
        </section>
      }
    </div>
  `,
})
export class MuralBoardComponent {
  private readonly game = inject(GameService);
  readonly concluding = input(false);
  readonly done = output<void>();

  private readonly question = viewChild<ElementRef<HTMLElement>>('pergunta');

  private readonly board = viewChild<ElementRef<HTMLElement>>('quadro');
  private readonly resized = signal(0);
  readonly strings = signal<string[]>([]);
  /** Número da ligação em cada carta, igual ao da lista abaixo do quadro. */
  readonly marks = computed(() => {
    const marks: Record<string, string> = {};
    this.links().forEach((l, i) => l.link.cards.forEach(id => marks[id] = marks[id] ? `${marks[id]} ${i + 1}` : `${i + 1}`));
    return marks;
  });

  constructor() {
    // o barbante depende de onde as cartas caíram na tela: mede depois de desenhar e quando o quadro muda de tamanho
    effect(onCleanup => {
      const board = this.board()?.nativeElement;
      if (!board) return;
      const observer = new ResizeObserver(() => this.resized.update(n => n + 1));
      observer.observe(board);
      onCleanup(() => observer.disconnect());
    });
    afterRenderEffect(() => {
      this.resized();
      const board = this.board()?.nativeElement;
      if (!board) return;
      const origin = board.getBoundingClientRect();
      const pin = (id: string) => {
        const card = board.querySelector(`[data-card="${id}"]`)?.getBoundingClientRect();
        return card && { x: Math.round(card.left - origin.left + card.width / 2), y: Math.round(card.top - origin.top), side: card.width + 16 };
      };
      this.strings.set(this.links().flatMap(l => {
        const [a, b] = l.link.cards.map(pin);
        return a && b ? [stringPath(a, b, a.side)] : [];
      }));
    });
    // no celular a pergunta abre abaixo da dobra
    effect(() => this.question()?.nativeElement.scrollIntoView({ block: 'nearest' }));
  }

  readonly picked = signal<string | null>(null);
  readonly choosing = signal<MuralLink | null>(null);
  readonly chosen = signal<string | null>(null);

  private readonly cards = computed(() => muralCards(this.game.engineState()));
  readonly groups = computed(() => MURAL_GROUPS
    .map(name => ({ name, cards: this.cards().filter(c => c.group === name) }))
    .filter(g => g.cards.length));
  readonly links = computed(() => muralLinks(this.game.engineState()));
  readonly options = computed(() => availableConclusions(this.game.engineState()));
  readonly conclusion = computed(() => this.game.world().mural.conclusion);
  /** A conclusão marcada; com uma só possível, ela já vem marcada. */
  readonly selected = computed(() => {
    const open = this.options();
    return open.find(c => c.id === this.chosen())?.id ?? (open.length === 1 ? open[0].id : null);
  });

  pick(card: MuralCard) {
    const first = this.picked();
    if (!first || first === card.id) {
      this.picked.set(first ? null : card.id);
      this.choosing.set(null);
      return;
    }
    this.picked.set(null);
    const link = linkFor(first, card.id) ?? null;
    if (link?.readings.length === 1) this.read(link, link.readings[0].id);
    else this.choosing.set(link);
  }

  pair(link: MuralLink): string {
    return link.cards.map(id => this.cards().find(c => c.id === id)?.text ?? '').join(' + ');
  }

  read(link: MuralLink, readingId: string) {
    this.game.changeMural(s => setReading(s, link.id, readingId));
    this.choosing.set(null);
  }

  undo(link: MuralLink) {
    this.game.changeMural(s => unlink(s, link.id));
  }

  confirm() {
    const id = this.selected();
    if (!id) return;
    this.game.changeMural(s => confirmConclusion(s, id));
    this.done.emit();
  }
}
