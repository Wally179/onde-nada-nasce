import { Component, computed, inject, output } from '@angular/core';
import { NPC_NAMES } from '../../data/npcs';
import { storyPlaces } from '../../data/story';
import { chapterEndingAt, chapterSummary } from '../../engine/chapter-summary';
import { GameService } from '../../services/game.service';

/** O fim do capítulo: o que o jogador viveu, quem chegou com ele e o que ficou para outra partida. Só leitura. */
@Component({
  selector: 'app-chapter-summary-dialog',
  standalone: true,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm" (click)="closed.emit()">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="summary-title"
        class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[92%] max-w-2xl font-mono text-gray-300 flex flex-col max-h-[86vh] max-lg:max-h-[98dvh]"
        (click)="$event.stopPropagation()"
      >
        <div class="px-6 pt-5 pb-3 border-b-2 border-[#2b3028]">
          <h2 id="summary-title" class="text-base sm:text-xl text-[#8b9c85] font-bold uppercase tracking-widest">[ Fim do capítulo {{ chapter() }} ]</h2>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto px-4 lg:px-6 py-5 space-y-6 text-sm leading-relaxed">
          @if (summary().companions.length) {
            <section>
              <h3 class="text-[11px] uppercase tracking-widest text-[#c9a45c] mb-2">{{ chapter() === 1 ? 'Quem veio' : 'Quem estava com você' }}</h3>
              <ul class="space-y-1">
                @for (c of summary().companions; track c.id) {
                  <li><span class="text-white">{{ names[c.id] }}.</span> {{ c.fate }}</li>
                }
              </ul>
            </section>
          }
          <section>
            <h3 class="text-[11px] uppercase tracking-widest text-[#c9a45c] mb-2">O que você viveu ({{ summary().moments.done }} de {{ summary().moments.total }})</h3>
            <ul class="space-y-1">
              @for (m of summary().lived; track m) {
                <li class="text-white border-l-2 border-[#495845] pl-3">{{ m }}</li>
              } @empty {
                <li>Você passou depressa por tudo.</li>
              }
            </ul>
          </section>
          @if (summary().hints.length) {
            <section>
              <h3 class="text-[11px] uppercase tracking-widest text-[#c9a45c] mb-2">O que ficou para trás</h3>
              <ul class="space-y-1">
                @for (h of summary().hints; track h) {
                  <li class="border-l-2 border-[#2b3028] pl-3 text-gray-400">{{ h }}</li>
                }
              </ul>
            </section>
          }
          <p class="text-gray-400">
            Coisas examinadas: {{ summary().examined }}. {{ chapter() === 1 ? 'Frases anotadas sobre a vila' : 'Frases no caderno' }}: {{ summary().warnings }}.
          </p>
        </div>

        <div class="flex justify-end px-6 py-3 border-t-2 border-[#2b3028]">
          <button type="button" (click)="closed.emit()" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] transition-colors text-xs uppercase">Fechar</button>
        </div>
      </div>
    </div>
  `,
})
export class ChapterSummaryDialogComponent {
  private readonly game = inject(GameService);
  readonly closed = output<void>();
  readonly names = NPC_NAMES;
  readonly chapter = computed(() => chapterEndingAt(this.game.currentNodeId()) ?? 1);
  readonly summary = computed(() => chapterSummary(this.game.engineState(), storyPlaces, this.chapter()));
}
