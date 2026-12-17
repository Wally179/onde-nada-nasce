"""Releitura animada: Sala da República (cap1_dialogo_muro).
Base: public/assets/locations/sala.jpg. Vivo: a TV é a luz principal e pisca na sala,
nuvens passam na janela e escurecem a mancha de luar na parede e no chão, poeira no luar.
uso: python sala_republica.py imagem_base saida_sem_extensao [--hora dia|noite] [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, ".."), os.path.join(HERE, "..", "scripts")]
from nadapix import render_loop, _blur
from _releitura import load_base, new_canvas, dark_mask, bright_mask, sky, tv_static, tv_program, tv_off, flicker, light_pool, bloom, lum, grade, mood
from _interior import motes

LOOP, FPS = 16.0, 8
WIN = (96, 0, 159, 47)
TV = (199, 46, 212, 74)


def make_draw(base, hora="noite", clima="normal"):
    m = mood(hora, clima)
    tenso = clima == "tenso"
    c0 = new_canvas(base)
    glass = dark_mask(c0, WIN, 30)
    screen = bright_mask(c0, TV, 140)
    # mancha de luar: parede clara à direita da janela + facho no chão
    moon = _blur(((lum(c0.img) > 165) * c0.mask_poly([(136, 10), (210, 10), (210, 80), (136, 80)])).astype(np.float32), 2)
    moon += _blur(c0.mask_poly([(120, 82), (176, 80), (196, 126), (110, 128)]), 6) * 0.6
    moon = np.clip(moon, 0, 1)

    def draw(fi):
        ph = fi / (LOOP * FPS)
        c = new_canvas(base)
        grade(c, m)
        sky(c, glass, WIN, ph, m, moon=(150, 8))
        # quando a nuvem da frente passa pela lua (lado direito da janela), o luar escurece
        cloud_x = -20 + (ph * (WIN[2] - WIN[0] + 40)) % (WIN[2] - WIN[0] + 40) + WIN[0]
        shade = 0.0
        for j in range(3):
            cx = WIN[0] - 20 + (ph * (WIN[2] - WIN[0] + 40) + j * (WIN[2] - WIN[0] + 40) / 3) % (WIN[2] - WIN[0] + 40)
            shade = max(shade, np.clip(1 - abs(cx - 150) / 14, 0, 1))
        c.img = c.img * (1 - (moon * (0.35 if tenso else 0.18) * shade)[..., None])
        if m["tv"] and tenso:
            tv_static(c, screen, fi, seed=11)
            light_pool(c, 200, 70, 70, "#d8f0e8", m["tv"] * flicker(fi, 11), ys=0.7)
        elif m["tv"]:
            tint = tv_program(c, screen, fi)
            light_pool(c, 200, 70, 70, tint, m["tv"], ys=0.7)
        else:
            tv_off(c, screen)
        bloom(c, screen, 0.45)
        motes(c, moon * (1 - shade), fi, FPS, LOOP, n=18, seed=4)
        c.vignette(m["vignette"])
        return c
    return draw


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--hora", default="noite", choices=["dia", "noite"]); ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    a = ap.parse_args(); out = a.out
    render_loop(make_draw(load_base(a.src, wipe=[(228, 112, 240, 124)]), a.hora, a.clima), out, LOOP, FPS, dither=10)
    print("ok", out)
