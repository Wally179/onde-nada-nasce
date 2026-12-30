import { Particle, drawParticles, isReady, loadArt, prefersReducedMotion, stepParticles } from './pixel-stage';
import { BAFO_CARDS, BafoHit } from '../../engine/bafo';

/** A tira das figurinhas: cinco craques de 94, 56x76 cada. */
const CARD_W = 56;
const CARD_H = 76;
export const CARD_NAMES = ['Romário', 'Bebeto', 'Taffarel', 'Dunga', 'Branco'];

const PILE = { x: 168, y: 118 };
/** Quanto a mão anda para cada lado. */
const SWAY_X = 62;
const LIE_W = 36;
const LIE_H = 30;
/** A tira do menino (normal, pisca, sorri, espanto) e a das mãos (a sua, a dele). */
const BOY_W = 72;
const BOY_H = 92;
const BOY = { x: PILE.x - BOY_W / 2, y: 16 };
/** Daqui para baixo são as pernas cruzadas, que não respiram. */
const LEGS = 62;
const FACES = { normal: 0, pisca: 1, sorri: 2, espanto: 3 };
const HAND_W = 64;
const HAND_H = 76;
const WON_W = 36;
const WON_H = 49;
const DUST = ['#d8c3a0', '#8a8378', '#b7ad98'];

export type BafoView = {
  /** De quem é a mão no ar (null = nenhuma). */
  turn: 'voce' | 'menino' | null;
  aim: number;
  /** 0 = encostada no monte, 1 = lá em cima. */
  height: number;
  face: 'sorri' | 'normal' | 'espanto';
};

type Flip = { card: number; mine: boolean; start: number; to: { x: number; y: number } };

const FLIP_FRAMES = 20;
const LIFT_FRAMES = 10;

/** Elipse em pixel, linha a linha, sem borda borrada. */
function blob(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  for (let y = -Math.round(ry); y <= ry; y++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.5)) ** 2)));
    ctx.fillRect(Math.round(cx) - half, Math.round(cy) + y, half * 2, 1);
  }
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Desenha o menino, o monte, a mão em concha e as figurinhas virando. */
export class BafoStage {
  private readonly floor = loadArt('bafo-calcada');
  private readonly cards = loadArt('figurinhas-94');
  private readonly boy = loadArt('bafo-menino');
  private readonly hands = loadArt('bafo-maos');
  private readonly back = loadArt('bafo-monte-verso');
  private readonly calm = prefersReducedMotion();
  private tick = 0;
  private shake = 0;
  private lift = 0;
  private particles: Particle[] = [];
  private flips: Flip[] = [];

  /** A mão bateu: levanta poeira. */
  impact(aim: number, hit: BafoHit): void {
    this.shake = this.calm ? 0 : 6;
    this.burst(PILE.x + aim * SWAY_X, PILE.y + 6, this.calm ? 6 : 18);
    if (hit === 'nenhuma' && Math.abs(aim) <= 0.6) this.lift = LIFT_FRAMES;
  }

  /** Vira as figurinhas que alguém ganhou: as suas na sua frente, as dele do lado dele. */
  take(cards: readonly number[], mine: boolean): void {
    cards.forEach((card, i) => {
      const n = this.flips.filter(f => f.mine === mine).length;
      const to = mine
        ? { x: PILE.x - (BAFO_CARDS * (WON_W + 4) - 4) / 2 + n * (WON_W + 4), y: 136 }
        : { x: 14 + (n % 3) * (WON_W + 4), y: 26 + Math.floor(n / 3) * (WON_H + 4) };
      this.flips.push({ card, mine, to, start: this.tick + i * 3 });
    });
  }

  draw(ctx: CanvasRenderingContext2D, view: BafoView): void {
    this.tick++;
    const jolt = this.shake > 0 ? (this.shake-- % 2 ? 2 : -1) : 0;
    ctx.save();
    ctx.translate(0, jolt);
    if (isReady(this.floor)) ctx.drawImage(this.floor, 0, 0);
    this.drawBoy(ctx, view.face);
    this.drawPile(ctx);
    this.drawFlips(ctx);
    this.particles = stepParticles(this.particles, 0.1);
    drawParticles(ctx, this.particles);
    if (view.turn) this.drawHand(ctx, view);
    ctx.restore();
  }

  /** Sentado no degrau, do outro lado do monte: respira um pixel e pisca. */
  private drawBoy(ctx: CanvasRenderingContext2D, face: BafoView['face']): void {
    blob(ctx, PILE.x, 106, 40, 6, 'rgba(15, 10, 8, 0.35)');
    if (!isReady(this.boy)) return;
    const up = !this.calm && Math.floor(this.tick / 14) % 2 ? 1 : 0;
    const blink = !this.calm && face === 'normal' && this.tick % 48 < 3;
    const x = FACES[blink ? 'pisca' : face] * BOY_W;
    ctx.drawImage(this.boy, x, LEGS - 1, BOY_W, BOY_H - LEGS + 1, BOY.x, BOY.y + LEGS - 1, BOY_W, BOY_H - LEGS + 1);
    ctx.drawImage(this.boy, x, up, BOY_W, LEGS - up, BOY.x, BOY.y, BOY_W, LEGS - up);
  }

