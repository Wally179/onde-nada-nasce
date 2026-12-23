import { Component, computed, input } from '@angular/core';
import { Card, Suit, isMarked } from '../../engine/truco';

/** O \uFE0E pede o desenho em texto, e não o emoji colorido. */
const SUIT_SIGNS: Record<Suit, string> = { ouros: '♦\uFE0E', espadas: '♠\uFE0E', copas: '♥\uFE0E', paus: '♣\uFE0E' };

/** Uma carta do baralho da casa. O sete de copas é um papelão escrito à caneta, reconhecível até de costas. */
@Component({
  selector: 'app-playing-card',
  standalone: true,
  host: { class: 'inline-block' },
  template: `
    @if (hidden()) {
      <span class="card back" [class.marked]="marked()">{{ marked() ? '?!' : '' }}</span>
    } @else {
      <span class="card" [class.red]="red()" [class.marked]="marked()" [class.manilha]="manilha()">
        <span class="text-2xl font-bold leading-none">{{ card().rank }}</span>
        <span class="text-2xl leading-none">{{ sign() }}</span>
      </span>
    }
  `,
  styles: `
    .card { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; width: 52px; height: 74px; background: #e9e0c8; color: #1d1d1d; border: 2px solid #8d8468; }
    .red { color: #a3271d; }
    .marked { background: #b08d5c; border-style: dashed; color: #1f3a7a; }
    .manilha { border-color: #f0c050; box-shadow: 0 0 0 2px #f0c050; }
    .back { background: repeating-linear-gradient(45deg, #5b2a2a 0 6px, #713636 6px 12px); width: 34px; height: 48px; }
    .back.marked { background: #b08d5c; font-size: 14px; }
  `,
})
export class PlayingCardComponent {
  readonly card = input.required<Card>();
  readonly hidden = input(false);
  readonly manilha = input(false);
  readonly sign = computed(() => SUIT_SIGNS[this.card().suit]);
  readonly red = computed(() => ['ouros', 'copas'].includes(this.card().suit));
  readonly marked = computed(() => isMarked(this.card()));
}
