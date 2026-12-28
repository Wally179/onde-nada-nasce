"""Releitura animada: Estrada de Terra, limite da vila (cap1_a_descida).
Base: art/cenas/antigravity/estrada-de-terra.png (gerada no Antigravity, noite fechada).
Vivo: capim e copas balançando no vento, estrelas piscando, a única luz no fim da rua
respirando, vaga-lumes no mato. Tenso: mais escuro, névoa subindo da vila, os vaga-lumes
somem e a luz do fim da rua falha e apaga por instantes.
uso: python estrada_de_terra.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]
from nadapix import render_loop
from _releitura import W, H, load_base, new_canvas, grade, mood, light_pool, bloom
from _exterior import balanco, nevoa, mascara_cor
from posto_gasolina import paleta_da_base

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
LUZ = (145, 61)                 # a luz no fim da rua principal
CARROCA = (130, 74, 236, 132)   # a carroça fica parada (fora do balanço do capim)
TAU = 2 * np.pi


def mascaras(base):
    yy, xx = np.mgrid[0:H, 0:W]
    x0, y0, x1, y1 = CARROCA
    carroca = (xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)
    capim = mascara_cor(base, (0, 76, W, H), lambda r, g, b, L: (g >= r * 0.85) & (g > b) & (L < 120))
    capim *= (~carroca).astype(np.float32)
    copas = mascara_cor(base, (0, 0, W, 72), lambda r, g, b, L: (g >= b) & (L < 70))
    copas *= ((xx < 70) | (xx > 175)).astype(np.float32)
    ceu = (yy < 52) & (xx > 60) & (xx < 200)
    return capim, copas, ceu.astype(np.float32)


def estrelas(c, ceu, fi):
    rng = np.random.default_rng(5)
    ys, xs = np.nonzero(ceu > 0.5)
    for _ in range(22):
        i = int(rng.integers(0, len(xs)))
        p = ((fi / N) * int(rng.integers(1, 4)) + rng.random()) % 1
        a = (0.35 + 0.65 * max(0.0, np.sin(TAU * p))) * 0.8
        c.img[ys[i], xs[i]] = c.img[ys[i], xs[i]] * (1 - a) + np.array([200, 205, 190]) * a


def vagalumes(c, fi, n=9):
    rng = np.random.default_rng(21)
    for k in range(n):
        x0, y0 = rng.uniform(10, 120), rng.uniform(86, 128)
        p = (fi / N + rng.random()) % 1
        x = int(x0 + 6 * np.sin(TAU * (p * 2 + k * 0.3)))
        y = int(y0 + 3 * np.sin(TAU * (p * 3 + k)))
        a = max(0.0, np.sin(TAU * (p * 4 + rng.random()))) ** 2
        if a > 0.05 and 0 <= x < W and 0 <= y < H:
            c.img[y, x] = c.img[y, x] * (1 - a) + np.array([210, 220, 120]) * a
            light_pool(c, x, y, 3, "#d8e07a", 0.25 * a)


def luz_rua(fi, tenso):
    vivo = 0.85 + 0.15 * np.sin(TAU * fi / N * 3)
    if tenso:
        r = np.random.default_rng(fi * 17 + 3).random()
        vivo *= 0.0 if r < 0.12 else (0.5 + 0.5 * r)
    return vivo


def make_draw(base, clima="normal"):
    m = dict(mood("noite", clima))
    tenso = clima == "tenso"
    if tenso:
        m["gain"] = 0.82            # escuro, mas a estrada ainda se lê
    capim, copas, ceu = mascaras(base)
    lampada = np.zeros((H, W), np.float32)
    lampada[LUZ[1] - 1:LUZ[1] + 1, LUZ[0] - 1:LUZ[0] + 1] = 1

    def draw(fi):
        c = new_canvas(base)
        grade(c, m)
        estrelas(c, ceu, fi)
        balanco(c, copas, fi, N, forca=0.8 if not tenso else 1.4, seed=1)
        balanco(c, capim, fi, N, forca=1.0 if not tenso else 1.6)
        vivo = luz_rua(fi, tenso)
        light_pool(c, *LUZ, 10, "#e8b04a", 0.9 * vivo)
        bloom(c, lampada * vivo, 0.8, r=2)
        if tenso:
            nevoa(c, 56, 82, fi, N, alpha=0.3, cor="#545f53", faixas=6)
        else:
            vagalumes(c, fi)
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