  private drawPile(ctx: CanvasRenderingContext2D): void {
    if (!isReady(this.cards)) return;
    const jump = this.lift > 0 ? Math.sin((this.lift-- / LIFT_FRAMES) * Math.PI) : 0;
    const left = BAFO_CARDS - this.flips.length;
    blob(ctx, PILE.x, PILE.y + LIE_H / 2, LIE_W / 2 + 5, 5, 'rgba(15, 10, 8, 0.45)');
    for (let i = 0; i < left; i++) {
      const up = i * 3 + Math.round(jump * i * 4);
      const skew = Math.round((i % 2 ? 2 : -2) * (1 + jump * 2));
      this.drawBack(ctx, PILE.x - LIE_W / 2 + skew, PILE.y - LIE_H / 2 - up, LIE_W, LIE_H);
      box(ctx, PILE.x - LIE_W / 2 + skew + 1, PILE.y + LIE_H / 2 - up, LIE_W - 2, 1, '#2a2420');
    }
  }

  /** Cada figurinha sobe girando e cai virada para cima na sua frente. */
  private drawFlips(ctx: CanvasRenderingContext2D): void {
    if (!isReady(this.cards)) return;
    for (const flip of this.flips) {
      const t = Math.min(1, Math.max(0, (this.tick - flip.start) / FLIP_FRAMES));
      const turn = Math.cos(t * Math.PI * 3);
      const x = PILE.x - LIE_W / 2 + (flip.to.x - (PILE.x - LIE_W / 2)) * t;
      const y = PILE.y - LIE_H / 2 + (flip.to.y - (PILE.y - LIE_H / 2)) * t - Math.sin(t * Math.PI) * 70;
      const w = LIE_W + (WON_W - LIE_W) * t;
      const full = LIE_H + (WON_H - LIE_H) * t;
      const h = Math.max(2, Math.round(full * (this.calm ? 1 : Math.abs(turn))));
      const top = Math.round(y + (full - h) / 2);
      if (turn > 0) this.drawBack(ctx, x, top, w, h);
      else ctx.drawImage(this.cards, flip.card * CARD_W, 0, CARD_W, CARD_H, Math.round(x), top, Math.round(w), h);
      if (t === 1 && flip.card === 0 && !this.calm && this.tick % 8 < 4) {
        box(ctx, x - 2, y - 2, 3, 3, '#f3e3b0');
        box(ctx, x + w, y + h - 2, 3, 3, '#f3e3b0');
      }
    }
  }

  private drawBack(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    if (isReady(this.back)) ctx.drawImage(this.back, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  /** A mão em concha; a sombra mostra onde ela vai cair. */
  private drawHand(ctx: CanvasRenderingContext2D, view: BafoView): void {
    const mine = view.turn === 'voce';
    const x = PILE.x + view.aim * SWAY_X;
    blob(ctx, x, PILE.y + 8, 19 * (1.2 - view.height * 0.4), 9 * (1.2 - view.height * 0.4), 'rgba(15, 10, 8, 0.4)');
    if (!isReady(this.hands)) return;
    // Levantar a mão é trazê-la para perto de quem olha (maior e mais baixa), sem esconder o monte
    const size = 1 + view.height * 0.25;
    const w = Math.round(HAND_W * size), h = Math.round(HAND_H * size);
    const left = Math.round(x - 22 * size);
    if (mine) {
      const top = Math.round(PILE.y - 14 + 34 * view.height);
      ctx.drawImage(this.hands, 0, 0, HAND_W, HAND_H, left, top, w, h);
      // o braço continua até a borda de baixo
      if (top + h < 189) ctx.drawImage(this.hands, 0, HAND_H - 2, HAND_W, 2, left, top + h, w, 189 - top - h);
    } else {
      const top = Math.round(PILE.y - 44 - 26 * view.height);
      const from = Math.round(x - w / 2);
      ctx.drawImage(this.hands, HAND_W, 0, HAND_W, HAND_H, from, top, w, h);
      if (top > 62) ctx.drawImage(this.hands, HAND_W, 0, HAND_W, 2, from, 62, w, top - 62);
    }
  }

  private burst(x: number, y: number, count: number): void {
    this.particles = [...this.particles, ...Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2;
      return {
        x: x + Math.cos(angle) * 16, y: y + Math.sin(angle) * 7, vx: Math.cos(angle) * 2.4, vy: Math.sin(angle) * 1.1 - 0.6,
        life: 8 + (i % 5), color: DUST[i % DUST.length], size: 2,
      };
    })];
  }
}
