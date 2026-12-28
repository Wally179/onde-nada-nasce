import { FM_MAX, FM_MIN } from '../../engine/radio';
import { Particle, STAGE_H, STAGE_W, drawParticles, isReady, loadArt, prefersReducedMotion, stepParticles } from './pixel-stage';

/** Onde ficam as peças na arte do rádio (pixels do palco). */
const DIAL = { x: 110, y: 67, w: 117, h: 16 };
const DIAL_PAD = 8;
/** Luz de sintonia, na moldura ao lado do mostrador. */
const LED = { x: 229, y: 64 };
const GLOW_R = 130;
const KNOB = { x: 249, y: 75, r: 7 };
const SPEAKERS = [{ x: 103, y: 120 }, { x: 232.5, y: 120 }];
const CONE_R = 21;
const REELS = [{ x: 156, y: 117 }, { x: 179.5, y: 117 }];
const IRON_TIP = { x: 93, y: 165 };
const MARKS = [88, 92, 96, 100, 104, 108];
const NOTE_COLORS = ['#e4c98a', '#c9a45c', '#d8c3a0'];
const INK = '#2d1f10';
/** Voltas do botão de uma ponta à outra do mostrador. */
const KNOB_TURNS = 3;

const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001011001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
const NOTE = ['..##', '..#.', '..#.', '###.', '##..'];

export type RadioLook = {
  freq: number;
  /** Força da estação, de 0 a 1. */
  signal: number;
  /** Volume que está saindo agora, de 0 a 1. */
  loudness: number;
  playing: boolean;
};

const dialX = (freq: number) => DIAL.x + DIAL_PAD + ((freq - FM_MIN) / (FM_MAX - FM_MIN)) * (DIAL.w - DIAL_PAD * 2);

/** Desenha o rádio dela: ponteiro, botão, alto-falantes que batem com o som, fumaça da solda e notas. */
export class RadioStage {
  private readonly art = loadArt('radio');
  private readonly calm = prefersReducedMotion();
  private needle = dialX(FM_MIN);
  private pump = 0;
  private reel = 0;
  private smoke: Particle[] = [];
  private notes: Particle[] = [];
  private tick = 0;

  draw(ctx: CanvasRenderingContext2D, look: RadioLook): void {
    if (!isReady(this.art)) return;
    this.tick++;
    this.needle += (dialX(look.freq) - this.needle) * 0.6;
    this.pump += (look.loudness - this.pump) * 0.7;
    ctx.drawImage(this.art, 0, 0);
    this.drawLight(ctx, look);
    this.drawDial(ctx, look);
    this.drawKnob(ctx, look.freq);
    SPEAKERS.forEach(s => this.drawCone(ctx, s));
    if (look.playing) this.reel += 0.18;
    REELS.forEach(r => this.drawReel(ctx, r));
    if (!this.calm) this.drawAir(ctx, look);
  }

