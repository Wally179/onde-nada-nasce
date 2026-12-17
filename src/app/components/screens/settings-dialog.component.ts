import { Component, output, inject, computed } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { SettingsService } from '../../services/settings.service';
import { GameService } from '../../services/game.service';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-settings-dialog',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl p-6 w-[90%] max-w-md font-mono text-gray-300">
        <h2 class="text-xl text-[#8b9c85] font-bold mb-4 uppercase tracking-widest">[ CONFIGURAÇÕES ]</h2>
        
        <div class="space-y-4 mb-6">
          <div>
            <label class="block text-sm mb-2 text-[#495845]">CHAVE API GEMINI (Opcional)</label>
            <input 
              type="password" 
              [(ngModel)]="apiKey"
              placeholder="Cole sua chave de desenvolvedor aqui..."
              class="w-full bg-[#0d0f0c] border border-[#2b3028] p-2 text-sm text-[#8b9c85] focus:outline-none focus:border-[#495845]"
            />
            <p class="text-xs text-gray-500 mt-1">Sua chave fica criptografada apenas no seu navegador.</p>
          </div>
          
          <div>
            <div class="flex justify-between items-center mb-2">
              <label for="ambience-volume" class="text-sm text-[#495845]">SOM AMBIENTE E MÚSICA</label>
              <span class="text-sm text-[#4ade80]">[ {{ volumeLabel() }} ]</span>
            </div>
            <input
              id="ambience-volume"
              type="range"
              min="0"
              max="100"
              step="5"
              [value]="volumePercent()"
              (input)="onVolumeInput($event)"
              aria-label="Volume do som ambiente e da música"
              class="w-full accent-[#4ade80]"
            />
          </div>

          <div class="pt-4 border-t border-[#2b3028]">
            <button 
              (click)="confirmReset()"
              class="w-full bg-[#D04648]/20 border border-[#D04648]/50 text-[#D04648] p-2 hover:bg-[#D04648]/40 transition-colors uppercase text-sm font-bold"
            >
              Resetar Jogo (Apagar Save)
            </button>
          </div>
        </div>

        <div class="flex justify-end gap-3">
          <button 
            (click)="close.emit()"
            class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] transition-colors"
          >
            CANCELAR
          </button>
          <button 
            (click)="save()"
            class="px-4 py-2 bg-[#495845] text-white hover:bg-[#5a6b55] transition-colors"
          >
            SALVAR
          </button>
        </div>
      </div>
    </div>
  `
})
export class SettingsDialogComponent {
  readonly auth = inject(AuthService);
  readonly game = inject(GameService);
  
  readonly close = output<void>();
  readonly onReset = output<void>();

  readonly settings = inject(SettingsService);

  readonly volumePercent = computed(() => Math.round(this.settings.ambienceVolume() * 100));
  readonly volumeLabel = computed(() => (this.volumePercent() === 0 ? 'MUDO' : this.volumePercent() + '%'));

  apiKey = this.auth.customGeminiKey() || '';

  onVolumeInput(event: Event) {
    const value = Number((event.target as HTMLInputElement).value);
    this.settings.setAmbienceVolume(value / 100);
  }

  save() {
    this.auth.setCustomGeminiKey(this.apiKey.trim() || null);
    this.close.emit();
  }

  async confirmReset() {
    if (confirm('Tem certeza? Isso apagará seu progresso do servidor e você voltará para o menu inicial.')) {
      await this.auth.deleteGame();
      this.game.resetToInitialState();
      this.onReset.emit();
    }
  }
}
