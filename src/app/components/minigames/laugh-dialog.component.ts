import { Component, DestroyRef, ElementRef, Injector, NgZone, OnInit, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import {
  Joke, JokePhase, KIND_LABELS, LAUGH_MAX, WAVES, LaughNpc, LaughState, answersFor, attack, holdStep, isOut, jokeOf, laughResult, phaseAt, playing, reactionLines, silenceAfter, speakerOf, startLaugh,
} from '../../engine/laugh';
import { GameService } from '../../services/game.service';
import { protagonistaId } from '../../services/hud-mood.service';
import { SfxName, SfxService } from '../../services/sfx.service';
import type { MinigameResult } from '../../types/world';
import { npcName } from '../../data/npcs';
import { AmbiencePlayerComponent } from '../audio/ambience-player.component';

type Stage = 'inicio' | 'ler' | 'ouvir' | 'silencio' | 'responder' | 'reacao' | 'fim';
type Seat = { id: string; name: string; art: string; laugh: number; face: 'calmo' | 'segura' | 'ri'; talking: boolean };

const ART_DIR = '/assets/minigames/riso/';
const MUSIC = 'riso.ogg';
const MUSIC_GAIN = 0.55;
/** A partir daqui a pessoa já está visivelmente segurando. */
const STRUGGLING = 40;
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
    '(document:keydown.enter)': 'onEnter($event)',
    '(document:keydown.space)': 'onSpace($event)',
    '(document:keyup.space)': 'hold(false)',
    '(window:blur)': 'hold(false)',
  },
  template: `
    <app-ambience-player [src]="music" [gain]="quiet() ? 0 : musicGain" />
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 backdrop-blur-sm">
      <div #dialog tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="laugh-title"
           class="bg-[#161815] border-4 border-[#2b3028] shadow-2xl w-[96%] max-w-3xl max-h-[98dvh] overflow-y-auto font-mono text-gray-300 p-3 lg:p-4 deitado:p-2 outline-none">
        <h2 id="laugh-title" class="deitado:hidden text-lg text-[#8b9c85] font-bold uppercase tracking-widest">[ Segurar o riso ]</h2>

        <div class="scene mt-3 deitado:mt-0 border-2 border-[#5a4632]" [style.--sway]="sway()">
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

        <div class="grid gap-3 mt-3 deitado:mt-1" [style.grid-template-columns]="'repeat(' + seats().length + ', minmax(0, 1fr))'">
          @for (s of seats(); track s.id) {
            <div>
              <div class="flex justify-between text-[11px] uppercase tracking-wider">
                <span [class.text-white]="s.id === 'voce'">{{ s.name }}</span>
                <span class="text-gray-500 max-lg:hidden">riso</span>
              </div>
              <div class="h-3 mt-1 bg-[#0d0f0c] border border-[#495845]" role="meter" aria-valuemin="0" aria-valuemax="100"
                   [attr.aria-valuenow]="round(s.laugh)" [attr.aria-label]="'Riso: ' + s.name">
                <div class="h-full bar" [style.width.%]="s.laugh" [style.background]="s.laugh > 75 ? '#d8704a' : '#c9a45c'"></div>
              </div>
            </div>
          }
        </div>

        <div class="mt-3 min-h-[4.5rem] deitado:mt-1 deitado:min-h-[3rem] text-sm leading-relaxed" aria-live="polite">
          @switch (stage()) {
            @case ('inicio') {
              <p class="text-white">Quem encher a barra de riso cai na gargalhada e perde.</p>
              <ol class="mt-2 mb-4 grid gap-1.5">
                <li><b class="tag bg-[#8b9c85]">Leia</b> a piada com calma. O tempo só corre quando você clicar.</li>
                <li><b class="tag bg-[#c9a45c]">Segure</b> o botão quando a vontade de rir vier. Ela vem em três ondas.</li>
                <li><b class="tag bg-[#7fb0c4]">Solte</b> entre uma onda e outra para respirar. O ar é a barra azul.</li>
                <li><b class="tag bg-[#8b9c85]">Responda</b> com uma bobagem. Descubra qual tipo derruba cada um.</li>
              </ol>
            }
            @case ('ler') { <p class="text-white text-base">{{ speakerName() }}: '{{ teaser() }}'</p> }
            @case ('ouvir') {
              <p class="text-white text-base">{{ speakerName() }}: '{{ said() }}'</p>
              <p class="sr-only">{{ cue().text }}</p>
            }
            @case ('silencio') { <p class="text-white text-base">{{ speakerName() }}: '{{ said() }}'</p> }
            @case ('responder') {
              <p class="text-gray-400">{{ speakerName() }}: '{{ said() }}'</p>
              <p class="mt-2 mb-3 text-white">Sua vez. Escolha a bobagem que vai fazer {{ target() }} rir.</p>
            }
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
                <button type="button" (click)="answer(a)" class="text-left px-4 py-3 border border-[#495845] hover:border-[#c9a45c] hover:bg-[#2b3028] text-sm">
                  <span class="block text-[10px] uppercase tracking-widest text-[#c9a45c]">{{ kinds[a.kind] }}</span>{{ a.text }}
                </button>
              }
            </div>
          }
          @case ('fim') { }
          @case ('ler') {
            <button #next type="button" (click)="hear()" class="w-full py-5 deitado:py-2.5 border-2 border-[#c9a45c] text-[#f3e3b0] hover:bg-[#2b3028] text-base font-bold uppercase tracking-widest">Li. Pode terminar.</button>
          }
          @case ('reacao') {
            <button #next type="button" (click)="advance()" class="w-full py-5 deitado:py-2.5 border-2 border-[#c9a45c] text-[#f3e3b0] hover:bg-[#2b3028] text-base font-bold uppercase tracking-widest">Continuar</button>
          }
          @default {
            <div class="flex items-center gap-2 mb-2">
              <span class="text-[11px] uppercase tracking-wider text-[#7fb0c4]" aria-hidden="true">Ar</span>
              <div class="flex-1 h-3 bg-[#0d0f0c] border border-[#3d5a66]" role="meter" aria-label="Ar" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="round(state().air)">
                <div class="h-full bar bg-[#7fb0c4]" [style.width.%]="state().air"></div>
              </div>
              <span class="flex gap-1" aria-hidden="true">
                @for (w of waves; track w) { <i class="w-3 h-3 border border-[#c9a45c]" [class.bg-[#c9a45c]]="w < wave() || (w === wave() && phase() === 'pausa')"></i> }
              </span>
            </div>
            <button #holdButton type="button" (click)="onClick($event)" (pointerdown)="onPress($event)" (pointerup)="hold(false)" (pointercancel)="hold(false)" (contextmenu)="$event.preventDefault()"
                    [class]="'cue cue-' + cue().tone"
                    class="w-full py-5 deitado:py-2.5 border-2 text-base font-bold uppercase tracking-widest select-none touch-none">
              {{ cue().text }} <span class="max-lg:hidden font-normal text-sm normal-case opacity-70">(barra de espaço)</span>
            </button>
          }
        }

        <div class="flex flex-wrap justify-end gap-2 mt-3 deitado:mt-1.5">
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
    .scene { position: relative; aspect-ratio: 16 / 9; max-height: 42dvh; margin-inline: auto; overflow: hidden; background: #14100e; }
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
    .tag { display: inline-block; min-width: 6.2rem; margin-right: 0.35rem; padding: 0 0.4rem; text-align: center; color: #14100e; text-transform: uppercase; font-size: 11px; letter-spacing: 1px; }
    .cue { border-color: #495845; color: #9aa394; background: transparent; }
    .cue-segure { border-color: #f3e3b0; background: #c9a45c; color: #14100e; }
    .cue-segurando { border-color: #c9a45c; background: #4a3c20; color: #f3e3b0; }
    .cue-solte { border-color: #cfe6ee; background: #7fb0c4; color: #14100e; }
    .cue-respire { border-color: #7fb0c4; color: #cfe6ee; }
    .bar { transition: width 90ms linear; }
    @media (max-width: 1023.98px) {
      .scene { max-height: 36dvh; }
      .tag { font-size: 13px; }
    }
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
  readonly phase = signal<JokePhase | null>(null);
  readonly wave = signal(0);
  readonly waves = Array.from({ length: WAVES }, (_, i) => i);
  readonly quiet = computed(() => this.stage() === 'silencio');
  /** Já se sabe quem ganhou, mesmo que a última reação ainda esteja na tela. */
  readonly decided = computed(() => laughResult(this.state()));
  readonly result = computed(() => (this.stage() === 'fim' ? this.decided() : null));
  readonly answers = computed(() => answersFor(this.state().round));
  readonly sway = computed(() => Math.min(1.4, this.state().round * 0.22));
  private readonly speaker = signal<LaughNpc>('muro');
  readonly joke = signal({ setup: '', punch: '' });
  readonly speakerName = computed(() => npcName(this.speaker()).toUpperCase());
  /** O começo da piada, com reticências no lugar do desfecho. */
  readonly teaser = computed(() => this.joke().setup.replace(/[.,]+$/, '') + '...');
  readonly said = computed(() => {
    const { setup, punch } = this.joke();
    return this.stage() === 'ouvir' && this.wave() === 0 && this.phase() === 'aviso' ? this.teaser() : setup + ' ' + punch;
  });
  /** O que fazer agora, escrito no próprio botão. */
  readonly cue = computed<{ text: string; tone: 'espera' | 'segure' | 'segurando' | 'solte' | 'respire' }>(() => {
    const phase = this.stage() === 'ouvir' ? this.phase() : null;
    if (!phase) return { text: '...', tone: 'espera' };
    if (this.state().gasp > 0) return { text: 'Sem ar!', tone: 'solte' };
    if (phase === 'pausa') return this.holding() ? { text: 'Solte!', tone: 'solte' } : { text: 'Respire', tone: 'respire' };
    if (this.holding()) return { text: 'Segurando...', tone: 'segurando' };
    return phase === 'piada' ? { text: 'Segure!', tone: 'segure' } : { text: 'Lá vem...', tone: 'espera' };
  });
  readonly kinds = KIND_LABELS;
  /** Quem ainda falta derrubar: "o Muro", "a Mecânica" ou os dois. */
  readonly target = computed(() => {
    const left = playing(this.state());
    return left.length > 1 ? 'os dois' : left[0] === 'muro' ? 'o Muro' : 'a Mecânica';
  });
  readonly seats = computed<Seat[]>(() => {
    const s = this.state();
    const seat = (id: string, name: string, art: string, laugh: number): Seat => ({
      id, name, art, laugh, face: laugh >= LAUGH_MAX || this.stage() === 'fim' ? 'ri' : laugh >= STRUGGLING || (id === 'voce' && this.holding()) ? 'segura' : 'calmo',
      talking: this.stage() === 'ouvir' && this.speaker() === id && this.phase() === 'piada',
    });
    const npc = (id: LaughNpc) => (id in s.npcs ? [seat(id, npcName(id), id, s.npcs[id] ?? 0)] : []);
    return [...npc('muro'), seat('voce', 'Você', this.playerArt, s.you), ...npc('mecanica')];
  });

  private readonly playerArt = protagonistaId(inject(GameService).playerProfile()?.gender);
  private readonly sfx = inject(SfxService);
  private readonly zone = inject(NgZone);
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');
  private readonly holdButton = viewChild<ElementRef<HTMLElement>>('holdButton');
  private readonly nextButton = viewChild<ElementRef<HTMLElement>>('next');
  private readonly injector = inject(Injector);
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
    this.tell();
  }

  answer(joke: Joke): void {
    if (this.stage() !== 'responder') return;
    const before = this.state();
    const after = attack(before, joke.kind);
    const fell = this.present().filter(id => isOut(after, id) && !isOut(before, id));
    this.lines.set(['VOCÊ: \'' + joke.text + '\'', ...reactionLines(before, after, joke.kind)]);
    this.state.set(after);
    this.stage.set('reacao');
    this.focusNext();
    if (fell.length) fell.forEach(id => this.sfx.play(LAUGH_SOUND[id], 0.7));
    else this.sfx.play('riso-prende', 0.5);
  }

  /** Depois da reação, quando o jogador quiser: a próxima piada ou o fim. */
  advance(): void {
    if (this.decided()) this.end();
    else this.tell();
  }

  onPress(event: PointerEvent): void {
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    this.hold(true);
  }

  /** Teclado (Enter) ou leitor de tela: um acionamento prende, outro solta. */
  onClick(event: MouseEvent): void {
    if (event.detail === 0) this.hold(!this.holding());
  }

  /** Enter preso não sai apertando um botão atrás do outro. */
  onEnter(event: Event): void {
    if ((event as KeyboardEvent).repeat) event.preventDefault();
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

  /** Alguém começa a piada. O tempo fica parado enquanto o jogador lê. */
  private tell(): void {
    this.speaker.set(speakerOf(this.state()));
    this.joke.set(jokeOf(this.speaker(), this.state().round));
    this.stage.set('ler');
    this.focusNext();
  }

  /** O desfecho, e a vontade de rir que vem com ele, em tempo real. */
  hear(): void {
    if (this.stage() !== 'ler') return;
    this.phase.set('aviso');
    this.wave.set(0);
    this.stage.set('ouvir');
    this.refocus();
    let s = this.state();
    let seconds = 0;
    let last = performance.now();
    let painted = last;
    const tick = (now: number) => {
      const dt = Math.min(MAX_FRAME_SECONDS, (now - last) / 1000);
      last = now;
      seconds += dt;
      const at = phaseAt(seconds);
      if (at) {
        const gasping = s.gasp > 0;
        s = holdStep(s, at.phase, this.holding(), dt);
        if (!gasping && s.gasp > 0) this.sfx.play('riso-prende', 0.7);
        if (this.wave() !== at.wave) this.wave.set(at.wave);
        if (this.phase() !== at.phase) this.phase.set(at.phase);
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

  /** Leva o foco ao botão de seguir, para ele responder ao espaço e ao Enter. */
  private focusNext(): void {
    afterNextRender(() => this.nextButton()?.nativeElement.focus({ preventScroll: true }), { injector: this.injector });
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
