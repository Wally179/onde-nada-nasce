import { Component, inject, computed, output } from '@angular/core';
import { GameService } from '../../services/game.service';
import { StatusHUDItemComponent } from './status-hud-item.component';
import { npcProfiles } from '../../data/npcProfiles';
import { HudMoodService } from '../../services/hud-mood.service';
import { npcName } from '../../data/npcs';

const COMPANION_PORTRAITS: Record<string, string> = {
  mecanica: '/assets/characters/mecanica/portrait.png',
  muro: '/assets/characters/muro/portrait.png',
};

type CompanionHud = {
  id: string;
  name: string;
  portraitSrc: string;
  bodySrc: string;
  hpPercent: number;
  staminaPercent: number;
  sanityPercent: number;
};

@Component({
  selector: 'app-status-hud',
  standalone: true,
  imports: [StatusHUDItemComponent],
  template: `
    <div class="flex flex-wrap items-start gap-2 lg:flex-nowrap lg:gap-3 xl:gap-8 lg:max-w-[calc(100vw-33rem)] pointer-events-none z-50">
      <!-- Player HUD -->
      <app-status-hud-item
        [hpPercent]="hpPercent()"
        [staminaPercent]="staminaPercent()"
        [sanityPercent]="sanityPercent()"
        [portraitSrc]="mood.faceSrc(mood.playerId())"
        [bodySrc]="mood.bodySrc(mood.playerId())"
      />

      <!-- Um HUD para cada companheiro no grupo -->
      @for (c of companions(); track c.id) {
        <app-status-hud-item
          [hpPercent]="c.hpPercent"
          [staminaPercent]="c.staminaPercent"
          [sanityPercent]="c.sanityPercent"
          [portraitSrc]="c.portraitSrc"
          [bodySrc]="c.bodySrc"
          [clickable]="true"
          [clickLabel]="'Conversar com ' + c.name"
          (portraitClick)="companionClick.emit(c.id)"
        />
      }
    </div>
  `,
})
export class StatusHUDComponent {
  readonly game = inject(GameService);
  readonly mood = inject(HudMoodService);
  /** Clique no retrato de um companheiro do grupo (abre a conversa com ele). */
  readonly companionClick = output<string>();

  readonly hpPercent = computed(() => (this.game.stats().hp / this.game.stats().maxHp) * 100);
  readonly sanityPercent = computed(() => this.game.stats().sanity);
  readonly staminaPercent = computed(() => this.game.stats().stamina);

  readonly companions = computed<CompanionHud[]>(() =>
    this.game.party().map(id => {
      const attrs = npcProfiles[id]?.atributos;
      const harm = this.game.world().companionHarm[id] ?? { hp: 0, sanity: 0 };
      return {
        id,
        name: npcName(id),
        portraitSrc: this.mood.hasHud(id) ? this.mood.faceSrc(id) : (COMPANION_PORTRAITS[id] ?? ''),
        bodySrc: this.mood.bodySrc(id),
        hpPercent: attrs ? (Math.max(0, attrs.hp - harm.hp) / attrs.maxHp) * 100 : 0,
        staminaPercent: attrs?.stamina ?? 0,
        sanityPercent: Math.max(0, (attrs?.sanity ?? 0) - harm.sanity),
      };
    }),
  );
}
