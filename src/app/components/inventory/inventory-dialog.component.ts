import { Component, computed, inject, output, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { GameService } from '../../services/game.service';
import { ItemDef, itemDefFor } from '../../data/items';
import { BACKPACK_SLOTS, describeUse, spaceUsed } from '../../engine/backpack';
import { isDying } from '../../engine/chase';
import { npcName } from '../../data/npcs';

/** A carta pode ser relida inteira, como na abertura. */
const LETTER_ITEM = 'Carta da Tia Maria';

const CATEGORY_LABEL: Record<ItemDef['category'], string> = {
  pista: 'Pista',
  ferramenta: 'Ferramenta',
  dinheiro: 'Dinheiro',
  arma: 'Arma',
  pessoal: 'Pessoal',
  consumivel: 'Consumível',
};

/** Mochila: lista o que o jogador carrega e deixa examinar cada item. */
@Component({
  selector: 'app-inventory-dialog',
  standalone: true,
  imports: [NgClass],
  host: { '(document:keydown.escape)': 'close.emit()' },
  template: `
    <div
      class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm"
      (click)="close.emit()"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="inventory-title"
        class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[92%] max-w-3xl font-mono text-gray-300 flex flex-col max-h-[80vh] max-lg:max-h-[98dvh] retrato:h-[98dvh]"
        (click)="$event.stopPropagation()"
      >
        <div class="flex items-center justify-between gap-3 px-4 lg:px-6 pt-5 deitado:pt-2 pb-3 deitado:pb-2 border-b-2 border-[#2b3028]">
          <h2 id="inventory-title" class="whitespace-nowrap text-lg sm:text-xl text-[#8b9c85] font-bold uppercase tracking-wide sm:tracking-widest">[ MOCHILA ]</h2>
          <span class="text-xs text-gray-400 uppercase tracking-wide lg:tracking-widest text-right">
            Espaço: {{ used() }} de {{ slots }}<br />Fichas de orelhão: {{ game.payphoneTokens() }}
          </span>
        </div>

        <div class="flex retrato:flex-col flex-1 min-h-0">
          <ul class="w-1/2 border-r-2 border-[#2b3028] retrato:w-full retrato:max-h-[42%] retrato:shrink-0 retrato:border-r-0 retrato:border-b-2 overflow-y-auto p-3 space-y-1">
            @for (item of items(); track item.name) {
              <li>
                <button
                  type="button"
                  (click)="selected.set(item.name)"
                  [ngClass]="{ 'bg-[#2d372b] text-white': item.name === current()?.name }"
                  class="w-full text-left px-3 py-2 border border-transparent hover:border-[#495845] flex items-center gap-3 text-sm"
                >
                  <span class="w-6 text-center text-terminal-green text-lg" aria-hidden="true">{{ item.icon }}</span>
                  <span class="flex-1">{{ item.name }}</span>
                </button>
              </li>
            } @empty {
              <li class="px-3 py-6 text-sm text-gray-500">Seus bolsos estão vazios.</li>
            }
          </ul>

          <div class="w-1/2 p-4 lg:p-5 overflow-y-auto retrato:w-full retrato:flex-1 retrato:min-h-0">
            @if (current(); as item) {
              <div class="flex items-center gap-3 mb-1">
                <span class="text-3xl text-terminal-green" aria-hidden="true">{{ item.icon }}</span>
                <h3 class="text-base text-white font-bold">{{ item.name }}</h3>
              </div>
              <p class="text-[10px] uppercase tracking-widest text-gray-400 mb-4">{{ categoryLabel(item) }} · {{ sizeLabel(item) }}</p>
              <p class="text-sm leading-relaxed mb-4">{{ item.description }}</p>
              @if (item.name === LETTER_ITEM) {
                <button
                  type="button"
                  (click)="rereadLetter.emit()"
                  class="mb-3 px-4 py-2 border border-terminal-green/60 text-terminal-green hover:bg-[#2b3028] text-xs uppercase tracking-widest"
                >
                  [ Reler a carta ]
                </button>
              }
              @if (item.use; as use) {
                <p class="text-xs text-[#c9a45c] mb-2">{{ describeUse(use.effects) }}</p>
                <div class="flex flex-wrap gap-2 mb-3">
                  <button
                    type="button"
                    (click)="this.use.emit({ name: item.name, who: null })"
                    class="px-4 py-2 border border-terminal-green/60 text-terminal-green hover:bg-[#2b3028] text-xs uppercase tracking-widest"
                  >
                    [ {{ use.label }} ]
                  </button>
                  @for (friend of friends(); track friend.id) {
                    <button
                      type="button"
                      (click)="this.use.emit({ name: item.name, who: friend.id })"
                      class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase tracking-widest"
                    >
                      [ Dar: {{ friend.name }} ]
                    </button>
                  }
                </div>
              }
              @if (examined().has(item.name)) {
                <p class="text-sm leading-relaxed text-[#8b9c85] border-l-2 border-[#495845] pl-3">{{ item.examine }}</p>
              } @else {
                <button
                  type="button"
                  (click)="examine(item.name)"
                  class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase tracking-widest"
                >
                  [ Examinar ]
                </button>
              }
            }
          </div>
        </div>

        <div class="flex justify-between items-center gap-3 px-4 lg:px-6 py-3 deitado:py-1 border-t-2 border-[#2b3028]">
          <span class="text-[10px] text-gray-600 max-lg:text-gray-400 uppercase max-lg:normal-case tracking-widest max-lg:tracking-normal">Use um item descrevendo a ação livre, ex.: "uso o canivete na fechadura"</span>
          <button
            type="button"
            (click)="close.emit()"
            class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] transition-colors text-xs uppercase"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  `,
})
export class InventoryDialogComponent {
  readonly game = inject(GameService);
  readonly close = output<void>();
  /** Pedido para reler a carta da tia-avó com o visual da abertura. */
  readonly rereadLetter = output<void>();
  /** Usar o item (só os que têm uso no catálogo), em si (`who` null) ou em quem viaja junto. */
  readonly use = output<{ name: string; who: string | null }>();
  readonly slots = BACKPACK_SLOTS;
  readonly describeUse = describeUse;
  readonly used = computed(() => spaceUsed(this.game.inventory()));
  /** Quem pode receber um item: está no grupo e não está morrendo (isso é com o socorro da cena). */
  readonly friends = computed(() =>
    this.game.party().filter(id => !isDying(this.game.world(), id)).map(id => ({ id, name: npcName(id) })));
  readonly LETTER_ITEM = LETTER_ITEM;

  readonly items = computed(() => this.game.inventory().map(name => itemDefFor(name, this.game.world().foundItems[name])));
  readonly selected = signal<string | null>(null);
  readonly examined = signal<ReadonlySet<string>>(new Set());

  readonly current = computed(() => {
    const items = this.items();
    return items.find(i => i.name === this.selected()) ?? (items[0] as ItemDef | undefined) ?? null;
  });

  categoryLabel(item: ItemDef): string {
    return CATEGORY_LABEL[item.category];
  }

  sizeLabel(item: ItemDef): string {
    if (!item.size) return 'no bolso';
    return item.size === 1 ? 'ocupa 1 espaço' : `ocupa ${item.size} espaços`;
  }

  examine(name: string): void {
    this.examined.update(set => new Set([...set, name]));
  }
}
