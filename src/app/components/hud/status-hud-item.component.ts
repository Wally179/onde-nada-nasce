import { Component, input, output } from '@angular/core';
import { StatusBarsSVGComponent } from './status-bars-svg.component';

@Component({
  selector: 'app-status-hud-item',
  standalone: true,
  imports: [StatusBarsSVGComponent],
  // encolhe junto com o grupo, para as barras não cobrirem os botões do topo
  host: { class: 'min-w-0' },
  template: `
    <div class="flex items-end gap-2 w-full">
    <div class="relative w-full lg:w-[320px] lg:max-w-[320px] lg:min-w-0 pointer-events-auto">
      <!-- Portrait behind SVG -->
      <div
        class="absolute overflow-hidden rounded-full z-0 bg-[#4E4A4E]"
        [style.top]="'19.67%'"
        [style.left]="'6.33%'"
        [style.width]="'19.53%'"
        [style.height]="'60.66%'"
      >
        @if (portraitSrc()) {
          <img
            [src]="portraitSrc()"
            alt="Portrait"
            class="w-full h-full object-cover object-top pointer-events-none"
            style="image-rendering: pixelated"
          />
        }
      </div>

      <!-- Retrato clicável (companheiros): abre a mochila e a ficha -->
      @if (clickable()) {
        <button
          type="button"
          (click)="portraitClick.emit()"
          [attr.aria-label]="clickLabel()"
          [title]="clickLabel()"
          class="alvo-retrato absolute z-20 rounded-full cursor-pointer hover:ring-2 hover:ring-[#8b9c85] focus-visible:ring-2 focus-visible:ring-[#8b9c85] outline-none transition-shadow"
          [style.top]="'19.67%'"
          [style.left]="'6.33%'"
          [style.width]="'19.53%'"
          [style.height]="'60.66%'"
        ></button>
      }

      <!-- SVG overlay -->
      <div class="relative z-10 w-full drop-shadow-md">
        <app-status-bars-svg
          [hpPercent]="hpPercent()"
          [staminaPercent]="staminaPercent()"
          [sanityPercent]="sanityPercent()"
        />
      </div>
      @if (dying()) {
        <p class="absolute z-20 left-[31%] top-full mt-1 px-2 py-0.5 bg-[#2a0f0f] border border-[#b04a4a] text-[#ff9b9b] font-mono font-bold text-xs uppercase tracking-widest">Morrendo</p>
      }
    </div>
    @if (bodySrc()) {
      <!-- Corpinho ao lado das barras: respira, pisca, reage ao vento e treme com sanidade baixa -->
      <img
        [src]="bodySrc()"
        alt=""
        class="hidden xl:block shrink-0 h-[92px] w-auto pointer-events-none drop-shadow-md"
        style="image-rendering: pixelated"
      />
    }
    </div>
  `,
})
export class StatusHUDItemComponent {
  readonly hpPercent = input<number>(100);
  readonly staminaPercent = input<number>(100);
  readonly sanityPercent = input<number>(100);
  readonly portraitSrc = input<string>('');
  readonly bodySrc = input<string>('');
  readonly dying = input<boolean>(false);
  readonly clickable = input<boolean>(false);
  readonly clickLabel = input<string>('');
  readonly portraitClick = output<void>();
}
