import { Component, computed, input } from '@angular/core';

export type Mood = 'neutro' | 'feliz' | 'raiva' | 'medo' | 'triste' | 'surpreso' | 'dor' | 'cansado' | 'combate';

/** O rosto animado de um companheiro, com a expressão do momento. */
@Component({
  selector: 'app-face',
  standalone: true,
  host: { class: 'block' },
  template: `<img [src]="src()" alt="" class="block w-full h-full" />`,
  styles: `img { image-rendering: pixelated; }`,
})
export class FaceComponent {
  readonly who = input.required<string>();
  readonly mood = input<Mood>('neutro');
  readonly src = computed(() => `/assets/characters/${this.who()}/hud/rosto-${this.mood()}.webp`);
}
