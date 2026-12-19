"""Releitura animada: a casa de madeira na beira do rio (abertura, slides sobre a tia-avó Maria).
Base: art/cenas/antigravity/casa-do-rio.png (gerada no Antigravity, crepúsculo encoberto).
Vivo: o rio ondula e reflete, névoa baixa passa sobre a água, as copas balançam,
a luz da janela respira (no tenso, falha e apaga).
uso: python casa_do_rio.py imagem_base saida_sem_extensao [--clima normal|tenso]
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]
from nadapix import render_loop
from _releitura import W, H, load_base, new_canvas, grade, mood
from _exterior import agua, nevoa, balanco, janela, mascara_cor

LOOP, FPS = 16.0, 8
N = int(LOOP * FPS)
JANELA = (107, 62, 119, 77)


def mascaras(base):
    yy, xx = np.mgrid[0:H, 0:W]
    pier = (xx >= 58) & (xx <= 130) & (yy >= 100) & (yy <= 132)
    rio = ((yy >= 118) | ((yy >= 92) & (xx >= 196)) | ((yy >= 104) & (xx >= 132))) & ~pier
    folhas = mascara_cor(base, (0, 0, W, 92), lambda r, g, b, L: (g >= b) & (L < 130))
    folhas *= ((xx < 62) | (xx > 182)).astype(np.float32)
    vidro = mascara_cor(base, JANELA, lambda r, g, b, L: (L > 120) & (r > b + 30))
    return rio.astype(np.float32), folhas, vidro


def make_draw(base, clima="normal"):
    m = mood("noite", clima)
    tenso = clima == "tenso"
    rio, folhas, vidro = mascaras(base)

    def draw(fi):
        c = new_canvas(base)
        grade(c, m)
        balanco(c, folhas, fi, N, forca=1.0 if not tenso else 1.6)
        agua(c, c.img.copy(), rio, fi, N, amp=1.2 if not tenso else 0.6, brilho=0.2 if not tenso else 0.08)
        nevoa(c, 96, 136, fi, N, alpha=0.22 if not tenso else 0.4, cor="#aeb5a5" if not tenso else "#828268")
        janela(c, vidro, 113, 70, 26, fi, N, tenso=tenso)
        c.vignette(m["vignette"])
        return c
    return draw


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--clima", default="normal", choices=["normal", "tenso"])
    a = ap.parse_args()
    render_loop(make_draw(load_base(a.src), a.clima), a.out, LOOP, FPS, dither=10)
    print("ok", a.out)
