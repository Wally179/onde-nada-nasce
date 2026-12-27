import type { PushQuality } from '../../engine/arm-wrestling';
import { Particle, STAGE_H, STAGE_W, drawParticles, isReady, loadArt, prefersReducedMotion, stepParticles } from './pixel-stage';

/** A folha dos braços: 21 posições, das mãos deitadas à esquerda (0, o jogador ganha) às deitadas à direita (20, o Muro ganha). */
const FRAMES = 21;
const PER_ROW = 7;
const TABLE_Y = 155;
/** O suor pinga do braço do Muro. */
const SWEAT_FROM = { x: 252, y: 134 };
const SWEAT_COLOR = '#b9d3d8';
const DUST_COLORS = ['#c69a6b', '#8a6a48', '#d8c3a0'];
const SPARK_COLORS = ['#f0c050', '#f3e3b0'];
const SHAKE_FRAMES = 7;

/** Quanto a mão adianta no empurrão antes de a passada contar. */
const PUSH_KICK: Record<PushQuality, number> = { cheio: 0.12, bom: 0.06, fora: -0.05, parado: 0 };

/** Centro das mãos no palco, conforme a inclinação (acompanha a folha dos braços). */
function gripAt(lean: number): { x: number; y: number } {
  const angle = lean * 1.29;
  return { x: 168 + 81 * Math.sin(angle), y: 167 - 107 * Math.cos(angle) };
}

/** Desenha os braços, a mesinha, a luz da TV e o que voa quando alguém faz força. */
export class ArmStage {
  private readonly arms = loadArt('bracos');
  private readonly room = loadArt('sala-fundo');
  private readonly table = loadArt('mesinha');
  private readonly calm = prefersReducedMotion();
  /** Inclinação no desenho: -1 = mãos à esquerda, 1 = à direita. É o contrário do `lean` do jogo. */
  private lean = 0;
  private kick = 0;
  private shake = 0;
  private tick = 0;
  private particles: Particle[] = [];

  push(quality: PushQuality): void {
    this.kick = PUSH_KICK[quality];
    if (quality !== 'cheio') return;
    this.burst(gripAt(this.lean), 8, SPARK_COLORS, 1.6);
  }

  /** A mão bateu na mesa. */
  slam(winnerIsPlayer: boolean): void {
    this.shake = this.calm ? 0 : SHAKE_FRAMES;
    this.burst({ x: gripAt(winnerIsPlayer ? -1 : 1).x, y: TABLE_Y + 8 }, 22, DUST_COLORS, 2.4);
  }

  drawRoom(ctx: CanvasRenderingContext2D): void {
    if (!isReady(this.room)) return;
    ctx.drawImage(this.room, 0, 0);
    // a TV ligada fora do quadro
    const flicker = this.calm ? 0.05 : 0.04 + 0.05 * Math.abs(Math.sin(this.tick * 0.37) * Math.sin(this.tick * 0.11));
    ctx.fillStyle = `rgba(150, 190, 210, ${flicker})`;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  }

  drawFront(ctx: CanvasRenderingContext2D, target: number, straining: boolean): void {
    this.tick++;
    this.kick *= 0.86;
    this.lean += (Math.min(1, Math.max(-1, -(target + this.kick))) - this.lean) * 0.35;
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    if (!isReady(this.arms) || !isReady(this.table)) return;
    const jolt = this.shake > 0 ? (this.shake-- % 2 ? 2 : -1) : 0;
    ctx.drawImage(this.table, 0, TABLE_Y + jolt);
    const tremble = straining && !this.calm && this.tick % 2 ? 1 : 0;
    const frame = Math.round(((this.lean + 1) / 2) * (FRAMES - 1));
    this.drawShadow(ctx, jolt);
    ctx.drawImage(
      this.arms, (frame % PER_ROW) * STAGE_W, Math.floor(frame / PER_ROW) * STAGE_H, STAGE_W, STAGE_H,
      0, jolt - tremble, STAGE_W, STAGE_H,
    );
    if (straining && !this.calm && this.tick % 22 === 0) {
      this.particles = [...this.particles, { ...SWEAT_FROM, vx: -0.3, vy: 0.2, life: 26, color: SWEAT_COLOR, size: 2 }];
    }
    this.particles = stepParticles(this.particles, 0.14);
    drawParticles(ctx, this.particles);
  }

  private drawShadow(ctx: CanvasRenderingContext2D, jolt: number): void {
    const { x } = gripAt(this.lean);
    ctx.fillStyle = 'rgba(20, 10, 4, 0.35)';
    ctx.fillRect(Math.round(x) - 22, TABLE_Y + 13 + jolt, 44, 4);
    ctx.fillRect(98, TABLE_Y + 18 + jolt, 142, 3);
  }

  private burst(from: { x: number; y: number }, count: number, colors: string[], speed: number): void {
    const amount = this.calm ? Math.ceil(count / 3) : count;
    this.particles = [...this.particles, ...Array.from({ length: amount }, (_, i) => {
      const angle = (i / amount) * Math.PI * 2 + Math.random() * 0.5;
      return {
        x: from.x + Math.cos(angle) * 12, y: from.y + Math.sin(angle) * 6, vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.6 - 0.8, life: 10 + Math.floor(Math.random() * 8), color: colors[i % colors.length], size: 2,
      };
    })];
  }
}
