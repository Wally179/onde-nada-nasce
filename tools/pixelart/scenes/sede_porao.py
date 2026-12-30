"""Releitura animada: porão da pequena sede do culto num sobrado no Rio (cap2_invasao / luta / fim).
Base: art/cenas/antigravity/sede-porao.png (gerada no Antigravity, noite, 1994).
Vivo: a lâmpada pendurada balança de leve deslocando a poça de luz sobre a cadeira e a corda no chão,
poeira flutua no centro e o luar respira pela janelinha gradeada.
Tenso: a lâmpada falha e mergulha a escada e o porão quase no escuro, para a fuga ou a luta.
Paleta estrita NADA-32 (sem anti-aliasing).
uso: python sede_porao.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop, _blur
from _releitura import W, H, load_base, new_canvas, grade, mood, light_pool, bloom
from _interior import motes
from _exterior import balanco, mascara_cor

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TAU = 2 * np.pi

BULBO_POS = (128, 39)
JANELA_BOX = (147, 27, 181, 45)


def lampada_porao(fi, tenso):
    if not tenso:
        return 0.93 + 0.07 * np.sin(TAU * fi / N * 3)
    if fi in (20, 21, 23, 84, 85, 86, 88):
        return 0.18
    return 0.84 + 0.08 * np.sin(TAU * fi / N * 2)


def make_draw(base, clima="normal"):
    tenso = clima == "tenso"
    m = dict(mood("noite", clima))
    if tenso:
        m["gain"] = 0.68
        m["vignette"] = 0.68
    c0 = new_canvas(base)
    bulbo = _blur(c0.mask_ellipse(123, 35, 133, 44), 2)
    facho = _blur(c0.mask_poly([(122, 40), (134, 40), (182, 132), (76, 132)]), 5)
    luar = _blur(c0.mask_poly([(147, 28), (181, 28), (196, 126), (154, 126)]), 5)
    mato = mascara_cor(base, JANELA_BOX, lambda r, g, b, L: (g >= r * 0.95) & (L < 95))

    def draw(fi):
        c = new_canvas(base)
        balanco(c, mato, fi, N, forca=0.5, seed=6)
        grade(c, m)

        v = lampada_porao(fi, tenso)
        osc_x = 2.0 * np.sin(TAU * fi / N * (3 if tenso else 2))
        c.img = c.img * (1.0 - bulbo[..., None] * (1.0 - v) * 0.78)
        c.img = c.img * (1.0 - facho[..., None] * (1.0 - v) * (0.48 if tenso else 0.12))
        light_pool(c, BULBO_POS[0] + osc_x, BULBO_POS[1] + 10, 58, "#e8b04a", (0.20 if not tenso else 0.08) * v)
        light_pool(c, 138 + osc_x * 1.4, 114, 46, "#e8b04a", (0.12 if not tenso else 0.05) * v, ys=0.55)
        bloom(c, bulbo * v, 0.36 if not tenso else 0.22, r=3)

        lua = 0.5 + 0.5 * np.sin(TAU * fi / N * 2)
        c.img = c.img * (1.0 + (luar * (0.04 if tenso else 0.10) * lua)[..., None] * np.array([0.85, 0.95, 1.12], np.float32))
        motes(c, facho * v, fi, FPS, LOOP, n=7 if tenso else 18, seed=29, color=(220, 202, 162))

        c.vignette(m["vignette"])
        return c

    return draw


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("out")
    ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    a = ap.parse_args()
    render_loop(make_draw(load_base(a.src), a.clima), a.out, LOOP, FPS, dither=12)
    print("ok", a.out)
