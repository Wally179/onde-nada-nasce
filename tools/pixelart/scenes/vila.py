"""Releitura animada: a Vila da Tia Maria, rua principal (cap2_start).
Base: art/cenas/antigravity/vila.png (gerada no Antigravity, noite, névoa baixa).
Vivo: o lampião do poste oscila, a janela acesa respira, névoa baixa passa sobre o
calçamento, a copa atrás das casas balança. Tenso: mais escuro e frio, o lampião falha e
apaga, a janela apaga por instantes e a névoa engrossa.
uso: python vila.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]
from nadapix import render_loop
from _releitura import W, H, load_base, new_canvas, grade, mood, light_pool, bloom
from _exterior import balanco, nevoa, janela, mascara_cor
from posto_gasolina import paleta_da_base

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
LAMPIAO = (182, 22, 196, 40)    # a lanterna do poste
JANELA = (52, 68, 64, 88)       # a única janela acesa
COPA = (30, 22, 78, 52)         # a árvore atrás das casas da esquerda
TAU = 2 * np.pi


def mascaras(base):
    vidro_lamp = mascara_cor(base, LAMPIAO, lambda r, g, b, L: (L > 150) & (r > b + 20))
    vidro_jan = mascara_cor(base, JANELA, lambda r, g, b, L: (L > 110) & (r > b + 30))
    copa = mascara_cor(base, COPA, lambda r, g, b, L: (g >= b) & (L < 80))
    return vidro_lamp, vidro_jan, copa


def lampiao(fi, tenso):
    vivo = 0.9 + 0.1 * np.sin(TAU * fi / N * 5) * np.sin(TAU * fi / N * 2)
    if tenso:
        r = np.random.default_rng(fi * 23 + 9).random()
        vivo *= 0.05 if r < 0.15 else (0.45 if r < 0.3 else 1.0)
    elif fi % 41 in (7, 8):
        vivo *= 0.55                     # um tranco de tensão de vez em quando
    return vivo


def make_draw(base, clima="normal"):
    m = dict(mood("noite", clima))
    tenso = clima == "tenso"
    if tenso:
        m["gain"] = 0.8
    lamp, vidro, copa = mascaras(base)

    def draw(fi):
        c = new_canvas(base)
        grade(c, m)
        balanco(c, copa, fi, N, forca=0.8 if not tenso else 1.4, seed=2)
        vivo = lampiao(fi, tenso)
        c.img = c.img * (1 - lamp[..., None] * (1 - vivo))
        light_pool(c, 189, 34, 38, "#e8b04a", 0.45 * vivo)
        light_pool(c, 175, 110, 46, "#e8b04a", 0.25 * vivo, ys=0.5)
        bloom(c, lamp * vivo, 0.6)
        janela(c, vidro, 58, 78, 20, fi, N, tenso=tenso, seed=4)
        nevoa(c, 92, 138, fi, N, alpha=0.2 if not tenso else 0.42,
              cor="#aeb5a5" if not tenso else "#828268", faixas=6 if not tenso else 9)
        c.vignette(m["vignette"])
        return c
    return draw


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    a = ap.parse_args()
    base = load_base(a.src)
    paleta_da_base(base)
    render_loop(make_draw(base, a.clima), a.out, LOOP, FPS, dither=10)
    print("ok", a.out)
