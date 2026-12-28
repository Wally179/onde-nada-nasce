import { Component, computed, inject, output } from '@angular/core';
import { GameService } from '../../services/game.service';
import { currentGoal, notebookEntries } from '../../engine/notebook';

/** O caderno do protagonista: o que fazer agora e o que cada um disse do lugar. Só leitura. */
@Component({
  selector: 'app-notebook-dialog',
  standalone: true,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm" (click)="closed.emit()">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="notebook-title"
        class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[92%] max-w-xl font-mono text-gray-300 flex flex-col max-h-[80vh] max-lg:max-h-[98dvh]"
        (click)="$event.stopPropagation()"
      >
        <h2 id="notebook-title" class="px-6 pt-5 pb-3 border-b-2 border-[#2b3028] text-xl text-[#8b9c85] font-bold uppercase tracking-widest">[ CADERNO ]</h2>

        <div class="flex-1 min-h-0 overflow-y-auto px-4 lg:px-6 py-5 space-y-6">
          <section>
            <h3 class="text-[11px] uppercase tracking-widest text-[#c9a45c] mb-2">Agora</h3>
            <p class="text-sm text-white leading-relaxed">{{ goal() }}</p>
          </section>
          <section>
            <h3 class="text-[11px] uppercase tracking-widest text-[#c9a45c] mb-3">O que disseram</h3>
            <ul class="space-y-4">
              @for (e of entries(); track e.text) {
                <li class="border-l-2 border-[#495845] pl-3">
                  <p class="text-sm text-white leading-relaxed">"{{ e.text }}"</p>
                  <p class="text-xs text-gray-400 mt-1">{{ e.who }}, {{ e.where }}</p>
                </li>
              } @empty {
                <li class="text-sm text-gray-400">Nada ainda.</li>
              }
            </ul>
          </section>
        </div>

        <div class="flex justify-end px-6 py-3 border-t-2 border-[#2b3028]">
          <button type="button" (click)="closed.emit()" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] transition-colors text-xs uppercase">Fechar</button>
        </div>
      </div>
    </div>
  `,
})
export class NotebookDialogComponent {
  private readonly game = inject(GameService);
  readonly closed = output<void>();
  readonly goal = computed(() => currentGoal(this.game.engineState()));
  readonly entries = computed(() => notebookEntries(this.game.engineState()));
}
