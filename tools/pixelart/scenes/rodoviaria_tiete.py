"""Releitura animada: Terminal Rodoviário Tietê, de dia (cap1_rodoviaria_*).
Base: art/cenas/antigravity/rodoviaria-tiete.png (gerada no Antigravity).
Vivo: painel de partidas virando as plaquinhas, gente atravessando o saguão ao fundo,
poeira nos fachos de luz das janelas altas, fluorescentes respirando.
Tenso: luz falhando, painel embaralhado e uma figura parada no meio do saguão que não anda.
A versão antiga, desenhada 100% por código, ficou em rodoviaria_tiete_codigo.py.
uso: python rodoviaria_tiete.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, ".."), os.path.join(HERE, "..", "scripts")]
from nadapix import render_loop, _blur
from _releitura import W, H, load_base, new_canvas, flicker, bloom, grade, mood, lum
from _interior import motes
from posto_gasolina import paleta_da_base

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
PAINEL = (79, 39, 107, 59)          # painel de partidas (linhas âmbar)
CHAO_Y = 96                         # pé de quem atravessa o saguão ao fundo
FAIXA_X = (118, 232)                # entre os pilares
LUZES = [(30, 56, 60, 60), (64, 60, 90, 64), (95, 64, 115, 67)]   # fluorescentes do teto


def painel(c, fi, tenso):
    """Cada linha do painel troca o texto numa época própria (plaquinhas virando)."""
    x0, y0, x1, y1 = PAINEL
    fundo = np.array([34, 30, 26], np.float32)
    ambar = np.array([232, 176, 74], np.float32)
    c.img[y0:y1, x0:x1] = fundo
    for i, y in enumerate(range(y0 + 2, y1 - 1, 3)):
        ep = (fi // 16 + i * 3) // 5 % 8 if not tenso else fi // 2
        rng = np.random.default_rng(1000 + i * 37 + ep)
        x = x0 + 2
        while x < x1 - 3:
            w = int(rng.integers(1, 4))
            if rng.random() < (0.72 if not tenso else 0.45):
                k = 1.0 if not tenso else rng.uniform(0.3, 1.0)
                c.img[y, x:min(x + w, x1 - 2)] = ambar * k
            x += w + 1
        if not tenso and (fi // 2) % 40 == (i * 7) % 40:        # a linha que acabou de virar pisca
            c.img[y, x0 + 2:x1 - 2] = c.img[y, x0 + 2:x1 - 2] * 0.5


def pessoa(c, x, pe, fi, cor, parada=False):
    """Silhueta pequena de 3x10 px; as pernas alternam a cada 2 quadros."""
    x = int(round(x))
    corpo = np.array(cor, np.float32)
    pele = np.array([150, 112, 90], np.float32)
    for yy in range(pe - 9, pe - 3):
        c.img[yy, x - 1:x + 2] = corpo
    c.img[pe - 11:pe - 9, x - 1:x + 1] = pele
    passo = 0 if parada else (fi // 2) % 2
    c.img[pe - 3:pe, x - 1 + passo] = corpo * 0.7
    c.img[pe - 3:pe, x + 1 - passo] = corpo * 0.7


def make_draw(base, clima="normal"):
    tenso = clima == "tenso"
    m = dict(mood("dia", clima))
    c0 = new_canvas(base)
    L = lum(base)
    fachos = _blur(np.clip(c0.mask_poly([(84, 0), (110, 0), (150, 100), (115, 100)])
                           + c0.mask_poly([(128, 26), (146, 26), (200, 110), (170, 110)]), 0, 1), 3)
    lampadas = np.clip(sum(c0.mask_rect(*b) for b in LUZES), 0, 1) * (L > 140)
    rng = np.random.default_rng(5)
    gente = [dict(off=rng.random(), dir=rng.choice([-1, 1]), pe=CHAO_Y + int(rng.integers(-2, 2)),
                  cor=[rng.integers(40, 90), rng.integers(40, 80), rng.integers(40, 80)]) for _ in range(5)]

    def draw(fi):
        c = new_canvas(base)
        grade(c, m)
        ph = fi / N
        k = (0.96 + 0.04 * np.sin(2 * np.pi * ph * 4)) if not tenso else \
            (0.3 if np.random.default_rng(fi * 17).random() < 0.25 else 1.0)
        f = (fachos * (0.18 if not tenso else 0.07) * (k if tenso else 1))[..., None]
        c.img = c.img * (1 - f) + np.array([226, 220, 196], np.float32) * f   # luz puxa para creme, sem estourar
        c.img = c.img * (1 - lampadas[..., None]) + c.img * lampadas[..., None] * (0.6 + 0.45 * k)
        if tenso:
            c.img *= 0.9 + 0.1 * k
        painel(c, fi, tenso)
        x0, x1 = FAIXA_X
        for g in gente:
            p = (ph * 2 + g["off"]) % 1
            x = x0 + p * (x1 - x0) if g["dir"] > 0 else x1 - p * (x1 - x0)
            pessoa(c, x, g["pe"], fi, g["cor"])
        if tenso:   # alguém parado no meio do saguão, de frente, sem rosto
            pessoa(c, 176, CHAO_Y + 6, fi, [22, 20, 24], parada=True)
            c.img[CHAO_Y - 5:CHAO_Y - 3, 175:177] = np.array([22, 20, 24], np.float32)
        motes(c, fachos, fi, FPS, LOOP, n=22, seed=4)
        bloom(c, lampadas, 0.3 * k)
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
