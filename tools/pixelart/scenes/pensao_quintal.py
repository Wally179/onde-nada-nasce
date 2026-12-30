"""Releitura animada: quintal dos fundos da pensão no Rio à noite, com tanque de cimento e terra mole (cap2_esconder / depois / irmao / fim).
Base: art/cenas/antigravity/pensao-quintal.png (gerada no Antigravity, noite, 1994).
Vivo: a lâmpada fraca da parede respira sobre o tanque e a terra remexida embaixo, o pano no varal
balança 1 px na brisa noturna, nuvens passam no céu escuro e uma gota pinga devagar da torneira.
Tenso: a lâmpada falha mergulhando o quintal em sombras #12111c/#010103 e o escuro pulsa sob o tanque.
Paleta estrita NADA-32 (sem anti-aliasing).
uso: python pensao_quintal.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop, _blur, hexrgb
from _releitura import W, H, load_base, new_canvas, grade, mood, light_pool, bloom, night_sky
from _interior import motes
from _exterior import balanco, mascara_cor

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TAU = 2 * np.pi

BULBO_POS = (106, 30)
CEU_BOX = (18, 0, 166, 22)
TORNEIRA_BICO = (109, 66)
BACIA_Y = 76


def lampada_quintal(fi, tenso):
    if not tenso:
        return 0.94 + 0.06 * np.sin(TAU * fi / N * 3)
    if fi in (22, 23, 25, 86, 87, 89):
        return 0.18
    return 0.82 + 0.08 * np.sin(TAU * fi / N * 2)


def gota_torneira(c, fi, tenso):
    """Uma gota discreta se forma no bico da torneira e cai na bacia a cada 4 s (32 quadros)."""
    ciclo = fi % 32
    gx, gy0 = TORNEIRA_BICO
    cor = hexrgb("#aeb5a5" if tenso else "#c9cbbd")
    if ciclo in (24, 25):
        c.img[gy0, gx] = c.img[gy0, gx] * 0.35 + cor * 0.65
    elif 26 <= ciclo <= 29:
        t = (ciclo - 25) / 5.0
        yy = int(round(gy0 + t * (BACIA_Y - gy0)))
        if 0 <= yy < H:
            c.img[yy, gx] = c.img[yy, gx] * 0.25 + cor * 0.75
    elif ciclo == 30:
        # Pequeno reflexo de 2 px ao tocar na água/cimento do tanque
        for dx in (-1, 1):
            if 0 <= gx + dx < W:
                c.img[BACIA_Y, gx + dx] = c.img[BACIA_Y, gx + dx] * 0.55 + cor * 0.45


def make_draw(base, clima="normal"):
    tenso = clima == "tenso"
    m = dict(mood("noite", clima))
    if tenso:
        m["gain"] = 0.68
        m["vignette"] = 0.66
    c0 = new_canvas(base)
    bulbo = _blur(c0.mask_ellipse(102, 25, 111, 35), 2)
    facho = _blur(c0.mask_poly([(101, 31), (112, 31), (168, 128), (56, 128)]), 6)
    ceu = mascara_cor(base, CEU_BOX, lambda r, g, b, L: (L < 55) & (b >= r * 1.05))
    pano = mascara_cor(base, (184, 30, 210, 62), lambda r, g, b, L: L > 52)

    def draw(fi):
        ph = fi / N
        c = new_canvas(base)
        night_sky(c, ceu, CEU_BOX, ph)
        balanco(c, pano, fi, N, forca=0.45 if tenso else 0.70, seed=11)
        grade(c, m)

        v = lampada_quintal(fi, tenso)
        c.img = c.img * (1.0 - bulbo[..., None] * (1.0 - v) * 0.76)
        c.img = c.img * (1.0 - facho[..., None] * (1.0 - v) * (0.45 if tenso else 0.12))
        light_pool(c, *BULBO_POS, 56, "#e8b04a", (0.18 if not tenso else 0.07) * v)
        bloom(c, bulbo * v, 0.34 if not tenso else 0.20, r=3)

        if tenso:
            # Sombra fria respirando debaixo do tanque, sobre a terra mole
            pulso = 0.5 + 0.5 * np.sin(TAU * fi / N * 2)
            light_pool(c, 124, 112, 34, "#aeb5a5", -0.20 * (0.6 + 0.4 * pulso), ys=0.55)

        gota_torneira(c, fi, tenso)
        motes(c, facho * v, fi, FPS, LOOP, n=7 if tenso else 16, seed=23, color=(216, 198, 156))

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
