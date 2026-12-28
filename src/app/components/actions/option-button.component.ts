import { Component, input, output } from '@angular/core';

/** Uma opção como aparece na tela: rótulo por posição e, se bloqueada, o motivo. */
export type DisplayOption = {
  id: string;
  label: string;
  text: string;
  locked: boolean;
  hint?: string;
  /** Teste de dado que a opção pede, já em texto. */
  check?: string;
};

@Component({
  selector: 'app-option-button',
  standalone: true,
  template: `
    <button
      (click)="optionClick.emit(option().id)"
      [disabled]="option().locked"
      [attr.title]="option().locked ? option().hint : null"
      class="w-full text-left px-3 py-1.5 max-lg:py-2.5 border border-[#495845] hover:bg-[#2d372b] hover:text-white transition-colors uppercase max-lg:normal-case text-xs max-lg:text-base max-lg:leading-snug flex items-center gap-2 font-mono disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-inherit disabled:cursor-not-allowed"
    >
      <span class="text-terminal-green font-bold">[{{ option().label }}]</span>
      <span class="flex-1">
        {{ option().text }}
        @if (option().check && !option().locked) {
          <span class="block normal-case text-[11px] text-[#c9a45c] mt-0.5">{{ option().check }}</span>
        }
        @if (option().locked && option().hint) {
          <span class="block normal-case text-[11px] text-gray-500 mt-0.5">{{ option().hint }}</span>
        }
      </span>
    </button>
  `,
})
export class OptionButtonComponent {
  readonly option = input.required<DisplayOption>();
  readonly optionClick = output<string>();
}
