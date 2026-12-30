"""Releitura animada: primeiro toque na caixa, nas mãos do protagonista (cap2_caixa).
Base: art/cenas/antigravity/caixa-maos.png (gerada no Antigravity, noite, caixa escura lisa sob luz fria lateral).
Vivo: luz fria lateral da varanda respira devagar da esquerda, o mato ao fundo mexe de leve e a poeira
desce desviando ao redor da caixa escura lisa (sem fecho, fresta, mancha ou símbolo) sem encostar nela.
Tenso: o mundo congela — bordas somem em #010103, a poeira para no ar e a sombra absorve a luz ao redor.
Paleta estrita NADA-32 (sem anti-aliasing).
uso: python caixa_maos.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop, _blur
from _releitura import W, H, load_base, new_canvas, grade, mood, light_pool
from _exterior import balanco, mascara_cor

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TAU = 2 * np.pi

CAIXA_CENTRO = (129.0, 74.0)
CAIXA_RAIOS = (54.0, 32.0)


def poeira_ao_redor(c, facho, fi, tenso):
    """Grãos de poeira fria que desviam suavemente da caixa; no tenso ficam quase suspensos no ar."""
    rng = np.random.default_rng(1994)
    fase = fi / N
    n_graos = 22 if tenso else 24
    cx, cy = CAIXA_CENTRO
    rx, ry = CAIXA_RAIOS
    for _ in range(n_graos):
        x0 = rng.uniform(22.0, 214.0)
        y0 = rng.uniform(6.0, 122.0)
        ph0 = rng.random()
        if tenso:
            x = x0 + np.sin(TAU * (fase * 2.0 + ph0)) * 1.65
            y = y0 + np.cos(TAU * (fase * 2.0 + ph0)) * 1.35
        else:
            p = (fase + ph0) % 1.0
            y = 6.0 + p * 116.0
            x = x0 + np.sin(TAU * (p + ph0)) * 2.2
        dx = (x - cx) / rx
        dy = (y - cy) / ry
        dist = np.hypot(dx, dy)
        if dist < 1.14:
            ang = np.arctan2(dy, dx)
            x = cx + np.cos(ang) * rx * 1.18
            y = cy + np.sin(ang) * ry * 1.18
        xi, yi = int(round(x)), int(round(y))
        if 0 <= xi < W and 0 <= yi < H and facho[yi, xi] > 0.16:
            cor = np.array([143, 152, 138] if tenso else [201, 203, 189], np.float32)
            a = 0.50 * facho[yi, xi]
            c.img[yi, xi] = c.img[yi, xi] * (1.0 - a) + cor * a


def make_draw(base, clima="normal"):
    tenso = clima == "tenso"
    m = dict(mood("noite", clima))
    # Mantém luz fria dessaturada (sem esquentar mãos ou tampa)
    m["desat"] = 0.34 if tenso else 0.22
    m["tint"] = (0.90, 0.96, 1.04) if not tenso else (0.84, 0.91, 1.02)
    if tenso:
        m["gain"] = 0.66
        m["vignette"] = 0.78
    else:
        m["gain"] = 0.96
        m["vignette"] = 0.42

    c0 = new_canvas(base)
    # Facho lateral frio vindo da esquerda
    facho = _blur(c0.mask_poly([(0, 0), (132, 0), (196, 136), (0, 136)]), 7)
    mato = mascara_cor(base, (4, 0, 232, 52), lambda r, g, b, L: (L < 62) & (g >= r * 0.95))

    def draw(fi):
        c = new_canvas(base)
        if not tenso:
            balanco(c, mato, fi, N, forca=0.45, seed=3)
        grade(c, m)
        vivo = (0.94 + 0.06 * np.sin(TAU * fi / N * 2)) if not tenso else (0.76 + 0.06 * np.sin(TAU * fi / N))
        # Luz fria lateral esquerda (#aeb5a5 / #d8f0e8), nunca âmbar/vermelha
        light_pool(c, 36, 38, 96, "#aeb5a5", (0.14 if not tenso else 0.05) * vivo)
        if tenso:
            pulso = 0.5 + 0.5 * np.sin(TAU * fi / N * 2)
            light_pool(c, 129, 74, 58, "#aeb5a5", -0.24 * (0.65 + 0.35 * pulso), ys=0.68)
        poeira_ao_redor(c, facho, fi, tenso)
        c.vignette(m["vignette"], power=1.8 if tenso else 2.2)
        return c

    return draw


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("out")
    ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    a = ap.parse_args()
    render_loop(make_draw(load_base(a.src), a.clima), a.out, LOOP, FPS, dither=10)
    print("ok", a.out)
