"""Releitura animada: ônibus para Botucatu, por dentro (cap1_onibus).
Base: art/cenas/antigravity/onibus.png (gerada no Antigravity, manhã de sol).
Vivo: o ônibus sacode 1 px, os postes da estrada passam pelas janelas, o sol entra e sai entre as
árvores e poeira flutua na luz. Tenso: dia sem cor, e os postes param de passar (a estrada some).
uso: python onibus.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]

from nadapix import render_loop, _blur
from _releitura import load_base, new_canvas, grade, mood, lum
from _interior import motes
from _exterior import nevoa
from posto_gasolina import paleta_da_base

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
TAU = 2 * np.pi
VP = (133, 55)                                   # ponto de fuga do corredor
JANELAS = [
    [(0, 14), (13, 19), (13, 88), (0, 93)], [(32, 27), (64, 31), (64, 66), (32, 66)],
    [(75, 39), (89, 42), (89, 61), (75, 63)], [(94, 45), (100, 46), (100, 61), (94, 61)],
    [(177, 42), (188, 39), (188, 62), (177, 62)], [(198, 31), (228, 27), (228, 66), (198, 66)],
    [(246, 20), (256, 16), (256, 92), (246, 86)],
]
POSTES, VOLTAS = 3, 5                            # postes por lado; quantas vezes cada um passa no loop


def vidros(c, base):
    """O que se vê pela janela, sem os caixilhos (cinza escuro, sem cor)."""
    m = np.clip(sum(c.mask_poly(p) for p in JANELAS), 0, 1)
    sat = base.max(-1) - base.min(-1)
    return m * ~((sat < 28) & (lum(base) < 125))


def postes(c, vidro, fi):
    """Postes saem do ponto de fuga e aceleram até sumir atrás de quem olha."""
    for lado in (-1, 1):
        for k in range(POSTES):
            p = (fi / N * VOLTAS + k / POSTES + (0.17 if lado > 0 else 0)) % 1
            perto = 1 / (1.06 - p)               # 1 longe, ~17 na janela do lado
            x = VP[0] + lado * (24 + 8 * perto)
            larg = max(1, perto * 0.35)
            m = c.mask_rect(x - larg / 2, 0, x + larg / 2, VP[1] + 3 * perto) * vidro
            c.img = c.img * (1 - m[..., None] * 0.75) + np.array([66, 60, 52], np.float32) * m[..., None] * 0.75


def make_draw(base, clima="normal"):
    m = dict(mood("dia", clima))
    tenso = clima == "tenso"
    if tenso:
        m["gain"], m["desat"] = 0.72, 0.55
    c0 = new_canvas(base)
    vidro = vidros(c0, base)
    sol = _blur(np.clip(c0.mask_poly([(14, 40), (64, 40), (125, 140), (30, 140)]), 0, 1), 5)

    def draw(fi):
        c = new_canvas(base)
        if tenso:
            c.img = c.img * 0.35 + np.array([188, 190, 178], np.float32) * 0.65
            nevoa(c, 24, 80, fi, N, alpha=0.8, cor="#d8d8cc", faixas=9)
            c.img = base * (1 - vidro[..., None]) + c.img * vidro[..., None]
        else:
            postes(c, vidro, fi)
        # a cabine sacode, a paisagem não
        if fi % 16 in (3, 4, 11):
            cabine = np.roll(base, 1, axis=0)
            cabine[0] = base[0]
            v = np.maximum(vidro, np.roll(vidro, 1, axis=0))[..., None]
            c.img = cabine * (1 - v) + c.img * v
        grade(c, m)
        # sol entre as árvores
        s = 0.5 + 0.3 * np.sin(TAU * fi / N * 5) + 0.2 * np.sin(TAU * fi / N * 13)
        c.img = c.img * (1 + (sol * (0.03 if tenso else 0.16) * s)[..., None] * np.array([1.0, 0.94, 0.75]))
        motes(c, sol, fi, FPS, LOOP, n=6 if tenso else 20, seed=9, color=(240, 226, 180))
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
