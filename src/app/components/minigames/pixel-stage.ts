/** O que os três jogos dividem: palco em pixel nativo, imagens e a preferência de movimento reduzido. */
export const STAGE_W = 336;
export const STAGE_H = 189;
/** Ritmo de desenho dos palcos: poucos quadros, como nas cenas. */
const FRAME_MS = 1000 / 15;

export const MINIGAME_ART = '/assets/minigames/';

/** Quem desliga as animações do sistema continua vendo as peças se moverem, mas sem tremor, piscada nem enfeite. */
export const prefersReducedMotion = (): boolean =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function loadArt(name: string): HTMLImageElement {
  const image = new Image();
  image.src = MINIGAME_ART + name + '.webp';
  return image;
}

export const isReady = (image: HTMLImageElement): boolean => image.complete && image.naturalWidth > 0;

/** Chama `draw` no ritmo do palco até a função devolvida ser chamada. Rodar fora da zona do Angular. */
export function runStage(draw: (now: number) => void): () => void {
  let frame = 0;
  let last = -Infinity;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    if (now - last < FRAME_MS) return;
    last = now;
    draw(now);
  };
  frame = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(frame);
}

export type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number };

/** Anda um passo e descarta as que acabaram. */
export function stepParticles(particles: Particle[], gravity: number): Particle[] {
  return particles
    .map(p => ({ ...p, x: p.x + p.vx, y: p.y + p.vy, vy: p.vy + gravity, life: p.life - 1 }))
    .filter(p => p.life > 0);
}

export function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  particles.forEach(p => {
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  });
}
