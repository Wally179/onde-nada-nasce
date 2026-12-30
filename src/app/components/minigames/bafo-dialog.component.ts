import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import {
  BAFO_IDEAL_POWER, BAFO_START, BafoEnd, BafoHit, BafoState, aimAt, bafoZones, hitOf, missLine, powerAt, slap, voidChance,
} from '../../engine/bafo';
import { SfxName, SfxService } from '../../services/sfx.service';
import type { MinigameResult } from '../../types/world';
import { BafoStage, BafoView, CARD_NAMES } from './bafo-stage';
import { MINIGAME_ART, STAGE_H, STAGE_W, runStage } from './pixel-stage';

/** mirando: a mão balança; armando: segurando; batendo: a mão cai; vendo: poeira no ar; menino: a vez dele. */
type Phase = 'mirando' | 'armando' | 'batendo' | 'vendo' | 'menino' | 'fim';

const FALL_MS = 130;
const SEE_MS = 1100;
const BOY_MS = 1300;

const END_LINES: Record<BafoEnd, string> = {
  venceu: 'Virou tudo!',
  preco: 'Acabou o monte.',
  perdeu: 'O monte é dele.',
  apagado: 'A mão parou no ar.',
};
const END_SFX: Record<BafoEnd, SfxName> = {
  venceu: 'cavaco-vitoria', preco: 'item', perdeu: 'cavaco-derrota', apagado: 'dado-apagado',
};

