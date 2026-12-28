import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { DiceRoll, DiceService, describeSum, rollerName } from '../../services/dice.service';
import { AmbiencePlayerComponent } from '../audio/ambience-player.component';
import { SfxName, SfxService } from '../../services/sfx.service';
import { REROLL_STAMINA, RollTier, STAT_LABELS, TIER_LABELS, canReroll, riskLabel } from '../../engine/dice';
import type { Helper } from '../../engine/dice-help';
import { D20Renderer } from './d20-renderer';
import { Hit, REST_Y, THROW_MS, planThrow } from './d20-throw';

const FADE_DELAY_MS = 250;
const FADE_MS = 900;
const REVEAL_DELAY_MS = 300;
/** Só batidas fortes sacodem a tela. */
const SHAKE_VOLUME = 0.5;
const SHAKE_MS = 220;

const TENSION_AMBIENCE = 'dado-tensao.ogg';
const TENSION_GAIN = 0.8;
/** Onde o som da cena deixou de existir, o dado também quase não se ouve. */
const HUSHED = 0.25;
const TABLE_HITS: SfxName[] = ['dado-mesa-1', 'dado-mesa-2', 'dado-mesa-3'];
const TIER_SOUNDS: Record<RollTier, SfxName> = {
  sucesso: 'dado-sucesso', preco: 'dado-preco', falha: 'dado-falha', apagado: 'dado-apagado',
};

const TIER_COLORS: Record<RollTier, string> = {
  sucesso: '#a3c585', preco: '#e9c97e', falha: '#d9705f', apagado: '#b9b3c9',
};

/** O d20 arremessado por cima da tela. Mostra a rolagem pedida ao DiceService e espera o jogador continuar. */
@Component({
  selector: 'app-dice-overlay',
  standalone: true,
  imports: [AmbiencePlayerComponent],
  host: { '(document:keydown)': 'onKeydown($event)' },
  template: `
    <app-ambience-player [src]="tension()" [gain]="tensionGain()" />
    @if (dice.current(); as roll) {
      <div class="fixed inset-0 z-[120] bg-black/65 font-mono dice-enter" role="dialog" aria-modal="true" aria-label="Rolagem de dado"
           [class.dice-shake]="shaking()">
        <canvas #canvas class="absolute inset-0 w-full h-full" style="image-rendering: pixelated" aria-hidden="true"></canvas>

        <div class="absolute inset-x-0 top-[5vh] deitado:top-1 deitado:text-left px-5 deitado:px-2 text-center pointer-events-none">
          <div class="inline-block bg-[#08080c]/90 px-5 py-2 max-w-2xl deitado:max-w-[30vw] deitado:px-3">
            <p class="text-white text-sm md:text-base">{{ roll.title }}</p>
            <p class="text-gray-400 text-xs mt-1">{{ subtitle() }}</p>
          </div>
        </div>

        @if (revealed()) {
          <!-- Abaixo do dado; em tela baixa o espaço encolhe para os botões caberem -->
          <div class="absolute inset-0 px-5 pb-3 flex flex-col items-center deitado:px-2 deitado:items-end deitado:justify-center">
            <div aria-hidden="true" class="deitado:hidden" [style.flex]="'0 1 calc(' + restPercent + '% + 135px)'"></div>
            <div class="bg-[#08080c] border border-[#57534e] px-4 md:px-6 py-3 md:py-4 text-center max-w-xl w-full deitado:w-[34%] max-h-full overflow-y-auto shrink-0 dice-result" role="status">
              <p class="text-xl md:text-2xl font-bold" [style.color]="colors[roll.result.tier]">{{ labels[roll.result.tier] }}</p>
              <p class="text-gray-300 text-xs md:text-sm mt-1">{{ sum() }}</p>
              @if (note(); as text) {
                <p class="text-gray-400 text-xs mt-1">{{ text }}</p>
              }
              <div class="flex flex-wrap justify-center gap-2 md:gap-3 mt-3 md:mt-4 text-xs uppercase tracking-widest">
                @if (dice.canReroll()) {
                  <button type="button" (click)="dice.reroll()" class="px-4 py-2 border border-[#57534e] text-gray-300 hover:border-[#e9c97e] hover:text-white">
                    Insistir (-{{ rerollCost }} de fôlego{{ roll.check.who ? ' · ' + rollerName(roll.check) : '' }})
                  </button>
                }
                @for (h of dice.helpers(); track h.id) {
                  <button type="button" [disabled]="h.tired" (click)="dice.help(h.id)"
                          class="px-4 py-2 border border-[#57534e] text-gray-300 enabled:hover:border-[#e9c97e] enabled:hover:text-white disabled:opacity-50">
                    {{ helpLabel(h) }}
                  </button>
                }
                <button #continueButton type="button" (click)="dice.finish()" class="px-4 py-2 border-2 border-[#495845] bg-[#2d372b] hover:bg-[#495845] hover:text-white">
                  Continuar
                </button>
              </div>
            </div>
          </div>
        }
      </div>
    }
  `,
})
export class DiceOverlayComponent {
  readonly dice = inject(DiceService);
  /** A cena está sem som (o Nada apagou): abafa o dado. */
  readonly hushed = input(false);
  private readonly sfx = inject(SfxService);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  private readonly continueButton = viewChild<ElementRef<HTMLButtonElement>>('continueButton');

