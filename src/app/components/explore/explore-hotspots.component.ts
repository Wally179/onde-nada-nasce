import { Component, computed, input, output } from '@angular/core';
import { ExplorePoint } from '../../types/game';

/** Pontos para examinar em cima da imagem da cena. A camada cobre a área como o `object-cover` da imagem, para os pontos não saírem do lugar. */
@Component({
  selector: 'app-explore-hotspots',
  standalone: true,
  host: { class: 'explore-hotspots' },
  template: `
    <div class="explore-layer" [style.--foco]="focus() + '%'" [style.--foco-n]="focus() / 100">
      @for (p of placed(); track p.id) {
        <button
          type="button"
          class="explore-spot"
          [style.--x]="p.x + '%'"
          [style.--y]="p.y + '%'"
          [attr.aria-label]="p.text"
          (click)="examine.emit(p.id)"
        >
          <span class="explore-spot-label" aria-hidden="true">{{ p.label }}</span>
        </button>
      }
    </div>
  `,
})
export class ExploreHotspotsComponent {
  readonly points = input.required<ExplorePoint[]>();
  /** Que parte da imagem o recorte mostra (ver data/image-focus.ts). */
  readonly focus = input(50);
  readonly examine = output<string>();
  /** Os que não têm posição ficam só na lista. */
  readonly placed = computed(() => this.points().filter(p => p.x !== undefined && p.y !== undefined));
}
