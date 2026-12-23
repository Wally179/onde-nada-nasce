import { Component, DestroyRef, ElementRef, NgZone, OnInit, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import {
  Joke, JokePhase, LAUGH_MAX, LaughNpc, LaughState, answersFor, attack, holdStep, isOut, jokeParts, laughResult, phaseAt, reactionLines, silenceAfter, speakerOf, startLaugh,
} from '../../engine/laugh';
import { GameService } from '../../services/game.service';
import { protagonistaId } from '../../services/hud-mood.service';
import { SfxName, SfxService } from '../../services/sfx.service';
import type { MinigameResult } from '../../types/world';
import { npcName } from '../../data/npcs';
import { AmbiencePlayerComponent } from '../audio/ambience-player.component';

type Stage = 'inicio' | 'ouvir' | 'silencio' | 'responder' | 'reacao' | 'fim';
type Seat = { id: string; name: string; art: string; laugh: number; face: 'calmo' | 'segura' | 'ri'; talking: boolean };

const ART_DIR = '/assets/minigames/riso/';
const MUSIC = 'riso.ogg';
const MUSIC_GAIN = 0.55;
/** A partir daqui a pessoa já está visivelmente segurando. */
const STRUGGLING = 40;
const REACTION_MS = 2600;
/** As contas são feitas a cada quadro; a tela só precisa mudar algumas vezes por segundo. */
const PAINT_MS = 60;
const MAX_FRAME_SECONDS = 0.1;
const LAUGH_SOUND: Record<string, SfxName> = { muro: 'riso-muro', mecanica: 'riso-mecanica', voce: 'riso-voce' };

/** Mini game escondido: segurar o riso no sofá, com quem estiver junto. */
@Component({
  selector: 'app-laugh-dialog',
  standalone: true,
  imports: [AmbiencePlayerComponent],
  host: {
    '(document:keydown.escape)': 'leave()',
    '(document:keydown.space)': 'onSpace($event)',
    '(document:keyup.space)': 'hold(false)',
    '(window:blur)': 'hold(false)',
  },
  template: `
    <app-ambience-player [src]="music" [gain]="quiet() ? 0 : musicGain" />
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 backdrop-blur-sm">
      <div #dialog tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="laugh-title"
           class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[96%] max-w-3xl max-h-[98dvh] overflow-y-auto font-mono text-gray-300 p-4 outline-none">
        <h2 id="laugh-title" class="text-lg text-[#8b9c85] font-bold uppercase tracking-widest">[ Segurar o riso ]</h2>

        <div class="scene mt-3 border-2 border-[#5a4632]" [style.--sway]="sway()">
          <div class="stage" [class.adrift]="stage() !== 'inicio'">
            <img [src]="dir + 'sofa.webp'" alt="" class="layer" />
            @for (s of seats(); track s.id) {
              <div class="seat" [class]="'seat at-' + s.id" [class.talking]="s.talking" [class.shaking]="s.face === 'segura'" [class.gone]="s.face === 'ri'">
                @for (f of faces; track f) {
                  <img [src]="dir + s.art + '-' + f + '.webp'" alt="" [class.on]="s.face === f" />
                }
              </div>
            }
            <img [src]="dir + 'mesa.webp'" alt="" class="layer" />
            <div class="tv" aria-hidden="true"></div>
            <img [src]="dir + 'fumaca.webp'" alt="" class="layer smoke" [style.opacity]="stage() === 'inicio' ? 0.25 : 1" />
          </div>
        </div>

        <div class="grid gap-3 mt-3" [style.grid-template-columns]="'repeat(' + seats().length + ', minmax(0, 1fr))'">
          @for (s of seats(); track s.id) {
            <div>
              <div class="flex justify-between text-[11px] uppercase tracking-wider">
                <span [class.text-white]="s.id === 'voce'">{{ s.name }}</span>
              </div>
              <div class="h-3 mt-1 bg-[#0d0f0c] border border-[#495845]" role="meter" aria-valuemin="0" aria-valuemax="100"
                   [attr.aria-valuenow]="round(s.laugh)" [attr.aria-label]="'Riso: ' + s.name">
                <div class="h-full bar" [style.width.%]="s.laugh" [style.background]="s.laugh > 75 ? '#d8704a' : '#c9a45c'"></div>
              </div>
            </div>
          }
        </div>

        <div class="mt-3 min-h-[5.5rem] text-sm leading-relaxed" aria-live="polite">
          @switch (stage()) {
            @case ('inicio') {
              <p>Quem gargalhar primeiro perde. Quando a piada vier, prenda o ar. Solte nas pausas para respirar, porque o ar acaba.</p>
              <p class="mt-1 text-gray-400">Depois é a sua vez. Cada um tem um fraco.</p>
            }
            @case ('ouvir') {
              <p class="text-white text-base">{{ speakerName() }}: '{{ said() }}'</p>
              <p class="mt-1 text-[#c9a45c] min-h-[1.25rem]">{{ hint() }}</p>
            }
            @case ('silencio') { <p class="text-gray-500">...</p> }
            @case ('responder') { <p class="text-white">Sua vez. Sem rir da própria piada.</p> }
            @default { @for (l of lines(); track l) { <p class="mb-1">{{ l }}</p> } }
          }
        </div>

        @switch (stage()) {
          @case ('inicio') {
            <button type="button" (click)="start()" class="w-full py-4 border-2 border-[#c9a45c] text-[#f3e3b0] hover:bg-[#2b3028] text-sm uppercase tracking-widest">Acender</button>
          }
          @case ('responder') {
            <div class="grid gap-2">
              @for (a of answers(); track a.text) {
                <button type="button" (click)="answer(a)" class="text-left px-4 py-3 border border-[#495845] hover:border-[#c9a45c] hover:bg-[#2b3028] text-sm">{{ a.text }}</button>
              }
            </div>
          }
          @case ('fim') { }
          @default {
            <div class="h-2 mb-2 bg-[#0d0f0c] border border-[#3d5a66]" role="meter" aria-label="Ar" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="round(state().air)">
              <div class="h-full bar bg-[#7fb0c4]" [style.width.%]="state().air"></div>
            </div>
            <button #holdButton type="button" (click)="onClick($event)" (pointerdown)="onPress($event)" (pointerup)="hold(false)" (pointercancel)="hold(false)" (contextmenu)="$event.preventDefault()"
                    [class.bg-[#2b3028]]="holding()"
                    class="w-full py-5 border-2 border-[#7fb0c4] text-[#cfe6ee] text-sm uppercase tracking-widest select-none touch-none">
              {{ state().gasp > 0 ? 'Sem ar!' : holding() ? 'Segurando...' : 'Segurar' }} <span class="max-lg:hidden text-gray-400 normal-case">(espaço)</span>
            </button>
          }
        }

        <div class="flex flex-wrap justify-end gap-2 mt-3">
          @if (result(); as end) {
            <button type="button" (click)="start()" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">De novo</button>
            <button type="button" (click)="finished.emit(end)" class="px-4 py-2 border border-terminal-green/60 text-terminal-green hover:bg-[#2b3028] text-xs uppercase">Recuperar o fôlego</button>
          } @else if (!decided()) {
            <button type="button" (click)="closed.emit()" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Agora não</button>
            <button type="button" (click)="finished.emit('pulou')" class="px-4 py-2 border border-[#495845] hover:bg-[#2b3028] text-xs uppercase">Só fumar, sem jogo</button>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    .scene { position: relative; aspect-ratio: 16 / 9; max-height: 46dvh; margin-inline: auto; overflow: hidden; background: #14100e; }
    .stage { position: absolute; inset: 0; }
    .adrift { animation: adrift 7s ease-in-out infinite; }
    .layer { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .stage img { image-rendering: pixelated; }
    .seat { position: absolute; bottom: 0; width: 33.334%; height: 77.778%; transform: translateX(-50%); transform-origin: 50% 100%; }
    .seat img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; object-position: bottom; visibility: hidden; animation: breathe 3.4s steps(4) infinite; transform-origin: 50% 100%; }
    .seat img.on { visibility: visible; }
    .at-muro { left: 23%; }
    .at-voce { left: 50%; }
    .at-mecanica { left: 77%; }
    .at-mecanica img { animation-delay: -1.2s; }
    .at-voce img { animation-delay: -2.3s; }
    .talking img { animation: talk 0.42s steps(2) infinite; }
    .shaking:not(.talking) img { animation: shake 0.24s steps(2) infinite; }
    .gone img { animation: guffaw 0.34s steps(3) infinite; }
    .smoke { pointer-events: none; transition: opacity 4s linear; }
    .tv { position: absolute; inset: 0; pointer-events: none; mix-blend-mode: soft-light; background: linear-gradient(115deg, #7fb0c4aa, #7fb0c422 55%, transparent); animation: tv 5.3s steps(9) infinite; }
    .bar { transition: width 90ms linear; }
    @keyframes adrift { 0%, 100% { transform: rotate(calc(var(--sway) * -1deg)) scale(calc(1 + var(--sway) * 0.03)); } 50% { transform: rotate(calc(var(--sway) * 1deg)) scale(calc(1 + var(--sway) * 0.03)); } }
    @keyframes breathe { 50% { transform: scaleY(1.012); } }
    @keyframes talk { 50% { transform: translateY(-1.5%); } }
    @keyframes shake { 0% { transform: translateX(-0.7%); } 100% { transform: translateX(0.7%); } }
    @keyframes guffaw { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3%) rotate(1.5deg); } }
    @keyframes tv { 0%, 100% { opacity: 0.5; } 17% { opacity: 0.8; } 31% { opacity: 0.4; } 52% { opacity: 0.9; } 74% { opacity: 0.6; } }
    @media (prefers-reduced-motion: reduce) { .adrift, .seat img, .tv { animation: none !important; } }
  `,
})
export class LaughDialogComponent implements OnInit {
  /** Quem está no sofá com o jogador. */
  readonly npcs = input.required<string[]>();
  readonly finished = output<MinigameResult>();
  /** Fechou sem acender: o baseado continua guardado. */
  readonly closed = output<void>();

  readonly dir = ART_DIR;
  readonly music = MUSIC;
  readonly musicGain = MUSIC_GAIN;
  readonly faces = ['calmo', 'segura', 'ri'] as const;
  readonly round = Math.round;

  readonly state = signal<LaughState>(startLaugh([]));
  readonly stage = signal<Stage>('inicio');
  readonly holding = signal(false);
  readonly lines = signal<string[]>([]);
  private readonly phase = signal<JokePhase | null>(null);
  readonly quiet = computed(() => this.stage() === 'silencio');
  /** Já se sabe quem ganhou, mesmo que a última reação ainda esteja na tela. */
  readonly decided = computed(() => laughResult(this.state()));
  readonly result = computed(() => (this.stage() === 'fim' ? this.decided() : null));
  readonly answers = computed(() => answersFor(this.state().round));
  readonly sway = computed(() => Math.min(1.4, this.state().round * 0.22));
  private readonly speaker = signal<LaughNpc>('muro');
  readonly speakerName = computed(() => npcName(this.speaker()).toUpperCase());
  private readonly parts = computed(() => jokeParts(this.speaker(), this.state().round));
  readonly said = computed(() => {
    const now = this.phase();
    return now ? this.parts().slice(0, now.phase === 'aviso' ? now.part : now.part + 1).join(' ') : this.parts().join(' ');
  });
  readonly hint = computed(() => {
    const now = this.phase()?.phase;
    return now === 'aviso' ? 'Lá vem...' : now === 'piada' ? 'Segura!' : now === 'pausa' ? 'Respira.' : '';
  });
  readonly seats = computed<Seat[]>(() => {
    const s = this.state();
    const seat = (id: string, name: string, art: string, laugh: number): Seat => ({
      id, name, art, laugh, face: laugh >= LAUGH_MAX || this.stage() === 'fim' ? 'ri' : laugh >= STRUGGLING || (id === 'voce' && this.holding()) ? 'segura' : 'calmo',
      talking: this.stage() === 'ouvir' && this.speaker() === id && this.phase()?.phase === 'piada',
    });
    const npc = (id: LaughNpc) => (id in s.npcs ? [seat(id, npcName(id), id, s.npcs[id] ?? 0)] : []);
    return [...npc('muro'), seat('voce', 'Você', this.playerArt, s.you), ...npc('mecanica')];
  });

  private readonly playerArt = protagonistaId(inject(GameService).playerProfile()?.gender);
  private readonly sfx = inject(SfxService);
  private readonly zone = inject(NgZone);
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');
  private readonly holdButton = viewChild<ElementRef<HTMLElement>>('holdButton');
  private laughs: ReturnType<typeof setTimeout>[] = [];
  private frame = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.sfx.preload(['riso-prende', 'riso-muro', 'riso-mecanica', 'riso-voce']);
    afterNextRender(() => this.dialog().nativeElement.focus());
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  ngOnInit(): void {
    this.state.set(this.fresh());
  }

  start(): void {
    this.stop();
    this.state.set(this.fresh());
    this.sfx.play('respiracao', 0.5);
    this.listen();
  }

  answer(joke: Joke): void {
    if (this.stage() !== 'responder') return;
    const before = this.state();
    const after = attack(before, joke.kind);
    const fell = this.present().filter(id => isOut(after, id) && !isOut(before, id));
    this.lines.set(['VOCÊ: \'' + joke.text + '\'', ...reactionLines(before, after, joke.kind)]);
    this.state.set(after);
    this.stage.set('reacao');
    this.refocus();
    if (fell.length) fell.forEach(id => this.sfx.play(LAUGH_SOUND[id], 0.7));
    else this.sfx.play('riso-prende', 0.5);
    this.later(REACTION_MS, () => (laughResult(after) ? this.end() : this.listen()));
  }

  onPress(event: PointerEvent): void {
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    this.hold(true);
  }

  /** Teclado (Enter) ou leitor de tela: um acionamento prende, outro solta. */
  onClick(event: MouseEvent): void {
    if (event.detail === 0) this.hold(!this.holding());
  }

  onSpace(event: Event): void {
    if (this.stage() !== 'ouvir') return; // nos outros momentos o espaço aciona o botão em foco
    const target = event.target;
    if (target instanceof HTMLButtonElement && target !== this.holdButton()?.nativeElement) return;
    event.preventDefault();
    if (!(event as KeyboardEvent).repeat) this.hold(true);
  }

  hold(on: boolean): void {
    if (this.holding() !== on) this.holding.set(on && this.stage() === 'ouvir');
  }

  /** Esc: se já acabou, vale o resultado. */
  leave(): void {
    const end = this.decided();
    if (end) this.finished.emit(end);
    else this.closed.emit();
  }

  private present(): LaughNpc[] {
    return this.npcs().filter((id): id is LaughNpc => id === 'muro' || id === 'mecanica');
  }

  private fresh(): LaughState {
    return startLaugh(this.present());
  }

  /** Alguém solta a bobagem, em pedaços; a barra corre em tempo real. */
  private listen(): void {
    this.speaker.set(speakerOf(this.state()));
    this.phase.set({ part: 0, phase: 'aviso' });
    this.stage.set('ouvir');
    this.refocus();
    const parts = this.parts().length;
    let s = this.state();
    let seconds = 0;
    let last = performance.now();
    let painted = last;
    const tick = (now: number) => {
      const dt = Math.min(MAX_FRAME_SECONDS, (now - last) / 1000);
      last = now;
      seconds += dt;
      const at = phaseAt(seconds, parts);
      if (at) {
        const gasping = s.gasp > 0;
        s = holdStep(s, at.phase, this.holding(), dt);
        if (!gasping && s.gasp > 0) this.sfx.play('riso-prende', 0.7);
        const was = this.phase();
        if (was?.part !== at.part || was.phase !== at.phase) this.phase.set(at);
      }
      const over = !at || laughResult(s) !== null;
      if (over || now - painted >= PAINT_MS) {
        painted = now;
        this.state.set(s);
      }
      if (over) this.zone.run(() => this.heard());
      else this.frame = requestAnimationFrame(tick);
    };
    this.zone.runOutsideAngular(() => (this.frame = requestAnimationFrame(tick)));
  }

  private heard(): void {
    this.holding.set(false);
    this.refocus();
    if (laughResult(this.state())) {
      this.sfx.play(LAUGH_SOUND['voce'], 0.7);
      this.end();
      return;
    }
    const silence = silenceAfter(this.state().round);
    if (!silence) {
      this.stage.set('responder');
      return;
    }
    this.stage.set('silencio');
    this.later(silence * 1000, () => this.stage.set('responder'));
  }

  /** Ganhe quem ganhar, todo mundo acaba rindo. */
  private end(): void {
    const lost = laughResult(this.state()) === 'perdeu';
    this.lines.set([lost ? 'Sai pelo nariz. Você perdeu, e já não importa.' : 'Você ganhou. Dura três segundos, e aí você cai junto.']);
    this.stage.set('fim');
    this.refocus();
    const others = lost ? this.present() : ['voce'];
    this.laughs = others.map((id, i) => setTimeout(() => this.sfx.play(LAUGH_SOUND[id], 0.55), 500 + i * 350));
  }

  private refocus(): void {
    this.dialog().nativeElement.focus({ preventScroll: true });
  }

  private later(ms: number, next: () => void): void {
    this.stop();
    this.timer = setTimeout(next, ms);
  }

  private stop(): void {
    cancelAnimationFrame(this.frame);
    if (this.timer) clearTimeout(this.timer);
    this.laughs.forEach(clearTimeout);
    this.laughs = [];
    this.timer = null;
  }
}
