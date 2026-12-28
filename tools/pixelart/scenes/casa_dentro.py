"""Releitura animada: a casa da tocha por dentro (cap1_casa_da_tocha e seguintes).
Base: art/cenas/antigravity/casa-dentro.png (gerada no Antigravity, noite).
Vivo: a luz da tocha respira por baixo da porta, poeira flutua no luar que entra pelas tábuas.
Tenso: quase escuro; a linha de luz afina e some por instantes.
uso: python casa_dentro.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop, _blur
from _releitura import load_base, new_canvas, grade, mood, light_pool, bloom
from _interior import motes
from _exterior import mascara_cor
from posto_gasolina import paleta_da_base

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TAU = 2 * np.pi
FRESTA = (104, 97, 152, 113)         # a luz da tocha no chão


def tocha(fi, tenso):
    v = 0.82 + 0.1 * np.sin(TAU * fi / N * 11) + 0.08 * np.sin(TAU * fi / N * 23)
    if tenso:
        v *= 0.05 if fi % 48 in range(20, 28) else 0.65
    return v


def make_draw(base, clima="normal"):
    m = dict(mood("noite", clima))
    tenso = clima == "tenso"
    m["gain"] = 0.72 if tenso else 1.0
    c0 = new_canvas(base)
    brasa = mascara_cor(base, FRESTA, lambda r, g, b, L: (r > b * 1.7) & (L > 90))
    brasa += mascara_cor(base, (108, 35, 144, 40), lambda r, g, b, L: (r > b * 1.9) & (L > 70))
    luar = _blur(c0.mask_poly([(207, 32), (232, 24), (205, 130), (140, 130), (155, 66)]), 5)

    def draw(fi):
        c = new_canvas(base)
        grade(c, m)
        v = tocha(fi, tenso)
        c.img = c.img * (1 - brasa[..., None] * (1 - v))
        light_pool(c, 128, 101, 34, "#e8954a", 0.55 * v, ys=0.45)
        bloom(c, brasa * v, 0.55)
        lua = 0.5 + 0.5 * np.sin(TAU * fi / N)
        c.img = c.img * (1 + (luar * (0.04 if tenso else 0.12) * lua)[..., None] * np.array([0.85, 0.95, 1.1]))
        motes(c, luar, fi, FPS, LOOP, n=6 if tenso else 18, seed=14, color=(170, 185, 195))
        c.vignette(m["vignette"])
        return c
    return draw


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    a = ap.parse_args()
    draw = make_draw(load_base(a.src), a.clima)
    paleta_da_base(draw(0).img, n=16)     # cores da cena já iluminada
    render_loop(draw, a.out, LOOP, FPS, dither=10)
    print("ok", a.out)
