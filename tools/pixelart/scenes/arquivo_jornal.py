"""Releitura animada: porão de arquivo do antigo jornal em São Paulo (cap2_arquivo).
Base: art/cenas/antigravity/arquivo-jornal.png (gerada no Antigravity, 1994).
Vivo: as duas calhas fluorescentes zumbem de leve, poeira flutua no facho da janela alta
e o pequeno visor do rádio de mesa pulsa baixinho enquanto o locutor fala.
Tenso: porão frio e escuro, as fluorescentes falham e apagam por instantes entre as estantes.
Paleta estrita NADA-32 (sem anti-aliasing).
uso: python arquivo_jornal.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop, _blur, hexrgb
from _releitura import W, H, load_base, new_canvas, grade, mood, flicker, light_pool, bloom
from _interior import motes
from _exterior import mascara_cor

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TAU = 2 * np.pi

TUBOS = [(100, 9, 139, 28), (146, 31, 166, 41)]
RADIO_DIAL = (113, 100)


def tubos_vivo(fi, tenso):
    if not tenso:
        return 0.80 if fi % 64 in (18, 19) else 0.96 + 0.04 * np.sin(TAU * fi / N * 4)
    if fi in (22, 23, 25, 78, 79, 80, 82):
        return 0.24
    return 0.86 + 0.08 * np.sin(TAU * fi / N * 3)


def make_draw(base, clima="normal"):
    tenso = clima == "tenso"
    m = dict(mood("dia", clima))
    if tenso:
        m["gain"] = 0.74
        m["vignette"] = 0.56
    c0 = new_canvas(base)
    luzes = np.clip(sum(mascara_cor(base, t, lambda r, g, b, L: L > 175) for t in TUBOS), 0, 1)
    facho = _blur(c0.mask_poly([(56, 22), (89, 28), (148, 108), (94, 112)]), 5)

    def draw(fi):
        c = new_canvas(base)
        grade(c, m)
        v = tubos_vivo(fi, tenso)
        c.img = c.img * (1.0 - luzes[..., None] * (1.0 - v) * 0.68)
        c.img[:56] *= 1.0 - (1.0 - v) * (0.16 if tenso else 0.06)
        light_pool(c, 126, 78, 56, "#e8b04a", (0.10 if not tenso else 0.04) * v, ys=0.65)
        bloom(c, luzes * v, 0.34 if not tenso else 0.24, r=3)

        sol = (0.88 + 0.12 * np.sin(TAU * fi / N * 2)) * (0.45 if tenso else 1.0)
        c.img = c.img * (1.0 + (facho * 0.11 * sol)[..., None] * np.array([1.0, 0.97, 0.88], np.float32))
        motes(c, facho, fi, FPS, LOOP, n=10 if tenso else 22, seed=12, color=(228, 216, 182))

        # Pontinho âmbar do visor do rádio portátil falando no canto da mesa
        pulso_radio = 0.45 + 0.55 * (0.5 + 0.5 * np.sin(TAU * fi / N * 7))
        if tenso and fi % 17 in (4, 5, 6):
            pulso_radio *= 0.2
        rx, ry = RADIO_DIAL
        c.img[ry, rx] = c.img[ry, rx] * (1.0 - 0.65 * pulso_radio) + hexrgb("#e8b04a") * (0.65 * pulso_radio)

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
