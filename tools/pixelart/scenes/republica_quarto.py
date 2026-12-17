"""Releitura animada: República no Butantã, seu quarto (cap1_republica_start).
Base: public/assets/locations/republica-no-butanta.png (original guardado como *-original.png).
Vivo: nuvens e poste amarelo na janela, facho amarelo do poste sobre a carta (que pulsa),
TV chiando e piscando no canto, poeira no facho.
uso: python republica_quarto.py imagem_base saida_sem_extensao [--hora dia|noite] [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, ".."), os.path.join(HERE, "..", "scripts")]
from nadapix import render_loop, _blur
from _releitura import load_base, new_canvas, dark_mask, bright_mask, sky, tv_static, tv_program, tv_off, flicker, light_pool, bloom, grade, mood
from _interior import motes

LOOP, FPS = 16.0, 8
WIN = (80, 2, 137, 37)
TV = (159, 40, 179, 62)


def make_draw(base, hora="noite", clima="tenso"):
    m = mood(hora, clima)
    tenso = clima == "tenso"
    c0 = new_canvas(base)
    glass = dark_mask(c0, WIN, 35)
    screen = bright_mask(c0, TV, 150)
    letter = bright_mask(c0, (168, 96, 188, 108), 170)
    beam = _blur(c0.mask_poly([(132, 20), (124, 36), (196, 100), (166, 112)]), 4)

    def draw(fi):
        ph = fi / (LOOP * FPS)
        c = new_canvas(base)
        grade(c, m)
        noite = hora == "noite"
        lamp = sky(c, glass, WIN, ph, m, pole=(130, 8) if noite else None)
        if m["tv"] and tenso:
            tv_static(c, screen, fi)
            light_pool(c, 168, 54, 46, "#d8f0e8", m["tv"] * flicker(fi))
        elif m["tv"]:
            tint = tv_program(c, screen, fi)
            light_pool(c, 168, 54, 46, tint, m["tv"])
        else:
            tv_off(c, screen)
        # o poste só falha no clima tenso; de dia o facho é o sol pela janela
        pole_on = 0.0 if (tenso and fi % 53 in (20, 21)) else 1.0
        bcol = np.array([1.0, 0.78, 0.35]) if noite else np.array([1.0, 0.95, 0.8])
        c.img = c.img * (1 + (beam * (0.7 if noite else 0.45) * pole_on)[..., None] * bcol)
        pulse = np.sin(np.pi * ((ph * 2) % 1)) ** 10 if tenso else 0.0   # a carta "pulsa" só no tenso
        light_pool(c, 178, 102, 12, "#e8b04a", 0.9 * pulse, mask=None)
        bloom(c, np.clip(screen + (lamp if lamp is not None else 0) * pole_on + letter * pulse * 0.6, 0, 1), 0.4)
        motes(c, beam * pole_on, fi, FPS, LOOP, n=16)
        c.vignette(m["vignette"])
        return c
    return draw


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--hora", default="noite", choices=["dia", "noite"]); ap.add_argument("--clima", default="tenso", choices=["normal", "tenso"])
    a = ap.parse_args(); out = a.out
    render_loop(make_draw(load_base(a.src, wipe=[(229, 112, 240, 124)]), a.hora, a.clima), out, LOOP, FPS, dither=10)
    print("ok", out)
