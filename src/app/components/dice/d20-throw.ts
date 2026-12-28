/** Trajetória do arremesso: entra por um canto, bate na lateral, quica e rola até parar no centro. */
import { Mat3, faceUp, multiply, rotation } from './d20-geometry';

export const THROW_MS = 2000;
const EASE = 2.3;
/** O dado rola um pouco mais rápido que o chão, para girar bastante antes de parar. */
const ROLL_RADIUS = 0.8;
/** Momentos (0 a 1) em que ele toca a mesa, e a altura de cada salto entre eles. */
const HOPS = [0, 0.2, 0.44, 0.64, 0.8, 0.9];
const HOP_HEIGHTS = [230, 170, 85, 32, 10];
const HOP_VOLUMES = [0.9, 0.7, 0.45, 0.25, 0.12];
const WALL_VOLUME = 0.8;
/** Altura da tela em que o dado para. */
export const REST_Y = 0.42;

type Point = [number, number];
type Leg = { from: Point; length: number; dir: Point };

export type Hit = { volume: number; wall: boolean };

export type ThrowFrame = {
  x: number;
  y: number;
  height: number;
  orientation: Mat3;
  /** As batidas que aconteceram desde o quadro anterior. */
  hits: Hit[];
};

function leg(from: Point, to: Point): Leg {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return { from, length, dir: [(to[0] - from[0]) / length, (to[1] - from[1]) / length] };
}

/** Quanto o dado ainda vai girar neste trecho, se faltam `remaining` pixels. */
const rollBack = (l: Leg, remaining: number, radius: number): Mat3 =>
  rotation([-l.dir[1], l.dir[0], 0], -remaining / (radius * ROLL_RADIUS));

function hopHeight(t: number): number {
  for (let i = 0; i < HOP_HEIGHTS.length; i++) {
    if (t < HOPS[i] || t >= HOPS[i + 1]) continue;
    const u = (t - HOPS[i]) / (HOPS[i + 1] - HOPS[i]);
    return 4 * HOP_HEIGHTS[i] * u * (1 - u);
  }
  return 0;
}

/** Prepara um arremesso que termina em `value`. Chame o retorno com o progresso (0 a 1), em ordem. */
export function planThrow(value: number, width: number, height: number, radius: number): (progress: number) => ThrowFrame {
  const rest = faceUp(value, (Math.random() - 0.5) * 0.5);
  const fromRight = Math.random() < 0.5;
  const wall: Point = [fromRight ? radius : width - radius, height * (0.3 + Math.random() * 0.2)];
  const start: Point = [fromRight ? width + radius * 2 : -radius * 2, height * (0.85 + Math.random() * 0.2)];
  const first = leg(start, wall);
  const second = leg(wall, [width / 2, height * REST_Y]);
  const atWall = multiply(rollBack(second, second.length, radius), rest);
  let hopsDone = 0;
  let hitWall = false;

  return progress => {
    const travelled = (first.length + second.length) * (1 - Math.pow(1 - progress, EASE));
    const hits: Hit[] = [];
    while (hopsDone < HOP_VOLUMES.length && progress >= HOPS[hopsDone + 1]) hits.push({ volume: HOP_VOLUMES[hopsDone++], wall: false });
    if (!hitWall && travelled >= first.length) {
      hitWall = true;
      hits.push({ volume: WALL_VOLUME, wall: true });
    }
    const onFirst = travelled < first.length;
    const current = onFirst ? first : second;
    const along = onFirst ? travelled : travelled - first.length;
    return {
      x: current.from[0] + current.dir[0] * along,
      y: current.from[1] + current.dir[1] * along,
      height: hopHeight(progress),
      orientation: multiply(rollBack(current, current.length - along, radius), onFirst ? atWall : rest),
      hits,
    };
  };
}
