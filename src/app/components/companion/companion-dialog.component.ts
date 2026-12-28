import { Component, computed, inject, input, output, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { GameService } from '../../services/game.service';
import { HudMoodService } from '../../services/hud-mood.service';
import { COMPANIONS, CompanionItem } from '../../data/companions';
import { npcProfiles } from '../../data/npcProfiles';
import { isDying } from '../../engine/chase';
import { belongingsOf, vitalsOf } from '../../engine/companion';
import { MAX_ATTRIBUTE } from '../../engine/attributes';
import { DiceStat, STAT_LABELS } from '../../engine/dice';

type Tab = 'mochila' | 'ficha' | 'antes';

const TABS: { id: Tab; label: string }[] = [
  { id: 'mochila', label: 'Mochila' },
  { id: 'ficha', label: 'Ficha' },
  { id: 'antes', label: 'Antes de tudo' },
];
const STATS = Object.keys(STAT_LABELS) as DiceStat[];

/** Quem viaja com o jogador: o que leva, como está e quem era antes do jogo. Só leitura. */
@Component({
  selector: 'app-companion-dialog',
  standalone: true,
  imports: [NgClass],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div
      class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm"
      (click)="closed.emit()"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="companion-title"
        class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[94%] max-w-3xl h-[82vh] max-lg:h-[98dvh] max-h-[620px] max-lg:max-h-none font-mono text-gray-300 flex flex-col"
        (click)="$event.stopPropagation()"
      >
        <div class="flex items-center gap-4 px-4 md:px-6 py-4 deitado:py-1 border-b-2 border-[#2b3028]">
          <img
            [src]="dying() ? mood.faceSrc(npcId(), 'dor') : mood.faceSrc(npcId())"
            alt=""
            class="w-16 h-16 deitado:w-11 deitado:h-11 shrink-0 object-cover object-top border-2 border-[#495845] bg-[#4E4A4E]"
            style="image-rendering: pixelated"
          />
          <div class="min-w-0">
            <h2 id="companion-title" class="text-xl text-[#8b9c85] font-bold uppercase tracking-widest">{{ profile().codinome }}</h2>
            <p class="text-sm text-gray-400">{{ profile().nomeReal }}, {{ profile().idade }} anos</p>
            @if (dying()) {
              <p class="text-sm font-bold text-[#ff9b9b]">Morrendo. Os cortes são finos, mas o sangue não para.</p>
            }
          </div>
        </div>

        <div class="flex border-b-2 border-[#2b3028]" role="tablist" [attr.aria-label]="'Sobre ' + profile().codinome">
          @for (t of tabs; track t.id) {
            <button
              type="button"
              role="tab"
              [id]="'companion-tab-' + t.id"
              aria-controls="companion-panel"
              [attr.aria-selected]="tab() === t.id"
              (click)="tab.set(t.id)"
              [ngClass]="tab() === t.id ? 'bg-[#2d372b] text-white' : 'text-gray-400 hover:text-white hover:bg-[#1f231d]'"
              class="flex-1 px-1 sm:px-2 py-3 deitado:py-1 text-[11px] md:text-xs uppercase tracking-wide md:tracking-widest transition-colors"
            >
              {{ t.label }}
            </button>
          }
        </div>

        <div id="companion-panel" role="tabpanel" [attr.aria-labelledby]="'companion-tab-' + tab()" class="flex-1 min-h-0">
          @switch (tab()) {
            @case ('mochila') {
              <div class="flex retrato:flex-col h-full">
                <ul class="w-1/2 border-r-2 border-[#2b3028] retrato:w-full retrato:max-h-[45%] retrato:shrink-0 retrato:border-r-0 retrato:border-b-2 overflow-y-auto p-3 space-y-1">
                  @for (item of items(); track item.name) {
                    <li>
                      <button
                        type="button"
                        (click)="selected.set(item.name)"
                        [ngClass]="{ 'bg-[#2d372b] text-white': item.name === current()?.name }"
                        class="w-full text-left px-2 md:px-3 py-2 border border-transparent hover:border-[#495845] flex items-center gap-3 text-sm"
                      >
                        <span class="w-6 shrink-0 text-center text-terminal-green text-lg" aria-hidden="true">{{ item.icon }}</span>
                        <span class="flex-1 min-w-0">{{ item.name }}</span>
                      </button>
                    </li>
                  }
                </ul>
                <div class="w-1/2 p-4 md:p-5 overflow-y-auto retrato:w-full retrato:flex-1 retrato:min-h-0">
                  @if (current(); as item) {
                    <h3 class="text-base text-white font-bold mb-3">{{ item.name }}</h3>
                    <p class="text-sm leading-relaxed mb-4">{{ item.description }}</p>
                    <p class="text-sm leading-relaxed text-[#8b9c85] border-l-2 border-[#495845] pl-3">{{ item.examine }}</p>
                  }
                </div>
              </div>
            }
            @case ('ficha') {
              <div class="h-full overflow-y-auto p-4 md:p-6 grid md:grid-cols-2 gap-6 content-start">
                <dl class="space-y-3 text-sm">
                  @for (v of vitals(); track v.label) {
                    <div>
                      <div class="flex justify-between"><dt>{{ v.label }}</dt><dd class="text-white">{{ v.value }} / {{ v.max }}</dd></div>
                      <div class="h-2 mt-1 border border-[#495845]" aria-hidden="true">
                        <div class="h-full" [ngClass]="v.color" [style.width.%]="(v.value / v.max) * 100"></div>
                      </div>
                    </div>
                  }
                </dl>
                <dl class="space-y-3 text-sm">
                  @for (s of attributes(); track s.label) {
                    <div class="flex items-center justify-between">
                      <dt>{{ s.label }}</dt>
                      <dd class="flex items-center gap-1">
                        @for (n of steps; track n) {
                          <span class="w-4 h-3 border border-[#495845]" [class.bg-[#8b9c85]]="n <= s.value" aria-hidden="true"></span>
                        }
                        <span class="w-5 text-right text-white">{{ s.value }}</span>
                      </dd>
                    </div>
                  }
                </dl>
                <dl class="md:col-span-2 space-y-3 text-sm leading-relaxed border-t-2 border-[#2b3028] pt-4">
                  <div><dt class="text-[#8b9c85]">Estuda</dt><dd>{{ sheet().course }}</dd></div>
                  <div><dt class="text-[#8b9c85]">Jeito</dt><dd>{{ sheet().manner }}</dd></div>
                  <div><dt class="text-[#8b9c85]">Medo</dt><dd>{{ sheet().fear }}</dd></div>
                </dl>
              </div>
            }
            @case ('antes') {
              <div class="h-full overflow-y-auto p-4 md:px-8 md:py-6 space-y-4 text-sm leading-relaxed">
                @for (p of sheet().before; track $index) {
                  <p>{{ p }}</p>
                }
              </div>
            }
          }
        </div>

        <div class="flex justify-end px-4 lg:px-6 py-3 deitado:py-1 border-t-2 border-[#2b3028]">
          <button
            type="button"
            (click)="closed.emit()"
            class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] transition-colors text-xs uppercase"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  `,
})
export class CompanionDialogComponent {
  private readonly game = inject(GameService);
  readonly mood = inject(HudMoodService);
  /** Id de alguém com ficha em data/companions.ts. */
  readonly npcId = input.required<string>();
  readonly closed = output<void>();

  readonly tabs = TABS;
  readonly steps = Array.from({ length: MAX_ATTRIBUTE }, (_, i) => i + 1);
  readonly tab = signal<Tab>('mochila');
  readonly selected = signal<string | null>(null);

  readonly profile = computed(() => npcProfiles[this.npcId()]);
  readonly sheet = computed(() => COMPANIONS[this.npcId()]);
  readonly items = computed(() => belongingsOf(this.game.engineState(), this.npcId()));
  readonly current = computed(() => this.items().find(i => i.name === this.selected()) ?? (this.items()[0] as CompanionItem | undefined) ?? null);

  readonly dying = computed(() => isDying(this.game.world(), this.npcId()));
  readonly vitals = computed(() => {
    const v = vitalsOf(this.game.engineState(), this.npcId());
    return [
      { label: 'Vida', value: v.hp, max: v.maxHp, color: 'bg-[#b04a4a]' },
      { label: 'Sanidade', value: v.sanity, max: 100, color: 'bg-[#4f86b8]' },
      { label: 'Fôlego', value: v.stamina, max: 100, color: 'bg-[#6f9a3c]' },
    ];
  });
  readonly attributes = computed(() => STATS.map(s => ({ label: STAT_LABELS[s], value: this.profile().atributos[s] })));
}
