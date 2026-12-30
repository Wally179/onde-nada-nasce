import { Component, ElementRef, afterNextRender, inject, output, signal, viewChild } from '@angular/core';
import { isBetaPassword } from '../../engine/beta-gate';
import { SfxService } from '../../services/sfx.service';

/** Pede a senha de beta tester antes de abrir o capítulo 2. */
@Component({
  selector: 'app-beta-gate-dialog',
  standalone: true,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <form role="dialog" aria-modal="true" aria-labelledby="beta-title" (submit)="enter($event)"
            class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[92%] max-w-sm max-h-[96dvh] overflow-y-auto font-mono text-gray-300 p-4">
        <h2 id="beta-title" class="text-xl text-[#8b9c85] font-bold uppercase tracking-widest">[ Capítulo 2 ] Teste</h2>
        <label for="beta-senha" class="block mt-3 text-sm leading-relaxed text-[#f3e3b0]">Esta parte ainda está em teste. Digite a senha de beta tester.</label>
        <input #field id="beta-senha" type="password" autocomplete="off" autocapitalize="off" (input)="wrong.set(false)"
               class="mt-3 w-full bg-[#0d0f0c] border-2 border-[#495845] px-3 py-2 text-[#f3e3b0] outline-none focus:border-[#c9a45c]" />
        <p class="mt-2 min-h-[1.5rem] text-sm text-[#d9776c]" aria-live="polite">{{ wrong() ? 'Senha errada.' : '' }}</p>
        <div class="flex gap-2 mt-2">
          <button type="button" (click)="closed.emit()" class="px-4 py-3 border border-[#495845] hover:bg-[#2b3028] text-sm uppercase">Voltar</button>
          <button type="submit" class="flex-1 py-3 border-2 border-[#c9a45c] text-[#f3e3b0] hover:bg-[#2b3028] text-sm uppercase tracking-widest">Entrar</button>
        </div>
      </form>
    </div>
  `,
})
export class BetaGateDialogComponent {
  readonly unlocked = output<void>();
  readonly closed = output<void>();
  readonly wrong = signal(false);

  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly sfx = inject(SfxService);

  constructor() {
    afterNextRender(() => this.field().nativeElement.focus());
  }

  enter(event: Event): void {
    event.preventDefault();
    if (isBetaPassword(this.field().nativeElement.value)) return this.unlocked.emit();
    this.sfx.play('clique', 0.6);
    this.wrong.set(true);
    this.field().nativeElement.select();
  }
}
