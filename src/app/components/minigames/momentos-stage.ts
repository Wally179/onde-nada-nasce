/** Os palcos dos momentos calmos do capítulo 2 (ônibus, revista e gravador), com a arte de `momentos_cap2.py`. */
import { STAGE_H, STAGE_W, isReady, loadArt } from './pixel-stage';

type Ctx = CanvasRenderingContext2D;

const cache = new Map<string, HTMLImageElement>();
function art(name: string): HTMLImageElement {
  let image = cache.get(name);
  if (!image) cache.set(name, (image = loadArt(name)));
  return image;
}

function put(ctx: Ctx, name: string, x: number, y: number): void {
  const image = art(name);
  if (isReady(image)) ctx.drawImage(image, Math.round(x), Math.round(y));
}

const box = (ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void => {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

/**
 * A cabine do ônibus à noite. A estrada anima num `<img>` atrás do canvas (um webp animado não anda dentro dele);
 * com menos movimento o `<img>` some e o canvas pinta só o primeiro quadro.
 */
function bus(ctx: Ctx, tick: number, calm: boolean): number {
  const jolt = !calm && tick % 23 < 2 ? 1 : 0;
  ctx.clearRect(0, 0, STAGE_W, STAGE_H);
  if (calm) put(ctx, 'onibus-estrada-noite', 0, 0);
  put(ctx, 'onibus-janela-noite', 0, jolt);
  return jolt;
}

/** A tira `stop-amigos`: um quadro por amigo. */
const FRIEND_W = 108;
const FRIEND_H = 116;
const FRIENDS: Record<string, number> = { muro: 0, mecanica: 1 };

export function drawStop(ctx: Ctx, tick: number, who: string | null, rush: number, written: number, calm: boolean): void {
  const jolt = bus(ctx, tick, calm);
  const frame = who === null ? undefined : FRIENDS[who];
  const friends = art('stop-amigos');
  if (frame !== undefined && isReady(friends)) {
    // quanto menos tempo, mais depressa quem está do lado se mexe
    const bob = !calm && Math.floor(tick / Math.max(2, Math.round(8 - rush * 6))) % 2 ? 1 : 0;
    ctx.drawImage(friends, frame * FRIEND_W, 0, FRIEND_W, FRIEND_H, 18, 72 + bob + jolt, FRIEND_W, FRIEND_H);
  }
  put(ctx, 'stop-caderno', 182, 62 + jolt);
  // uma resposta escrita por coluna, acompanhando a inclinação da folha
  for (let c = 0; c < written; c++)
    for (let x = 0; x < 15; x += 3) box(ctx, 198 + c * 21 + x, 84 - c * 2 + (x % 2) + jolt, 3, 2, '#33415c');
}

export function drawMagazine(ctx: Ctx, tick: number, filled: number, calm: boolean): void {
  const jolt = bus(ctx, tick, calm);
  put(ctx, 'cruzada-revista', 62, 53 + jolt);
  // cada palavra encaixada pinta um risco na grade impressa
  for (let i = 0; i < filled; i++) box(ctx, 112, 74 + i * 9 + jolt, 30, 3, '#434354');
}

export type TapeView = {
  tick: number;
  /** 0..1: quanto já foi rebobinado. */
  wound: number;
  /** Ângulo da caneta enfiada no carretel (null = fita já no gravador). */
  pen: number | null;
  /** 0..1: o gravado. */
  done: number;
  level: number;
  knock: boolean;
  calm: boolean;
};

const K7 = { x: 76, y: 36 };
const RECORDER = { x: 54, y: 24 };
/** O furo do carretel esquerdo, onde a caneta entra. */
export const PEN_REEL = { x: K7.x + 52, y: K7.y + 53 };
const RIGHT_REEL = { x: K7.x + 131, y: PEN_REEL.y };
/** O ponto da caneta que fica preso no carretel. */
const PEN_PIVOT = { x: 6, y: 10 };
const METER = { x: 66, y: 172, w: 204 };

function teeth(ctx: Ctx, x: number, y: number, angle: number, color: string): void {
  for (let i = 0; i < 3; i++) {
    const a = angle + (i * Math.PI * 2) / 3;
    box(ctx, x + Math.cos(a) * 5 - 1, y + Math.sin(a) * 5 - 1, 2, 2, color);
  }
}

export function drawTape(ctx: Ctx, view: TapeView): void {
  const jolt = view.knock && !view.calm && view.tick % 4 < 2 ? 2 : 0;
  ctx.imageSmoothingEnabled = false;
  put(ctx, 'fita-mesa-fundo', 0, 0);
  ctx.save();
  ctx.translate(jolt, 0);

  if (view.pen !== null) {
    put(ctx, 'fita-k7', K7.x, K7.y);
    teeth(ctx, PEN_REEL.x, PEN_REEL.y, view.pen, '#e9e4d2');
    teeth(ctx, RIGHT_REEL.x, RIGHT_REEL.y, view.pen * 0.7, '#e9e4d2');
    const pen = art('fita-caneta');
    if (isReady(pen)) {
      ctx.translate(PEN_REEL.x, PEN_REEL.y);
      ctx.rotate(view.pen);
      ctx.drawImage(pen, -PEN_PIVOT.x, -PEN_PIVOT.y);
    }
    ctx.restore();
    return;
  }

  put(ctx, 'fita-gravador', RECORDER.x, RECORDER.y);
  const turn = view.done * 120;
  teeth(ctx, RECORDER.x + 53, RECORDER.y + 45, turn, '#1e1613');
  teeth(ctx, RECORDER.x + 96, RECORDER.y + 45, turn * 1.3, '#1e1613');
  // o ponteiro do próprio gravador
  const swing = -Math.PI / 2 + (view.level - 0.5) * 1.6;
  for (let r = 3; r < 15; r++) box(ctx, 88 + Math.cos(swing) * r, 137 + Math.sin(swing) * r, 1, 1, '#1e1613');
  if (view.done < 1 && Math.floor(view.tick / 6) % 2 === 0) box(ctx, 128, 125, 5, 5, '#ff4b3a');
  if (view.done > 0 && view.done < 1) for (let i = 0; i < 3; i++) {
    // notas saindo do alto-falante
    const rise = (view.tick * 2 + i * 23) % 60;
    const x = 246 + i * 20 + Math.round(Math.sin((view.tick + i * 9) / 5) * 4);
    box(ctx, x + 4, 62 - rise * 0.8, 2, 10, '#f3e3b0');
    box(ctx, x, 70 - rise * 0.8, 5, 4, '#f3e3b0');
  }
  if (view.knock) for (let i = 0; i < 3; i++) box(ctx, 8 + i * 6, 40 + i * 9, 14 - i * 3, 3, '#f3e3b0');
  ctx.restore();

  // a faixa boa do volume, grande o bastante para seguir com o olho
  box(ctx, METER.x - 2, METER.y - 2, METER.w + 4, 16, '#1e1613');
  box(ctx, METER.x, METER.y, METER.w, 12, '#e9e4d2');
  box(ctx, METER.x + METER.w * 0.35, METER.y, METER.w * 0.33, 12, '#b9cf9a');
  box(ctx, METER.x + (METER.w - 3) * view.level, METER.y, 3, 12, '#a3261c');
}