  readonly labels = TIER_LABELS;
  readonly colors = TIER_COLORS;
  readonly rerollCost = REROLL_STAMINA;
  readonly rollerName = rollerName;
  readonly restPercent = REST_Y * 100;
  readonly revealed = this.dice.revealed;
  readonly shaking = signal(false);
  private frame = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];

  readonly tension = computed(() => (this.dice.current() && !this.revealed() ? TENSION_AMBIENCE : undefined));
  readonly tensionGain = computed(() => TENSION_GAIN * (this.hushed() ? HUSHED : 1));

  readonly sum = computed(() => {
    const roll = this.dice.current();
    return roll ? describeSum(roll.result) : '';
  });
  readonly subtitle = computed(() => {
    const roll = this.dice.current();
    if (!roll) return '';
    const check = roll.thrown.helping ? roll.thrown : roll.check;
    const base = `${rollerName(check)}: ${STAT_LABELS[check.stat]} +${check.bonus} · ${riskLabel(check.dc)} (${check.dc})`;
    return check.hesitates ? base + ' · hesita, porque não confia em você' : base;
  });

  /** O que o resultado sozinho não explica: a ajuda que não serviu, ou o cansaço de quem rola. */
  readonly note = computed(() => {
    const roll = this.dice.current();
    if (!roll) return '';
    if (roll.thrown !== roll.result) return `${rollerName(roll.thrown)} tentou ajudar, mas não mudou nada. Vale o resultado anterior.`;
    if (!roll.check.who || !canReroll(roll.result, REROLL_STAMINA) || this.dice.canReroll()) return '';
    return `${rollerName(roll.check)} está sem fôlego para insistir.`;
  });

  helpLabel({ check, tired }: Helper): string {
    if (tired) return `${rollerName(check)} está sem fôlego`;
    return `Ajuda: ${rollerName(check)}, ${STAT_LABELS[check.stat]} +${check.bonus}${check.hesitates ? ', hesita' : ''} (-${REROLL_STAMINA} de fôlego)`;
  }

  constructor() {
    this.sfx.preload(['dado-arremesso', ...TABLE_HITS, 'dado-parede', 'dado-vinte', ...Object.values(TIER_SOUNDS)]);
    effect(() => {
      const roll = this.dice.current();
      const canvas = this.canvas()?.nativeElement;
      untracked(() => {
        this.stop();
        if (roll && canvas) this.throwDie(roll, new D20Renderer(canvas));
      });
    });
    // Quem joga pelo teclado segue com Enter
    effect(() => this.continueButton()?.nativeElement.focus({ preventScroll: true }));
    inject(DestroyRef).onDestroy(() => {
      this.stop();
      this.dice.cancel();
    });
  }

  onKeydown(event: KeyboardEvent): void {
    if (!this.dice.current()) return;
    if (!this.revealed() || event.key !== 'Escape') return;
    event.preventDefault();
    this.dice.finish();
  }

  private stop(): void {
    cancelAnimationFrame(this.frame);
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.revealed.set(false);
    this.shaking.set(false);
  }

  private throwDie(roll: DiceRoll, renderer: D20Renderer): void {
    const { die, blanks } = roll.thrown;
    const at = planThrow(die, renderer.width, renderer.height, renderer.radius);
    let start: number | null = null;
    this.play('dado-arremesso');
    const step = (now: number) => {
      start ??= now;
      const progress = Math.min(1, (now - start) / THROW_MS);
      const f = at(progress);
      const settled = progress === 1;
      f.hits.forEach(hit => this.hit(hit));
      renderer.draw(f.x, f.y, f.height, f.orientation, { blanks, settled: settled ? die : null, fade: 0 });
      if (!settled) this.frame = requestAnimationFrame(step);
      else if (roll.thrown.tier === 'apagado') this.erase(renderer, f, die, blanks, now);
      else this.later(() => this.reveal(roll), REVEAL_DELAY_MS);
    };
    this.frame = requestAnimationFrame(step);
  }

  private reveal(roll: DiceRoll): void {
    this.revealed.set(true);
    const useless = roll.thrown !== roll.result;
    this.play(roll.thrown.die === 20 ? 'dado-vinte' : TIER_SOUNDS[useless ? 'falha' : roll.result.tier]);
  }

  private play(name: SfxName, volume = 1): void {
    this.sfx.play(name, volume * (this.hushed() ? HUSHED : 1));
  }

  /** O número da face se desfaz em pó antes de o resultado aparecer. */
  private erase(renderer: D20Renderer, rest: ReturnType<ReturnType<typeof planThrow>>, die: number, blanks: number, since: number): void {
    this.play(TIER_SOUNDS.apagado);
    const step = (now: number) => {
      const fade = Math.min(1, Math.max(0, (now - since - FADE_DELAY_MS) / FADE_MS));
      renderer.draw(rest.x, rest.y, 0, rest.orientation, { blanks, settled: die, fade });
      if (fade < 1) this.frame = requestAnimationFrame(step);
      else this.revealed.set(true);
    };
    this.frame = requestAnimationFrame(step);
  }

  private hit({ volume, wall }: Hit): void {
    this.play(wall ? 'dado-parede' : TABLE_HITS[Math.floor(Math.random() * TABLE_HITS.length)], volume);
    if (volume <= SHAKE_VOLUME) return;
    this.shaking.set(true);
    this.later(() => this.shaking.set(false), SHAKE_MS);
  }

  private later(action: () => void, ms: number): void {
    this.timers = [...this.timers, setTimeout(action, ms)];
  }
}
