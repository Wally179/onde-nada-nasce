import { Component, computed, input } from '@angular/core';
import { Card, RANKS, Suit, isMarked } from '../../engine/truco';

/** Ordem dos naipes nas linhas da folha de cartas; na última linha ficam os versos (o normal e o papelão). */
const SHEET_SUITS: Suit[] = ['ouros', 'espadas', 'copas', 'paus'];
const SHEET_COLS = 10;
const SHEET_ROWS = 5;
const BACK_ROW = 4;

/** Uma carta do baralho da casa. O sete de copas é um papelão escrito à caneta, reconhecível até de costas. */
@Component({
  selector: 'app-playing-card',
  standalone: true,
  host: { class: 'inline-block align-top' },
  template: `<span class="card" role="img" [attr.aria-label]="label()" [class.small]="hidden() && !cover()" [class.manilha]="manilha() && !hidden()" [style.background-position]="position()"></span>`,
  styles: `
    .card {
      display: block; width: 60px; height: 84px; background-image: url('/assets/minigames/cartas.webp'); background-size: 1000% 500%;
      image-rendering: pixelated; filter: drop-shadow(2px 3px 0 rgba(10, 6, 2, 0.45));
    }
    .small { width: 30px; height: 42px; }
    .manilha { outline: 2px solid #f0c050; outline-offset: 1px; }
  `,
})
export class PlayingCardComponent {
  readonly card = input.required<Card>();
  readonly hidden = input(false);
  readonly manilha = input(false);
  /** Verso em tamanho de mesa: cobre a carta enquanto ela vira. */
  readonly cover = input(false);
  readonly label = computed(() => {
    const { rank, suit } = this.card();
    if (this.hidden()) return isMarked(this.card()) ? 'o papelão, de costas' : 'carta de costas';
    return `${rank} de ${suit}`;
  });
  readonly position = computed(() => {
    const card = this.card();
    const [col, row] = this.hidden() ? [isMarked(card) ? 1 : 0, BACK_ROW] : [RANKS.indexOf(card.rank), SHEET_SUITS.indexOf(card.suit)];
    return `${(col / (SHEET_COLS - 1)) * 100}% ${(row / (SHEET_ROWS - 1)) * 100}%`;
  });
}
