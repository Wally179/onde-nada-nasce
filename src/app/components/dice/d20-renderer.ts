/** Desenha o d20 num canvas em baixa resolução, para combinar com a pixel art das cenas. */
import { D20_FACES, D20_VERTICES, D20Face, Mat3, Vec3, apply, dot, normalize } from './d20-geometry';

const PIXEL = 2;
const LIGHT = normalize([-0.45, -0.65, 0.75]);
const SHADES = 7;
const PERSPECTIVE = 0.16;
const DUST_GRAINS = 60;
const BONE = '#e9dfc8';
const GOLD = '#e9c97e';

type Dust = { x: number; y: number; drift: number; lift: number };

export type D20Look = {
  /** Quantas faces já não têm número. */
  blanks: number;
  /** Número em que o dado parou, ou null enquanto rola. */
  settled: number | null;
  /** 0 a 1: quanto o número da face apagada já virou pó. */
  fade: number;
};

const rgb = (c: number[]) => `rgb(${c.map(Math.round).join()})`;

export class D20Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly dust: Dust[] = Array.from({ length: DUST_GRAINS }, () => ({
    x: (Math.random() - 0.5) * 0.4, y: (Math.random() - 0.5) * 0.36, drift: Math.random() * 2 - 1, lift: 0.4 + Math.random(),
  }));
  readonly width: number;
  readonly height: number;
  readonly radius: number;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('O navegador não oferece canvas 2D.');
    this.ctx = ctx;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.radius = Math.max(74, Math.min(112, this.width * 0.15));
    canvas.width = Math.ceil(this.width / PIXEL);
    canvas.height = Math.ceil(this.height / PIXEL);
  }

  draw(x: number, y: number, height: number, orientation: Mat3, look: D20Look): void {
    const { ctx } = this;
    ctx.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    this.drawShadow(x, y, height);
    const radius = this.radius * (1 + height / 900); // mais alto = mais perto de quem olha
    const top = y - height * 0.35;
    const points = D20_VERTICES.map((v): [number, number] => {
      const p = apply(orientation, v);
      const scale = radius / (1 - p[2] * PERSPECTIVE);
      return [x + p[0] * scale, top + p[1] * scale];
    });
    D20_FACES
      .map(face => ({ face, normal: apply(orientation, face.normal) }))
      .filter(f => f.normal[2] > PERSPECTIVE)
      .sort((a, b) => a.normal[2] - b.normal[2])
      .forEach(f => this.drawFace(f.face, f.normal, points, orientation, x, top, radius, look));
    if (this.isErasing(look) && look.fade < 1) this.drawDust(x, top, look.fade);
  }

  private isErasing(look: D20Look): boolean {
    return look.settled !== null && look.settled <= look.blanks;
  }

  private drawShadow(x: number, y: number, height: number): void {
    const { ctx, radius } = this;
    ctx.fillStyle = `rgba(0,0,0,${0.62 - Math.min(0.4, height / 700)})`;
    ctx.beginPath();
    ctx.ellipse(x + height * 0.3 + radius * 0.12, y + height * 0.35 + radius * 0.2,
      radius * (0.95 + height / 700), radius * (0.9 + height / 700), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawFace(face: D20Face, normal: Vec3, points: [number, number][], orientation: Mat3,
    x: number, y: number, radius: number, look: D20Look): void {
    const { ctx } = this;
    const winner = look.settled === face.value;
    const erasing = winner && this.isErasing(look);
    const light = Math.round((0.16 + 0.84 * Math.max(0, dot(normal, LIGHT))) * SHADES) / SHADES;
    const color = erasing ? [14, 13, 18] : winner && face.value === 20 ? [150, 108, 38]
      : [34 + 62 * light, 28 + 42 * light, 40 + 56 * light];

    const [a, b, c] = face.vertices.map(i => points[i]);
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.lineTo(...c);
    ctx.closePath();
    ctx.fillStyle = rgb(color);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = winner ? GOLD : rgb(color.map(v => v * 1.5 + 18));
    ctx.stroke();

    const alpha = erasing ? 1 - look.fade : face.value <= look.blanks ? 0 : 1;
    if (alpha > 0) this.drawNumber(face, normal, orientation, x, y, radius, alpha);
  }

  private drawNumber(face: D20Face, normal: Vec3, orientation: Mat3, x: number, y: number, radius: number, alpha: number): void {
    const { ctx } = this;
    const [right, up, center] = [face.right, face.up, face.center].map(v => apply(orientation, v));
    const scale = radius / (1 - center[2] * PERSPECTIVE);
    ctx.save();
    ctx.transform(right[0], right[1], -up[0], -up[1], x + center[0] * scale, y + center[1] * scale);
    ctx.globalAlpha = alpha * Math.min(1, 0.35 + normal[2]);
    ctx.fillStyle = BONE;
    ctx.font = `bold ${Math.round(radius * 0.4)}px "Times New Roman",serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(face.value), 0, radius * 0.03);
    if (face.value === 6 || face.value === 9) ctx.fillRect(-radius * 0.09, radius * 0.2, radius * 0.18, radius * 0.03);
    ctx.restore();
  }

  private drawDust(x: number, y: number, t: number): void {
    const { ctx, radius } = this;
    ctx.globalAlpha = (1 - t) * 0.9;
    ctx.fillStyle = BONE;
    for (const g of this.dust) {
      ctx.fillRect(x + g.x * radius + g.drift * t * 70, y + g.y * radius - t * t * 90 * g.lift, PIXEL * 1.5, PIXEL * 1.5);
    }
    ctx.globalAlpha = 1;
  }
}
