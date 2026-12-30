"""Releitura animada: calçada e entrada de padaria em São Paulo, maio de 1994 (cap2_padaria / cultistas).
Base: art/cenas/antigravity/padaria-calcada.png (gerada no Antigravity, tarde nublada).
Vivo: vapor subindo dos copos de café nas mesinhas, bandeirinhas da Copa balançando 1 px na brisa,
luz quente da vitrine de pães respirando lá dentro e figurinhas nítidas espalhadas na calçada.
Tenso: fim de tarde frio e cinzento, a luz interna da padaria falha, o café esfria (sem vapor)
e as bandeirinhas param. Paleta estrita NADA-32 (sem anti-aliasing).
uso: python padaria_calcada.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop, _blur, hexrgb
from _releitura import W, H, load_base, new_canvas, grade, mood, light_pool, smoke
from _interior import motes
from _exterior import balanco, mascara_cor

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TAU = 2 * np.pi

COPOS = [(125, 84), (160, 81)]
INTERIOR = [(111, 44), (176, 44), (176, 111), (111, 111)]


def limpa_e_desenha_figurinhas(base):
    """Substitui o borrão antigo na calçada (x=92..116, y=120..131) por cimento limpo e desenha
    5 figurinhas retangulares nítidas (com borda clara de papel e miolo amarelo/verde/verso anos 90)
    legíveis no tamanho nativo 256x140 do jogo."""
    b = base.copy()
    # Limpa o borrão copiando o padrão das lajotas vizinhas da própria calçada
    for y in range(120, 131):
        esq = b[y, 85:91].mean(0)
        dir_ = b[y, 117:123].mean(0)
        for x in range(92, 117):
            t = (x - 92) / 24.0
            ruido = ((x * 7 + y * 13) % 5 - 2) * 1.5
            b[y, x] = np.clip(esq * (1.0 - t) + dir_ * t + ruido, 0, 255)

    borda = hexrgb("#e9e4d2")
    verso = hexrgb("#c9cbbd")
    sombra = hexrgb("#443d33")
    amarelo = hexrgb("#e8b04a")
    verde = hexrgb("#6e7d4e")
    azul = hexrgb("#545f53")

    # (x, y, w, h, miolo) — monte virado para o bafo + 3 cartas abertas ao lado
    cartas = [
        (95, 123, 5, 4, verso),     # monte do bafo (base)
        (96, 122, 5, 4, verso),     # monte do bafo (topo deslocado 1px)
        (103, 124, 5, 4, amarelo),  # figurinha seleção aberta 1
        (109, 122, 5, 4, amarelo),  # figurinha seleção aberta 2
        (107, 127, 5, 4, verde),    # figurinha gramado/goleiro aberta 3
    ]
    for x0, y0, cw, ch, miolo in cartas:
        # Sombra de contato 1px abaixo/direita
        b[y0 + 1:y0 + ch + 1, x0 + 1:x0 + cw + 1] = sombra * 0.75 + b[y0 + 1:y0 + ch + 1, x0 + 1:x0 + cw + 1] * 0.25
        # Moldura branca/papel da figurinha
        b[y0:y0 + ch, x0:x0 + cw] = borda
        # Miolo interno (3x2 px)
        b[y0 + 1:y0 + ch - 1, x0 + 1:x0 + cw - 1] = miolo
        if np.allclose(miolo, amarelo):
            b[y0 + 1, x0 + 2] = azul  # detalhe de gola/número
    return b


def luz_padaria(fi, tenso):
    if not tenso:
        return 0.94 + 0.06 * np.sin(TAU * fi / N * 3)
    if fi in (30, 31, 33, 94, 95, 96):
        return 0.34
    return 0.84 + 0.08 * np.sin(TAU * fi / N * 2)


def make_draw(base_raw, clima="normal"):
    base = limpa_e_desenha_figurinhas(base_raw)
    tenso = clima == "tenso"
    m = dict(mood("dia", clima))
    if tenso:
        m["gain"] = 0.76
        m["desat"] = 0.40
        m["vignette"] = 0.52
    c0 = new_canvas(base)
    dentro = _blur(c0.mask_poly(INTERIOR), 2)
    ar_rua = _blur(c0.mask_rect(8, 24, 248, 134), 3)
    bandeiras = mascara_cor(base, (110, 33, 188, 46), lambda r, g, b, L: (g > b * 1.12) & (L > 55) & (L < 175))
    folhas = mascara_cor(base, (0, 34, 22, 62), lambda r, g, b, L: (g >= r * 0.95) & (L < 140))

    def draw(fi):
        c = new_canvas(base)
        if not tenso:
            balanco(c, bandeiras, fi, N, forca=0.65, seed=4)
            balanco(c, folhas, fi, N, forca=0.55, seed=9)
        else:
            balanco(c, folhas, fi, N, forca=0.35, seed=9)
        grade(c, m)

        v = luz_padaria(fi, tenso)
        c.img = c.img * (1.0 - dentro[..., None] * (1.0 - v) * (0.52 if tenso else 0.16))
        light_pool(c, 146, 76, 42, "#e8b04a", (0.14 if not tenso else 0.04) * v, mask=dentro)

        if not tenso:
            for idx, (cx, cy) in enumerate(COPOS):
                smoke(c, cx, cy, (fi + idx * 16) % N, FPS, LOOP, n=4, color=(212, 206, 190))
        else:
            motes(c, ar_rua, fi, FPS, LOOP, n=10, seed=15, color=(166, 172, 168))

        nuvem = (0.95 + 0.05 * np.sin(TAU * fi / N * 2)) if not tenso else (0.91 + 0.04 * np.sin(TAU * fi / N * 2))
        c.img[108:] *= nuvem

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
