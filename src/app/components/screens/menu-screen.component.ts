import { Component, inject, input, output, signal } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { SettingsDialogComponent } from './settings-dialog.component';

@Component({
  selector: 'app-menu-screen',
  standalone: true,
  imports: [SettingsDialogComponent],
  template: `
    <div class="w-full h-full flex flex-col items-center justify-center relative bg-[url('/assets/backgrounds/main-bg.svg')] bg-cover bg-center overflow-hidden">
      <div class="absolute inset-0 bg-black/60 menu-lamp"></div>
      <div class="absolute inset-0 menu-fog pointer-events-none"></div>
      <div class="absolute inset-0 pointer-events-none shadow-[inset_0_0_220px_rgba(0,0,0,0.9)]"></div>

      <div class="relative z-10 w-full max-h-full overflow-y-auto flex flex-col items-center gap-6 lg:gap-12 px-3 py-4 game-screen-enter">
        <h1 class="shrink-0 text-[clamp(2.25rem,min(14vw,13vh),3.75rem)] leading-none md:max-lg:text-[clamp(2.25rem,13vh,6rem)] lg:text-8xl font-black text-[#e5e5e5] tracking-[0.2em] uppercase text-center drop-shadow-[0_0_15px_rgba(74,222,128,0.3)]">
          ONDE <span class="title-glitch">NADA</span>
          <br />
          <span class="text-terminal-green">NASCE</span>
        </h1>

        <div class="text-gray-400 font-mono tracking-widest uppercase lg:mb-4 shrink-0 text-sm bg-black/50 px-4 py-1 border border-gray-800">
          Usuário: {{ auth.username() }}
        </div>

        <div class="flex flex-col gap-3 lg:gap-4 w-full max-w-sm lg:w-72 shrink-0 deitado:max-w-2xl deitado:grid deitado:grid-cols-2">
          @if (progressPlace(); as place) {
            <button type="button" (click)="resumeClick.emit()" class="group relative border-[3px] border-hud-bg bg-[#0d0f0c]/80 p-4 text-gray-300 font-bold uppercase tracking-widest hover:border-terminal-green hover:text-terminal-green hover:bg-[#161815] transition-all overflow-hidden">
              <span class="relative z-10 block text-xl">Retomar</span>
              <span class="relative z-10 block text-xs font-normal tracking-wider text-gray-400 group-hover:text-terminal-green/70 mt-1 normal-case">De onde você parou: {{ place }}</span>
              <div class="absolute inset-0 bg-[#4ade80]/10 translate-y-full group-hover:translate-y-0 transition-transform"></div>
            </button>
          }

          @if (hasSave()) {
            <button type="button" (click)="continueClick.emit()" class="group relative border-[3px] border-hud-bg bg-[#0d0f0c]/80 p-4 text-gray-300 font-bold uppercase tracking-widest hover:border-terminal-green hover:text-terminal-green hover:bg-[#161815] transition-all overflow-hidden">
              <span class="relative z-10 block text-xl">{{ progressPlace() ? 'Voltar ao orelhão' : 'Continuar' }}</span>
              @if (saveSummary(); as summary) {
                <span class="relative z-10 block text-[10px] font-normal tracking-wider text-gray-500 group-hover:text-terminal-green/70 mt-1 normal-case">{{ summary }}</span>
              }
              <div class="absolute inset-0 bg-[#4ade80]/10 translate-y-full group-hover:translate-y-0 transition-transform"></div>
            </button>
          }

          <button type="button" (click)="startNewGame()" class="group relative border-[3px] border-hud-bg bg-[#0d0f0c]/80 p-4 text-xl text-gray-300 font-bold uppercase tracking-widest hover:border-terminal-green hover:text-terminal-green hover:bg-[#161815] transition-all overflow-hidden">
            <span class="relative z-10">{{ hasSave() || progressPlace() ? 'Novo jogo' : 'Jogar' }}</span>
            <div class="absolute inset-0 bg-[#4ade80]/10 translate-y-full group-hover:translate-y-0 transition-transform"></div>
          </button>

          <button type="button" (click)="isSettingsOpen.set(true)" class="group relative border-[3px] border-hud-bg bg-[#0d0f0c]/80 p-4 text-xl text-gray-300 font-bold uppercase tracking-widest hover:border-white hover:text-white hover:bg-[#161815] transition-all">
            Opções
          </button>

          <button type="button" (click)="auth.logout()" class="lg:mt-8 max-lg:min-h-[44px] text-gray-500 hover:text-terminal-red uppercase tracking-widest text-sm transition-colors font-mono">
            Desconectar
          </button>
        </div>
      </div>

      @if (isSettingsOpen()) {
        <app-settings-dialog [allowReset]="false" (close)="isSettingsOpen.set(false)" />
      }
    </div>
  `
})
export class MenuScreenComponent {
  readonly auth = inject(AuthService);

  /** Resumo do save (ex.: "[22:10] Protagonista em Sala da República"). */
  readonly saveSummary = input<string | null>(null);
  readonly hasSave = input(false);

  /** Lugar da partida em andamento neste navegador (null = não há). */
  readonly progressPlace = input<string | null>(null);

  readonly resumeClick = output<void>();
  readonly continueClick = output<void>();
  readonly newGameClick = output<void>();

  readonly isSettingsOpen = signal(false);

  startNewGame() {
    const ok = !(this.hasSave() || this.progressPlace()) || confirm(
      'Começar um jogo novo? A partida em andamento será perdida. O save do orelhão só muda quando você salvar de novo.',
    );
    if (ok) this.newGameClick.emit();
  }
}