  /** O mostrador acende com o sinal e derrama luz na mesa. */
  private drawLight(ctx: CanvasRenderingContext2D, look: RadioLook): void {
    const flicker = this.calm || look.signal === 1 ? 0 : Math.random() * 0.08;
    ctx.fillStyle = `rgba(40, 24, 8, ${0.42 * (1 - look.signal) + flicker})`;
    ctx.fillRect(DIAL.x, DIAL.y, DIAL.w, DIAL.h);
    if (look.signal < 0.3) return;
    const center = { x: DIAL.x + DIAL.w / 2, y: DIAL.y + DIAL.h / 2 };
    const glow = ctx.createRadialGradient(center.x, center.y, 20, center.x, center.y, GLOW_R);
    glow.addColorStop(0, `rgba(240, 200, 110, ${0.1 * look.signal + this.pump * 0.08})`);
    glow.addColorStop(1, 'rgba(240, 200, 110, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  }

  private drawDial(ctx: CanvasRenderingContext2D, look: RadioLook): void {
    ctx.fillStyle = INK;
    for (let mhz = FM_MIN; mhz <= FM_MAX; mhz++) {
      const big = MARKS.includes(mhz);
      ctx.fillRect(Math.round(dialX(mhz)), DIAL.y + 9, 1, big ? 5 : 3);
    }
    MARKS.forEach(mark => this.drawNumber(ctx, mark, Math.round(dialX(mark)), DIAL.y + 2));
    const shake = this.calm || look.signal === 1 || look.signal === 0 ? 0 : Math.round(Math.random() * 1.2 - 0.6);
    const x = Math.round(this.needle) + shake;
    ctx.fillStyle = '#a3271d';
    ctx.fillRect(x, DIAL.y, 1, DIAL.h);
    ctx.fillRect(x - 1, DIAL.y + DIAL.h - 2, 3, 2);
    // luz de sintonia
    ctx.fillStyle = look.signal === 1 ? '#f0503a' : look.signal > 0 ? '#8a3226' : '#3a1c18';
    ctx.fillRect(LED.x, LED.y, 2, 2);
  }

  private drawNumber(ctx: CanvasRenderingContext2D, value: number, center: number, y: number): void {
    const text = String(value);
    const left = center - Math.floor((text.length * 4 - 1) / 2);
    [...text].forEach((digit, i) => [...DIGITS[Number(digit)]].forEach((on, k) => {
      if (on === '1') ctx.fillRect(left + i * 4 + (k % 3), y + Math.floor(k / 3), 1, 1);
    }));
  }

  private drawKnob(ctx: CanvasRenderingContext2D, freq: number): void {
    const angle = ((freq - FM_MIN) / (FM_MAX - FM_MIN)) * KNOB_TURNS * Math.PI * 2 - Math.PI / 2;
    for (let r = 2; r < KNOB.r; r++) {
      ctx.fillStyle = r > 4 ? '#f3e3b0' : '#c9b98a';
      ctx.fillRect(Math.round(KNOB.x + Math.cos(angle) * r), Math.round(KNOB.y + Math.sin(angle) * r), 1, 1);
    }
  }

  /** O cone vai e volta: o miolo do alto-falante cresce um ou dois pixels com a batida. */
  private drawCone(ctx: CanvasRenderingContext2D, at: { x: number; y: number }): void {
    const grow = Math.round(this.pump * (this.calm ? 2 : 4));
    if (!grow) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(at.x, at.y, CONE_R, 0, Math.PI * 2);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    const [x, y, size] = [Math.round(at.x - CONE_R), Math.round(at.y - CONE_R), CONE_R * 2];
    ctx.drawImage(this.art, x, y, size, size, x - grow, y - grow, size + grow * 2, size + grow * 2);
    ctx.restore();
  }

  private drawReel(ctx: CanvasRenderingContext2D, at: { x: number; y: number }): void {
    ctx.fillStyle = '#8d8a80';
    for (let k = 0; k < 3; k++) {
      const a = this.reel + (k * Math.PI * 2) / 3;
      ctx.fillRect(Math.round(at.x + Math.cos(a) * 2), Math.round(at.y + Math.sin(a) * 2), 1, 1);
    }
  }

  private drawAir(ctx: CanvasRenderingContext2D, look: RadioLook): void {
    if (this.tick % 5 === 0) {
      this.smoke = [...this.smoke, { ...IRON_TIP, vx: 0.1, vy: -0.6, life: 46, color: '', size: 1 }];
    }
    this.smoke = stepParticles(this.smoke, 0);
    this.smoke.forEach(p => {
      ctx.fillStyle = `rgba(200, 196, 180, ${(p.life / 46) * 0.28})`;
      ctx.fillRect(Math.round(p.x + Math.sin(p.y / 5) * 2.5), Math.round(p.y), p.life < 26 ? 2 : 1, 2);
    });
    if (look.playing && this.tick % 14 === 0) {
      const from = SPEAKERS[Math.random() < 0.5 ? 0 : 1];
      const color = NOTE_COLORS[Math.floor(Math.random() * NOTE_COLORS.length)];
      this.notes = [...this.notes, { x: from.x + Math.random() * 24 - 12, y: from.y - 20, vx: Math.random() * 0.4 - 0.2, vy: -0.8, life: 60, color, size: 1 }];
    }
    this.notes = stepParticles(this.notes, 0);
    this.notes.forEach(n => {
      ctx.globalAlpha = Math.min(1, n.life / 20);
      ctx.fillStyle = n.color;
      const x = Math.round(n.x + Math.sin(n.y / 9) * 3);
      NOTE.forEach((row, j) => [...row].forEach((c, i) => { if (c === '#') ctx.fillRect(x + i, Math.round(n.y) + j, 1, 1); }));
      ctx.globalAlpha = 1;
    });
    drawParticles(ctx, this.dust(look));
  }

  /** Poeira parada na luz do abajur. */
  private dust(look: RadioLook): Particle[] {
    return Array.from({ length: 9 }, (_, i) => ({
      x: (i * 41 + this.tick * 0.12 * (1 + (i % 3))) % STAGE_W, y: (i * 67 + Math.sin(this.tick / 30 + i) * 6 + 30) % (STAGE_H - 60),
      vx: 0, vy: 0, life: 1, color: `rgba(228, 201, 138, ${0.12 + 0.12 * look.signal})`, size: 1,
    }));
  }
}
