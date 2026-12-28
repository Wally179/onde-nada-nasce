"""Limpa uma arte "estilo pixel" gerada por IA e devolve pixel art de verdade.

Imagens de IA imitam pixel art mas têm milhares de cores, anti-aliasing e blocos de
tamanho irregular. Aqui:
  1. acha o tamanho do "pixel falso" (período dominante das bordas);
  2. reamostra numa grade real pegando a cor mediana de cada célula;
  3. quantiza numa paleta curta e dessaturada (k-means), SEM dithering;
  4. remove pixels órfãos (1 px isolado vira a cor dos vizinhos) para clusters limpos;
  5. mantém a transparência com borda dura.

uso: python3 -I tools/pixelart/personagens/limpa.py entrada.png saida.png [--cores 28]
"""
import argparse

import numpy as np
from PIL import Image


def acha_passo(rgb, minimo=2, maximo=12):
    """Período dominante das mudanças de cor (tamanho do pixel falso)."""
    g = rgb.astype(np.int32).sum(-1)
    dx = (np.abs(np.diff(g, axis=1)) > 24).sum(0).astype(np.float64)
    dy = (np.abs(np.diff(g, axis=0)) > 24).sum(1).astype(np.float64)
    melhor, nota = minimo, -1
    for p in range(minimo, maximo + 1):
        s = 0
        for d in (dx, dy):
            fases = [d[f::p].sum() / max(1, d.sum()) for f in range(p)]
            s += max(fases) - 1.0 / p
        if s > nota + 0.02:
            melhor, nota = p, s
    return melhor


def reamostra(rgba, passo):
    h, w = rgba.shape[:2]
    H, W = h // passo, w // passo
    c = rgba[:H * passo, :W * passo].reshape(H, passo, W, passo, 4).transpose(0, 2, 1, 3, 4)
    c = c.reshape(H, W, passo * passo, 4)
    return np.median(c, axis=2)


def paleta(px, k, seed=1, iters=20):
    lum = px @ np.array([0.3, 0.59, 0.11])
    o = np.argsort(lum)
    c = px[o[np.linspace(0, len(px) - 1, k).astype(int)]].astype(np.float64)
    for _ in range(iters):
        lab = ((px[:, None] - c[None]) ** 2).sum(-1).argmin(1)
        for j in range(k):
            s = px[lab == j]
            if len(s):
                c[j] = s.mean(0)
    return c


def limpa(img, cores=28, satura=0.8, passo=None, orfaos=2):
    rgba = np.asarray(img.convert("RGBA")).astype(np.float64)
    passo = passo or acha_passo(rgba[..., :3])
    g = reamostra(rgba, passo)
    a = g[..., 3] > 127
    rgb = g[..., :3]
    m = rgb.mean(-1, keepdims=True)
    rgb = m + (rgb - m) * satura
    px = rgb[a]
    pal = paleta(px, cores)
    lab = ((rgb[..., None, :] - pal[None, None]) ** 2).sum(-1).argmin(-1)
    # órfãos: pixel sem nenhum vizinho (4-viz.) da mesma cor -> moda dos vizinhos
    H, W = lab.shape
    for _ in range(orfaos):
        p = np.pad(lab, 1, mode="edge")
        viz = np.stack([p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]], -1)
        so = (viz != lab[..., None]).all(-1) & a
        ys, xs = np.nonzero(so)
        for y, x in zip(ys, xs):
            v, n = np.unique(viz[y, x], return_counts=True)
            lab[y, x] = v[n.argmax()]
    out = np.clip(pal[lab], 0, 255).astype(np.uint8)
    alpha = (a * 255).astype(np.uint8)
    return Image.fromarray(np.dstack([out, alpha]), "RGBA"), passo, pal


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("entrada")
    ap.add_argument("saida")
    ap.add_argument("--cores", type=int, default=28)
    ap.add_argument("--passo", type=int, default=None)
    ap.add_argument("--satura", type=float, default=0.8)
    ap.add_argument("--escala", type=int, default=4)
    a = ap.parse_args()
    im, passo, pal = limpa(Image.open(a.entrada), a.cores, a.satura, a.passo)
    print(f"pixel falso = {passo}px -> grade {im.width}x{im.height}, {len(pal)} cores")
    im.save(a.saida.replace(".png", "-1x.png"))
    im.resize((im.width * a.escala, im.height * a.escala), Image.NEAREST).save(a.saida)


if __name__ == "__main__":
    main()
