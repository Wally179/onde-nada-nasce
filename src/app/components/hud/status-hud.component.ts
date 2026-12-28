import { Component, inject, computed, output } from '@angular/core';
import { GameService } from '../../services/game.service';
import { StatusHUDItemComponent } from './status-hud-item.component';
import { HudMoodService } from '../../services/hud-mood.service';
import { npcName } from '../../data/npcs';
import { isDying } from '../../engine/chase';
import { vitalsOf } from '../../engine/companion';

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
  dying: boolean;
};

@Component({
  selector: 'app-status-hud',
  standalone: true,
  imports: [StatusHUDItemComponent],
  template: `
    <div class="flex items-start gap-2 lg:flex-nowrap lg:gap-3 xl:gap-8 lg:max-w-[calc(100vw-33rem)] pointer-events-none z-50">
      <!-- Player HUD -->
      <app-status-hud-item
        class="max-lg:flex-1 max-lg:min-w-0 max-lg:max-w-[220px]"
        [hpPercent]="hpPercent()"
        [staminaPercent]="staminaPercent()"
        [sanityPercent]="sanityPercent()"
        [portraitSrc]="mood.faceSrc(mood.playerId())"
        [bodySrc]="mood.bodySrc(mood.playerId())"
      />

      <!-- Um HUD para cada companheiro no grupo -->
      @for (c of companions(); track c.id) {
        <app-status-hud-item
        class="max-lg:flex-1 max-lg:min-w-0 max-lg:max-w-[220px]"
          [hpPercent]="c.hpPercent"
          [staminaPercent]="c.staminaPercent"
          [sanityPercent]="c.sanityPercent"
          [portraitSrc]="c.portraitSrc"
          [bodySrc]="c.bodySrc"
          [dying]="c.dying"
          [clickable]="true"
          [clickLabel]="'Ver mochila e ficha: ' + c.name"
          (portraitClick)="companionClick.emit(c.id)"
        />
      }
    </div>
  `,
})
export class StatusHUDComponent {
  readonly game = inject(GameService);
  readonly mood = inject(HudMoodService);
  /** Clique no retrato de um companheiro do grupo (abre a mochila e a ficha dele). */
  readonly companionClick = output<string>();

  readonly hpPercent = computed(() => (this.game.stats().hp / this.game.stats().maxHp) * 100);
  readonly sanityPercent = computed(() => this.game.stats().sanity);
  readonly staminaPercent = computed(() => this.game.stats().stamina);

  readonly companions = computed<CompanionHud[]>(() =>
    this.game.party().map(id => {
      const v = vitalsOf(this.game.engineState(), id);
      const dying = isDying(this.game.world(), id);
      return {
        id,
        dying,
        name: npcName(id),
        portraitSrc: this.mood.hasHud(id) ? (dying ? this.mood.faceSrc(id, 'dor') : this.mood.faceSrc(id)) : (COMPANION_PORTRAITS[id] ?? ''),
        bodySrc: dying ? '' : this.mood.bodySrc(id),
        hpPercent: v.maxHp ? (v.hp / v.maxHp) * 100 : 0,
        staminaPercent: v.stamina,
        sanityPercent: v.sanity,
      };
    }),
  );
}
