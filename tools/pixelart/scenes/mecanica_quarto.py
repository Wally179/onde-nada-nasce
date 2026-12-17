"""Releitura animada: Quarto da Mecânica (cap1_dialogo_mecanica).
Base: public/assets/locations/mecanica.jpg. Vivo: ventilador de teto girando, nuvens na
janela, TV chiando, abajur com leve oscilação, fumaça do ferro de solda, poeira na luz.
uso: python mecanica_quarto.py imagem_base saida_sem_extensao [--hora dia|noite] [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, ".."), os.path.join(HERE, "..", "scripts")]
from nadapix import render_loop, _blur, hexrgb
from _releitura import load_base, new_canvas, dark_mask, bright_mask, sky, tv_static, tv_program, tv_off, flicker, light_pool, bloom, smoke, grade, mood
from _interior import motes

LOOP, FPS = 16.0, 8
WIN = (93, 24, 165, 66)
TV = (178, 63, 198, 81)
FAN = (92, 0, 152, 17)       # área do ventilador original (é repintada)
HUB = (122, 8)


def erase_fan(a):
    """Tapa o ventilador original interpolando o teto entre as bordas esquerda e direita."""
    x0, y0, x1, y1 = FAN
    m = np.zeros(a.shape[:2], bool); m[y0:y1, x0:x1] = True
    a[m] = a[y1 + 1:y1 + 3, x0:x1].mean((0, 1))
    for _ in range(300):                       # difusão: o teto ao redor preenche o buraco
        b = _blur(a, 1)
        a[m] = b[m]
    return a


def fan(c, fi):
    """4 pás em perspectiva (elipse achatada); 12 passos por volta, 1 passo por quadro."""
    ang = ((fi * 3) % 12) / 12 * (np.pi / 2)              # 1/4 de volta a cada 4 quadros (0,5 s)
    cx, cy = HUB
    for k in range(4):
        a = ang + k * np.pi / 2
        dx, dy = np.cos(a), np.sin(a) * 0.32
        px, py = -np.sin(a) * 4.0, np.cos(a) * 0.32 * 4.0 + 0.8
        tip = (cx + dx * 26, cy + dy * 26)
        root = (cx + dx * 4, cy + dy * 4)
        poly = [(root[0] + px * 0.5, root[1] + py * 0.5), (tip[0] + px, tip[1] + py),
                (tip[0] - px, tip[1] - py), (root[0] - px * 0.5, root[1] - py * 0.5)]
        shade = "#6b5c48" if np.sin(a) > 0 else "#443d33"
        c.fill(c.mask_poly(poly), shade)
    c.fill(c.mask_rect(cx - 1, 0, cx + 1, cy - 2), "#363941")      # haste
    c.fill(c.mask_ellipse(cx - 5, cy - 3, cx + 5, cy + 3), "#8f988a")
    c.fill(c.mask_rect(cx - 3, cy + 2, cx + 3, cy + 4), "#545f53")


def make_draw(base, hora="noite", clima="normal"):
    m = mood(hora, clima)
    tenso = clima == "tenso"
    c0 = new_canvas(base)
    glass = dark_mask(c0, WIN, 30)
    screen = bright_mask(c0, TV, 150)
    lampcone = _blur(c0.mask_poly([(196, 52), (176, 92), (226, 96), (206, 52)]), 4)

    def draw(fi):
        ph = fi / (LOOP * FPS)
        c = new_canvas(base)
        grade(c, m)
        sky(c, glass, WIN, ph, m, moon=(150, 32))
        fan(c, fi)
        if m["tv"] and tenso:
            tv_static(c, screen, fi, seed=5)
            light_pool(c, 188, 72, 40, "#d8f0e8", m["tv"] * flicker(fi, 5))
        elif m["tv"]:
            tint = tv_program(c, screen, fi)
            light_pool(c, 188, 72, 40, tint, m["tv"])
        else:
            tv_off(c, screen)
        lamp = 0.92 + 0.08 * np.sin(2 * np.pi * ph * 8)          # abajur respira de leve
        c.img = c.img * (1 + (lampcone * 0.35 * lamp)[..., None] * np.array([1.0, 0.92, 0.7]))
        # sombra do ventilador passando no teto/parede de cima (gira junto)
        sh = 0.05 * (((fi * 3) % 12) < 6)
        c.img[:24] *= (1 - sh)
        smoke(c, 148, 111, fi, FPS, LOOP)
        bloom(c, screen, 0.4)
        motes(c, lampcone, fi, FPS, LOOP, n=14, seed=9)
        c.vignette(m["vignette"])
        return c
    return draw


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--hora", default="noite", choices=["dia", "noite"]); ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    a = ap.parse_args(); out = a.out
    base = erase_fan(load_base(a.src, wipe=[(236, 132, 250, 140)]))
    render_loop(make_draw(base, a.hora, a.clima), out, LOOP, FPS, dither=10)
    print("ok", out)
