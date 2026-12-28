"""Releitura animada: lanchonete de estrada (cap1_parada).
Base: art/cenas/antigravity/parada.png (gerada no Antigravity, meio-dia).
Vivo: TV sem som trocando de imagem, árvores balançando lá fora, café fumegando, poeira no sol.
Tenso: a luz do corredor falha, a TV só chia e a porta do fundo escurece. É só uma porta.
uso: python parada.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop, _blur
from _releitura import W, H, load_base, new_canvas, grade, mood, bloom, smoke, tv_static, tv_program, flicker
from _interior import motes
from _exterior import balanco, mascara_cor
from posto_gasolina import paleta_da_base

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TELA = [(84, 26), (98, 27), (98, 38), (84, 37)]
TUBO = (185, 33, 203, 36)
PORTA = (185, 51, 207, 92)
CORREDOR = [(166, 27), (215, 24), (215, 107), (166, 104)]
XICARA = (147, 76)


def luz_corredor(fi, tenso):
    if not tenso:
        return 0.75 if fi % 61 in (20, 21) else 0.95 + 0.05 * flicker(fi, 3)
    r = np.random.default_rng(fi * 23 + 5).random()
    return 0.15 if r < 0.3 else (0.55 if r < 0.45 else 0.9)


def make_draw(base, clima="normal"):
    m = dict(mood("dia", clima))
    tenso = clima == "tenso"
    if tenso:
        m["gain"] = 0.74
    c0 = new_canvas(base)
    tela = c0.mask_poly(TELA)
    corredor = _blur(c0.mask_poly(CORREDOR), 1)
    porta = _blur(c0.mask_rect(*PORTA), 2)
    tubo = c0.mask_rect(*TUBO)
    copas = mascara_cor(base, (0, 30, 65, 80), lambda r, g, b, L: (g > b * 1.15) & (g >= r * 0.92) & (L < 175))
    sol = _blur(c0.mask_poly([(0, 20), (64, 30), (100, 140), (10, 140)]), 5)

    def draw(fi):
        c = new_canvas(base)
        balanco(c, copas, fi, N, forca=0.8, seed=2)
        grade(c, m)
        (tv_static(c, tela, fi) if tenso else tv_program(c, tela, fi, FPS))
        v = luz_corredor(fi, tenso)
        c.img = c.img * (1 - corredor[..., None] * (1 - v) * (0.6 if tenso else 0.25))
        if tenso:
            c.img = c.img * (1 - porta[..., None] * 0.35)
        bloom(c, tubo * v, 0.5)
        smoke(c, *XICARA, fi, FPS, LOOP, n=5)
        motes(c, sol, fi, FPS, LOOP, n=8 if tenso else 20, seed=6, color=(240, 230, 195))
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
