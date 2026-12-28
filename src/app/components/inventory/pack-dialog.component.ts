import { Component, computed, inject, output, signal } from '@angular/core';
import { itemDefFor } from '../../data/items';
import { BACKPACK_SLOTS, fillBackpack, packables, sizeOf, spaceUsed, togglePacked } from '../../engine/backpack';
import { GameService } from '../../services/game.service';
import { SfxService } from '../../services/sfx.service';

/** Arrumar a mochila antes de sair de casa: não cabe tudo, e o que ficar, fica. */
@Component({
  selector: 'app-pack-dialog',
  standalone: true,
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="pack-title"
           class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[94%] max-w-2xl font-mono text-gray-300 flex flex-col max-h-[90vh] max-lg:max-h-[98dvh]">
        <div class="px-4 lg:px-5 pt-5 deitado:pt-2 pb-4 deitado:pb-1 border-b-2 border-[#2b3028]">
          <h2 id="pack-title" class="text-lg sm:text-xl text-[#8b9c85] font-bold uppercase tracking-wide sm:tracking-widest">[ Arrumar a mochila ]</h2>
          <p class="text-sm text-gray-400 mt-2">Não cabe tudo. O que ficar em casa, fica.</p>
          <div class="flex items-center gap-3 mt-3" role="status">
            <span class="flex gap-1" aria-hidden="true">
              @for (slot of slots; track slot) {
                <span class="w-8 h-4 border border-[#495845] transition-colors" [class.bg-[#8b9c85]]="slot <= used()"></span>
              }
            </span>
            <span class="text-xs text-gray-400">{{ used() }} de {{ slots.length }} espaços</span>
          </div>
          <p class="text-xs text-[#c9a45c] mt-2 min-h-[1rem]" role="alert">{{ warning() }}</p>
        </div>

        <ul class="flex-1 overflow-y-auto p-3 space-y-1">
          @for (item of items; track item.name) {
            <li>
              <button type="button" (click)="toggle(item.name)" [attr.aria-pressed]="chosen().includes(item.name)"
                      [class.bg-[#2d372b]]="chosen().includes(item.name)"
                      class="w-full text-left px-3 py-2 border border-[#2b3028] hover:border-[#495845] flex items-center max-sm:flex-wrap gap-x-3 gap-y-1 text-sm">
                <span class="w-6 text-center text-terminal-green text-lg" aria-hidden="true">{{ item.icon }}</span>
                <span class="flex-1 min-w-0 max-sm:min-w-[75%]">
                  <span class="block text-white">{{ item.name }}</span>
                  <span class="block text-xs text-gray-400">{{ item.description }}</span>
                </span>
                <span class="text-xs text-gray-400 whitespace-nowrap max-sm:ml-9">{{ item.size === 1 ? '1 espaço' : item.size + ' espaços' }}</span>
                <span class="w-16 max-sm:ml-auto text-right text-xs uppercase" [class.text-terminal-green]="chosen().includes(item.name)">
                  {{ chosen().includes(item.name) ? 'Vai' : 'Fica' }}
                </span>
              </button>
            </li>
          }
        </ul>

        <div class="flex flex-wrap justify-end gap-2 px-5 py-3 border-t-2 border-[#2b3028]">
          <button type="button" (click)="fill()" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">
            Encher por mim
          </button>
          <button type="button" (click)="done.emit(chosen())"
                  class="px-4 py-2 border border-terminal-green/60 text-terminal-green hover:bg-[#2b3028] text-xs uppercase">
            Fechar a mochila
          </button>
        </div>
      </div>
    </div>
  `,
})
export class PackDialogComponent {
  private readonly game = inject(GameService);
  private readonly sfx = inject(SfxService);
  /** Os itens escolhidos. */
  readonly done = output<string[]>();

  readonly slots = Array.from({ length: BACKPACK_SLOTS }, (_, i) => i + 1);
  readonly items = packables(this.game.engineState()).map(name => ({ ...itemDefFor(name), name, size: sizeOf(name) }));
  readonly chosen = signal<string[]>(fillBackpack(this.items.map(i => i.name).filter(n => this.game.inventory().includes(n))));
  readonly used = computed(() => spaceUsed(this.chosen()));
  readonly warning = signal('');

  toggle(name: string): void {
    const next = togglePacked(this.chosen(), name);
    const full = next === this.chosen();
    this.warning.set(full ? 'O zíper não fecha. Tire alguma coisa antes.' : '');
    if (!full) this.sfx.play('papel', 0.5);
    this.chosen.set(next);
  }

  /** Completa o espaço que sobrou, sem tirar o que já foi escolhido. */
  fill(): void {
    this.warning.set('');
    this.chosen.set(fillBackpack([...this.chosen(), ...this.items.map(i => i.name)]));
  }
}
