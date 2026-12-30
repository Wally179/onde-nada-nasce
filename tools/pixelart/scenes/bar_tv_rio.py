"""Releitura animada: boteco no Rio de Janeiro com TV ligada em 8 de maio de 1994 (cap2_noticia).
Base: art/cenas/antigravity/bar-tv-rio.png (gerada no Antigravity, manhã, 1994, sem tons salmão).
Vivo: a TV de tubo exibe o plantão com gramado ao fundo, microfone e silhueta sem rosto do senhor
mostrando os pulsos enfaixados (varredura CRT sutil), bandeirinhas balançam 1 px e a luz da rua respira.
Tenso: o bar esfria e escurece; na TV a silhueta de pulsos enfaixados permanece visível sob interferência
fria e falhas breves de sintonia CRT. Paleta estrita NADA-32 (sem anti-aliasing).
uso: python bar_tv_rio.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop, _blur
from _releitura import W, H, load_base, new_canvas, grade, mood, flicker, light_pool, bloom
from _interior import motes
from _exterior import balanco, mascara_cor

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TAU = 2 * np.pi

TELA_POLY = [(174, 22), (221, 18), (222, 57), (175, 58)]


def tv_plantao(c, tela, fi, tenso=False):
    """Preserva a reportagem na TV (gramado + silhueta sem rosto com pulsos enfaixados + microfone)
    com varredura CRT; no tenso adiciona interferência fria translúcida sem apagar a silhueta."""
    pulso = 0.96 + 0.05 * flicker(fi, 19)
    scan = (((c.yy + fi) % 2) == 0)[..., None] * (0.12 if tenso else 0.07) + (0.90 if tenso else 0.95)
    g = tela[..., None]
    tv_rgb = c.img * scan * pulso

    if tenso:
        rng = np.random.default_rng(1500 + fi)
        ruido = rng.uniform(55.0, 195.0, (H, W)).astype(np.float32)
        chiado = np.stack([ruido * 0.84, ruido * 0.95, ruido * 1.02], -1)
        # Interferência leve (24%) o tempo todo + dois surtos curtos (58%) mantendo a silhueta legível
        peso = 0.58 if fi in (28, 29, 92, 93) else 0.24
        barra_y = (fi * 3) % 40 + 18
        faixa = (np.abs(c.yy - barra_y) <= 1)[..., None] * 0.22
        tv_rgb = tv_rgb * (1.0 - peso) + chiado * peso + faixa * 55.0

    c.img = c.img * (1.0 - g) + np.clip(tv_rgb, 0, 255) * g


def _contraste_camisa_pulsos(base):
    """Escurece a camisa polo do senhor na TV (sem mexer no microfone nem nas faixas brancas dos dois pulsos)
    para que os pulsos enfaixados se destaquem claramente mesmo em 256x140."""
    b = base.copy().astype(np.float32)
    yy, xx = np.mgrid[0:H, 0:W]
    L = 0.299 * b[..., 0] + 0.587 * b[..., 1] + 0.114 * b[..., 2]
    # Tronco/mangas da camisa branca (x=186..210, y=40..57), preservando microfone escuro e pulsos (x<=185 e x>=211)
    camisa = (xx >= 186) & (xx <= 210) & (yy >= 40) & (yy <= 57) & (L > 132) & (b[..., 0] < b[..., 2] + 32)
    b[camisa] *= np.array([0.34, 0.40, 0.39], np.float32)
    # Reforça levemente a alvura das duas ataduras nos pulsos (esquerda x=178..185, direita x=211..218)
    faixas = (((xx >= 178) & (xx <= 185) & (yy >= 45) & (yy <= 52)) |
              ((xx >= 211) & (xx <= 218) & (yy >= 44) & (yy <= 50))) & (L > 145)
    b[faixas] = np.clip(b[faixas] * 1.14 + 14.0, 0, 255)
    return b


def make_draw(base, clima="normal"):
    base = _contraste_camisa_pulsos(base)
    tenso = clima == "tenso"
    m = dict(mood("dia", clima))
    # Mantém paredes e balcão neutros/oliva, sem puxar para salmão
    m["tint"] = (0.95, 0.99, 0.98) if not tenso else (0.86, 0.93, 1.02)
    if tenso:
        m["gain"] = 0.74
        m["desat"] = 0.36
        m["vignette"] = 0.56
    else:
        m["desat"] = 0.10
        m["vignette"] = 0.34

    c0 = new_canvas(base)
    tela = c0.mask_poly(TELA_POLY)
    parede_fora_tv = 1.0 - tela
    sol = _blur(c0.mask_poly([(28, 86), (78, 84), (112, 138), (18, 138)]), 5)
    bandeiras = mascara_cor(base, (0, 0, 162, 38), lambda r, g, b, L: (g > b * 1.08) & (L > 55) & (L < 175))

    def draw(fi):
        c = new_canvas(base)
        if not tenso:
            balanco(c, bandeiras, fi, N, forca=0.55, seed=7)
        # Guarda a imagem original da TV para não perder o verde do gramado na desaturação global do bar
        tv_orig = c.img.copy()
        grade(c, m)
        if not tenso:
            c.img = c.img * parede_fora_tv[..., None] + (tv_orig * 0.72 + c.img * 0.28) * tela[..., None]

        tv_plantao(c, tela, fi, tenso=tenso)
        light_pool(c, 198, 38, 46, "#d8f0e8", (0.18 if tenso else 0.11) * (0.9 + 0.1 * flicker(fi, 11)))
        bloom(c, tela, 0.24 if not tenso else 0.28, r=3)

        s = (0.91 + 0.09 * np.sin(TAU * fi / N * 2)) * (0.45 if tenso else 1.0)
        c.img = c.img * (1.0 + (sol * 0.12 * s)[..., None] * np.array([0.96, 0.99, 0.98], np.float32))
        motes(c, sol, fi, FPS, LOOP, n=8 if tenso else 18, seed=31, color=(212, 214, 198))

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
    render_loop(make_draw(load_base(a.src), a.clima), a.out, LOOP, FPS, dither=10)
    print("ok", a.out)
