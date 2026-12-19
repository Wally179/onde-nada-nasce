"""Releitura animada: Delegacia do Butantã, balcão de atendimento (cap1_delegacia).
Base: art/cenas/antigravity/delegacia.png (gerada no Antigravity, dia, 1994).
Vivo: o ventilador de parede gira, poeira flutua nos fachos de luz da janela basculante,
as fluorescentes zumbem com um tremor leve. Tenso: dia nublado e frio, os fachos
enfraquecem e as fluorescentes falham de verdade.
uso: python delegacia.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]
from nadapix import render_loop, _blur
from _releitura import W, H, load_base, new_canvas, grade, mood, flicker, bloom
from _interior import motes
from _exterior import mascara_cor
from posto_gasolina import paleta_da_base

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
HUB, RAIO = (123, 38), 7.5                       # centro e raio da grade do ventilador
TUBOS = [(97, 9, 139, 15), (172, 4, 217, 11)]   # as duas calhas de fluorescente


def apaga_pas(c):
    """Troca as pás paradas por um disco borrado (o ventilador girando rápido)."""
    d = np.hypot(c.xx - HUB[0], c.yy - HUB[1]) <= RAIO
    blur = _blur(c.img, 2)
    c.img[d] = blur[d] * 0.9 + c.img[d] * 0.1
    return d.astype(np.float32)


def pas(c, fi, disco):
    """3 pás claras girando (um terço de volta a cada 2 quadros)."""
    ang = (fi % 6) / 6 * (2 * np.pi / 3)
    cx, cy = HUB
    for k in range(3):
        a = ang + k * 2 * np.pi / 3
        tip = (cx + np.cos(a) * RAIO * 0.9, cy + np.sin(a) * RAIO * 0.9)
        poly = [(cx, cy), (tip[0] - np.sin(a) * 1.6, tip[1] + np.cos(a) * 1.6), tip]
        m = c.mask_poly(poly) * disco
        c.img = c.img * (1 - m[..., None] * 0.35) + np.array([72, 64, 56], np.float32) * m[..., None] * 0.35
    c.fill(c.mask_ellipse(cx - 1.5, cy - 1.5, cx + 1.5, cy + 1.5), "#545f53")


def facho(c):
    """Os fachos diagonais que entram pela basculante da esquerda (máscara macia)."""
    m = c.mask_poly([(44, 18), (98, 18), (150, 118), (70, 132)]) + c.mask_poly([(0, 8), (22, 8), (62, 118), (0, 126)])
    return _blur(np.clip(m, 0, 1), 4)


def tubos(fi, tenso):
    if not tenso:
        return 0.65 if fi % 53 in (11, 12) else 0.95 + 0.05 * flicker(fi, 7)
    r = np.random.default_rng(fi * 29 + 1).random()
    return 0.2 if r < 0.22 else (0.6 if r < 0.35 else 1.0)


def make_draw(base, clima="normal"):
    m = mood("dia", clima)
    tenso = clima == "tenso"
    c0 = new_canvas(base)
    luzes = sum(mascara_cor(base, t, lambda r, g, b, L: L > 170) for t in TUBOS)
    luz = facho(c0)

    def draw(fi):
        c = new_canvas(base)
        grade(c, m)
        disco = apaga_pas(c)
        pas(c, fi, disco)
        # o facho respira devagar (nuvem passando); no tenso fica fraco e cinza
        sol = (0.9 + 0.1 * np.sin(2 * np.pi * fi / N * 2)) * (0.5 if tenso else 1.0)
        c.img = c.img * (1 + (luz * 0.12 * sol)[..., None] * np.array([1.0, 0.97, 0.88]))
        motes(c, luz, fi, FPS, LOOP, n=26 if not tenso else 12, seed=4, color=(235, 225, 190))
        v = tubos(fi, tenso)
        c.img = c.img * (1 - luzes[..., None] * (1 - v) * 0.6)
        bloom(c, luzes * v, 0.3)
        c.img[:60] *= 1 - (1 - v) * 0.08                   # o teto escurece junto
        c.vignette(m["vignette"])
        return c
    return draw


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    a = ap.parse_args()
    base = load_base(a.src)
    draw = make_draw(base, a.clima)
    paleta_da_base(draw(0).img, n=16)     # cores da cena já iluminada (a parede não vira rosa)
    render_loop(draw, a.out, LOOP, FPS, dither=10)
    print("ok", a.out)
