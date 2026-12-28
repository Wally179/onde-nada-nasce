import { Component, computed, inject, output, signal } from '@angular/core';
import { protagonistaId } from '../../services/hud-mood.service';
import { GameService } from '../../services/game.service';
import { FormsModule } from '@angular/forms';
import { NgClass } from '@angular/common';

@Component({
  selector: 'app-character-creation-screen',
  standalone: true,
  imports: [FormsModule, NgClass],
  template: `
    <div class="w-full h-full flex flex-col items-center justify-center bg-[#0d0f0c] text-terminal-green font-mono relative overflow-hidden p-2 sm:p-4">
      <!-- Scanline overlay -->
      <div class="absolute inset-0 pointer-events-none bg-[url('/assets/backgrounds/main-bg.svg')] bg-cover opacity-10 mix-blend-overlay"></div>
      <div class="absolute inset-0 pointer-events-none crt-scanlines opacity-20"></div>

      <div class="relative z-10 w-full max-w-4xl max-h-full overflow-y-auto flex items-stretch gap-0 game-screen-enter">
      <!-- Prévia: o rosto e o corpo mudam com a apresentação escolhida -->
      <div class="hidden md:flex w-64 shrink-0 flex-col items-center justify-center gap-4 border-[4px] border-r-0 border-[#2b3028] bg-[#0d0f0c]/95 p-6">
        @for (id of [previewId()]; track id) {
          <div class="w-36 h-36 rounded-full overflow-hidden border-4 border-[#495845] bg-[#4E4A4E] body-enter">
            <img [src]="'/assets/characters/' + id + '/hud/rosto-neutro.webp'" alt="Rosto do personagem"
                 class="w-full h-full object-cover object-top" style="image-rendering: pixelated" />
          </div>
          <img [src]="'/assets/characters/' + id + '/hud/corpo-idle.webp'" alt=""
               class="h-48 w-auto body-enter" style="image-rendering: pixelated" />
        }
        <p class="text-xs uppercase tracking-widest text-gray-400 text-center">{{ name().trim() || 'Desconhecido' }}</p>
      </div>

      <div class="flex-1 min-w-0 h-fit border-[4px] border-[#2b3028] bg-[#161815]/95 p-4 sm:p-8 shadow-2xl backdrop-blur-md flex flex-col items-center">
        <h2 class="text-2xl sm:text-3xl text-white mb-5 sm:mb-8 uppercase tracking-wide sm:tracking-widest border-b border-[#2b3028] pb-4 text-center w-full">
          Registro de Sujeito
        </h2>

        <div class="w-full space-y-4 sm:space-y-6 mb-5 sm:mb-8">
          
          <!-- Nome -->
          <div class="flex flex-col border border-hud-bg p-3 sm:p-4 bg-[#0d0f0c]">
            <label class="uppercase tracking-widest text-gray-400 text-sm mb-2">
              Nome (Opcional)
            </label>
            <input 
              type="text"
              name="charName"
              [ngModel]="name()" (ngModelChange)="name.set($event)"
              placeholder="Ex: Arthur, Maria..."
              class="bg-transparent border-b border-hud-border text-white focus:outline-none focus:border-terminal-green py-2 transition-colors placeholder:text-[#495845]"
            />
          </div>

          <!-- Gênero -->
          <div class="flex flex-col border border-hud-bg p-3 sm:p-4 bg-[#0d0f0c]">
            <span class="uppercase tracking-widest text-gray-400 text-sm mb-4">Apresentação / Gênero</span>
            <div class="flex flex-wrap gap-2 sm:gap-4">
              @for (opt of genderOptions; track opt) {
                <button
                  type="button"
                  (click)="gender.set(opt)"
                  class="max-sm:flex-1 whitespace-nowrap px-3 sm:px-4 py-2 border uppercase text-sm transition-colors"
                  [ngClass]="gender() === opt ? 'border-terminal-green bg-hud-bg text-terminal-green' : 'border-hud-border text-gray-500 hover:text-gray-300'"
                >
                  {{ opt }}
                </button>
              }
            </div>
          </div>

          <!-- Pronomes -->
          <div class="flex flex-col border border-hud-bg p-3 sm:p-4 bg-[#0d0f0c]">
            <span class="uppercase tracking-widest text-gray-400 text-sm mb-4">Pronomes de Tratamento</span>
            <div class="flex flex-wrap gap-2 sm:gap-4">
              @for (opt of pronounOptions; track opt) {
                <button
                  type="button"
                  (click)="pronouns.set(opt)"
                  class="max-sm:flex-1 whitespace-nowrap px-3 sm:px-4 py-2 border uppercase text-sm transition-colors"
                  [ngClass]="pronouns() === opt ? 'border-terminal-green bg-hud-bg text-terminal-green' : 'border-hud-border text-gray-500 hover:text-gray-300'"
                >
                  {{ opt }}
                </button>
              }
            </div>
          </div>
          
        </div>

        <button 
          type="button"
          (click)="handleComplete()"
          class="w-full border-[2px] border-hud-border bg-hud-bg hover:bg-[#495845] p-4 uppercase tracking-widest text-white transition-colors"
        >
          Confirmar e Iniciar
        </button>

      </div>
      </div>
    </div>
  `
})
export class CharacterCreationScreenComponent {
  readonly game = inject(GameService);
  readonly characterCreated = output<void>();

  readonly name = signal('');
  readonly gender = signal('Masculino');
  readonly pronouns = signal('Ele/Dele');
  /** Arte do protagonista que corresponde à apresentação escolhida. */
  readonly previewId = computed(() => protagonistaId(this.gender()));

  readonly genderOptions = ['Masculino', 'Feminino', 'Não Binario'];
  readonly pronounOptions = ['Ele/Dele', 'Ela/Dela', 'Elu/Delu'];

  handleComplete() {
    this.game.setPlayerProfile({
      name: this.name().trim() || 'Desconhecido',
      gender: this.gender(),
      pronouns: this.pronouns()
    });
    this.game.setHasCreatedCharacter(true);
    this.characterCreated.emit();
  }
}
