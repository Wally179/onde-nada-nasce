"""Releitura animada: quarto de pensão barata no Rio de Janeiro à noite (cap2_rio).
Base: art/cenas/antigravity/pensao-rio.png (gerada no Antigravity, noite, 1994).
Vivo: sombra suave das pás do ventilador girando no teto acima da lâmpada quente, nuvens noturnas
passando na veneziana entreaberta, poeira na luz e o LED do gravador cassete pulsando na mesa.
Tenso: quarto escuro e úmido, a lâmpada falha, o gravador apaga e a janela fica gelada.
Paleta estrita NADA-32 (sem anti-aliasing).
uso: python pensao_rio.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop, _blur, hexrgb
from _releitura import W, H, load_base, new_canvas, grade, mood, flicker, light_pool, bloom, night_sky
from _interior import motes
from _exterior import mascara_cor

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TAU = 2 * np.pi

BULBO_POS = (128, 33)
JANELA_BOX = (205, 20, 225, 82)
GRAVADOR_LED = (135, 95)


def lampada_vivo(fi, tenso):
    if not tenso:
        return 0.94 + 0.06 * np.sin(TAU * fi / N * 3)
    if fi in (28, 29, 31, 88, 89, 90):
        return 0.28
    return 0.85 + 0.08 * np.sin(TAU * fi / N * 2)


def sombra_ventilador(c, fi, tenso):
    """Ondulação suave da sombra das 4 pás projetada no forro de madeira acima da lâmpada."""
    teto = c.mask_poly([(46, 0), (210, 0), (190, 22), (66, 22)])
    ang = np.arctan2((c.yy - 13.0) * 2.4, c.xx - 128.0)
    fase = TAU * fi / N * (3 if tenso else 8)
    onda = 0.5 + 0.5 * np.cos(4.0 * ang - fase)
    dist = np.clip(1.0 - np.hypot((c.xx - 128.0) / 56.0, (c.yy - 13.0) / 14.0), 0.0, 1.0)
    sombra = teto * dist * onda * (0.14 if not tenso else 0.22)
    c.img *= (1.0 - sombra[..., None])


def make_draw(base, clima="normal"):
    tenso = clima == "tenso"
    m = dict(mood("noite", clima))
    if tenso:
        m["gain"] = 0.70
        m["vignette"] = 0.62
    c0 = new_canvas(base)
    bulbo = _blur(c0.mask_ellipse(123, 27, 133, 38), 2)
    vidro_ceu = mascara_cor(base, (205, 20, 225, 58), lambda r, g, b, L: (L < 62) & (b >= r * 1.05))
    facho = _blur(c0.mask_poly([(122, 34), (134, 34), (182, 118), (74, 118)]), 5)

    def draw(fi):
        ph = fi / N
        c = new_canvas(base)
        night_sky(c, vidro_ceu, JANELA_BOX, ph)
        grade(c, m)
        sombra_ventilador(c, fi, tenso)

        v = lampada_vivo(fi, tenso)
        c.img = c.img * (1.0 - bulbo[..., None] * (1.0 - v) * 0.70)
        light_pool(c, *BULBO_POS, 58, "#e8b04a", (0.20 if not tenso else 0.08) * v)
        bloom(c, bulbo * v, 0.36 if not tenso else 0.24, r=3)

        motes(c, facho * v, fi, FPS, LOOP, n=8 if tenso else 18, seed=17, color=(224, 204, 162))

        if not tenso:
            rec = 0.55 + 0.45 * np.sin(TAU * fi / N * 4)
            lx, ly = GRAVADOR_LED
            c.img[ly, lx] = c.img[ly, lx] * (1.0 - 0.75 * rec) + hexrgb("#975142") * (0.75 * rec)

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
