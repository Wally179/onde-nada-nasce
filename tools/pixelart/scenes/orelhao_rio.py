"""Releitura animada: esquina no Rio de Janeiro à noite com orelhão a ficha (cap2_orelhao / cap2_depois).
Base: art/cenas/antigravity/orelhao-rio.png (gerada no Antigravity, madrugada, 1994).
Vivo: a luminária de vapor de sódio respira sobre a cúpula laranja e a pedra portuguesa, mariposas
giram perto da luz e a poça d'água no meio-fio reflete o brilho âmbar.
Tenso: o poste falha e quase apaga, a neblina baixa cruza a rua vazia e as sombras engolem a esquina.
Paleta estrita NADA-32 (sem anti-aliasing).
uso: python orelhao_rio.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop, _blur, hexrgb
from _releitura import W, H, load_base, new_canvas, grade, mood, light_pool, bloom
from _exterior import nevoa, mascara_cor

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TAU = 2 * np.pi

POSTE_POS = (152, 10)
POSTE_FUNDO = (229, 58)
POCA_BOX = (146, 126, 184, 140)


def poste_vivo(fi, tenso):
    if not tenso:
        return 0.92 + 0.08 * np.sin(TAU * fi / N * 3)
    if fi in (26, 27, 29, 92, 93, 94):
        return 0.22
    return 0.84 + 0.08 * np.sin(TAU * fi / N * 2)


def mariposas(c, fi):
    fase = fi / N
    cx, cy = POSTE_POS
    for k in range(3):
        ang = TAU * (fase * (3 + k) + k * 0.33)
        x = int(round(cx + np.cos(ang) * (5 + k * 2)))
        y = int(round(cy + 3 + np.sin(ang * 2) * 2.5))
        if 0 <= x < W and 0 <= y < H:
            c.img[y, x] = c.img[y, x] * 0.4 + hexrgb("#e8b04a") * 0.6


def make_draw(base, clima="normal"):
    tenso = clima == "tenso"
    m = dict(mood("noite", clima))
    if tenso:
        m["gain"] = 0.70
        m["vignette"] = 0.64
    c0 = new_canvas(base)
    bulbo = _blur(c0.mask_ellipse(148, 8, 156, 13), 2)
    cone = _blur(c0.mask_poly([(148, 10), (156, 10), (192, 134), (72, 134)]), 6)
    poca = mascara_cor(base, POCA_BOX, lambda r, g, b, L: L > 52)

    def draw(fi):
        c = new_canvas(base)
        grade(c, m)

        v = poste_vivo(fi, tenso)
        c.img = c.img * (1.0 - bulbo[..., None] * (1.0 - v) * 0.75)
        c.img = c.img * (1.0 - cone[..., None] * (1.0 - v) * (0.36 if tenso else 0.10))
        light_pool(c, *POSTE_POS, 54, "#e8b04a", (0.20 if not tenso else 0.08) * v)
        light_pool(c, *POSTE_FUNDO, 16, "#e8b04a", 0.12 * (0.6 + 0.4 * np.sin(TAU * fi / N * 2)))
        bloom(c, bulbo * v, 0.40 if not tenso else 0.25, r=3)

        # Reflexo trêmulo na poça do meio-fio
        onda = (0.5 + 0.5 * np.sin(TAU * fi / N * 5)) * v
        c.img = c.img * (1.0 + (poca * 0.18 * onda)[..., None] * np.array([1.1, 0.95, 0.65], np.float32))

        if not tenso:
            mariposas(c, fi)
        else:
            nevoa(c, 84, 128, fi, N, alpha=0.22, cor="#434354", faixas=5, seed=23)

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