/** Mini game: bafo com o menino da padaria. Segure para armar a mão, solte para bater. */
@Component({
  selector: 'app-bafo-dialog',
  standalone: true,
  host: {
    '(document:keydown.escape)': 'onEscape()',
    '(document:keydown.space)': 'onSpaceDown($event)',
    '(document:keyup.space)': 'onSpaceUp($event)',
    '(document:pointerup)': 'release()',
    '(document:pointercancel)': 'cancel()',
  },
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div #dialog tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="bafo-title"
           class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[94%] max-w-xl max-h-[96dvh] overflow-y-auto font-mono text-gray-300 p-4 lg:p-5 deitado:max-w-none deitado:p-3 deitado:grid deitado:grid-cols-[1.25fr_1fr] deitado:gap-x-4 deitado:content-start">
        <h2 id="bafo-title" class="deitado:col-start-2 text-xl deitado:text-lg text-[#8b9c85] font-bold uppercase tracking-widest">[ Bafo ]</h2>
        <p class="text-sm text-gray-400 mt-2 deitado:mt-1 deitado:col-start-2">Espere a mão passar sobre o monte e segure. Solte quando a força estiver na faixa clara. São cinco figurinhas, e a do Romário é a última.</p>

        <div class="relative mt-3 deitado:mt-0 deitado:col-start-1 deitado:row-start-1 deitado:row-span-4 deitado:self-start border-2 border-[#5a4632] overflow-hidden touch-none select-none"
             (pointerdown)="press()" (contextmenu)="$event.preventDefault()" aria-hidden="true">
          <canvas #stage [width]="width" [height]="height" class="block w-full"></canvas>
          <p class="absolute right-2 top-2 px-1.5 bg-[#0d0f0c]/80 text-[10px] uppercase tracking-widest text-[#f3e3b0]">suas {{ state().mine.length }} · dele {{ state().his.length }}</p>
        </div>

        <div class="relative mt-3 h-7 deitado:col-start-1 deitado:row-start-5 deitado:self-end bg-[#0d0f0c] border border-[#495845] overflow-hidden" aria-hidden="true">
          <div class="absolute inset-y-0 bg-[#495845]" [style.left.%]="(ideal - zones().uma.power) * 100" [style.width.%]="zones().uma.power * 200"></div>
          <div class="absolute inset-y-0 bg-[#c9a45c]" [style.left.%]="(ideal - zones().todas.power) * 100" [style.width.%]="zones().todas.power * 200"></div>
          <div #bar class="absolute inset-y-0 w-1.5 -ml-[3px] bg-white" style="left: 0%"></div>
          <span class="absolute left-2 top-1.5 text-[10px] uppercase tracking-widest text-gray-400">força</span>
        </div>

        <div class="mt-3 min-h-[3.5rem] deitado:mt-2 deitado:col-start-2 text-sm leading-relaxed" aria-live="polite">
          <p [class]="state().end ? 'text-[#f3e3b0]' : 'text-gray-400'">{{ feedback() }}</p>
          @if (!state().slaps) { <p class="mt-1 text-white">MENINO: 'Virou no bafo, é sua.'</p> }
        </div>

        @if (!state().end) {
          <button #hit type="button" (pointerdown)="press()" (contextmenu)="$event.preventDefault()" (click)="onClick($event)" [attr.aria-disabled]="phase() !== 'mirando' && phase() !== 'armando'"
                  class="w-full py-4 deitado:col-start-2 deitado:row-start-5 deitado:self-end deitado:py-3 border-2 border-[#c9a45c] text-[#f3e3b0] hover:bg-[#2b3028] text-sm uppercase tracking-widest select-none touch-none aria-disabled:opacity-60">
            {{ phase() === 'armando' ? 'Solte!' : 'Segurar e bater' }} <span class="max-lg:hidden text-gray-400 normal-case">(espaço)</span>
          </button>
        }
        <div class="mt-3 deitado:col-span-2 deitado:mt-2">
          <p class="text-[10px] uppercase tracking-widest text-gray-400">toque para ver de perto</p>
          <div class="mt-1 flex justify-center gap-2">
            @for (name of names; track name; let i = $index) {
              <button type="button" (click)="look(i)" [attr.aria-label]="'ver a figurinha: ' + name" class="p-0.5 border-2 !min-w-0"
                      [class]="state().mine.includes(i) ? 'border-terminal-green' : state().his.includes(i) ? 'border-[#d88a7a] opacity-60' : 'border-[#495845]'">
                <span class="block w-11 aspect-[56/76]" [style]="card(i)"></span>
              </button>
            }
          </div>
        </div>

        <div class="flex flex-wrap justify-end gap-2 mt-3 deitado:col-span-2 deitado:mt-2">
          @if (state().end; as end) {
            <button type="button" (click)="finished.emit(end)"
                    class="px-4 py-2 border border-terminal-green/60 text-terminal-green hover:bg-[#2b3028] text-xs uppercase">
              Levantar
            </button>
          } @else {
            @if (!state().slaps) {
              <button type="button" (click)="closed.emit()" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Agora não</button>
            }
            <button type="button" (click)="finished.emit(state().mine.length ? 'preco' : 'pulou')" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Deixar para lá</button>
          }
        </div>
      </div>

      @if (zoom() !== null) {
        <div class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/90 font-mono" role="dialog" aria-modal="true" aria-label="figurinha de perto" (click)="zoom.set(null)">
          <span class="block h-[min(72dvh,456px)] max-w-[92vw] aspect-[56/76] border-4 border-[#f3e3b0]" [style]="card(zoom()!)"></span>
          <p class="text-[#f3e3b0] uppercase tracking-widest">{{ names[zoom()!] }}</p>
          <div class="flex gap-2" (click)="$event.stopPropagation()">
            <button type="button" (click)="turn(-1)" aria-label="figurinha anterior" class="px-4 py-2 border border-[#495845] text-gray-300">&lt;</button>
            <button #close type="button" (click)="zoom.set(null)" class="px-4 py-2 border border-[#c9a45c] text-[#f3e3b0] text-xs uppercase">Fechar</button>
            <button type="button" (click)="turn(1)" aria-label="próxima figurinha" class="px-4 py-2 border border-[#495845] text-gray-300">&gt;</button>
          </div>
        </div>
      }
    </div>
  `,
  styles: `canvas, span { image-rendering: pixelated; }`,
})
export class BafoDialogComponent {
  readonly agility = input.required<number>();
  readonly sanity = input.required<number>();
  readonly finished = output<MinigameResult>();
  /** Fechou antes do primeiro tapa. */
  readonly closed = output<void>();

  readonly ideal = BAFO_IDEAL_POWER;
  readonly zones = computed(() => bafoZones(this.agility()));
  readonly names = CARD_NAMES;
  /** A figurinha aberta de perto (null = nenhuma). */
  readonly zoom = signal<number | null>(null);
  readonly state = signal(BAFO_START);
  readonly phase = signal<Phase>('mirando');
  readonly feedback = signal('Ele ajeita o monte e tira a mão.');
  readonly width = STAGE_W;
  readonly height = STAGE_H;

  private readonly stage = viewChild.required<ElementRef<HTMLCanvasElement>>('stage');
  private readonly bar = viewChild.required<ElementRef<HTMLElement>>('bar');
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');
  private readonly hitButton = viewChild<ElementRef<HTMLElement>>('hit');
  private readonly sfx = inject(SfxService);
  private readonly zone = inject(NgZone);
  private readonly art = new BafoStage();
  private since = performance.now();
  private boyHas = 0;
  private aim = 0;
  private power = 0;
  private stopStage: (() => void) | null = null;
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor() {
    this.sfx.preload(['braco-baque', 'baralho', 'carta-mesa-1', 'carta-mesa-2', 'carta-mesa-3', 'carta-desliza']);
    afterNextRender(() => {
      this.hitButton()?.nativeElement.focus();
      this.zone.runOutsideAngular(() => (this.stopStage = runStage(now => this.draw(now))));
    });
    inject(DestroyRef).onDestroy(() => {
      this.timers.forEach(clearTimeout);
      this.stopStage?.();
    });
  }

  /** Recorte na tira: são seis quadros, os cinco craques e uma em branco. */
  card(i: number): string {
    return `background: url(${MINIGAME_ART}figurinhas-94.webp) ${i * 20}% 0 / 600% 100%`;
  }

  look(i: number): void {
    // No meio de um tapa a partida não espera
    if (this.phase() === 'mirando' || this.phase() === 'fim') this.zoom.set(i);
  }

  turn(step: number): void {
    this.zoom.update(i => (i === null ? i : (i + step + this.names.length) % this.names.length));
  }

  onEscape(): void {
    if (this.zoom() !== null) this.zoom.set(null);
    else this.leave();
  }

  /** Começa a armar: a mira fica presa onde a mão estava. */
  press(): void {
    if (this.phase() !== 'mirando' || this.zoom() !== null) return;
    this.since = performance.now();
    this.phase.set('armando');
    this.sfx.play('carta-desliza', 0.35);
  }

  release(): void {
    if (this.phase() !== 'armando') return;
    this.power = powerAt(performance.now() - this.since, Math.min(this.state().misses, 2));
    this.bar().nativeElement.style.left = this.power * 100 + '%';
    this.since = performance.now();
    this.phase.set('batendo');
    this.later(FALL_MS, () => this.land());
  }

  /** O toque foi interrompido (ligação, gesto do sistema): volta a mirar. */
  cancel(): void {
    if (this.phase() === 'armando') this.aimAgain();
  }

  onSpaceDown(event: Event): void {
    const button = event.target instanceof Element ? event.target.closest('button') : null;
    // Os outros botões da janela seguem funcionando com espaço
    if (this.zoom() !== null || this.state().end || (button && this.dialog().nativeElement.contains(button) && button !== this.hitButton()?.nativeElement)) return;
    event.preventDefault();
    if (!(event as KeyboardEvent).repeat) this.press();
  }

  onSpaceUp(event: Event): void {
    if (this.phase() !== 'armando') return;
    event.preventDefault();
    this.release();
  }

  /** Enter ou leitor de tela não têm "segurar": o primeiro clique arma e o segundo bate. */
  onClick(event: MouseEvent): void {
    if (event.detail !== 0) return;
    if (this.phase() === 'armando') this.release();
    else this.press();
  }

  /** Esc: se já acabou, vale o resultado; depois do primeiro tapa não dá para fugir da partida. */
  leave(): void {
    const { end, slaps } = this.state();
    if (end) this.finished.emit(end);
    else if (!slaps) this.closed.emit();
  }

  private aimAgain(): void {
    this.since = performance.now();
    this.phase.set('mirando');
  }

  private land(): void {
    const hit: BafoHit = hitOf(this.power, this.aim, this.agility());
    const blank = Math.random() < voidChance(this.sanity());
    const before = this.state();
    const next = slap(before, hit, blank);
    const apagou = next.end === 'apagado';
    this.state.set(next);
    this.phase.set('vendo');
    if (!apagou) {
      this.art.impact(this.aim, hit);
      this.art.take(next.mine.slice(before.mine.length), true);
      this.sfx.play('braco-baque', 0.3 + this.power * 0.5);
      this.sfx.play(hit === 'todas' ? 'baralho' : `carta-mesa-${(next.slaps % 3) + 1 as 1 | 2 | 3}`, 0.7);
    }
    const won = next.mine.length - before.mine.length;
    this.feedback.set(apagou ? END_LINES.apagado : won ? (won > 1 ? 'Em cheio! Viraram duas. Segue você.' : `Virou: ${CARD_NAMES[next.mine.at(-1)!]}. Segue você.`) : missLine(this.power, this.aim));
    this.later(apagou ? 0 : SEE_MS, () => {
      // Errou: a vez é dele, mesmo quando é o tapa que acaba o monte
      if (!won && !apagou) this.boyTurn(next);
      else if (next.end) this.finish(next.end);
      else this.aimAgain();
    });
  }

  /** O menino bate; se desta vez virou, leva a de cima. */
  private boyTurn(next: BafoState): void {
    this.since = performance.now();
    this.phase.set('menino');
    const taken = next.his.slice(this.boyHas);
    this.boyHas = next.his.length;
    this.later(BOY_MS / 2, () => {
      this.art.impact(0, 'nenhuma');
      this.art.take(taken, false);
      this.sfx.play('braco-baque', 0.35);
    });
    this.later(BOY_MS, () => {
      if (next.end) return this.finish(next.end);
      this.feedback.set(taken.length ? `Ele levou: ${CARD_NAMES[taken[0]]}. Sua vez.` : 'Ele errou também. Sua vez.');
      this.aimAgain();
    });
  }

  private finish(end: BafoEnd): void {
    this.phase.set('fim');
    this.feedback.set(end === 'preco' ? `Você levou ${this.state().mine.length} de 5.` : END_LINES[end]);
    this.sfx.play(END_SFX[end], 0.6);
    this.dialog().nativeElement.focus();
  }

  private later(ms: number, run: () => void): void {
    this.timers.push(setTimeout(run, ms));
  }

  private draw(now: number): void {
    const ctx = this.stage().nativeElement.getContext('2d');
    if (!ctx) return;
    this.art.draw(ctx, this.view(now));
  }

  private view(now: number): BafoView {
    const elapsed = now - this.since;
    const { slaps, misses, end, mine } = this.state();
    // Aperta a cada erro, para a partida longa não ficar impossível
    const pace = Math.min(misses, 2);
    const face = this.phase() === 'vendo' && mine.length ? 'espanto' : slaps ? 'sorri' : 'normal';
    switch (this.phase()) {
      case 'mirando':
        this.aim = aimAt(elapsed, pace);
        return { turn: 'voce', aim: this.aim, height: 0.45, face };
      case 'armando': {
        const power = powerAt(elapsed, pace);
        this.bar().nativeElement.style.left = power * 100 + '%';
        return { turn: 'voce', aim: this.aim, height: 0.45 + power * 0.55, face };
      }
      case 'batendo':
        return { turn: 'voce', aim: this.aim, height: Math.max(0, 1 - elapsed / FALL_MS), face };
      case 'menino':
        return { turn: 'menino', aim: 0, height: Math.abs(Math.cos((elapsed / BOY_MS) * Math.PI)), face: 'sorri' };
      case 'vendo':
        // Número apagado: a mão fica parada no ar
        return { turn: end === 'apagado' ? 'voce' : null, aim: this.aim, height: 0.7, face };
      default:
        return { turn: end === 'apagado' ? 'voce' : null, aim: this.aim, height: 0.7, face };
    }
  }
}
