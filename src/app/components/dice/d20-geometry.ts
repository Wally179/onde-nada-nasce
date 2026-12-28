/** Geometria do d20: um icosaedro com faces opostas somando 21, em vetores simples. */
export type Vec3 = [number, number, number];
export type Mat3 = [Vec3, Vec3, Vec3];

export type D20Face = {
  value: number;
  /** Índices em D20_VERTICES. */
  vertices: [number, number, number];
  center: Vec3;
  normal: Vec3;
  /** Direção "para cima" e "para a direita" do número impresso. */
  up: Vec3;
  right: Vec3;
};

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 =>
  [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const normalize = (a: Vec3): Vec3 => {
  const length = Math.hypot(...a);
  return [a[0] / length, a[1] / length, a[2] / length];
};
export const apply = (m: Mat3, v: Vec3): Vec3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
const column = (m: Mat3, i: 0 | 1 | 2): Vec3 => [m[0][i], m[1][i], m[2][i]];
export const multiply = (a: Mat3, b: Mat3): Mat3 =>
  a.map(row => [dot(row, column(b, 0)), dot(row, column(b, 1)), dot(row, column(b, 2))]) as Mat3;

/** Rotação de `angle` radianos em torno de um eixo unitário. */
export function rotation([x, y, z]: Vec3, angle: number): Mat3 {
  const c = Math.cos(angle), s = Math.sin(angle), k = 1 - c;
  return [
    [c + x * x * k, x * y * k - z * s, x * z * k + y * s],
    [y * x * k + z * s, c + y * y * k, y * z * k - x * s],
    [z * x * k - y * s, z * y * k + x * s, c + z * z * k],
  ];
}

const PHI = (1 + Math.sqrt(5)) / 2;
const EDGE_LIMIT = 2.1; // as arestas medem 2; qualquer outra distância entre vértices é maior
const RAW: Vec3[] = [-1, 1].flatMap(a => [-PHI, PHI].flatMap((b): Vec3[] => [[0, a, b], [a, b, 0], [b, 0, a]]));
export const D20_VERTICES: Vec3[] = RAW.map(normalize);

const isEdge = (i: number, j: number) =>
  Math.hypot(RAW[i][0] - RAW[j][0], RAW[i][1] - RAW[j][1], RAW[i][2] - RAW[j][2]) < EDGE_LIMIT;

/** Números de uma metade do dado; a face oposta a cada um recebe 21 menos ele. */
const HALF_VALUES = [20, 8, 14, 2, 12, 18, 4, 16, 6, 10];

function buildFaces(): D20Face[] {
  const blank: D20Face[] = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    if (!isEdge(i, j) || !isEdge(j, k) || !isEdge(i, k)) continue;
    const [a, b, c] = [D20_VERTICES[i], D20_VERTICES[j], D20_VERTICES[k]];
    const center = a.map((_, n) => (a[n] + b[n] + c[n]) / 3) as Vec3;
    const normal = normalize(center);
    const up = normalize(a.map((v, n) => v - center[n]) as Vec3);
    blank.push({ value: 0, vertices: [i, j, k], center, normal, up, right: cross(normal, up) });
  }
  const values = new Map<D20Face, number>();
  let next = 0;
  for (const face of blank) {
    if (values.has(face)) continue;
    const opposite = blank.find(f => dot(f.normal, face.normal) < -0.99)!;
    values.set(face, HALF_VALUES[next]).set(opposite, 21 - HALF_VALUES[next]);
    next++;
  }
  return blank.map(face => ({ ...face, value: values.get(face)! }));
}

export const D20_FACES: D20Face[] = buildFaces();

/** Orientação em que a face pedida fica virada para a tela, com o número em pé e um giro leve. */
export function faceUp(value: number, tilt: number): Mat3 {
  const face = D20_FACES.find(f => f.value === value);
  if (!face) throw new Error(`O d20 não tem a face ${value}`);
  const down = face.up.map(v => -v) as Vec3; // na tela, y cresce para baixo
  return multiply(rotation([0, 0, 1], tilt), [face.right, down, face.normal]);
}
